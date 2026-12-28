// engines/ocr-runtime.ts — M2/M4/M5 OCR floor runtime legs (Blueprint §6.2–6.5, §7.5).
// Runtime legs fire at the whole-shape smoke, never in the repo: pdfjs raster, tesseract
// worker spawn, VLM send, image extraction (XObject). Honest at every seam — degrade loudly,
// never silently succeed. Everything is in place; verification rides the whole-shape smoke.
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { HeimdallSettings } from "../settings";
import type { ContentClass, EngineId, Job } from "../core/types";
import { scaleFor, dpiForClass, longEdgeTarget } from "../pipeline/rasterize";
import { grayscale, contrastNormalize } from "../pipeline/preprocess";
import { markLowConfidence, stripMarks, ligatureClean, dehyphenate } from "../pipeline/postprocess";
import { classify } from "../dispatch/classify";
import { escalateProbe } from "../dispatch/route";
import { sanityCheck, reRouteOnLie, expectedChars } from "../dispatch/sanity";
import { buildChatRequest, passesVlmGate, VERBATIM_PROMPT, denseRowFit, imageTokens } from "../engines/vlm";
import { ladderFor, firstHealthy, healthProbeUrl, healthCacheValid } from "../engines/failover";
import { logLine, jobLog } from "../core/log";
import { trace } from "../core/trace";
import { pageText, type TextItem } from "../engines/pdfjs";
import { interleave, embedPath, sortPlacements } from "../assembly/harvest";

import { simd, relaxedSimd } from "wasm-feature-detect";

// Render a page via pdfjs into a canvas — scale = targetDPI/72. Smoke territory.
export async function renderPage(
    doc: PDFDocumentProxy,
    page: number,
    scale: number,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
    const pg = await doc.getPage(page);
    const viewport = pg.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    const ctx = canvas.getContext("2d")!;
    await pg.render({ canvasContext: ctx, canvas, viewport }).promise;
    return { canvas, width: canvas.width, height: canvas.height };
}

// Read canvas RGB bytes → grayscale pixels.
export function canvasGrayscale(canvas: HTMLCanvasElement): { pixels: Uint8Array; width: number; height: number } {
    const ctx = canvas.getContext("2d")!;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const n = canvas.width * canvas.height;
    const rgb = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) {
        rgb[i * 3] = data[i * 4];
        rgb[i * 3 + 1] = data[i * 4 + 1];
        rgb[i * 3 + 2] = data[i * 4 + 2];
    }
    return { pixels: grayscale(rgb), width: canvas.width, height: canvas.height };
}

// Apply the tesseract profile (grayscale → light contrast). Deskew carried as a classification
// pass, not a transform — transform-free until the spawn leg. Smoke territory.
export function preprocessGrayscale(pixels: Uint8Array, _width: number, _height: number): Uint8Array {
    return contrastNormalize(pixels);
}

// ── tesseract floor: the vendored program, driven by hand (HD14 amendment 2026-12-28) ─
// The 2026-12-27 packet's inline-Lang flow is dead at the surface, and the cause is measured,
// not guessed: 0.1.0-test.5 smoke S4.1 carrier quoted `Uncaught Error: initialization failed`.
// In the shipped program, initialize's langs ride `l.data` (measured node_modules/tesseract.js/
// src/worker-script/index.js:238) — the BYTES of an inline { code, data } entry — so `api.Init`
// is handed "[object Uint8Array]" (:264), looks for ./[object Uint8Array].traineddata, returns
// −1 and :303 rejects "initialization failed". The LOAD leg was always sound: :164 names the
// file from `_lang.code` and :171 writes ./eng.traineddata into the module FS. `createWorker`
// hands the SAME value to both steps (measured src/createWorker.js:215 — loadInternal →
// loadLanguageInternal(langs) → initializeInternal(langs, …)), so no option on it can separate
// the name from the bytes. The floor therefore speaks the program's own protocol.
//  • Runtime artifact = the vendored program only: core-loader text PREPENDED to the vendored
//    worker.min.js text in ONE blob; the worker's init guard (measured `case 0: if (void 0 !==
//    <global>.TesseractCore) → skip load`) skips importScripts when the loader's top-level
//    `var TesseractCore` already sits in worker scope, and its wasm is base64-inline → zero
//    net reads, zero importScripts. The library client is no longer bundled: nothing in src
//    consumes it any more (measured: the only import was ocr-runtime.ts:21).
//  • Variant pick mirrors the shipped worker's probe (wasm-feature-detect): relaxed SIMD →
//    simd → plain, LSTM-only core for OEM.LSTM_ONLY (= 1, measured from constants/OEM.js).
//  • Job protocol measured from the shipped client: payload shapes verbatim from src/createWorker.js
//    :111 load / :118 loadLanguage / :128 initialize / :155 setParameters / :166 recognize; the
//    reply envelope is { jobId, workerId, action, status, data } (measured :500 dispatchHandlers),
//    keyed `${action}-${jobId}` like the client (:196/:199).
//  • cacheMethod "none" (measured: :112 readCache no-ops for refresh|none, :182 writeCache is
//    gated to write|refresh, and the initialize −1 branch's deleteCache is gated at :280) — the
//    whole flow stays IndexedDB-free, which matters because a blob: worker runs on an opaque
//    origin.
//  • Language data: inline { code, data } through the inline branch (measured :229 `data =
//    _lang.data`) — the file:// fetch branch dies under fetch(), which is http(s)-only. The
//    bytes are the vendor guard's own attested set: same reads, same integrity. initialize then
//    gets the NAME string ("eng"), which is the one thing the library client lost.
//  • Image input = raw PNG BYTES (measured src/worker-script/utils/setImage.js: FS.writeFile
//    ('/input', image) then api.SetImageFile); a main-world canvas cannot clone across contexts,
//    bytes can.
//  • Output { text: true } → measured dump.js:80 `confidence: api.MeanTextConf()` — medianConf's
//    truth source, never a faked number.
//  • PSM rides setParameters (measured handler: SetVariable per non-tessjs_ key).
//  • A reply for a job already closed is IGNORED, not dereferenced: the library client read
//    `promises[promiseId].resolve` at :196 after deleting the entry on reject (:199), which is
//    what turned the same S4.1 chain's second message into `Uncaught TypeError: Cannot read
//    properties of undefined (reading 'resolve')` — residue, not a second fault.
// Live workers cached per (configDir|lang|psm): the OCR loop runs them page after page.
interface TesseractFloorWorker {
    recognize: (imageBytes: Uint8Array) => Promise<{ text: string; confidence: number }>;
    terminate: () => Promise<void>;
}

const tesseractWorkerCache = new Map<string, TesseractFloorWorker>();

async function pickCoreWasmJsName(): Promise<string> {
    const lstm = true; // OEM.LSTM_ONLY (measured constant 1) pairs with the -lstm core builds
    if (await relaxedSimd()) return "tesseract-core-relaxedsimd-lstm.wasm.js";
    if (await simd()) return "tesseract-core-simd-lstm.wasm.js";
    return "tesseract-core-lstm.wasm.js";
}

// The dedicated worker plus the job protocol, driven by hand. Each `await post(...)` is one
// round trip; the reply envelope is measured (dispatchHandlers, { jobId, workerId, action,
// status, data }). null = spawn/boot failed, loud, never silent.
async function spawnTesseractFloor(blobUrl: string, traineddata: Uint8Array, psm: 3 | 6): Promise<TesseractFloorWorker | null> {
    const worker = new Worker(blobUrl);
    const pending = new Map<string, { resolve: (data: unknown) => void; reject: (reason: string) => void }>();
    let jobCounter = 0;
    const post = (action: string, payload: unknown): Promise<unknown> => {
        const jobId = `j${++jobCounter}`;
        return new Promise((resolve, reject) => {
            pending.set(`${action}-${jobId}`, { resolve, reject });
            worker.postMessage({ workerId: "heimdall-floor", jobId, action, payload });
        });
    };
    worker.addEventListener("message", (event: MessageEvent) => {
        const reply = event.data as { jobId?: string; action?: string; status?: string; data?: unknown };
        if (reply.status === "progress") return;
        const key = `${reply.action}-${reply.jobId}`;
        const slot = pending.get(key);
        if (slot === undefined) return;
        pending.delete(key);
        if (reply.status === "reject") slot.reject(String(reply.data));
        else slot.resolve(reply.data);
    });
    worker.addEventListener("error", (event: ErrorEvent) => {
        for (const slot of pending.values()) slot.reject(event.message);
        pending.clear();
    });
    try {
        await post("load", { options: { lstmOnly: true, corePath: blobUrl, logging: false } });
        await post("loadLanguage", {
            langs: [{ code: "eng", data: traineddata }],
            options: { langPath: null, dataPath: null, cachePath: ".", cacheMethod: "none", gzip: false, lstmOnly: true },
        });
        // The name rides, never the bytes — the measured break at worker-script/index.js:238.
        await post("initialize", { langs: "eng", oem: 1, config: null });
        await post("setParameters", { params: { tessedit_pageseg_mode: psm === 6 ? "6" : "3" } });
    } catch (e) {
        console.error("tesseract bootstrap failed:", e);
        worker.terminate();
        return null;
    }
    return {
        recognize: async (imageBytes: Uint8Array) => {
            const out = await post("recognize", { image: imageBytes, options: {}, output: { text: true } }) as { text?: string | null; confidence?: number | null };
            // Text without the worker's own confidence number is not a measured row.
            if (typeof out.confidence !== "number") throw Error("recognize resolved with no confidence");
            return { text: out.text ?? "", confidence: out.confidence };
        },
        terminate: async () => {
            await post("terminate", {});
        },
    };
}

// Bootstrap the floor worker: spawn once per (lang, psm), drive load → language → init →
// PSM, cache. null = unavailable (loud, never silent): the floor caller reports the page
// honestly and the conversion persists rather than evaporating.
export async function bootstrapTesseractReal(
    vault: { configDir: string; adapter: { readBinary: (p: string) => Promise<ArrayBuffer> } },
    langId: "eng-fast" | "eng-best",
    psm: 3 | 6 = 3,
): Promise<{ worker: TesseractFloorWorker } | null> {
    const key = `${vault.configDir}|${langId}|${psm}`;
    const cached = tesseractWorkerCache.get(key);
    if (cached) return { worker: cached };
    try {
        const base = `${vault.configDir}/plugins/heimdall`;
        const coreText = new TextDecoder().decode(await vault.adapter.readBinary(`${base}/core/${await pickCoreWasmJsName()}`));
        const workerText = new TextDecoder().decode(await vault.adapter.readBinary(`${base}/worker.min.js`));
        const traineddata = new Uint8Array(await vault.adapter.readBinary(`${base}/langs/${langId}.traineddata`));
        const blobUrl = URL.createObjectURL(new Blob([`${coreText}\n${workerText}`], { type: "application/javascript" }));
        const floor = await spawnTesseractFloor(blobUrl, traineddata, psm);
        if (floor === null) return null;
        tesseractWorkerCache.set(key, floor);
        trace("ocr", `tesseract worker spawned (lang ${langId}, psm ${psm})`);
        return { worker: floor };
    } catch (e) {
        console.error("tesseract bootstrap failed:", e);
        return null;
    }
}

// One recognize call: PNG bytes in, real text + the worker's own confidence out (medianConf's
// truth source). null = leg failed, caller degrades loudly.
export async function recognizeTesseract(
    worker: TesseractFloorWorker,
    imageBytes: Uint8Array,
): Promise<{ text: string; confidence: number } | null> {
    try {
        return await worker.recognize(imageBytes);
    } catch (e) {
        console.error("tesseract recognize failed:", e);
        return null;
    }
}

// Runtime VLM send (M3): image_url base64 part + verbatim prompt. Smoke territory.
export async function sendVlm(
    candidate: { endpoint: string; model: string; kind: "vlm" | "ocr-server" },
    imageBase64: string,
    wordEstimate: number,
    model: string,
): Promise<{ replyText: string; replyChars: number }> {
    const request = buildChatRequest(candidate, imageBase64, wordEstimate, model);
    const res = await fetch(request.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request.body),
    });
    if (!res.ok) throw new Error(`vlm HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const replyText = data.choices?.[0]?.message?.content ?? "";
    return { replyText, replyChars: replyText.length };
}

// M4 mixed-PDF assembly: pdfjs text items + image placements interleaved in reading order.
// Placements come from the render leg (smoke boundary); pure seam: sort + embed + interleave.
export function assembleMixed(
    items: Array<{ x: number; y: number; str: string; heading?: boolean; fontSize?: number }>,
    placements: Array<{ x: number; y: number; width: number; height: number; pngBytes: Uint8Array }>,
): { text: string; attachments: Array<{ path: string; bytes: Uint8Array }> } {
    const noteText = interleave(
        items as Array<{ x: number; y: number; str: string; heading: boolean; fontSize?: number }>,
        placements,
    );
    const attachments = placements.map(p => ({ path: embedPath(p.pngBytes), bytes: p.pngBytes }));
    return { text: noteText, attachments };
}

// Canvas → PNG bytes (smoke leg). Returns null if the canvas is not a PNG-compatible canvas.
export function canvasPngBytes(canvas: HTMLCanvasElement): Uint8Array | null {
    const dataURL = canvas.toDataURL("image/png");
    const base64 = dataURL.split(",")[1] ?? "";
    if (!base64) return null;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

// Canvas → JPEG base64 data URL (VLM send — smoke leg).
export function canvasBase64(canvas: HTMLCanvasElement): string {
    return canvas.toDataURL("image/jpeg").split(",")[1] ?? "";
}

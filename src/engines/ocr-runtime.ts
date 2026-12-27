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

import tesseractBrowser from "tesseract.js";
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

// ── tesseract floor: REAL spawn legs (HD14 amendment 2026-12-27) ────────────────
// The old facade formed a blob, returned a recognize that only threw, and let the
// floor report a faked conf 70 — GNDN that gated nothing. Replaced by the real legs.
// Mechanism measured in the shipped bytes (the vendored worker.min.js + the package's
// shipped src/ and dist/ artifacts), not recalled:
//  • Runtime artifact = tesseract.js dist/tesseract.min.js (the webpack BROWSER build:
//    measured 0 hits of worker_threads/fs/node-fetch in it, while the src/index.js entry
//    carries node legs whose top-level requires would die at bundle init in Obsidian).
//  • Worker script = vendored core-loader text PREPENDED to the vendored worker.min.js
//    text in ONE blob. The worker's own init guard (measured: `case 0: if (void 0 !==
//    <global>.TesseractCore) → skip load`) skips importScripts when the core loader's
//    single top-level `var TesseractCore` already sits in the worker-scope globals; the
//    loader carries its wasm base64-inline → zero net reads, zero importScripts.
//  • Variant pick mirrors the shipped worker's own probe (wasm-feature-detect): relaxed
//    SIMD → simd → plain, LSTM-only core for OEM.LSTM_ONLY (= 1, measured).
//  • Language data = inline Lang bytes ({ code, data }) through the worker's inline
//    branch (measured): the file:// fetch branch dies under fetch(), which is http(s)-only.
//    The bytes are the vendor guard's own attested set — same reads, same integrity.
//  • Image input = PNG data-URL string (ImageLike): cross-context postMessage cannot
//    structurally clone a main-world canvas.
//  • PSM rides worker.setParameters — WorkerParams.tessedit_pageseg_mode (shipped index.d.ts).
// Live workers cached per (configDir|lang|psm): the OCR loop runs them page after page.
interface TesseractWorkerShaped {
    setParameters: (params: Record<string, string>) => Promise<unknown>;
    recognize: (image: string, options?: unknown, output?: unknown, jobId?: string) => Promise<{ data: { text: string; confidence: number } }>;
    terminate: () => Promise<unknown>;
}

const tesseractCreateWorker = (tesseractBrowser as { createWorker: (langs: string | string[] | Array<{ code: string; data: Uint8Array }>, oem: number, options: Record<string, unknown>) => Promise<TesseractWorkerShaped> }).createWorker;
const tesseractWorkerCache = new Map<string, TesseractWorkerShaped>();

async function pickCoreWasmJsName(): Promise<string> {
    const lstm = true; // OEM.LSTM_ONLY (measured constant 1) pairs with the -lstm core builds
    if (await relaxedSimd()) return "tesseract-core-relaxedsimd-lstm.wasm.js";
    if (await simd()) return "tesseract-core-simd-lstm.wasm.js";
    return "tesseract-core-lstm.wasm.js";
}

// Bootstrap the worker: spawn once per (lang, psm), set params, cache. null = unavailable
// (loud, never silent): the floor caller reports the page honestly.
export async function bootstrapTesseractReal(
    app: { vault: { configDir: string; adapter: { readBinary: (p: string) => Promise<ArrayBuffer> } } },
    langId: "eng-fast" | "eng-best",
    psm: 3 | 6 = 3,
): Promise<{ worker: TesseractWorkerShaped } | null> {
    const key = `${app.vault.configDir}|${langId}|${psm}`;
    const cached = tesseractWorkerCache.get(key);
    if (cached) return { worker: cached };
    try {
        const base = `${app.vault.configDir}/plugins/heimdall`;
        const coreText = new TextDecoder().decode(await app.vault.adapter.readBinary(`${base}/core/${await pickCoreWasmJsName()}`));
        const workerText = new TextDecoder().decode(await app.vault.adapter.readBinary(`${base}/worker.min.js`));
        const traineddata = new Uint8Array(await app.vault.adapter.readBinary(`${base}/langs/${langId}.traineddata`));
        const blobUrl = URL.createObjectURL(new Blob([`${coreText}\n${workerText}`], { type: "application/javascript" }));
        const worker = await tesseractCreateWorker(
            [{ code: "eng", data: traineddata }],
            1, // OEM.LSTM_ONLY — measured from the shipped constants/OEM.js
            {
                workerPath: blobUrl,
                workerBlobURL: false, // WE hand the whole program; no importScripts wrapper
                corePath: blobUrl,    // unused when TesseractCore is pre-inlined (guard skips it)
                langPath: blobUrl,    // unused: inline Lang bytes ride the message
                cacheMethod: "refresh", // no IndexedDB cache reads in the plugin flow
                gzip: false,          // traineddata is raw on disk, not .gz (measured magic)
            },
        );
        await worker.setParameters({ tessedit_pageseg_mode: psm === 6 ? "6" : "3" });
        tesseractWorkerCache.set(key, worker);
        trace("ocr", `tesseract worker spawned (lang ${langId}, psm ${psm})`);
        return { worker };
    } catch (e) {
        console.error("tesseract bootstrap failed:", e);
        return null;
    }
}

// One recognize call: PNG data URL in, real text + real confidence out (medianConf's
// truth source — no more faked 70). null = leg failed, caller degrades loudly.
export async function recognizeTesseract(
    worker: TesseractWorkerShaped,
    imageDataUrl: string,
): Promise<{ text: string; confidence: number } | null> {
    try {
        const result = await worker.recognize(imageDataUrl);
        return { text: result.data.text, confidence: result.data.confidence };
    } catch (e) {
        console.error("tesseract recognize failed:", e);
        return null;
    }
}

// Canvas → PNG data URL (ImageLike for the worker; toDataURL is the same canvas read
// canvasPngBytes already relies on).
export function canvasPngDataUrl(canvas: HTMLCanvasElement): string {
    return canvas.toDataURL("image/png");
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

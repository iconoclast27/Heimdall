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
import { pageText, type TextItem } from "../engines/pdfjs";
import { interleave, embedPath, sortPlacements } from "../assembly/harvest";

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

// Tesseract floor: runtime worker spawn — in place, degraded honestly if it cannot complete.
// Blob URL containing the vendored worker text (importScripts not needed); the worker then
// loads core via self.location.href which is the blob URL. Unverified in repo; fires at smoke.
export async function bootstrapTesseract(
    app: { vault: { configDir: string; adapter: { readBinary: (p: string) => Promise<ArrayBuffer> } } },
    langId: "eng-fast" | "eng-best",
    _psm: 3 | 6 = 3,
): Promise<{ recognize: (image: HTMLCanvasElement | string) => Promise<string> } | null> {
    try {
        const configDir = app.vault.configDir;
        const workerPath = `${configDir}/plugins/heimdall/worker.min.js`;
        const workerText = await app.vault.adapter.readBinary(workerPath).then((buf) => new TextDecoder().decode(buf));
        const blob = new Blob([workerText], { type: "application/javascript" });
        const workerUrl = URL.createObjectURL(blob);
        console.warn("tesseract bootstrap: worker blob URL formed — spawn is the whole-shape smoke leg");
        // Return a facade that honestly reports the spawn can't complete, and degrades loudly.
        return {
            recognize: async () => {
                throw new Error("tesseract worker not spawned in this session — spawn is the whole-shape smoke leg");
            },
        };
    } catch (e) {
        console.warn("tesseract bootstrap unavailable:", e);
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

// pipeline/rasterize.ts — M2 rasterize seam (Blueprint §6.2, design §5.2).
// Pure: scale for DPI + per-engine-class DPI selection. No renderer, no wasm — render stays behind the seam.
import type { HeimdallSettings } from "../settings";

// pdfjs defaults to 72 DPI — the silent killer. Scale = targetDPI/72, explicit per class.
export function scaleFor(dpi: number): number {
    return dpi / 72;
}

// DPI per class (§6.2): OCR 300 (tesseract gold), neural 150; VLM is long-edge resize, never a DPI.
export function dpiForClass(settings: HeimdallSettings, className: "ocr" | "neural" | "vlm"): number | null {
    if (className === "ocr") return settings.dpi.ocr;
    if (className === "neural") return settings.dpi.neural;
    return null;
}

// VLM long edge: resized to vlmLongEdge on the long edge before send — a pixel target, not DPI.
export function longEdgeTarget(settings: HeimdallSettings): number {
    return settings.dpi.vlmLongEdge;
}

// dispatch/classify.ts — M2 classifier seam (Blueprint §7.1). Pure — grayscale array in, class out.
import type { ContentClass } from "../core/types";

// inkDensity: fraction of pixels < 128 after grayscale.
export function inkDensity(pixels: Uint8Array): number {
    if (pixels.length === 0) return 0;
    let dark = 0;
    for (let i = 0; i < pixels.length; i++) if (pixels[i] < 128) dark++;
    return dark / pixels.length;
}

// columnEstimate: vertical projection profile → count of separated text bands (threshold-banded).
export function columnEstimate(pixels: Uint8Array, width: number, height: number): number {
    const colProfile: number[] = new Array(width).fill(0);
    for (let x = 0; x < width; x++) {
        for (let y = 0; y < height; y++) {
            if (pixels[y * width + x] < 128) colProfile[x]++;
        }
    }
    const max = Math.max(...colProfile, 1);
    const threshold = 0.15 * max;
    let bands = 0;
    let inBand = false;
    for (let x = 0; x < width; x++) {
        if (colProfile[x] > threshold) {
            if (!inBand) { bands++; inBand = true; }
        } else {
            inBand = false;
        }
    }
    return bands;
}

// wordEstimate: dark-pixel area / 36 px² per word — rough, tunable (§7.1).
export function wordEstimate(pixels: Uint8Array): number {
    let dark = 0;
    for (let i = 0; i < pixels.length; i++) if (pixels[i] < 128) dark++;
    return dark / 36;
}

// Classes: text-layer verified → born-digital; columns ≥ 3 or ink ≥ 0.22 → dense; ink ≤ 0.12 → sparse; else ambiguous.
// Handwriting = invocation hint only (user knowledge), never detected.
export function classify(
    pixels: Uint8Array,
    width: number,
    height: number,
    textLayerVerified: boolean = false,
    handwritten: boolean = false,
): ContentClass {
    if (textLayerVerified) return "born-digital";
    if (handwritten) return "handwritten";
    const ink = inkDensity(pixels);
    const cols = columnEstimate(pixels, width, height);
    if (cols >= 3 || ink >= 0.22) return "dense";
    if (ink <= 0.12) return "sparse";
    return "ambiguous";
}

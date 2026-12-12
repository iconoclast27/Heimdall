// pipeline/preprocess.ts — M2 preprocess seam (Blueprint §6.3, design §5.3).
// Pure: tesseract profile (grayscale → deskew → light contrast); neural/VLM hands-off.
// OSD handles 90° rotation; v1 ships exactly grayscale+deskew+contrast.

// Grayscale: simple luminance. 3 bytes per pixel.
export function grayscale(rgb: Uint8Array): Uint8Array {
    const n = Math.floor(rgb.length / 3);
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
        const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
        out[i] = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    }
    return out;
}

// Light contrast normalization: stretch around the mean, clamped 0..255. Named devil: tolerance ±2°.
export function contrastNormalize(pixels: Uint8Array): Uint8Array {
    if (pixels.length === 0) return pixels;
    let sum = 0;
    for (let i = 0; i < pixels.length; i++) sum += pixels[i];
    const mean = sum / pixels.length;
    const out = new Uint8Array(pixels.length);
    for (let i = 0; i < pixels.length; i++) {
        out[i] = Math.max(0, Math.min(255, Math.round(128 + (pixels[i] - mean) * 0.5)));
    }
    return out;
}

// Deskew estimate: projection-profile variance per candidate angle over ±4°; picks the
// minimum-variance angle. Tolerance ±2° degrades badly (named devil).
export function deskewEstimate(
    pixels: Uint8Array,
    width: number,
    height: number,
    angles: number[] = [-4, -3, -2, -1, 0, 1, 2, 3, 4],
): number {
    let best = 0;
    let bestVar = Infinity;
    for (const angle of angles) {
        const profile = new Array(height).fill(0);
        const tan = Math.tan((angle * Math.PI) / 180);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const yy = Math.round(y + tan * (x - width / 2));
                if (yy < 0 || yy >= height) continue;
                if (pixels[yy * width + x] < 128) profile[y] += 1;
            }
        }
        const mean = profile.reduce((a, b) => a + b, 0) / profile.length;
        const variance = profile.reduce((a, b) => a + (b - mean) ** 2, 0) / profile.length;
        if (variance < bestVar) { bestVar = variance; best = angle; }
    }
    return best;
}

// Engine-class profiles: tesseract gets grayscale + deskew + contrast; neural/VLM are hands-off.
export function profileForClass(className: "tesseract" | "neural"): string[] {
    return className === "tesseract" ? ["grayscale", "deskew", "contrast"] : [];
}

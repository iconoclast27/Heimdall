// pipeline/triage.ts — free, always first (Blueprint §6.1). Sniff + graft verification.
// Doctrine: triage free, dispatch cheap, engines expensive — spend accordingly.

export type ImageFormat = "png" | "jpeg" | "webp" | "tiff" | "bmp" | "heic" | null;

export function sniffImageFormat(magic: Uint8Array): ImageFormat {
    const at = (o: number): number => magic[o] ?? -1;
    const str = (o: number, n: number): string => {
        let s = "";
        for (let i = o; i < o + n; i++) s += String.fromCharCode(at(i));
        return s;
    };
    if (at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x4a) return "png";
    if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "jpeg";
    if (str(0, 4) === "RIFF" && str(8, 4) === "WEBP") return "webp";
    if (str(0, 2) === "BM") return "bmp";
    if (at(0) === 0x49 && at(1) === 0x49 && at(2) === 0x2a && at(3) === 0x00) return "tiff";
    if (at(0) === 0x4d && at(1) === 0x4d && at(2) === 0x00 && at(3) === 0x2a) return "tiff";
    // ISO-base media container: "ftyp" at offset 4; HEIC brands start "hei" (heic/heim/hei6…).
    if (str(4, 4) === "ftyp" && str(8, 3) === "hei") return "heic";
    return null;
}

export function heicMessage(): string {
    return "HEIC not supported — convert to PNG/JPEG first.";
}

// A graft devil: garbage invisible text layers on scans (design §10.1). A word is plausible
// if it has letters, ≤14 chars, and a vowel. The layer is trusted iff plausible-ratio ≥ 0.70
// over a ≤200-word sample — mandatory verification BEFORE trusting, never after.
export function isPlausibleWord(w: string): boolean {
    return /[A-Za-z]/.test(w) && w.length <= 14 && /[aeiouAEIOU]/.test(w);
}

export function trustTextLayer(words: string[]): boolean {
    const sample = words.slice(0, 200);
    if (sample.length === 0) return false;
    const plausible = sample.filter(isPlausibleWord).length;
    return plausible / sample.length >= 0.70;
}

// dispatch/sanity.ts — M5 VLM sanity check (Blueprint §7.5).
// Pure seam: expected chars ≈ wordEstimate × 6; reply chars < 0.4× expected → caught lie
// → re-route to tesseract-best, log the catch.
export function expectedChars(wordEstimate: number): number {
    return wordEstimate * 6;
}

// The lie catch: reply shorter than 0.4× expected means the VLM summarized instead of
// transcribing — not a valid transcription. Returns "lie" | "ok".
export function sanityCheck(wordEstimate: number, replyCharCount: number): "lie" | "ok" {
    return replyCharCount < expectedChars(wordEstimate) * 0.4 ? "lie" : "ok";
}

// Re-route decision: caught lie → tesseract-best (the floor, never VLM), logged.
// Returns the re-route target plus a log entry for the dispatcher's accountability.
export function reRouteOnLie(caughtLie: boolean): { target: "tesseract-best" | null; log: string } {
    return caughtLie
        ? { target: "tesseract-best", log: "lie caught: re-route to tesseract-best" }
        : { target: null, log: "" };
}

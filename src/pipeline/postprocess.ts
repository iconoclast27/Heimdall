// pipeline/postprocess.ts — M2 postprocess seam (Blueprint §6.4).
// Dehyphenation, ligature cleanup, control-char strip, whitespace collapse, confidence marking, strip marks.

// Dehyphenation: fragment-ending hyphen + lowercase continuation joins (lookahead is zero-width).
export function dehyphenate(text: string): string {
    return text.replace(/(\w)-\s*\n\s*(?=[a-z])/g, "$1");
}

// Ligature/artifact cleanup: ﬁ→fi, ﬂ→fl, ﬀ→ff, ﬃ→ffi, ﬄ→ffl; control chars stripped; spaces collapsed.
export function ligatureClean(text: string): string {
    return text
        .replace(/ﬁ/g, "fi")
        .replace(/ﬂ/g, "fl")
        .replace(/ﬀ/g, "ff")
        .replace(/ﬃ/g, "ffi")
        .replace(/ﬄ/g, "ffl")
        .replace(/[\x00-\x1f\x7f]/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

// Confidence marking: consecutive word runs whose median conf < threshold → wrapped in ==…==.
// Only tesseract paths can mark; pdfjs/VLM text never gets marks (caller enforces).
export function markLowConfidence(words: { word: string; conf: number }[], threshold: number): string {
    if (threshold <= 0) return words.map(w => w.word).join(" ");
    const parts: string[] = [];
    let run: { word: string; conf: number }[] = [];
    const flush = () => {
        if (run.length === 0) return;
        const med = median(run.map(w => w.conf));
        const wrapped = run.map(w => w.word).join(" ");
        parts.push(med < threshold ? `==${wrapped}==` : wrapped);
        run = [];
    };
    for (const w of words) {
        // accumulate run; flush on gap (gap = a single word above threshold)
        if (w.conf < threshold) { run.push(w); continue; }
        flush();
        parts.push(w.word);
    }
    flush();
    return parts.join(" ");
}

// strip marks: removes ==…== wrappers, leaves inner text. User's own highlights are indistinguishable.
export function stripMarks(text: string): string {
    return text.replace(/==([^==]+)==/g, "$1");
}

function median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

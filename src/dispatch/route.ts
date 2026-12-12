// dispatch/route.ts — M2 escalation seam (Blueprint §7.4).
// Pure: probe a page with tesseract-fast; below the threshold, re-run one rung up.
// Chain recording: escalations = engines tried before the final engine, in order.
export type Rung = "tesseract-fast" | "tesseract-best" | "ocr-server";

export interface EscalationResult {
    final: Rung;
    escalations: Rung[];
}

export function escalateProbe(
    probe: "tesseract-fast" | "tesseract-best",
    medianConf: number,
    threshold: number,
    serverHealthy: boolean,
): EscalationResult {
    if (medianConf >= threshold) return { final: probe, escalations: [] };
    if (probe === "tesseract-fast") {
        return { final: "tesseract-best", escalations: ["tesseract-fast"] };
    }
    if (serverHealthy) {
        return { final: "ocr-server", escalations: ["tesseract-best"] };
    }
    return { final: "tesseract-best", escalations: [] };
}

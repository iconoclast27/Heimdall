// engines/failover.ts — M3 failover ladder (Blueprint §5.2, §4.3).
// Pure: ladder order per class, health-probe seam (bounded 4 s, TTL-cached), failover-down-the-ladder.
import type { ContentClass, EngineId } from "../core/types";

// Dense never uses vlm (absolute rule §5.2); ladder collapses server → best → fast.
// Sparse may start at vlm if healthy (M5-gated; until then sparse behaves as dense).
// Ambiguous: tesseract-fast first, then §7.4 escalation. Born-digital: pdfjs, full stop.
export function ladderFor(
    contentClass: ContentClass,
    serverHealthy: boolean,
    vlmHealthy: boolean,
    vlmFit: boolean, // §7.3 fitness gate: wordEstimate ≤ 400 + tokens ≤ budget
): EngineId[] {
    if (contentClass === "born-digital") return ["pdfjs"];
    if (contentClass === "dense") {
        return serverHealthy ? ["ocr-server", "tesseract-best", "tesseract-fast"] : ["tesseract-best", "tesseract-fast"];
    }
    if (contentClass === "ambiguous") {
        return ["tesseract-fast", "tesseract-best"];
    }
    // sparse/handwritten — until M5 lands, behaves as dense; healthy vlm may pre-route (M5).
    if (vlmHealthy && vlmFit) return ["vlm", "tesseract-best", "tesseract-fast"];
    return serverHealthy ? ["ocr-server", "tesseract-best", "tesseract-fast"] : ["tesseract-best", "tesseract-fast"];
}

// First healthy engine on the ladder; floor is always available (tesseract-best/fast).
// Returns null only if the floor itself is unhealthy (no viable route).
export function firstHealthy(ladder: EngineId[], health: Partial<Record<EngineId, boolean>>): EngineId | null {
    for (const engine of ladder) {
        if (health[engine]) return engine;
    }
    return null;
}

// Bounded health probe: GET /models with a 4 s deadline + TTL cache (Blueprint §4.3).
// Pure seam: URL construction + TTL validity — the HTTP send itself is the runtime leg.
export function healthProbeUrl(endpoint: string): string {
    return `${endpoint.replace(/\/$/, "")}/models`;
}

export function healthCacheValid(cachedAtMs: number, nowMs: number, ttlMs: number): boolean {
    if (nowMs < cachedAtMs) return false; // clock rollback guard
    return nowMs - cachedAtMs < ttlMs;
}

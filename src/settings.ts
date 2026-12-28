// settings.ts — schema, defaults, per-field degrade, serialize (Blueprint §3).
// Discipline (Bragi b-f01 law): malformed user data degrades per field — never a throw.
import type { OcrCandidate } from "./core/types";

export interface HeimdallSettings {
    candidates: OcrCandidate[];           // ordered ladder (Blueprint §5.2)
    maxConcurrency: number;               // default 1; ceiling 2 (VRAM courtesy)
    dpi: { ocr: number; neural: number; vlmLongEdge: number };
    confidenceThreshold: number;          // escalation + marking share it
    confidenceMarking: boolean;
    outputFolder: string;
    placeAsSibling: boolean;
    conflictPolicy: "append" | "overwrite";
    folderRecursion: boolean;             // "surprise recursive scans are unfriendly"
    pasteDropOcr: boolean;                // clipboard autonomy defaults off
    langs: string[];                      // installed pack ids
    stripMarksHotkey: string;             // optional slot, default unset (adr-01 item 5)
    revendor: { worker: boolean; core: boolean; langs: boolean }; // HD17: select-then-refresh groups
}

export function defaultSettings(): HeimdallSettings {
    return {
        candidates: [],
        maxConcurrency: 1,
        dpi: { ocr: 300, neural: 150, vlmLongEdge: 1536 },
        confidenceThreshold: 60,
        confidenceMarking: true,
        outputFolder: "Conversions",
        placeAsSibling: false,
        conflictPolicy: "append",
        folderRecursion: false,
        pasteDropOcr: false,
        langs: ["eng-fast", "eng-best"],
        stripMarksHotkey: "",
        revendor: { worker: false, core: false, langs: false },
    };
}

const num = (v: unknown, lo: number, hi: number, fallback: number): number =>
    typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : fallback;

const str = (v: unknown, fallback: string): string =>
    typeof v === "string" && v !== "" ? v : fallback;

const bool = (v: unknown, fallback: boolean): boolean =>
    typeof v === "boolean" ? v : fallback;

// Ceiling law (Blueprint §5.3): out-of-range numbers CLAMP to the bounds — user intent survives
// within the ceiling; non-numbers fall to default.
const clamp = (v: unknown, lo: number, hi: number, fallback: number): number =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback;

// Settings-tab ladder lines (S6.1 tooth): one candidate per line, `kind endpoint model`.
// Per-field degrade (Bragi b-f01 law): a malformed line drops that candidate — never a throw,
// never a silent half-apply. Order IS the ladder order (Blueprint §5.2).
export function parseOcrCandidateLines(raw: string): OcrCandidate[] {
    return raw.split("\n")
        .map((line) => {
            const parts = line.trim().split(/\s+/);
            if (parts.length !== 3) return null;
            return normalizeCandidate({ kind: parts[0], endpoint: parts[1], model: parts[2] });
        })
        .filter((c): c is OcrCandidate => c !== null);
}

function normalizeCandidate(v: unknown): OcrCandidate | null {
    if (typeof v !== "object" || v === null) return null;
    const c = v as Record<string, unknown>;
    if (typeof c.endpoint !== "string" || c.endpoint === "") return null;
    if (typeof c.model !== "string" || c.model === "") return null;
    if (c.kind !== "vlm" && c.kind !== "ocr-server") return null;
    const cand: OcrCandidate = { endpoint: c.endpoint, model: c.model, kind: c.kind };
    if (typeof c.auth === "string" && c.auth !== "") cand.auth = c.auth;
    return cand;
}

export function normalizeSettings(raw: unknown): HeimdallSettings {
    const d = defaultSettings();
    if (typeof raw !== "object" || raw === null) return d;
    const r = raw as Record<string, unknown>;
    const rawDpi = (typeof r.dpi === "object" && r.dpi !== null ? r.dpi : {}) as Record<string, unknown>;
    const langs = Array.isArray(r.langs)
        ? r.langs.filter((l): l is string => typeof l === "string" && l !== "")
        : [];
    return {
        candidates: Array.isArray(r.candidates)
            ? r.candidates.map(normalizeCandidate).filter((c): c is OcrCandidate => c !== null)
            : [],
        maxConcurrency: clamp(r.maxConcurrency, 1, 2, d.maxConcurrency),
        dpi: {
            ocr: num(rawDpi.ocr, 72, 600, d.dpi.ocr),
            neural: num(rawDpi.neural, 72, 600, d.dpi.neural),
            vlmLongEdge: num(rawDpi.vlmLongEdge, 512, 4096, d.dpi.vlmLongEdge),
        },
        confidenceThreshold: num(r.confidenceThreshold, 0, 100, d.confidenceThreshold),
        confidenceMarking: bool(r.confidenceMarking, d.confidenceMarking),
        outputFolder: str(r.outputFolder, d.outputFolder),
        placeAsSibling: bool(r.placeAsSibling, d.placeAsSibling),
        conflictPolicy: r.conflictPolicy === "overwrite" ? "overwrite" : "append",
        folderRecursion: bool(r.folderRecursion, d.folderRecursion),
        pasteDropOcr: bool(r.pasteDropOcr, d.pasteDropOcr),
        langs: langs.length > 0 ? langs : d.langs,
        stripMarksHotkey: typeof r.stripMarksHotkey === "string" ? r.stripMarksHotkey : "",
        // Per-field degrade: a missing/garbled group falls to false (nothing selected), never a throw.
        revendor: {
            worker: typeof r.revendor === "object" && r.revendor !== null ? bool((r.revendor as Record<string, unknown>).worker, false) : false,
            core: typeof r.revendor === "object" && r.revendor !== null ? bool((r.revendor as Record<string, unknown>).core, false) : false,
            langs: typeof r.revendor === "object" && r.revendor !== null ? bool((r.revendor as Record<string, unknown>).langs, false) : false,
        },
    };
}

export function serializeSettings(s: HeimdallSettings): string {
    return JSON.stringify(s);
}

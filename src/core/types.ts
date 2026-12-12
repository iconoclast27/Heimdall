// core/types.ts — shared contracts (Blueprint §2). Receipts, not opinions.

export type SourceKind = "pdf" | "image";
export type ContentClass = "born-digital" | "dense" | "sparse" | "handwritten" | "ambiguous";
export type EngineId = "pdfjs" | "tesseract-fast" | "tesseract-best" | "vlm" | "ocr-server";

export interface PageResult {
    page: number;              // 1-based
    text: string;              // transcribed text, postprocessed
    engine: EngineId;          // engine that produced the final text
    escalations: EngineId[];   // engines tried before final, in order
    medianConf: number | null; // tesseract median word confidence; null for pdfjs/VLM
    words: number;             // word count of final text
}

export interface ConversionError {
    page: number | null;       // null = document-level failure (triage, unpack)
    reason: string;            // e.g. "unsupported-format (HEIC)", "vlm unreachable", "pack-mismatch"
}

export interface Job {
    id: string;
    sourcePath: string;        // vault-relative path of the source file
    outPath: string;           // resolved destination note path (conflict policy applied at resolve)
    pagesTotal: number | null; // null for images = 1
    pagesDone: PageResult[];   // checkpoints, append-on-complete — resume skips these
    error: ConversionError | null;
    status: "pending" | "running" | "done" | "failed" | "cancelled";
    startedAt: string;         // ISO
}

export interface Provenance {
    sourcePath: string;
    convertedAt: string;       // ISO
    pages: number;
    enginesPerPage: EngineId[];        // parallel to pages 1..N
    confidence: number | null;         // mean of medianConf where available; null = pdfjs-only note
}

export interface OcrCandidate {
    endpoint: string;   // e.g. "http://127.0.0.1:11434/v1"
    model: string;
    kind: "vlm" | "ocr-server";
    auth?: string;      // optional bearer token; user's own door only
}

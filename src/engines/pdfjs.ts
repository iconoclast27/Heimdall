// engines/pdfjs.ts — the deterministic basement (Blueprint §4.1). Own bundle, pinned version,
// blob-URL worker (family lore — fourth consumer); never Obsidian's internal instance.
import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { WORKER_SRC } from "pdf-worker-text";

export interface TextItem {
    str: string;
    x: number;
    y: number;
    fontSize: number;
}

let workerReady = false;

export function setupWorker(): void {
    if (workerReady) return;
    pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" }));
    workerReady = true;
}

export async function openPdf(data: ArrayBuffer): Promise<PDFDocumentProxy> {
    setupWorker();
    return pdfjs.getDocument({ data }).promise;
}

// Per-page extraction with coordinates + font size KEPT: triage verification and M1
// heading derivation both need the receipts; flattening here would lose them.
export async function pageText(doc: PDFDocumentProxy, page: number): Promise<TextItem[]> {
    const p = await doc.getPage(page);
    const tc = await p.getTextContent();
    const items: TextItem[] = [];
    for (const it of tc.items) {
        const str = (it as { str?: unknown }).str;
        if (typeof str !== "string" || str === "") continue;
        const tr = (it as { transform?: number[] }).transform ?? [1, 0, 0, 1, 0, 0];
        items.push({ str, x: tr[4], y: tr[5], fontSize: Math.hypot(tr[0], tr[1]) });
    }
    return items;
}

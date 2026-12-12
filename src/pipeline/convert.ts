// pipeline/convert.ts — M1 born-digital conversion flow (Blueprint §6.5, design §5).
// Pure seam: no Obsidian, no pdfjs — the plugin wires pdfjs extraction → buildConvertedNote →
// vault write. Receipts, not opinions.
import type { Provenance } from "../core/types";
import {
    deriveHeadings,
    assembleNoteBody,
    renderFrontmatter,
    resolveDestination,
} from "../assemble/note";
import type { TextItem } from "../engines/pdfjs";

export interface ConvertSpec {
    sourcePath: string;
    pageItems: TextItem[][];      // 1-based page order
    outputFolder: string;
    placeAsSibling: boolean;
    conflictPolicy: "append" | "overwrite";
    exists: (path: string) => boolean;
    convertedAt: string;             // ISO
    confidence: number | null;       // null for pdfjs-only note
}

export interface ConvertResult {
    outPath: string;
    noteText: string;
    provenance: Provenance;
    pages: number;
}

// A page's text: heading lines (font ≥ 1.2× median) → `## text`; other lines stay flat.
export function pageTextFromItems(items: TextItem[]): string {
    const lines = deriveHeadings(items);
    return lines.map(l => (l.heading ? `## ${l.text}` : l.text)).join("\n");
}

export function buildConvertedNote(spec: ConvertSpec): ConvertResult {
    const pages = spec.pageItems.length;
    const bodies = spec.pageItems.map(pageTextFromItems);
    const chains = Array.from({ length: pages }, () => "pdfjs");
    const outPath = resolveDestination(
        spec.sourcePath,
        { outputFolder: spec.outputFolder, placeAsSibling: spec.placeAsSibling },
        spec.exists,
        spec.conflictPolicy,
    );
    const provenance: Provenance = {
        sourcePath: spec.sourcePath,
        convertedAt: spec.convertedAt,
        pages,
        enginesPerPage: Array.from({ length: pages }, () => "pdfjs" as Provenance["enginesPerPage"][number]),
        confidence: spec.confidence,
    };
    const frontmatter = renderFrontmatter(provenance, chains);
    const noteText = `${frontmatter}\n\n${assembleNoteBody(bodies)}\n`;
    return { outPath, noteText, provenance, pages };
}

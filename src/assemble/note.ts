// assemble/note.ts — M1 born-digital assembly (Blueprint §6.5): output naming, conflict policy,
// provenance frontmatter, font-derived headings. Receipts, not opinions.
import type { Provenance } from "../core/types";
import type { TextItem } from "../engines/pdfjs";

export function noteBasename(sourcePath: string): string {
    const base = sourcePath.split("/").pop() ?? sourcePath;
    return base.replace(/\.[^.]+$/, "");
}

export function noteName(sourcePath: string): string {
    return `${noteBasename(sourcePath)}.md`;
}

function parentDir(sourcePath: string): string {
    const parts = sourcePath.split("/");
    if (parts.length <= 1) return "";
    return parts.slice(0, -1).join("/");
}

// Destination resolution: outputFolder default or sibling placement; conflict policy
// applied at resolve — "append" takes the first numeral-free suffix that does not exist.
export function resolveDestination(
    sourcePath: string,
    opts: { outputFolder: string; placeAsSibling: boolean },
    exists: (path: string) => boolean,
    policy: "append" | "overwrite",
): string {
    const name = noteName(sourcePath);
    const dir = opts.placeAsSibling ? parentDir(sourcePath) : opts.outputFolder;
    const base = dir === "" ? name : `${dir}/${name}`;
    if (policy === "overwrite") return base;
    if (!exists(base)) return base;
    const stem = noteBasename(sourcePath);
    let i = 1;
    while (exists(`${dir === "" ? "" : `${dir}/`}${stem} ${i}.md`)) i++;
    return `${dir === "" ? "" : `${dir}/`}${stem} ${i}.md`;
}

// Font-derived headings (design §5.5): item lines whose fontSize ≥ 1.2× the page median are
// headings; everything else is flat paragraph text. Empty items are dropped.
export function deriveHeadings(items: TextItem[]): { heading: boolean; text: string }[] {
    const sizes = items.map(i => i.fontSize).filter(s => s > 0);
    if (sizes.length === 0) return [];
    const sorted = [...sizes].sort((a, b) => a - b);
    const mid = sorted.length % 2 === 1 ? sorted[Math.floor(sorted.length / 2)] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    return items
        .filter(i => i.str.trim() !== "")
        .map(i => ({ heading: i.fontSize >= 1.2 * mid, text: i.str.trim() }));
}

// Multipage bodies separated by "---"; frontmatter keys namespaced to avoid collisions (§6.5).
export function assembleNoteBody(pagesText: string[]): string {
    return pagesText.join("\n---\n");
}

export function renderFrontmatter(p: Provenance, chains: string[]): string {
    const list = chains.map(c => `"${c}"`).join(", ");
    const conf = p.confidence === null ? "null" : String(p.confidence);
    return `---\nheimdall-source: "${p.sourcePath}"\nheimdall-converted: ${p.convertedAt}\nheimdall-pages: ${p.pages}\nheimdall-engines: [${list}]\nheimdall-confidence: ${conf}\n---`;
}

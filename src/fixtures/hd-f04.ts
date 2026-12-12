// hd-f04.ts — M1 assembly seam: output naming, conflict policy, provenance frontmatter shape,
// font-derived headings (Blueprint §6.5, design §5.5).
import {
    noteBasename,
    noteName,
    resolveDestination,
    deriveHeadings,
    assembleNoteBody,
    renderFrontmatter,
} from "../assemble/note";
import { buildConvertedNote, pageTextFromItems } from "../pipeline/convert";
import type { Provenance } from "../core/types";
import type { TextItem } from "../engines/pdfjs";

const fails: string[] = [];
const check = (name: string, cond: boolean) => {
    if (!cond) fails.push(name);
};

// output naming: source basename → note name
check("basename.sibling", noteBasename("scans/invoice.pdf") === "invoice");
check("basename.bare", noteBasename("notes/report.pdf") === "report");
check("basename.no-ext", noteBasename("scans/plain") === "plain");
check("name.pdf", noteName("scans/invoice.pdf") === "invoice.md");
check("name.image", noteName("photos/photo.png") === "photo.md");

// destinations: default folder, sibling placement, overwrite, append-numeral policy
const exists = (path: string): boolean => path === "Conversions/invoice.md" || path === "Conversions/invoice 1.md";
const opts = { outputFolder: "Conversions", placeAsSibling: false };
check("dest.default", resolveDestination("scans/invoice.pdf", opts, exists, "append") === "Conversions/invoice 2.md");
check("dest.overwrite", resolveDestination("scans/invoice.pdf", opts, exists, "overwrite") === "Conversions/invoice.md");
check("dest.sibling", resolveDestination("scans/invoice.pdf", { outputFolder: "Conversions", placeAsSibling: true }, () => false, "append") === "scans/invoice.md");
check("dest.no-conflict", resolveDestination("scans/report.pdf", opts, () => false, "append") === "Conversions/report.md");

// provenance frontmatter (receipts only)
const prov: Provenance = {
    sourcePath: "scans/invoice.pdf",
    convertedAt: "2026-12-12T00:00:00Z",
    pages: 2,
    enginesPerPage: ["pdfjs", "pdfjs"],
    confidence: null,
};
const fm = renderFrontmatter(prov, ["pdfjs", "pdfjs"]);
check("fm.source", fm.includes('heimdall-source: "scans/invoice.pdf"'));
check("fm.pages", fm.includes("heimdall-pages: 2"));
check("fm.engines", fm.includes('heimdall-engines: ["pdfjs", "pdfjs"]'));
check("fm.confidence-null", fm.includes("heimdall-confidence: null"));
const fmConf = renderFrontmatter({ ...prov, confidence: 0.83 }, ["pdfjs", "tesseract-fast→tesseract-best"]);
check("fm.confidence-number", fmConf.includes("heimdall-confidence: 0.83"));
check("fm.chain-arrow-joined", fmConf.includes('"tesseract-fast→tesseract-best"'));

// headings: large font size = heading, others = flat text
const items: TextItem[] = [
    { str: "Invoice", x: 0, y: 0, fontSize: 24 },
    { str: "bill to the corporation", x: 0, y: 1, fontSize: 11 },
    { str: "page one continues", x: 0, y: 2, fontSize: 10.5 },
];
const headings = deriveHeadings(items);
check("headings.font", headings[0].heading === true && headings[0].text === "Invoice");
check("headings.flat", headings[1].heading === false && headings[2].heading === false);
check("headings.dropped", deriveHeadings([{ str: "", x: 0, y: 0, fontSize: 12 }]).length === 0);
check("headings.single", deriveHeadings([{ str: "only", x: 0, y: 0, fontSize: 12 }])[0].heading === false); // median is itself: no headroom, flat

check("body.separators", assembleNoteBody(["p1", "p2"]) === "p1\n---\np2");

// conversion seam (re-anchored hd-f04): pdfjs items → note text \+ destination
const spec = {
    sourcePath: "scans/invoice.pdf",
    pageItems: [
        [{ str: "Invoice", x: 0, y: 0, fontSize: 24 }, { str: "bill to the corporation", x: 0, y: 1, fontSize: 11 }],
        [{ str: "page two", x: 0, y: 0, fontSize: 11 }],
    ],
    outputFolder: "Conversions",
    placeAsSibling: false,
    conflictPolicy: "append" as const,
    exists: (p: string) => p === "Conversions/invoice.md" || p === "Conversions/invoice 1.md",
    convertedAt: "2026-12-12T00:00:00Z",
    confidence: null,
};
const conv = buildConvertedNote(spec);
check("conv.outPath", conv.outPath === "Conversions/invoice 2.md");
check("conv.frontmatter", conv.noteText.includes("heimdall-source: \"scans/invoice.pdf\""));
check("conv.body", conv.noteText.includes("## Invoice") && conv.noteText.includes("bill to the corporation"));
check("conv.page-split", conv.noteText.includes("---") && conv.pages === 2);
check("conv.provenance", conv.provenance.pages === 2 && conv.provenance.confidence === null && conv.provenance.enginesPerPage.every(e => e === "pdfjs"));
check("conv.headings-flat", pageTextFromItems([
    { str: "head", x: 0, y: 0, fontSize: 20 },
    { str: "body line", x: 0, y: 1, fontSize: 10 },
]) === "## head\nbody line");

if (fails.length > 0) {
    console.log(`RED hd-f04: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN hd-f04");
}

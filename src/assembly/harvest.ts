// assembly/harvest.ts — M4 mixed-PDF assembly (Blueprint §6.5).
// Pure seam: position-sort (pdfjs text items with coordinates vs image placements),
// hash-named attachment files (sha1 of bytes), embed interleaving in reading order.
export interface TextItem { x: number; y: number; str: string; heading: boolean; fontSize?: number; }
export interface ImagePlacement { x: number; y: number; width: number; height: number; pngBytes: Uint8Array; }

// Embed placeholder for an XObject image, relative to the note: `assets/<sha1>.png`.
export function embedPath(pngBytes: Uint8Array): string {
    return `assets/${sha1Hex(pngBytes)}.png`;
}

// Pure sha1 (RFC 3174) — no node:crypto dependency. Input < 2^32 bytes.
export function sha1Hex(bytes: Uint8Array): string {
    const bitLen = bytes.length * 8;
    // padded: 64-bit big-endian length tail, zeros to 448 (mod 512)
    const total = Math.ceil((bytes.length + 1 + 8) / 64) * 64;
    const padded = new Uint8Array(total);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(total - 8, Math.floor(bitLen / 0x100000000) >>> 0, false);
    view.setUint32(total - 4, bitLen >>> 0, false);

    let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
    for (let off = 0; off < total; off += 64) {
        const w = new Uint32Array(80);
        for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
        for (let i = 16; i < 80; i++) {
            const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
            w[i] = ((x << 1) | (x >>> 31)) >>> 0;
        }
        let a = h0, b = h1, c = h2, d = h3, e = h4;
        for (let i = 0; i < 80; i++) {
            let f: number, k: number;
            if (i < 20) { f = (b & c) | ((~b & 0xFFFFFFFF) & d); k = 0x5A827999; }
            else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
            else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
            else { f = b ^ c ^ d; k = 0xCA62C1D6; }
            const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
            e = d; d = c; c = (b << 30 | b >>> 2) >>> 0; b = a >>> 0; a = temp >>> 0;
        }
        h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
    }
    const hex = (n: number) => n.toString(16).padStart(8, "0");
    return hex(h0) + hex(h1) + hex(h2) + hex(h3) + hex(h4);
}

// Position-sort text items and image placements by their vertical anchor, ascending.
export function sortPlacements(items: TextItem[], placements: ImagePlacement[]): Array<{ at: number; kind: "text" | "image"; text?: string; placement?: ImagePlacement }> {
    const entries: Array<{ at: number; kind: "text" | "image"; text?: string; placement?: ImagePlacement }> = [];
    for (const t of items) entries.push({ at: t.y, kind: "text", text: t.str });
    for (const p of placements) entries.push({ at: p.y, kind: "image", placement: p });
    entries.sort((a, b) => a.at - b.at);
    return entries;
}

// Interleave text with `![[assets/<sha1>.png]]` embeds in reading order.
export function interleave(items: TextItem[], placements: ImagePlacement[]): string {
    const sorted = sortPlacements(items, placements);
    const lines: string[] = [];
    for (const entry of sorted) {
        if (entry.kind === "text") {
            if (entry.text!.trim() !== "") lines.push(entry.text!);
        } else {
            lines.push(`![[${embedPath(entry.placement!.pngBytes)}]]`);
        }
    }
    return lines.join("\n");
}

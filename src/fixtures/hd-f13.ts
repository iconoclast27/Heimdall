// hd-f13.ts — M4 image harvest: position-sort + embed interleaving (Blueprint §6.5).
import { sortPlacements, interleave, embedPath, sha1Hex } from "../assembly/harvest";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// sha1 — known-answer check against the empty string and a known 1-byte vector.
check("sha1.empty", sha1Hex(new Uint8Array([])) === "da39a3ee5e6b4b0d3255bfef95601890afd80709");
check("sha1.known", sha1Hex(new Uint8Array([1, 2, 3])) === "7037807198c22a7d2b0807371d763779a84fdfcf");
check("sha1.distinct", sha1Hex(new Uint8Array([1, 2, 3])) !== sha1Hex(new Uint8Array([1, 2, 4])));

// embedPath uses the sha1 hex (assets/<hex>.png)
check("embed.path", embedPath(new Uint8Array([1, 2, 3])) === `assets/${sha1Hex(new Uint8Array([1, 2, 3]))}.png`);

// position-sort: text and images sorted by vertical anchor ascending
const items = [
    { x: 0, y: 100, str: "line one", heading: false },
    { x: 0, y: 50, str: "line zero", heading: false },
];
const placements = [{ x: 0, y: 80, width: 100, height: 80, pngBytes: new Uint8Array([1]) }];
const sorted = sortPlacements(items, placements);
check("sort.order", sorted.map(e => e.kind).join(",") === "text,image,text");
check("sort.placement", sorted[1].kind === "image");

// interleave: embeds inline in reading order
const text = interleave(items, placements);
check("interleave.embed", text.includes("![[assets/"));
check("interleave.text", text.includes("line zero") && text.includes("line one"));

if (fails.length > 0) { console.log(`RED hd-f13: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f13"); }

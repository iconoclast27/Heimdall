// hd-f07.ts — M2 classifier seam: inkDensity, columnEstimate, wordEstimate, classify (Blueprint §7.1).
import { inkDensity, columnEstimate, wordEstimate, classify } from "../dispatch/classify";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// Dense page: three separated text bands (gaps between them)
const dense = new Uint8Array(200 * 100).fill(255);
for (const [a, b] of [[0, 60], [90, 150], [170, 200]] as [number, number][]) {
    for (let y = 0; y < 100; y++) for (let x = a; x < b; x++) dense[y * 200 + x] = 0;
}
check("ink.dense", inkDensity(dense) >= 0.22);
check("columns.dense", columnEstimate(dense, 200, 100) >= 3);
check("word.dense", wordEstimate(dense) > 0);
check("classify.dense", classify(dense, 200, 100) === "dense");

// sparse = mostly white
const sparse = new Uint8Array(200 * 100).fill(255);
for (let i = 0; i < 300; i++) sparse[i * 3 % sparse.length] = 0; // few dark pixels
check("ink.sparse", inkDensity(sparse) <= 0.12);
check("classify.sparse", classify(sparse, 200, 100) === "sparse");

// medium ink (ambiguous): one band, 40/200 = 0.2
const amb = new Uint8Array(200 * 100).fill(255);
for (let y = 0; y < 100; y++) for (let x = 0; x < 40; x++) amb[y * 200 + x] = 0;
check("ambiguous.ink", inkDensity(amb) > 0.12 && inkDensity(amb) < 0.22);
check("classify.ambiguous", classify(amb, 200, 100) === "ambiguous");

// text-layer verified → born-digital
check("classify.born", classify(dense, 300, 100, true, false) === "born-digital");
// handwritten hint → handwritten (never detected)
check("classify.hint", classify(sparse, 200, 100, false, true) === "handwritten");

if (fails.length > 0) { console.log(`RED hd-f07: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f07"); }

// scripts/vendor.mjs — vendor step (mandatory dependencies of the install).
// Copies the vendored tesseract assets into vendor/ — worker + wasm core + vendored traineddata.
// Writes to repo-side vendor/ staging; the deploy step (Dan's act) copies vendor/ into the plugin dir.
import { mkdirSync, copyFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const vend = join(root, "vendor");
const cores = join(vend, "core");
const langs = join(vend, "langs");

mkdirSync(cores, { recursive: true });
mkdirSync(langs, { recursive: true });

// worker
copyFileSync(
    join(root, "node_modules", "tesseract.js", "dist", "worker.min.js"),
    join(vend, "worker.min.js"),
);

// core — pick the 4 wasm.js files + the .wasm files the browser-worker loader selects
const coreDir = join(root, "node_modules", "tesseract.js-core");
const coreFiles = readdirSync(coreDir).filter(
    (f) => f.endsWith(".wasm.js") || f.endsWith(".wasm"),
);
for (const f of coreFiles) {
    copyFileSync(join(coreDir, f), join(cores, f));
}

// vendored traineddata — eng-fast + eng-best only (adr-01 item 4)
const langSrc = join(root, "langs");
for (const f of ["eng-fast.traineddata", "eng-best.traineddata"]) {
    copyFileSync(join(langSrc, f), join(langs, f));
}

console.log(`vendor: worker.min.js + ${coreFiles.length} core files + ${2} traineddata → vendor/`);

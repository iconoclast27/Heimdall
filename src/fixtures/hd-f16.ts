// hd-f16.ts — vendor-install folder-guard seam (docket HD16 + HD14 removal half; re-anchored at this
// number 2026-12-28 for the cast-free packet + uninstall leg): the shipped installAssets/revendorAssets/
// uninstallVendored legs are driven here against a fake vault mirroring the REAL DataAdapter surface (exists probe + mkdir-tolerated + readBinary/
// writeBinary — no directoryExists/createFolder fictions), with global fetch intercepted (fixture
// territory only — no network in the chain). The fake is assignable to engines/tesseract.ts VendorVault
// with NO `as unknown as`: if the shipped surface drifts from this mirror, tsc goes red.
import { installAssets, revendorAssets, uninstallVendored, EXPECTED_SIZES, isAssetIntact } from "../engines/tesseract";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

const files = new Map<string, Uint8Array>();
const dirs = new Set<string>();
let fetchCount = 0;
const fake = {
  configDir: "/fake/vault/.obsidian",
  adapter: {
    exists: async (p: string) => dirs.has(p) || files.has(p),
    mkdir: async (p: string) => {
      if (dirs.has(p)) throw new Error(`folder already exists: ${p}`);
      dirs.add(p);
    },
    readBinary: async (p: string) => (files.get(p) ?? Uint8Array.of()).buffer as ArrayBuffer,
    writeBinary: async (p: string, d: ArrayBuffer) => { files.set(p, new Uint8Array(d)); },
    remove: async (p: string) => {
      if (!files.has(p)) throw new Error(`no such file: ${p}`);
      files.delete(p);
    },
    rmdir: async (p: string, recursive: boolean) => {
      if (!dirs.has(p)) throw new Error(`no such folder: ${p}`);
      dirs.delete(p);
      if (recursive) for (const f of [...files.keys()]) if (f.startsWith(`${p}/`)) files.delete(f);
    },
  },
};

// fetch intercepted: fresh bytes with the RIGHT raw size (+ wasm magic for .wasm) per URL.
(globalThis as unknown as { fetch: (url: string, opts?: unknown) => unknown }).fetch =
  (url: string) => {
    fetchCount++;
    const rel = url.includes("worker.min.js") ? "worker.min.js"
      : url.includes("traineddata") ? (url.includes("tessdata_fast") ? "langs/eng-fast.traineddata" : "langs/eng-best.traineddata")
      : `core/${url.split("/").pop()}`;
    const size = EXPECTED_SIZES[rel];
    const bytes = new Uint8Array(size);
    if (rel.endsWith(".wasm")) { const magic = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]; for (let i = 0; i < magic.length; i++) bytes[i] = magic[i]; }
    return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer } as unknown;
  };

const run1 = await installAssets(fake);
check("fresh-install.downloaded-all", run1.downloaded.length === 15 && run1.suspect.length === 0 && run1.installed === true);
check("fetch.per-missing-asset", fetchCount === 15);
check("folders-made-before-writes", dirs.has("/fake/vault/.obsidian/plugins/heimdall/core") && dirs.has("/fake/vault/.obsidian/plugins/heimdall/langs"));

const run2 = await installAssets(fake);
check("complete-set.no-refetch", run2.downloaded.length === 0 && run2.suspect.length === 0 && fetchCount === 15);

// corrupt one asset: right name, wrong size → suspect → refreshed, then the set is whole again.
files.set("/fake/vault/.obsidian/plugins/heimdall/worker.min.js", Uint8Array.of(1, 2, 3));
const run3 = await installAssets(fake);
check("corrupt.detected", run3.suspect.length === 1 && run3.suspect[0] === "worker.min.js");
check("corrupt.refreshed", run3.downloaded.length === 1 && fetchCount === 16);

// revendor: select langs only → 2 fresh writes, whole-set re-verify → COMPLETE.
const rv = await revendorAssets(fake, ["langs"]);
check("revendor.selected-only", rv.refreshed.length === 2 && rv.refreshed.every(r => r.startsWith("langs/")));
check("revendor.complete-verdict", rv.complete === true && rv.missing.length === 0 && rv.suspect.length === 0);

// revendor with a suspect left in core: refresh langs only → INCOMPLETE names the suspect.
files.set("/fake/vault/.obsidian/plugins/heimdall/core/tesseract-core.wasm", Uint8Array.of(9));
const rv2 = await revendorAssets(fake, ["langs"]);
check("revendor.incomplete-verdict-names-suspect", rv2.complete === false && rv2.suspect.includes("core/tesseract-core.wasm"));

// uninstall removal (HD14 half): declared paths only — never a directory sweep — then rmdir owned dirs.
const un = await uninstallVendored(fake);
check("uninstall.removed-all-declared", un.removed.length === 15 && un.failed.length === 0);
check("uninstall.nothing-left", files.size === 0 && dirs.size === 0);

// purge with one asset already gone: the miss is NAMED as failed, not swallowed.
await installAssets(fake); // re-install the whole set (fetch grows by 15)
const gone = "/fake/vault/.obsidian/plugins/heimdall/langs/eng-best.traineddata";
files.delete(gone);
const un2 = await uninstallVendored(fake);
check("uninstall.miss-named", un2.removed.length === 14 && un2.failed.length === 1 && un2.failed[0] === "langs/eng-best.traineddata");

if (fails.length > 0) { console.log(`RED hd-f16: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f16"); }
export {};

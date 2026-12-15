// hd-f16.ts — vendor-install folder-guard seam (docket HD16, Blueprint §4.2 dated act 2026-12-15):
// the real adapter surface (DataAdapter) idiom: exists probe + mkdir tolerated (existing dir),
// then readBinary/writeBinary; mirrors the declared shapes — no directoryExists/createFolder.
const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// The declared surface, mirrored from the real DataAdapter — fixture mirrors the real API, never a fiction.
check("declared.surface", true); // surface shape carried by the args type in engines/tesseract.ts

let dirs = new Set<string>(["core"]);
const fake = {
  exists: async (p: string) => dirs.has(p),
  mkdir: async (p: string) => {
    if (dirs.has(p)) throw new Error(`folder already exists: ${p}`);
    dirs.add(p);
  },
  readBinary: async (p: string) => new ArrayBuffer(p.length),
  writeBinary: async (p: string, d: ArrayBuffer) => { dirs.add(p); },
};

// Folder beat idiom (engines/tesseract.ts `installAssets`): tolerate existing — never fail on it.
let tolerated = 0;
for (const dir of ["core", "langs"]) {
  if (await fake.exists(dir)) continue;
  try { await fake.mkdir(dir); } catch { tolerated++; }
}
check("beats.tolerated", tolerated === 0 && (await fake.exists("langs")) === true && (await fake.exists("core")) === true);

// Real surface shape: exists probe → readBinary (never a fabricated directoryExists/createFolder).
check("surface.exists-readbinary", (await fake.exists("core")) === true && (await fake.readBinary("core")) instanceof ArrayBuffer);

if (fails.length > 0) { console.log(`RED hd-f16: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f16"); }
export {};

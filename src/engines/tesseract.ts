// engines/tesseract.ts — M2 tesseract seam (Blueprint §4.2). Pure: config, pack validation,
// plugin-dir asset paths. The browser bootstrap (worker/core/langs) is a runtime-dependent
// leg — vendored under plugin dir, fired only at the whole-shape smoke.

import { trace } from "../core/trace";

export type TessName = "eng-fast" | "eng-best";
export type Psm = 3 | 6; // AUTO | UNIFORM_BLOCK

export interface TessCallConfig {
    lang: TessName;
    psm: Psm;
    tessName: TessName;
}

export function buildTessCallConfig(lang: TessName, psm: Psm = 3): TessCallConfig {
    return { lang, psm, tessName: lang };
}

export interface PackMeta {
    id: TessName;
    traineddataVersion: number;
    coreVersion: number;
}

export function isPackCompatible(meta: PackMeta): boolean {
    return meta.traineddataVersion === meta.coreVersion;
}

export function langPath(langs: string[], langId: TessName): string | null {
    return langs.includes(langId) ? `langs/${langId}.traineddata` : null;
}

export function roleForClass(className: "dense" | "sparse"): TessName {
    return className === "dense" ? "eng-best" : "eng-fast";
}

// Plugin-dir asset locations (Option B, Dan's ruled 2026-12-12): assets ride under
// .obsidian/plugins/heimdall/ — read at runtime, never fetched.
export function pluginDir(configDir: string): string {
    return `${configDir}/plugins/heimdall`;
}

export function tessCorePath(configDir: string): string {
    return `${pluginDir(configDir)}/core`;
}

export function tessLangPath(configDir: string, langId: TessName): string {
    return `${pluginDir(configDir)}/langs/${langId}.traineddata`;
}

export function tessWorkerPath(configDir: string): string {
    return `${pluginDir(configDir)}/worker.min.js`;
}

// ── vendor/bootstrap (runtime-dependent, unverified in repo) ──────────────────
// Options B: vendored assets ride the plugin dir. Runtime reads them via the adapter;
// the browser worker bootstrap is NOT run in the repo — it fires only at whole-shape smoke.

export interface TessAssets {
    workerUrl: string;
    coreUrl: string;   // directory URL — 4 core wasm.js/wasm pairs
    langUrl: string;   // traineddata in the vendored langs/
}

export function assetsFor(app: { vault: { adapter: { read: (path: string) => Promise<ArrayBuffer> }; configDir: string } }, langId: TessName): TessAssets {
    const configDir = app.vault.configDir;
    return {
        workerUrl: `${pluginDir(configDir)}/worker.min.js`,
        coreUrl: `${pluginDir(configDir)}/core`,
        langUrl: `${pluginDir(configDir)}/langs/${langId}.traineddata`,
    };
}

export function assetPath(app: { vault: { adapter: { read: (path: string) => Promise<ArrayBuffer> }; configDir: string } }, path: string): string {
    return path;
}

// Install-time vendor (Dan's ruled 2026-12-12): if vendored assets are missing, download +
// write them into the plugin dir. The plugin operates normally locally after install.
// The real adapter surface (DataAdapter in the shipped d.ts): exists / readBinary /
// writeBinary / mkdir — no directoryExists/createFolder, which the adapter does not carry.
export interface InstallAssetsArgs {
    app: { vault: { configDir: string; adapter: { exists: (p: string) => Promise<boolean>; readBinary: (p: string) => Promise<ArrayBuffer>; writeBinary: (p: string, d: ArrayBuffer) => Promise<void>; mkdir: (p: string) => Promise<void> } } };
}

// ── vendor integrity (HD14, 2026-12-15) ─────────────────────────────────────────────
// Intactness is content, not presence alone: an existing-but-corrupt asset must read
// suspect, get a user warning at detect, and be refreshed. The pins are receipts, not
// recalls — sizes measured 2026-12-15 by HEAD against the pinned CDN URLs (tesseract.js@7.0.0,
// tesseract.js-core@7.0.0, tessdata_fast/tessdata_best master); the wasm magic is the format
// header (00 61 73 6d 01 00 00 00), verified locally with WebAssembly.validate the same day.

export const EXPECTED_SIZES: Record<string, number> = {
    "worker.min.js": 27550,
    "core/tesseract-core.wasm.js": 1350497,
    "core/tesseract-core.wasm": 1009410,
    "core/tesseract-core-simd.wasm.js": 1351222,
    "core/tesseract-core-simd.wasm": 1010276,
    "core/tesseract-core-lstm.wasm.js": 1121324,
    "core/tesseract-core-lstm.wasm": 823197,
    "core/tesseract-core-simd-lstm.wasm.js": 1121440,
    "core/tesseract-core-simd-lstm.wasm": 823493,
    "langs/eng-fast.traineddata": 4113088,
    "langs/eng-best.traineddata": 15400601,
};

export function hasWasmMagic(bytes: Uint8Array): boolean {
    const magic = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
    for (let i = 0; i < magic.length; i++) if (bytes[i] !== magic[i]) return false;
    return true;
}

// Unknown rel paths are suspect: an asset outside the declared set is not part of a valid install.
export function isAssetIntact(rel: string, bytes: Uint8Array): boolean {
    const expected = EXPECTED_SIZES[rel];
    if (expected === undefined) return false;
    if (bytes.length !== expected) return false;
    if (rel.endsWith(".wasm")) return hasWasmMagic(bytes);
    return true;
}

async function fetchBinary(url: string): Promise<ArrayBuffer> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`fetch ${url}: HTTP ${res.status}`);
    return await res.arrayBuffer();
}

// 4 worker core pairs (wasm.js + wasm) — browser loader picks by SIMD/relaxed-SIMD/LSTM.
const CORE_PAIRS: Array<{ wasmJs: string; wasm: string }> = [
    { wasmJs: "tesseract-core.wasm.js", wasm: "tesseract-core.wasm" },
    { wasmJs: "tesseract-core-simd.wasm.js", wasm: "tesseract-core-simd.wasm" },
    { wasmJs: "tesseract-core-lstm.wasm.js", wasm: "tesseract-core-lstm.wasm" },
    { wasmJs: "tesseract-core-simd-lstm.wasm.js", wasm: "tesseract-core-simd-lstm.wasm" },
];

// Completion guard (diagnosed 2026-12-13): installed means the WHOLE vendored set, not worker-only —
// a partial vendor (worker present, core/langs absent) is incomplete and gets completed, never skipped.
// Folder territory is made before the writes: adapter.writeBinary refuses to write into a missing folder.
export async function installAssets(app: InstallAssetsArgs["app"]): Promise<{ installed: boolean; downloaded: string[]; suspect: string[] }> {
    const base = pluginDir(app.vault.configDir);
    const coreDir = `${base}/core`;
    const langsDir = `${base}/langs`;

    const expected: Array<[string, string]> = [[`${base}/worker.min.js`, "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js"]];
    for (const pair of CORE_PAIRS) {
        expected.push([`${coreDir}/${pair.wasmJs}`, `https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/${pair.wasmJs}`]);
        expected.push([`${coreDir}/${pair.wasm}`, `https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/${pair.wasm}`]);
    }
    expected.push([`${langsDir}/eng-fast.traineddata`, "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/master/eng.traineddata"]);
    expected.push([`${langsDir}/eng-best.traineddata`, "https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/master/eng.traineddata"]);

    const missing: Array<[string, string]> = [];
    const suspect: string[] = [];
    for (const [path, url] of expected) {
        if (await app.vault.adapter.exists(path)) {
            const rel = path.slice(base.length + 1);
            let intact = false;
            try {
                intact = isAssetIntact(rel, new Uint8Array(await app.vault.adapter.readBinary(path)));
            } catch { intact = false; }
            if (!intact) {
                suspect.push(rel);
                missing.push([path, url]);
            }
            continue;
        }
        missing.push([path, url]);
    }
    if (missing.length === 0) {
        trace("vendor", `vendored set complete (${expected.length} assets present, all intact)`);
        return { installed: true, downloaded: [], suspect };
    }
    if (suspect.length > 0) trace("vendor-suspect", `corrupt/stale present assets: ${suspect.join(", ")} — refreshing`);
    trace("vendor", `vendored set needs ${missing.length}/${expected.length} assets (${suspect.length} refresh) — installing`);

    for (const dir of [coreDir, langsDir]) {
        try { await app.vault.adapter.mkdir(dir); } catch { /* existing dir — tolerate */ }
    }

    const downloaded: string[] = [];
    for (const [path, url] of missing) {
        await app.vault.adapter.writeBinary(path, await fetchBinary(url));
        downloaded.push(path.slice(base.length + 1));
    }
    trace("vendor", `install complete: ${downloaded.length} assets written`);
    return { installed: true, downloaded, suspect };
}

// ── runtime worker bootstrap (unverified in repo; whole-shape smoke territory) ──────────
// Option B: vendored worker + core + traineddata under the plugin dir. The browser worker
// is spawned via a blob URL; tesseract.js loads the core/langs through it. Unverified in the
// repo — fires only at the whole-shape smoke.

export interface TessWorkerAssets {
    workerText: string;
    coreJsText: string;   // chosen core loader (.wasm.js) text
    langs: string[];      // vendored lang ids
}

// Resolve the 4 vendored core pairs. The browser loader picks by SIMD/relaxed-SIMD/LSTM.
export function chooseCore(simdSupport: boolean, relaxedSimdSupport: boolean, lstmOnly: boolean): string {
    if (relaxedSimdSupport) return lstmOnly ? "tesseract-core-relaxedsimd-lstm.wasm.js" : "tesseract-core-relaxedsimd.wasm.js";
    if (simdSupport) return lstmOnly ? "tesseract-core-simd-lstm.wasm.js" : "tesseract-core-simd.wasm.js";
    return lstmOnly ? "tesseract-core-lstm.wasm.js" : "tesseract-core.wasm.js";
}

export async function loadWorkerAssets(
    app: { vault: { configDir: string; adapter: { readBinary: (p: string) => Promise<ArrayBuffer> } } },
    langId: TessName,
    simdSupport: boolean,
    relaxedSimdSupport: boolean,
    lstmOnly: boolean,
): Promise<TessWorkerAssets> {
    const workerPath = `${pluginDir(app.vault.configDir)}/worker.min.js`;
    const corePath = `${pluginDir(app.vault.configDir)}/core/${chooseCore(simdSupport, relaxedSimdSupport, lstmOnly)}`;
    const workerText = await app.vault.adapter.readBinary(workerPath).then((buf) => new TextDecoder().decode(buf));
    const coreJsText = await app.vault.adapter.readBinary(corePath).then((buf) => new TextDecoder().decode(buf));
    return { workerText, coreJsText, langs: [langId] };
}

// Build the createWorker options (pure seam — no worker spawn; the spawn itself is the runtime leg).
export function workerOptions(workerText: string, corePath: string, langs: string[], langPath: string, psm: Psm): Record<string, unknown> {
    return {
        workerBlobURL: true,
        workerPath: workerText,     // blob URL of a wrapper that importScripts(workerPath)
        corePath,                   // dir or file URL picked by the loader
        langPath,
        psm,
        lang: langs,
    };
}

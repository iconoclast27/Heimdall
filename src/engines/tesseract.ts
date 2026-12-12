// engines/tesseract.ts — M2 tesseract seam (Blueprint §4.2). Pure: config, pack validation,
// plugin-dir asset paths. The browser bootstrap (worker/core/langs) is a runtime-dependent
// leg — vendored under plugin dir, fired only at the whole-shape smoke.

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
export interface InstallAssetsArgs {
    app: { vault: { configDir: string; adapter: { exists: (p: string) => Promise<boolean>; writeBinary: (p: string, d: ArrayBuffer) => Promise<void> } } };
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

export async function installAssets(app: InstallAssetsArgs["app"]): Promise<{ installed: boolean; downloaded: string[] }> {
    const configDir = app.vault.configDir;
    const workerPath = `${pluginDir(configDir)}/worker.min.js`;
    const langsDir = `${pluginDir(configDir)}/langs`;
    const coreDir = `${pluginDir(configDir)}/core`;

    const installed = await app.vault.adapter.exists(workerPath);
    if (installed) return { installed: true, downloaded: [] };

    const downloaded: string[] = [];

    // worker (embedded in the bundle via esbuild; also written to the plugin dir for local use)
    const workerUrl = "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js";
    await app.vault.adapter.writeBinary(workerPath, await fetchBinary(workerUrl));
    downloaded.push("worker.min.js");

    // wasm core — download the .wasm.js loader + .wasm binary per pair
    for (const pair of CORE_PAIRS) {
        const wasmJs = `https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/${pair.wasmJs}`;
        const wasm = `https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/${pair.wasm}`;
        await app.vault.adapter.writeBinary(`${coreDir}/${pair.wasmJs}`, await fetchBinary(wasmJs));
        await app.vault.adapter.writeBinary(`${coreDir}/${pair.wasm}`, await fetchBinary(wasm));
        downloaded.push(pair.wasmJs, pair.wasm);
    }

    // vendored traineddata — eng-fast + eng-best only (adr-01 item 4)
    for (const [pair, url] of [
        ["eng-fast", "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/master/eng.traineddata"],
        ["eng-best", "https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/master/eng.traineddata"],
    ] as Array<[string, string]>) {
        const path = `${langsDir}/${pair}.traineddata`;
        await app.vault.adapter.writeBinary(path, await fetchBinary(url));
        downloaded.push(`${pair}.traineddata`);
    }

    return { installed: true, downloaded };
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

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

// The real adapter surface (DataAdapter in the shipped d.ts): exists / readBinary /
// writeBinary / mkdir — no directoryExists/createFolder, which the adapter does not carry.
// HD16 (2026-12-28 packet): the vault-shaped parameter IS the shipped surface — Vault
// declares configDir and adapter: DataAdapter, so `installAssets(this.app.vault)` needs
// no laundered `as unknown as` cast at the call site; fixtures mirror this same shape.
export interface VendorVault {
    configDir: string;
    adapter: {
        exists: (p: string) => Promise<boolean>;
        readBinary: (p: string) => Promise<ArrayBuffer>;
        writeBinary: (p: string, d: ArrayBuffer) => Promise<void>;
        mkdir: (p: string) => Promise<void>;
        remove: (p: string) => Promise<void>;
        rmdir: (p: string, recursive: boolean) => Promise<void>;
    };
}

// Declared set as ONE source of truth (path under the plugin dir ↔ pinned URL): install-time
// vendor, the re-vendor leg, and the completion guard all read this same table.
export function declaredAssets(base: string): Array<[path: string, url: string]> {
    const coreDir = `${base}/core`;
    const langsDir = `${base}/langs`;
    const out: Array<[string, string]> = [[`${base}/worker.min.js`, "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js"]];
    for (const pair of CORE_PAIRS) {
        out.push([`${coreDir}/${pair.wasmJs}`, `https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/${pair.wasmJs}`]);
        out.push([`${coreDir}/${pair.wasm}`, `https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/${pair.wasm}`]);
    }
    out.push([`${langsDir}/eng-fast.traineddata`, "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/master/eng.traineddata"]);
    out.push([`${langsDir}/eng-best.traineddata`, "https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/master/eng.traineddata"]);
    return out;
}

// ── vendor integrity (HD14, re-anchored 2026-12-27) ────────────────────────────────
// Intactness is content, not presence alone: an existing-but-corrupt asset must read
// suspect, get a user warning at detect, and be refreshed. The pins are receipts, not
// recalls — and the receipt FORM was the trap: the 2026-12-15 HEAD content-lengths against
// the jsdelivr URLs are BROTLI-COMPRESSED sizes (jsdelivr serves npm artifacts compressed;
// HEAD reports the transfer size), so every installed asset read suspect forever — the
// toast storm the smoke showed on every Obsidian start. Re-anchored 2026-12-27 by FULL
// GET (fetch decompresses): raw byte lengths against the same pinned URLs, cross-checked
// byte-for-byte against the npm tarball contents in node_modules (identical sizes). The
// langs pins (GitHub raw, never compressed) were already raw receipts — unchanged.
// The declared set grew from 4 to 6 core pairs: the shipped worker.min.js feature-probe
// (measured in the vendored bytes) picks relaxedsimd variants on Chromium ≥91 — Electron
// included — so the completion guard must carry what the loader might pick.

export const EXPECTED_SIZES: Record<string, number> = {
    "worker.min.js": 111307,
    "core/tesseract-core.wasm.js": 4687944,
    "core/tesseract-core.wasm": 3449168,
    "core/tesseract-core-simd.wasm.js": 4690932,
    "core/tesseract-core-simd.wasm": 3451410,
    "core/tesseract-core-relaxedsimd.wasm.js": 4697227,
    "core/tesseract-core-relaxedsimd.wasm": 3456075,
    "core/tesseract-core-lstm.wasm.js": 3896484,
    "core/tesseract-core-lstm.wasm": 2855361,
    "core/tesseract-core-simd-lstm.wasm.js": 3899472,
    "core/tesseract-core-simd-lstm.wasm": 2857601,
    "core/tesseract-core-relaxedsimd-lstm.wasm.js": 3905767,
    "core/tesseract-core-relaxedsimd-lstm.wasm": 2862266,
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

// 6 worker core pairs (wasm.js + wasm) — the shipped worker.min.js feature-probe picks
// by SIMD/relaxed-SIMD/LSTM (measured 2026-12-27 in the vendored bytes: relaxedsimd variants
// are in its pick list); the declared set carries all six so the completion guard covers
// every file the loader can ask for.
const CORE_PAIRS: Array<{ wasmJs: string; wasm: string }> = [
    { wasmJs: "tesseract-core.wasm.js", wasm: "tesseract-core.wasm" },
    { wasmJs: "tesseract-core-simd.wasm.js", wasm: "tesseract-core-simd.wasm" },
    { wasmJs: "tesseract-core-relaxedsimd.wasm.js", wasm: "tesseract-core-relaxedsimd.wasm" },
    { wasmJs: "tesseract-core-lstm.wasm.js", wasm: "tesseract-core-lstm.wasm" },
    { wasmJs: "tesseract-core-simd-lstm.wasm.js", wasm: "tesseract-core-simd-lstm.wasm" },
    { wasmJs: "tesseract-core-relaxedsimd-lstm.wasm.js", wasm: "tesseract-core-relaxedsimd-lstm.wasm" },
];

// Completion guard (diagnosed 2026-12-13): installed means the WHOLE vendored set, not worker-only —
// a partial vendor (worker present, core/langs absent) is incomplete and gets completed, never skipped.
// Folder territory is made before the writes: adapter.writeBinary refuses to write into a missing folder.
export async function installAssets(vault: VendorVault): Promise<{ installed: boolean; downloaded: string[]; suspect: string[]; intact: string[] }> {
    const base = pluginDir(vault.configDir);
    const expected = declaredAssets(base);

    const missing: Array<[string, string]> = [];
    const suspect: string[] = [];
    const intact: string[] = [];
    for (const [path, url] of expected) {
        if (await vault.adapter.exists(path)) {
            const rel = path.slice(base.length + 1);
            let ok = false;
            try {
                ok = isAssetIntact(rel, new Uint8Array(await vault.adapter.readBinary(path)));
            } catch { ok = false; }
            if (!ok) {
                suspect.push(rel);
                missing.push([path, url]);
            } else {
                intact.push(rel);
            }
            continue;
        }
        missing.push([path, url]);
    }
    if (missing.length === 0) {
        trace("vendor", `vendored set complete (${expected.length} assets present, all intact)`);
        return { installed: true, downloaded: [], suspect, intact };
    }
    if (suspect.length > 0) trace("vendor-suspect", `corrupt/stale present assets: ${suspect.join(", ")} — refreshing`);
    trace("vendor", `vendored set needs ${missing.length}/${expected.length} assets (${suspect.length} refresh) — installing`);

    for (const dir of [`${base}/core`, `${base}/langs`]) {
        try { await vault.adapter.mkdir(dir); } catch { /* existing dir — tolerate */ }
    }

    const downloaded: string[] = [];
    for (const [path, url] of missing) {
        await vault.adapter.writeBinary(path, await fetchBinary(url));
        downloaded.push(path.slice(base.length + 1));
    }
    trace("vendor", `install complete: ${downloaded.length} assets written`);
    return { installed: true, downloaded, suspect, intact };
}

// HD17 (2026-12-28 packet): select-then-refresh. The settings tab marks groups; this leg
// overwrites the selected groups' declared paths with fresh bytes from the SAME declared
// table the install guard reads, then re-verifies the WHOLE declared set (completion-guard
// law) and returns the loud verdict — COMPLETE only when nothing is missing or suspect.
export async function revendorAssets(vault: VendorVault, groups: Array<"worker" | "core" | "langs">): Promise<{ refreshed: string[]; missing: string[]; suspect: string[]; complete: boolean }> {
    const base = pluginDir(vault.configDir);
    const groupOf = (rel: string): "worker" | "core" | "langs" =>
        rel.startsWith("core/") ? "core" : rel.startsWith("langs/") ? "langs" : "worker";
    const expected = declaredAssets(base);
    for (const dir of [`${base}/core`, `${base}/langs`]) {
        try { await vault.adapter.mkdir(dir); } catch { /* existing dir — tolerate */ }
    }
    const refreshed: string[] = [];
    for (const [path, url] of expected) {
        const rel = path.slice(base.length + 1);
        if (!groups.includes(groupOf(rel))) continue;
        await vault.adapter.writeBinary(path, await fetchBinary(url));
        refreshed.push(rel);
    }
    const missing: string[] = [];
    const suspect: string[] = [];
    for (const [path] of expected) {
        const rel = path.slice(base.length + 1);
        if (await vault.adapter.exists(path)) {
            let ok = false;
            try {
                ok = isAssetIntact(rel, new Uint8Array(await vault.adapter.readBinary(path)));
            } catch { ok = false; }
            if (!ok) suspect.push(rel);
        } else {
            missing.push(rel);
        }
    }
    const complete = missing.length === 0 && suspect.length === 0;
    trace("revendor", `${refreshed.length} refreshed; complete=${complete} (missing ${missing.length}, suspect ${suspect.length})`);
    return { refreshed, missing, suspect, complete };
}

// HD14 (2026-12-28 packet): uninstall removal, other half. The shipped d.ts carries NO onUninstall
// lifecycle hook (measured: zero hits in obsidian.d.ts), so an auto-remove at unload would fire on
// plugin reload and vault close too — wrong. The honest carrier is the explicit palette command;
// this leg removes the declared set over the SAME table install/re-vendor read — declared paths
// only, never a directory sweep — then rmdirs the two owned folders recursively.
export async function uninstallVendored(vault: VendorVault): Promise<{ removed: string[]; failed: string[] }> {
    const base = pluginDir(vault.configDir);
    const removed: string[] = [];
    const failed: string[] = [];
    for (const [path] of declaredAssets(base)) {
        try {
            await vault.adapter.remove(path);
            removed.push(path.slice(base.length + 1));
        } catch { failed.push(path.slice(base.length + 1)); }
    }
    for (const dir of [`${base}/core`, `${base}/langs`]) {
        try { await vault.adapter.rmdir(dir, true); } catch { /* already gone — tolerate */ }
    }
    trace("uninstall", `${removed.length} removed (${failed.length} failed) — declared set only, no directory sweep`);
    return { removed, failed };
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

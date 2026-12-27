// hd-f15.ts — vendor integrity seam (docket HD14, re-anchored at this number 2026-12-27):
// intactness is content, not presence — RAW byte receipts measured by full-GET against the
// pinned CDN URLs (the 2026-12-15 HEAD content-lengths were BROTLI transfer sizes — the
// pin-form trap that made every installed asset read suspect; cross-checked byte-for-byte
// against the npm tarball contents in node_modules). Wasm magic unchanged (00 61 73 6d …).
// The declared set grew 4→6 core pairs: the shipped worker.min.js feature-probe picks
// relaxedsimd variants on Chromium ≥91 (Electron included).
import { EXPECTED_SIZES, hasWasmMagic, isAssetIntact } from "../engines/tesseract";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// raw receipts, not transfer sizes; not recalls
check("sizes.worker", EXPECTED_SIZES["worker.min.js"] === 111307);
check("sizes.core-wasmjs", EXPECTED_SIZES["core/tesseract-core.wasm.js"] === 4687944);
check("sizes.core-wasm", EXPECTED_SIZES["core/tesseract-core.wasm"] === 3449168);
check("sizes.simd-pair", EXPECTED_SIZES["core/tesseract-core-simd.wasm.js"] === 4690932 && EXPECTED_SIZES["core/tesseract-core-simd.wasm"] === 3451410);
check("sizes.relaxedsimd-pair", EXPECTED_SIZES["core/tesseract-core-relaxedsimd.wasm.js"] === 4697227 && EXPECTED_SIZES["core/tesseract-core-relaxedsimd.wasm"] === 3456075);
check("sizes.lstm-pair", EXPECTED_SIZES["core/tesseract-core-lstm.wasm.js"] === 3896484 && EXPECTED_SIZES["core/tesseract-core-lstm.wasm"] === 2855361);
check("sizes.simd-lstm-pair", EXPECTED_SIZES["core/tesseract-core-simd-lstm.wasm.js"] === 3899472 && EXPECTED_SIZES["core/tesseract-core-simd-lstm.wasm"] === 2857601);
check("sizes.relaxedsimd-lstm-pair", EXPECTED_SIZES["core/tesseract-core-relaxedsimd-lstm.wasm.js"] === 3905767 && EXPECTED_SIZES["core/tesseract-core-relaxedsimd-lstm.wasm"] === 2862266);
check("sizes.fast", EXPECTED_SIZES["langs/eng-fast.traineddata"] === 4113088);
check("sizes.best", EXPECTED_SIZES["langs/eng-best.traineddata"] === 15400601);

const magic = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
const wasmBytes = (len: number, ok: boolean) => {
    const a = new Uint8Array(len);
    if (ok) for (let i = 0; i < magic.length; i++) a[i] = magic[i];
    return a;
};
check("magic.ok", hasWasmMagic(wasmBytes(8, true)));
check("magic.short", !hasWasmMagic(Uint8Array.from([0, 0x61, 0x73])));
check("magic.garbage", !hasWasmMagic(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8])));

const jsAsset = (n: number) => new Uint8Array(n);
check("intact.worker", isAssetIntact("worker.min.js", jsAsset(111307)));
check("intact.fast", isAssetIntact("langs/eng-fast.traineddata", jsAsset(4113088)));
check("intact.core-wasm", isAssetIntact("core/tesseract-core.wasm", wasmBytes(3449168, true)));
check("stale.old-brotli-pin", !isAssetIntact("worker.min.js", jsAsset(27550)));      // the OLD transfer-size pin must read suspect against the raw set
check("stale.truncated", !isAssetIntact("worker.min.js", jsAsset(111306)));           // one byte short of the receipt
check("corrupt.right-size-no-magic", !isAssetIntact("core/tesseract-core.wasm", wasmBytes(3449168, false)));
check("intact.relaxedsimd-js", isAssetIntact("core/tesseract-core-relaxedsimd.wasm.js", jsAsset(4697227)));
check("intact.relaxedsimd-wasm", isAssetIntact("core/tesseract-core-relaxedsimd-lstm.wasm", wasmBytes(2862266, true)));
check("unknown.asset-is-suspect", !isAssetIntact("langs/deu.traineddata", jsAsset(10))); // outside the declared set

if (fails.length > 0) { console.log(`RED hd-f15: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f15"); }

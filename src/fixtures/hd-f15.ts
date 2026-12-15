// hd-f15.ts — vendor integrity seam (docket HD14, Blueprint §4.2/§10 dated act 2026-12-15):
// intactness is content, not presence — measured CDN size receipts (HEAD 2026-12-15) +
// wasm magic (00 61 73 6d 01 00 00 00, verified same day via WebAssembly.validate).
import { EXPECTED_SIZES, hasWasmMagic, isAssetIntact } from "../engines/tesseract";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// sizes are receipts from HEAD against the pinned URLs, not recalls
check("sizes.worker", EXPECTED_SIZES["worker.min.js"] === 27550);
check("sizes.core-wasmjs", EXPECTED_SIZES["core/tesseract-core.wasm.js"] === 1350497);
check("sizes.core-wasm", EXPECTED_SIZES["core/tesseract-core.wasm"] === 1009410);
check("sizes.simd-pair", EXPECTED_SIZES["core/tesseract-core-simd.wasm.js"] === 1351222 && EXPECTED_SIZES["core/tesseract-core-simd.wasm"] === 1010276);
check("sizes.lstm-pair", EXPECTED_SIZES["core/tesseract-core-lstm.wasm.js"] === 1121324 && EXPECTED_SIZES["core/tesseract-core-lstm.wasm"] === 823197);
check("sizes.simd-lstm-pair", EXPECTED_SIZES["core/tesseract-core-simd-lstm.wasm.js"] === 1121440 && EXPECTED_SIZES["core/tesseract-core-simd-lstm.wasm"] === 823493);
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
check("intact.worker", isAssetIntact("worker.min.js", jsAsset(27550)));
check("intact.fast", isAssetIntact("langs/eng-fast.traineddata", jsAsset(4113088)));
check("intact.core-wasm", isAssetIntact("core/tesseract-core.wasm", wasmBytes(1009410, true)));
check("stale.truncated", !isAssetIntact("worker.min.js", jsAsset(27549)));            // one byte short of the receipt
check("corrupt.right-size-no-magic", !isAssetIntact("core/tesseract-core.wasm", wasmBytes(1009410, false)));
check("unknown.asset-is-suspect", !isAssetIntact("langs/deu.traineddata", jsAsset(10))); // outside the declared set

if (fails.length > 0) { console.log(`RED hd-f15: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f15"); }

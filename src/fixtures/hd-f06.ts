// hd-f06.ts — M2 preprocess seam: grayscale + deskew + contrast, neural hands-off (Blueprint §6.3).
import { grayscale, contrastNormalize, deskewEstimate, profileForClass } from "../pipeline/preprocess";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// synthetic luma: pure black and pure white are identity-ish
check("gray.black", grayscale(Uint8Array.from([0, 0, 0]))[0] === 0);
check("gray.white", grayscale(Uint8Array.from([255, 255, 255]))[0] === 255);
check("gray.luma", grayscale(Uint8Array.from([255, 0, 0]))[0] === 54); // 0.2126*255

// contrast normalization: mean-preserving light stretch
const mid = Uint8Array.from([100, 100, 100, 100]);
const out = contrastNormalize(mid);
check("contrast.mean", out[0] === 128 && out.every(p => p === 128));
check("contrast.clamp", contrastNormalize(Uint8Array.from([0, 255]))[0] === 64 && contrastNormalize(Uint8Array.from([0, 255]))[1] === 192);

// deskew: flat page → 0; skewed synthetic page → returns an angle
const flat = new Uint8Array(200 * 100);
for (let y = 0; y < 100; y++) for (let x = 0; x < 200; x++) flat[y * 200 + x] = x === y ? 0 : 255; // diagonal
check("deskew.flat-ish", deskewEstimate(flat, 200, 100, [-2, 0, 2]) === 0);

// neural profile hands-off (EXIF fix only, otherwise untouched)
check("profile.neural", JSON.stringify(profileForClass("neural")) === JSON.stringify([]));
check("profile.tesseract", JSON.stringify(profileForClass("tesseract")) === JSON.stringify(["grayscale", "deskew", "contrast"]));

if (fails.length > 0) { console.log(`RED hd-f06: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f06"); }

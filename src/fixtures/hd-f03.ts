// hd-f03.ts — triage seam: image format sniff (HEIC named), text-layer trust vs graft gibberish (Blueprint §4.1, §6.1).
import { sniffImageFormat, isPlausibleWord, trustTextLayer } from "../pipeline/triage";

const fails: string[] = [];
const check = (name: string, cond: boolean) => {
    if (!cond) fails.push(name);
};

const u8 = (bytes: number[] | string): Uint8Array =>
    typeof bytes === "string" ? Uint8Array.from([...bytes].map(c => c.charCodeAt(0))) : Uint8Array.from(bytes);
const ftyp = (brand: string): Uint8Array =>
    u8([0, 0, 0, 32, ...[..."ftyp"].map(c => c.charCodeAt(0)), ...[...brand].map(c => c.charCodeAt(0))]);

check("sniff.png", sniffImageFormat(u8([0x89, 0x50, 0x4e, 0x4a, 0x0d, 0x0a, 0x1a, 0x0a])) === "png");
check("sniff.jpeg", sniffImageFormat(u8([0xff, 0xd8, 0xff, 0xe0])) === "jpeg");
check("sniff.webp", sniffImageFormat(u8("RIFFaaaaWEBP")) === "webp");
check("sniff.bmp", sniffImageFormat(u8("BM....")) === "bmp");
check("sniff.tiff-le", sniffImageFormat(u8([0x49, 0x49, 0x2a, 0x00])) === "tiff");
check("sniff.tiff-be", sniffImageFormat(u8([0x4d, 0x4d, 0x00, 0x2a])) === "tiff");
check("sniff.heic", sniffImageFormat(ftyp("heic")) === "heic");
check("sniff.mp4-not-heic", sniffImageFormat(ftyp("mp4 ")) === null);
check("sniff.junk", sniffImageFormat(u8([1, 2, 3])) === null);

check("plausible.hello", isPlausibleWord("hello") === true);
check("plausible.no-vowel", isPlausibleWord("xyzzyq") === false);
check("plausible.no-letters", isPlausibleWord("12345") === false);
check("plausible.too-long", isPlausibleWord("abcdefghijklmnopo") === false);
check("plausible.empty", isPlausibleWord("") === false);

// graft devil: garbage invisible text layers must NOT be trusted (design §2, §10.1)
const clean = [...Array(30).keys()].map(() => "the quick brown fox jumps over lazy dog".split(" ")).flat();
const gibberish = ["Kjx", "Qzzv", "Jwxl", "Xppq", "Vrrk", "Nttz", "Bddm", "Wllg"];
check("trust.clean", trustTextLayer(clean) === true);
check("trust.empty", trustTextLayer([]) === false);
check("trust.gibberish", trustTextLayer(gibberish) === false);
check("trust.near-threshold", trustTextLayer([...clean, ...gibberish]) === true); // 30/38 = 0.79 ≥ 0.70
check("trust.below-threshold", trustTextLayer([...clean.slice(0, 12), ...gibberish]) === false); // 12/20 = 0.60

if (fails.length > 0) {
    console.log(`RED hd-f03: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN hd-f03");
}

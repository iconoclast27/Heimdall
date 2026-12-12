// hd-f10.ts — M2 postprocess seam: dehyphen, ligature, marks, strip (Blueprint §6.4).
import { dehyphenate, ligatureClean, markLowConfidence, stripMarks } from "../pipeline/postprocess";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// dehyphenation: fragment ending in hyphen + lowercase continuation joins
check("dehyph.join", dehyphenate("docu-\nment") === "document");
check("dehyph.break", dehyphenate("docu-\nMan") === "docu-\nMan"); // capital continuation: no join

// ligature/artifact cleanup: ligature + control chars + space collapse
check("lig.ligature", ligatureClean("ﬁnding space") === "finding space");
check("lig.control", ligatureClean("a\x00b") === "ab");
check("lig.spaces", ligatureClean("a   b") === "a b");

// confidence marking: consecutive low-confidence runs → ==…==
check("mark.low", markLowConfidence([
    { word: "hello", conf: 70 },   // above → stays flat
    { word: "world", conf: 40 },
    { word: "today", conf: 30 },   // below threshold → ==world today==
], 60) === "hello ==world today==");
check("mark.above", markLowConfidence([
    { word: "clean", conf: 80 },
    { word: "text", conf: 70 },
], 60) === "clean text");

// strip marks: removes == wrappers
check("strip", stripMarks("a ==b c== d") === "a b c d");

if (fails.length > 0) { console.log(`RED hd-f10: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f10"); }

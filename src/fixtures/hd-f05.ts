// hd-f05.ts — M2 rasterize seam: scaleFor + DPI selection per engine class (Blueprint §6.2).
import { scaleFor, dpiForClass, longEdgeTarget } from "../pipeline/rasterize";
import { defaultSettings } from "../settings";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

check("scaleFor.ocr", scaleFor(300) === 300 / 72);
check("scaleFor.neural", scaleFor(150) === 150 / 72);
check("scaleFor.vlm-longedge", longEdgeTarget(defaultSettings()) === 1536);
check("dpi.ocr-300", dpiForClass(defaultSettings(), "ocr") === 300);
check("dpi.neural-150", dpiForClass(defaultSettings(), "neural") === 150);
check("dpi.vlm-null", dpiForClass(defaultSettings(), "vlm") === null);  // VLM is long-edge resize, not a DPI

// user-tunable defaults survive within the ceilings — engine class selection is by settings
const custom = { ...defaultSettings(), dpi: { ocr: 200, neural: 120, vlmLongEdge: 1000 } };
check("dpi.custom-ocr", dpiForClass(custom, "ocr") === 200);
check("dpi.custom-neural", dpiForClass(custom, "neural") === 120);
check("longedge.custom", longEdgeTarget(custom) === 1000);

if (fails.length > 0) { console.log(`RED hd-f05: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f05"); }

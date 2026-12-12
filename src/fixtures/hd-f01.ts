// hd-f01.ts — settings seam: defaults, per-field degrade (Blueprint §3), serialize round-trip.
import { defaultSettings, normalizeSettings, serializeSettings } from "../settings";

const fails: string[] = [];
const check = (name: string, cond: boolean) => {
    if (!cond) fails.push(name);
};

const d = defaultSettings();
check("defaults.candidates-empty", d.candidates.length === 0);
check("defaults.maxConcurrency", d.maxConcurrency === 1);
check("defaults.dpi", d.dpi.ocr === 300 && d.dpi.neural === 150 && d.dpi.vlmLongEdge === 1536);
check("defaults.confThreshold", d.confidenceThreshold === 60);
check("defaults.confMarking-on", d.confidenceMarking === true);
check("defaults.outputFolder", d.outputFolder === "Conversions");
check("defaults.conflict-append", d.conflictPolicy === "append");
check("defaults.recursion-off", d.folderRecursion === false);
check("defaults.paste-off", d.pasteDropOcr === false);
check("defaults.langs-eng-dual", JSON.stringify(d.langs) === JSON.stringify(["eng-fast", "eng-best"]));
check("defaults.hotkey-unset", d.stripMarksHotkey === "");

// malformed user data degrades per field — never a throw (Blueprint §3)
const messy = normalizeSettings({
    candidates: [
        { endpoint: "", model: "m", kind: "vlm" },
        { endpoint: "http://box/v1", model: "" },
        { endpoint: "http://box/v1", model: "m", kind: "junk" },
        { endpoint: "http://127.0.0.1:11434/v1", model: "qwen3.5:4b", kind: "vlm", auth: "tok" },
        { endpoint: "http://ocr/v1", model: "surya", kind: "ocr-server" },
    ],
    maxConcurrency: 9,
    dpi: { ocr: -5, neural: 150, vlmLongEdge: "big" },
    confidenceThreshold: "x",
    confidenceMarking: "yes",
    outputFolder: "",
    placeAsSibling: 1,
    conflictPolicy: "junk",
    folderRecursion: null,
    pasteDropOcr: "on",
    langs: ["eng-best", 42, ""],
    stripMarksHotkey: 7,
    junkKey: true,
});
check("filter.candidates-valid-2", messy.candidates.length === 2);
check("filter.candidate-kinds", messy.candidates[0].kind === "vlm" && messy.candidates[1].kind === "ocr-server");
check("pass.candidate-auth", messy.candidates[0].auth === "tok");
check("clamp.maxConcurrency", messy.maxConcurrency === 2);
check("reject.dpi-ocr", messy.dpi.ocr === 300);
check("reject.dpi-vlm", messy.dpi.vlmLongEdge === 1536);
check("pass.dpi-neural", messy.dpi.neural === 150);
check("reject.confThreshold", messy.confidenceThreshold === 60);
check("reject.confMarking", messy.confidenceMarking === true);
check("reject.outputFolder", messy.outputFolder === "Conversions");
check("reject.placeAsSibling", messy.placeAsSibling === false);
check("reject.conflictPolicy", messy.conflictPolicy === "append");
check("reject.folderRecursion", messy.folderRecursion === false);
check("reject.pasteDropOcr", messy.pasteDropOcr === false);
check("filter.langs", JSON.stringify(messy.langs) === JSON.stringify(["eng-best"]));
check("reject.hotkey", messy.stripMarksHotkey === "");
check("normalize({}) = defaults", JSON.stringify(normalizeSettings({})) === JSON.stringify(d));
check("normalize(undefined) = defaults", JSON.stringify(normalizeSettings(undefined)) === JSON.stringify(d));
check("round-trip", JSON.stringify(normalizeSettings(JSON.parse(serializeSettings(messy)))) === JSON.stringify(messy));

if (fails.length > 0) {
    console.log(`RED hd-f01: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN hd-f01");
}

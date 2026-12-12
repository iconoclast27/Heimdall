// hd-f11.ts — M3 VLM/OCR-server request seam: verbatim prompt, image tokens, fitness gate (Blueprint §7.3).
import { VERBATIM_PROMPT, imageTokens, passesVlmGate, buildChatRequest, denseRowFit } from "../engines/vlm";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

check("prompt", VERBATIM_PROMPT === "Transcribe this page verbatim. Preserve reading order. Output text only. Do not summarize, comment, or skip content.");

// image tokens: ceil(w/28)*ceil(h/28) — 1536px long edge → 55*55 = 3025
check("tokens.1536", imageTokens(1536, 1536) === 3025);
check("tokens.small", imageTokens(100, 100) === 4 * 4);

// fitness gate: wordEstimate ≤ 400 and imageTokens ≤ budget
check("gate.pass", passesVlmGate(200, 1536, 1536, 5000));
check("gate.words-blocked", !passesVlmGate(500, 1536, 1536, 5000));
check("gate.tokens-blocked", !passesVlmGate(200, 1536, 1536, 100));

// request seam: /v1/chat/completions, verbatim prompt, image part, temperature 0, max_tokens from estimate
const req = buildChatRequest(
    { endpoint: "http://127.0.0.1:11434/v1/", model: "Surya/Docling", kind: "ocr-server" },
    "iVBORw0KGgoAAAANSUhEUgAAAA",
    100,
    "Surya/Docling",
);
check("url", req.url === "http://127.0.0.1:11434/v1/chat/completions");
check("body.temperature", req.body.temperature === 0);
check("body.max_tokens", req.body.max_tokens === Math.ceil((100 * 6) / 3));
check("body.prompt", JSON.stringify(req.body.messages).includes("Transcribe this page verbatim"));
check("body.image-part", JSON.stringify(req.body.messages).includes("image_url"));

check("denseRowFit.ok", denseRowFit(100, 100, 500));
check("denseRowFit.words", !denseRowFit(500, 100, 500));

if (fails.length > 0) { console.log(`RED hd-f11: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f11"); }

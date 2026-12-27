// hd-f17.ts — endpoint-candidates ladder parser (docket HD14-era rows S6.1 smoke FAIL:
// the shipped settings tab had NO surface for the candidates; the textarea line grammar
// is the new tooth). One candidate per line `kind endpoint model`; per-field degrade:
// malformed lines drop THAT candidate — never a throw, never a silent half-apply.
import { parseOcrCandidateLines } from "../settings";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

const two = parseOcrCandidateLines("vlm http://127.0.0.1:11434/v1/chat/completions qwen3.5:4b\nocr-server http://127.0.0.1:8080/ocr eng");
check("two.lines", two.length === 2);
check("fields.kind", two[0].kind === "vlm" && two[1].kind === "ocr-server");
check("fields.endpoint", two[0].endpoint === "http://127.0.0.1:11434/v1/chat/completions" && two[1].endpoint === "http://127.0.0.1:8080/ocr");
check("fields.model", two[0].model === "qwen3.5:4b" && two[1].model === "eng");

check("blank.line-drops", parseOcrCandidateLines("vlm http://a/1 m\n\n   \nvlm http://b/2 n").length === 2);
const bad = parseOcrCandidateLines("vlm only-two\nvlm http://good/1 m");
check("malformed.line-dropped", bad.length === 1);
check("good.survives", bad[0].endpoint === "http://good/1");
check("bad.kind-dropped", parseOcrCandidateLines("nope http://x/1 m").length === 0);
check("extra.fields-dropped", parseOcrCandidateLines("vlm http://x/1 m extra").length === 0);
check("empty.text", parseOcrCandidateLines("").length === 0);
check("whitespace-tolerant", parseOcrCandidateLines("  vlm   http://x/1   m  ").length === 1);

if (fails.length > 0) { console.log(`RED hd-f17: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f17"); }

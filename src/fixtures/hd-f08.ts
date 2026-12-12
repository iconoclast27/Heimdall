// hd-f08.ts — M2 escalation seam: medianConf rung-up + escalation recording (Blueprint §7.4).
import { escalateProbe } from "../dispatch/route";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// above threshold: no escalation
const above = escalateProbe("tesseract-fast", 80, 60, true);
check("above.final", above.final === "tesseract-fast");
check("above.esc", above.escalations.length === 0);

// below threshold: fast → best (fast-recorded)
const below = escalateProbe("tesseract-fast", 40, 60, true);
check("below.final", below.final === "tesseract-best");
check("below.esc", JSON.stringify(below.escalations) === JSON.stringify(["tesseract-fast"]));

// best below threshold, server healthy: best → ocr-server (recorded)
const serverUp = escalateProbe("tesseract-best", 30, 60, true);
check("server.final", serverUp.final === "ocr-server");
check("server.esc", JSON.stringify(serverUp.escalations) === JSON.stringify(["tesseract-best"]));

// best below threshold, server down: stays best, no escalation
const serverDown = escalateProbe("tesseract-best", 30, 60, false);
check("down.final", serverDown.final === "tesseract-best");
check("down.esc", serverDown.escalations.length === 0);

// threshold exactly hit: no escalation
const exact = escalateProbe("tesseract-fast", 60, 60, true);
check("exact.esc", exact.escalations.length === 0);

if (fails.length > 0) { console.log(`RED hd-f08: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f08"); }

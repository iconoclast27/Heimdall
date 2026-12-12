// hd-f14.ts — M5 VLM sanity check: length-vs-ink lie catch + re-route (Blueprint §7.5).
import { expectedChars, sanityCheck, reRouteOnLie } from "../dispatch/sanity";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

check("expected", expectedChars(100) === 600);
check("expected.zero", expectedChars(0) === 0);

// lie catch: reply < 0.4× expected → caught
check("lie.caught", sanityCheck(100, 200) === "lie");   // 0.4*600 = 240; 200 < 240
check("lie.ok", sanityCheck(100, 250) === "ok");        // 250 >= 240
check("lie.ok.exact", sanityCheck(100, 240) === "ok");  // boundary: not <

// re-route: caught lie → tesseract-best + log
check("reRoute.lie", JSON.stringify(reRouteOnLie(true)) === JSON.stringify({ target: "tesseract-best", log: "lie caught: re-route to tesseract-best" }));
check("reRoute.ok", JSON.stringify(reRouteOnLie(false)) === JSON.stringify({ target: null, log: "" }));

if (fails.length > 0) { console.log(`RED hd-f14: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f14"); }

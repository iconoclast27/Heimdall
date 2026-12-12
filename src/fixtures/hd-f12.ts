// hd-f12.ts — M3 failover ladder + health probe seam (Blueprint §5.2/4.3).
import { ladderFor, firstHealthy, healthProbeUrl, healthCacheValid } from "../engines/failover";
import { logLine, jobLog } from "../core/log";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// born-digital — pdfjs, full stop
check("ladder.born-digital", JSON.stringify(ladderFor("born-digital", true, true, true)) === JSON.stringify(["pdfjs"]));

// dense — server first when healthy, never vlm, floor fallback when down
check("ladder.dense.healthy", JSON.stringify(ladderFor("dense", true, true, true)) === JSON.stringify(["ocr-server", "tesseract-best", "tesseract-fast"]));
check("ladder.dense.down", JSON.stringify(ladderFor("dense", false, true, true)) === JSON.stringify(["tesseract-best", "tesseract-fast"]));
check("ladder.dense.veto-vlm", !ladderFor("dense", true, true, true).includes("vlm"));

// ambiguous — tesseract-first, then §7.4
check("ladder.ambiguous", JSON.stringify(ladderFor("ambiguous", true, true, true)) === JSON.stringify(["tesseract-fast", "tesseract-best"]));

// sparse — vlm pre-route only if healthy AND fit (M5-gated); else dense-shaped
check("ladder.sparse.vlm-fit", JSON.stringify(ladderFor("sparse", true, true, true)) === JSON.stringify(["vlm", "tesseract-best", "tesseract-fast"]));
check("ladder.sparse.vlm-blocked", !ladderFor("sparse", true, true, false).includes("vlm"));

// first-healthy selection + floor fallback
check("first.server", firstHealthy(["ocr-server", "tesseract-best", "tesseract-fast"], { "ocr-server": true, "tesseract-best": true, "tesseract-fast": true }) === "ocr-server");
check("first.server-down", firstHealthy(["ocr-server", "tesseract-best", "tesseract-fast"], { "ocr-server": false, "tesseract-best": true, "tesseract-fast": true }) === "tesseract-best");
check("first.floor-only", firstHealthy(["tesseract-best", "tesseract-fast"], { "tesseract-best": false, "tesseract-fast": true }) === "tesseract-fast");
check("first.all-down", firstHealthy(["tesseract-best", "tesseract-fast"], { "tesseract-best": false, "tesseract-fast": false }) === null);

// health probe seam — bounded 4 s deadline, TTL-cached
check("probe.url", healthProbeUrl("http://127.0.0.1:11434/v1/") === "http://127.0.0.1:11434/v1/models");
check("probe.ttl-fresh", healthCacheValid(0, 3000, 4000));
check("probe.ttl-stale", !healthCacheValid(0, 5000, 4000));
check("probe.ttl-rollback", !healthCacheValid(0, -1, 4000));

// per-page engine logging (§7.6): page#, class, route, engines tried (escalations arrow-joined), conf, words, elapsed
const dense = logLine({ page: 3, contentClass: "dense", engines: ["tesseract-fast", "tesseract-best"], medianConf: 0.71, words: 120, elapsedMs: 2400 });
check("log.dense", dense === "p3 [dense→tesseract-best] tried=tesseract-fast→tesseract-best conf=0.71 words=120 elapsed=2400ms");
const floor = logLine({ page: 1, contentClass: "sparse", engines: ["tesseract-best"], medianConf: null, words: 30, elapsedMs: 800 });
check("log.floor", floor === "p1 [sparse→tesseract-best] tried=tesseract-best conf=n/a words=30 elapsed=800ms");

const job = {
    id: "j1", sourcePath: "scans/a.pdf", outPath: "Conversions/a.md", pagesTotal: 1,
    pagesDone: [{ page: 1, text: "", engine: "tesseract-best" as const, escalations: ["tesseract-fast" as const], medianConf: 0.71, words: 120 }],
    error: null, status: "done" as const, startedAt: "2026-12-12T00:00:00Z",
};
check("log.job-line", jobLog(job)[0] === "p1 [ambiguous→tesseract-best] tried=tesseract-fast→tesseract-best conf=0.71 words=120 elapsed=0ms");

if (fails.length > 0) { console.log(`RED hd-f12: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f12"); }

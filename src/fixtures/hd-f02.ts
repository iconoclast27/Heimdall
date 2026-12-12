// hd-f02.ts — queue seam: state parse/degrade, checkpoint append, resume-skip, cancel-bounds (Blueprint §8).
import { parseQueue, serializeQueue, appendCheckpoint, resumePlan, pendingJobs } from "../queue/state";
import type { Job, PageResult } from "../core/types";

const fails: string[] = [];
const check = (name: string, cond: boolean) => {
    if (!cond) fails.push(name);
};

const mk = (page: number, engine: string): PageResult => ({
    page, text: "t", engine: engine as PageResult["engine"], escalations: [], medianConf: 90, words: 5,
});
const job = (over: Partial<Job>): Job => ({
    id: "j", sourcePath: "a.pdf", outPath: "Conversions/a.md", pagesTotal: 3,
    pagesDone: [], error: null, status: "pending", startedAt: "2026-12-12T00:00:00Z", ...over,
});

// corrupt state degrades, never throws: garbage and empty read as empty queue
check("parse.garbage=[]", parseQueue("not json").length === 0);
check("parse.empty=[]", parseQueue("").length === 0);
const parsed = parseQueue(serializeQueue([job({}), { id: "bad", status: "junk" } as unknown as Job]));
check("filter.bad-entry", parsed.length === 1);
check("parse.job-shape", parsed[0].pagesTotal === 3 && parsed[0].status === "pending");

// checkpoint law: append-on-complete; a double-append (crash replay) is idempotent
const j1 = appendCheckpoint(job({}), mk(1, "tesseract-fast"));
const j2 = appendCheckpoint(j1, mk(2, "tesseract-best"));
const j3 = appendCheckpoint(j2, mk(1, "tesseract-fast"));
check("checkpoint.append", j2.pagesDone.length === 2);
check("checkpoint.idempotent", j3.pagesDone.length === 2 && j3.pagesDone[0].page === 1);

// resume skips completed pages — a crash loses the in-flight page, not the run
const rj = job({ pagesDone: [mk(1, "pdfjs"), mk(3, "pdfjs")] });
check("resume.skip-done", JSON.stringify(resumePlan(rj)) === JSON.stringify([2]));
const img = job({ pagesTotal: null });
check("resume.image", JSON.stringify(resumePlan(img)) === JSON.stringify([1]));
check("resume.image-done", resumePlan(job({ pagesTotal: null, pagesDone: [mk(1, "tesseract-fast")] })).length === 0);

// resume re-queues pending/running/failed/cancelled; "running" means interrupted (single process)
const mixed = [
    job({ id: "a", status: "pending" }), job({ id: "b", status: "running" }),
    job({ id: "c", status: "done" }), job({ id: "d", status: "failed" }), job({ id: "e", status: "cancelled" }),
];
check("pending.resume-set", JSON.stringify(pendingJobs(mixed).map(j => j.id)) === JSON.stringify(["a", "b", "d", "e"]));
check("round-trip", JSON.stringify(parseQueue(serializeQueue(mixed))) === JSON.stringify(mixed));

if (fails.length > 0) {
    console.log(`RED hd-f02: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN hd-f02");
}

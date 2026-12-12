// queue/state.ts — job state: parse/degrade, checkpoint append, resume-skip (Blueprint §8).
// Persistence law (adr-01 item 2): state rides .obsidian/plugins/heimdall/queue.json — plugin dir,
// never a vault note (Muninn must not index machine bookkeeping), never plugin data.json.
import type { Job, PageResult } from "../core/types";

const STATUSES = ["pending", "running", "done", "failed", "cancelled"] as const;

function parsePageResult(v: unknown): PageResult | null {
    if (typeof v !== "object" || v === null) return null;
    const r = v as Record<string, unknown>;
    if (typeof r.page !== "number" || typeof r.text !== "string") return null;
    if (typeof r.engine !== "string" || typeof r.words !== "number") return null;
    return {
        page: r.page,
        text: r.text,
        engine: r.engine as PageResult["engine"],
        escalations: Array.isArray(r.escalations) ? r.escalations as PageResult["escalations"] : [],
        medianConf: typeof r.medianConf === "number" ? r.medianConf : null,
        words: r.words,
    };
}

function parseJob(v: unknown): Job | null {
    if (typeof v !== "object" || v === null) return null;
    const j = v as Record<string, unknown>;
    if (typeof j.id !== "string" || j.id === "") return null;
    if (typeof j.sourcePath !== "string" || j.sourcePath === "") return null;
    if (typeof j.outPath !== "string" || j.outPath === "") return null;
    if (!STATUSES.includes(j.status as (typeof STATUSES)[number])) return null;
    if (!Array.isArray(j.pagesDone)) return null;
    const pagesDone = j.pagesDone.map(parsePageResult).filter((p): p is PageResult => p !== null);
    const err = typeof j.error === "object" && j.error !== null ? j.error as Record<string, unknown> : null;
    return {
        id: j.id,
        sourcePath: j.sourcePath,
        outPath: j.outPath,
        pagesTotal: typeof j.pagesTotal === "number" ? j.pagesTotal : null,
        pagesDone,
        error: err && typeof err.reason === "string"
            ? { page: typeof err.page === "number" ? err.page : null, reason: err.reason }
            : null,
        status: j.status as Job["status"],
        startedAt: typeof j.startedAt === "string" ? j.startedAt : "",
    };
}

export function parseQueue(text: string): Job[] {
    if (text.trim() === "") return [];
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        return [];
    }
    if (!Array.isArray(data)) return [];
    return data.map(parseJob).filter((j): j is Job => j !== null);
}

export function serializeQueue(jobs: Job[]): string {
    return JSON.stringify(jobs);
}

// Checkpoint law: a PageResult is appended the moment the page completes; a crash replay
// that re-appends the same page is idempotent — the run never double-counts work.
export function appendCheckpoint(job: Job, r: PageResult): Job {
    if (job.pagesDone.some(p => p.page === r.page)) return job;
    return { ...job, pagesDone: [...job.pagesDone, r] };
}

// Resume skips completed pages; images are one page (pagesTotal null = image).
export function resumePlan(job: Job): number[] {
    const total = job.pagesTotal === null ? 1 : job.pagesTotal;
    const done = new Set(job.pagesDone.map(p => p.page));
    const out: number[] = [];
    for (let p = 1; p <= total; p++) {
        if (!done.has(p)) out.push(p);
    }
    return out;
}

// Resume re-queues pending/failed/cancelled — and "running": the plugin is single-process,
// so a persisted "running" job is an interrupted one, never a live one.
export function pendingJobs(jobs: Job[]): Job[] {
    return jobs.filter(j => j.status !== "done");
}

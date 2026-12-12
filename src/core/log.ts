// core/log.ts — conversion-log record shape + rendering (Blueprint §7.6).
// The log is the dispatcher's accountability: page#, class, engines tried, medianConf, words, elapsed.
import type { ContentClass, EngineId, Job } from "./types";

export interface LogEntry {
    page: number;
    contentClass: ContentClass;
    engines: EngineId[];        // engines tried, in order (escalations ride here)
    medianConf: number | null;
    words: number;
    elapsedMs: number;
}

// Render a job's log into text lines (one per page).
// PageResult carries text/engine/escalations/medianConf/words — the class/route lines are
// rendered by the caller from the dispatch context; here we show what the job recorded.
export function renderLog(job: Job): string[] {
    const lines: string[] = [];
    for (const page of job.pagesDone) {
        const engines = [page.engine, ...[...page.escalations].reverse()];
        lines.push(
            `p${page.page} [${page.engine}] langs=${engines.length} conf=${page.medianConf ?? "n/a"} words=${page.words}`
        );
    }
    if (job.error) lines.push(`error: ${job.error.reason} (page ${job.error.page ?? "document"})`);
    return lines;
}

// Per-page engine logging (Blueprint §7.6): page#, class, route (final engine),
// engines tried (escalations ride here), medianConf, words, elapsed — one line per page.
export function logLine(entry: LogEntry): string {
    const engines = [...entry.engines];
    return `p${entry.page} [${entry.contentClass}→${engines[engines.length - 1]}] tried=${engines.join("→")} conf=${entry.medianConf ?? "n/a"} words=${entry.words} elapsed=${entry.elapsedMs}ms`;
}

// Serialize a Job's pages into one LogEntry line each — the per-page record survives the job.
export function jobLog(job: Job): string[] {
    return job.pagesDone.map((page) =>
        logLine({
            page: page.page,
            contentClass: "ambiguous" as ContentClass, // class resolved by dispatch; render keeps the engine/route
            engines: [...page.escalations, page.engine],
            medianConf: page.medianConf,
            words: page.words,
            elapsedMs: 0,
        })
    );
}

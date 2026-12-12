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

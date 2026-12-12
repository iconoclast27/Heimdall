// core/log.ts — conversion-log record shape (Blueprint §7.6). The log IS the dispatcher's accountability.
import type { ContentClass, EngineId } from "./types";

export interface LogEntry {
    page: number;
    contentClass: ContentClass;
    engines: EngineId[];        // engines tried, in order (escalations ride here)
    medianConf: number | null;
    words: number;
    elapsedMs: number;
}

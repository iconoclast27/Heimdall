// core/trace.ts — verbose trace fold-in (HD13, 2026-12-13): life signs on the load path,
// the install-time vendor seam, and the conversion legs. One terse line per beat —
// a sign, not a log. No flooding: bounded call sites, short detail strings.

export function trace(area: string, beat: string): string {
    const line = `[heimdall-trace] ${area}: ${beat}`;
    console.log(line);
    return line;
}

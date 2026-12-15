# Heimdall — Contributing and Conventions

Heimdall is Dan's project: Dan is the sole authority for rulings, releases, pushes, tags, and deletions.
The executor plans, measures, and proposes, and **writes no code, commits nothing, bumps nothing,
tags nothing, and pushes nothing without Dan's explicit go-ahead.** Ask before pushing.

## Build and verification

```bash
npm install
npm run typecheck   # tsc --noEmit
npm run build       # esbuild, production, writes main.js
```

No fixture chain exists yet (M0 skeleton). Each fixture will follow the Muninn/Huginn chain-of-record
pattern when it lands: `[F] VERDICT: GREEN` + exit 0.

## Conventions

- **Conform to code, never reverse.** A fact lives in exactly one canonical doc.
- **Red-first at the intended seam** — earned against committed code, never an import, a mock, or a compile error.
- **Receipts or nothing:** a claim needs pasted terminal output.
- Findings go on the central home `~/Projects/docs/Docket - Heimdall.md` (NOT this repo's `docs/`) and stay there until investigated.
- Authorization chain: Dan rules; nothing moves without his word.

# Docket — Heimdall (what is open and ruled; rows HD1–HD11)

This repo's docket. Rulings live in the ruling documents — `docs/decisions/adr-01.md` (gates G-1–G-5)
and the design doc's dated updates — rows point, they do not restate. Build detail:
`docs/Heimdall — Blueprint.md`; smoke contract: `docs/Heimdall — Smoke Contract.md`.

- **HD1 — Two-document law: RULED 2026-12-11 (Dan's act).** Design doc = original, durable canon;
  blueprint = durable build-spec; updates flow blueprint → design doc carrying design details, not
  only rulings. Graduation rows name their blueprint §.
- **HD2 — Fixture prefix `hd-fNN`: RULED 2026-12-11 (adr-01 item 1).** Chain of record =
  `package.json` `"fixtures"` script — read it, never recall it. 3 entries at M0.
- **HD3 — Queue persistence location: RULED 2026-12-11 (adr-01 item 2).** Plugin dir
  `.obsidian/plugins/heimdall/queue.json`; never a vault note, never plugin `data.json`.
- **HD4 — Endpoint protocol: RULED 2026-12-11 (adr-01 item 3).** OpenAI-compatible standard
  endpoints ship; server-native dialects stay unopened unless something arises.
- **HD5 — Language packs: RULED 2026-12-11 (adr-01 item 4).** English only ships (`eng-fast` +
  `eng-best`); missing languages read "not installed," never "broken."
- **HD6 — Hotkeys: RULED 2026-12-11 (adr-01 item 5).** None in v1 beyond palette + menus;
  strip-marks slot optional, default unset.
- **HD7 — M0 packet: LANDED 2026-12-12.** Red-first: `hd-f01–hd-f03` earned RED against the
  committed tree (module-not-found, exit 1), then GREEN with their legs. Landed: `core/types`,
  `core/log`, `settings` (schema/defaults/degrade/round-trip), `queue/state` (parse/degrade,
  checkpoint append, resume-skip, interrupted-"running" conform — Blueprint §8 dated conform),
  `pipeline/triage` (sniff + graft verification), `engines/pdfjs` (pinned 6.5.438, blob-URL
  worker, coordinate/font receipts), `main` (load wiring, settings pane, queue persistence),
  `esbuild` worker-text plugin, `manifest.json`, chain script in `package.json`. Machine line:
  `typecheck` exit 0, chain 3 × GREEN exit 0. Push gated by Dan's act; remote state measured, never recorded.
- **HD8 — `manifest.json`: LANDED 2026-12-12.** Version mirrors `package.json` (`0.1.0-test.1`);
  conform disclosed — version territory still belongs to the release act.
- **HD9 — M1 (born-digital reads): OPEN next.** pdfjs path → note, font-derived headings,
  provenance frontmatter, output destinations + conflict policy; palette verbs land here.
  Fixture `hd-f04` (naming/frontmatter/conflict) awaits the M1 act.
- **HD10 — Release line: PENDING discipline.** Remote tags/releases are measured, never recorded
  (`git ls-remote origin`). A green machine line at M1 authorizes a *test release*
  (version + tag + GitHub release + assets); promotion waits for the merged smoke on it.
  `main.js` stays untouched until a release act rebuilds it.
- **HD11 — Smoke contract: DRAFTED 2026-12-12.** Blocks HD-S1–HD-S6 bound to milestones; smoke
  runs against the smoke vault only. The test release is owed TO the smoke — the smoke installs it.

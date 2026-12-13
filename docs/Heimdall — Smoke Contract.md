# Heimdall — Smoke Contract

**Status:** drafted 2026-12-12; blocks bind to milestones — a block is runnable only when its milestone's
legs land. The smoke **consumes** the tagged test release: it installs the tagged test release, never a
working tree — smoke gates no build, bump, tag, or test release; family gate law in dependency form,
amended 2026-12-13 (Restart Ledger §31, shared doctrine).
**Vault law (binding):** every block runs against the smoke vault — `/home/danf/Documents/Test Vault`.
Sync Vault is never read, measured, or touched.

Blocks are acceptance seams for installed-plugin behavior; fixture chains prove pure logic, smoke
proves the plugin in Obsidian.

- **HD-S1 — Install & dark-network first run (M0).** Drop the plugin folder into the smoke vault,
  enable, load. Palette/settings pane render; settings persist; queue state survives plugin restart
  (open/close plugin, file present, parse-clean). Zero runtime fetches observed on first run —
  Local Capability Directive proven by absence, not by claim.
- **HD-S2 — HEIC rejection (M1).** Feed a HEIC image → clear message ("HEIC not supported — convert
  to PNG/JPEG first."), no crash, no queue entry.
- **HD-S3 — Born-digital conversion (M1).** Real born-digital PDF → note in `Conversions/`: text
  faithful, font-derived headings, provenance frontmatter receipts (source, date, pages, engines =
  pdfjs-only, confidence null); zero models invoked; conflict policy append produces `invoice 1.md`.
- **HD-S4 — The floor sees (M2).** Right-click a scanned PDF → vetted note: `==` highlights on
  low-confidence runs, strip command cleans them to plain text, conversion log complete per page
  (class, engines tried, escalations, confidence, words). Language reads "not installed" for a
  non-English pack, never "broken."
- **HD-S5 — Kill-mid-run resume (M2).** Run a ~60-page scanned batch; kill Obsidian mid-run;
  restart; "Resume pending conversions" → completed pages skipped, ≤1 page of work lost, final
  note assembled with full provenance. (Design §10.6 — the named devil.)
- **HD-S6 — Failover down the ladder (M3).** Configure an unreachable endpoint first: dense page
  routes → endpoint dead → falls to tesseract, job survives, log records the failover and reason;
  failed item persists with "resume?" rather than evaporating.

Later milestones decorate this contract (M4 embed interleaving receipts, M5 VLM never-dense proof) —
blocks get authored when their seams land, same discipline as the Combined Testing Schedule.

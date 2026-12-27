# Docket — Heimdall (what is open and ruled; rows HD1–HD18)

Per-repo docket (repo home: `docs/`). Rulings live in this repo's ruling documents — `Heimdall/docs/decisions/adr-01.md` (gates G-1–G-5)
and `Heimdall/docs/Heimdall — Document Conversion Design Doc.md` dated acts — rows point, they do not restate. Build detail:
`Heimdall/docs/Heimdall — Blueprint.md`; smoke contract: `Heimdall/docs/Heimdall — Smoke Contract.md`. Paths in rows (`src/…`,
`docs/…`) are repo-relative to Heimdall; git receipts name the repo.

- **HD1 — Two-document law: RULED 2026-12-11 (Dan's act).** Design doc = original, durable canon;
Ruling: design doc

- **HD2 — Fixture prefix `hd-fNN`: RULED 2026-12-11 (adr-01 item 1).** Chain of record =
Ruling: adr-01

- **HD3 — Queue persistence location: RULED 2026-12-11 (adr-01 item 2).** Plugin dir
Ruling: adr-01

- **HD4 — Endpoint protocol: RULED 2026-12-11 (adr-01 item 3).** OpenAI-compatible standard
Ruling: adr-01

- **HD5 — Language packs: RULED 2026-12-11 (adr-01 item 4).** English only ships (`eng-fast` +
Ruling: adr-01

- **HD6 — Hotkeys: RULED 2026-12-11 (adr-01 item 5).** None in v1 beyond palette + menus;
Ruling: adr-01

- **HD7 — M0 packet: LANDED 2026-12-12.** Red-first: `hd-f01–hd-f03` earned RED against the
Ruling: Blueprint

- **HD8 — `manifest.json`: LANDED 2026-12-12.** Version mirrors `package.json` (`0.1.0-test.1`);

- **HD9 — M1 (born-digital reads): OPEN next.** pdfjs path → note, font-derived headings,
  provenance frontmatter, output destinations + conflict policy; palette verbs land here.
  Fixture `hd-f04` (naming/frontmatter/conflict) awaits the M1 act. **Status 2026-12-15:** landed 2026-12-12
  (measured: `hd-f04` in `package.json:11` chain, GREEN; born-digital reads → note in `main.ts` `convertSource`
  `textLayerVerified` path; palette + file-menu verbs present) — row was stale, grows LANDED.

- **HD10 — Release line: PENDING discipline.** Remote tags/releases are measured, never recorded

- **HD11 — Smoke contract: DRAFTED 2026-12-12.** Blocks HD-S1–HD-S6 bound to milestones; smoke

- **HD12 — Release 0.1.0-test.1 smoke: FAILED / INERT (2026-12-13).** Install-flow ran (BRAT addPlugin/registration, log `obsidian.md-1797154523725.lo…
Ruling: design doc

- **HD13 — Verbose log trace: LANDED 2026-12-13 (owed 2026-12-13).** Fold-in landed 2026-12-13: `src/core/trace.ts` + terse beats on the load/vendor/convert legs, shipped `0.1.0-test.2` (commit `677312f`); ruling: design doc dated update 2026-12-13.

- **HD14 — Corrupt/stale vendor install: OPEN (2026-12-13).** Vendor intactness is presence-only, not
  content — an existing-but-corrupt worker/core/langs asset is treated as installed and never refreshed,
  and uninstall never removes vendor territory. The smoke vault's current vendor set is untrusted: the
  vault plugin dir is to be deleted (smoke-side act) before the next smoke. The shape is owed a
  corrupt/stale-install path — detect + refresh, with a user warning at detect; the delete stays Dan's.
  **Status 2026-12-15:** detect + refresh seam landed — present assets read intact-or-suspect against measured
  content pins (HEAD size receipts 2026-12-15 + wasm magic, `engines/tesseract.ts` `EXPECTED_SIZES`/`isAssetIntact`),
  suspects warn at detect (`Notice` + bounded `vendor-suspect` beat) and get refreshed; fixture `hd-f15` anchored
  at its number (chain now 15, `package.json:11`). Ruling lives in the design doc, dated update 2026-12-15.
  Uninstall removal of vendor territory stays open; smoke rerun consumes the next test release shipping the repair.
  **Dated addendum 2026-12-15:** the closing clause is retired wording — retired in the design doc's dated design
  act 2026-12-15 ("Retired wording"), and the dependency graph itself lives in Restart Ledger §31, stated once there.
  The verdict and the open sub-item (uninstall removal) stand unchanged.
  **Dated addendum 2026-12-27 (packet landed, released `0.1.0-test.5`):** the 2026-12-15 pins were the wrong receipt FORM —
  jsdelivr HEAD `content-length` is the BROTLI transfer size, so every correctly installed asset read suspect forever:
  the refresh rewrote identical bytes, detect kept flagging, and a `Notice` fired on every Obsidian start (the smoke storm).
  Pins re-anchored at hd-f15's number by full-GET raw receipts, cross-checked byte-for-byte against the npm tarball
  contents in `node_modules`; declared set grown 4→6 core pairs (the shipped worker's feature-probe picks relaxedsimd on
  Chromium ≥91, Electron included). Same packet put the real tesseract spawn legs in place of the GNDN facade
  (`engines/ocr-runtime.ts`, mechanism measured in the shipped worker bytes — blob = core-loader + worker text, inline
  Lang bytes, PSM via `setParameters`), the language-packs row reading per-pack installed/not-installed, and the editable
  endpoint-candidates ladder (`parseOcrCandidateLines`, hd-f17) — the S4.2/S6.1 smoke rows were ahead of the shipped
  shape. Uninstall removal stays open. Smoke rerun consumes `0.1.0-test.5`.

- **HD15 — Release `0.1.0-test.2` smoke: FAILED (2026-12-14).** The load/queue/vendor beats grew (HD13 trace honest);

- **HD16 — Vendor-install folder-guard repair: OPEN (2026-12-14), Dan's word owed on the leg shape.** Two shapes proposed:
  (a) Vault family at `tesseract.ts:126` — `app.vault.directoryExists`/`app.vault.createFolder` (`directoryExists`
  runtime-real but absent from the shipped d.ts: re-introduces a small cast); (b) lean, adapter family — probe
  `adapter.exists` + `try { adapter.mkdir } catch exists`, the repo's own idiom (`main.ts:176/191/250/326`), declared
  shape stays honest. Either way owed: strip the laundered cast (`main.ts:36`, `tesseract.ts:82`/`102`) to the real
  surface and mirror it in the fixtures so fakes cannot drift from the real API again. Smoke rerun consumes the next
  test release shipping the repair — release acts await Dan's word.
  **Dated addendum 2026-12-15:** that closing sentence is retired wording (pairing artifact, not law) — see the design
  doc's dated design act 2026-12-15, "Retired wording"; the dependency graph lives in Restart Ledger §31. The row also
  carries two stale citations: the failing-site pin `tesseract.ts:126` has drifted (measured at HEAD: `engines/tesseract.ts:176`),
  and the carrier `/home/danf/Projects/Heimdall failure.md` was mined and deleted, so its carrier pointer is dangling.
  The verdict itself stands.
  **Status 2026-12-15: leg shape RULED (Dan's word, verbatim: "OK this time log my choice b, and make sure the item
  is clearly open.").** Shape **(b) adapter family** chosen over (a) Vault family; the ruling with the measured d.ts
  surfaces beside the fork lives in the design doc's dated design act 2026-12-15 "vendor folder guard: adapter
  family (docket HD16)" — pointer only here. **The item stays OPEN:** the choice is logged, the packet is not —
  no pins authored in source, no fixture re-anchored, no release act. Next word owed authorizes the packet
  (guard at `engines/tesseract.ts:176` — HD15's `:126` pin has drifted, cast strip, fixture mirror), then commit/push
  and the release act each await their own word.

- **HD17 — Settings UI — Models section (force re-vendor/revendor): OPEN (2026-12-15), Dan's word owed on the packet.**
  Similar section to Bragi's Models section (docs/Docket - Bragi.md rows B7/B11; Bragi `src/main.ts` `revendor` +
  settings tab "Models — re-vendor" heading/toggles/button): a Models section in the settings tab that re-vendors
  selected vendored assets — Tesseract core/worker/langs + ORT/core pair under `models/` (`engines/tesseract.ts`
  `pluginDir`/`tessCorePath`/`tessLangPath`/`tessWorkerPath`, `EXPECTED_SIZES`/`isAssetIntact`, `installAssets`) —
  fresh bytes from the declared URLs, re-verify the whole declared set after, loud COMPLETE/INCOMPLETE verdict.
  Shape is owed: `tesseract.ts` per-asset declared set + select-then-refresh leg, settings-tab toggles + button
  (`main.ts` HeimdallSettingsTab), `adapter.writeBinary` overwrite path, `adapter.exists` re-verify + verdict.
  Ruling lives in the design doc (dated act); this row points. Smoke rerun consumes the next test release shipping
  the repair — release acts await Dan's word. **Status 2026-12-15:** row authored (Dan's word) — no pins authored,
  no fixture re-anchored, no release act. Next word owed authorizes the packet.

- **HD18 — Context-menu-only PDF conversion: OPEN (2026-12-15), Dan's word.** Ruling: the PDF conversion path is the
  context-menu shape only (Dan's word, verbatim: "Let's go with B only for now."). `convert-pdf-to-note` stays
  note-targeted — `activeFilePath()` (`src/main.ts:132–138`) reads the MarkdownView leaf only, so the palette
  command cannot recognize a PDF (same gap the smoke log exhibits: `Notes/Autism hidden in plain sight - latimes.pdf`
  and `effective-practice-v3.pdf` open as PDF views, active target not given). PDF conversion lives in the
  `file-menu` / `files-menu` events (`src/main.ts:98–128`): PDF file-menu item "Convert to vault note", folder
  menu "Convert all PDFs in this folder", multi-select files-menu "Convert N PDFs to notes". Shape stays open:
  no active-leaf PDF recognition authored (option a, convert-pdf-to-note PDF-leaf recognition — not authorized,
  deferred), no pins, no fixture re-anchor, no release act. The row notes the gap only; the design doc dated act
  carries the ruling — pointer only here. Next word owed authorizes the packet.
  **Status 2026-12-15:** row authored (Dan's word) — the choice is logged, the packet is not.

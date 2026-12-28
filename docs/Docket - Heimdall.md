# Docket — Heimdall (what is open and ruled; rows HD1–HD23)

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
  **Dated status 2026-12-28 (packet landed, Dan's word "Implement the Heimdall fixes"):** the uninstall-removal half is shipped — `uninstallVendored(vault)` (`engines/tesseract.ts`) removes the declared set over the SAME `declaredAssets` table (declared paths only, never a directory sweep) and rmdirs the two owned folders; measured, the shipped d.ts has NO `onUninstall` hook (`obsidian.d.ts`: zero hits — removal is an explicit act, not a lifecycle auto-fire), so the carrier is the palette command "Heimdall: Purge vendored assets" (`src/main.ts`) with a loud count verdict; removal surface measured — `adapter.remove` `obsidian.d.ts:3326`, `adapter.rmdir(path, recursive)` `:3320`. hd-f16 re-anchored to drive the shipped leg (all-15 removal, purge-with-a-miss naming the failure).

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
  **Dated status 2026-12-28 (packet landed, Dan's word "Implement the Heimdall fixes"):** the ruled shape (b) is shipped — `installAssets(vault: VendorVault)` (`engines/tesseract.ts`), adapter-family throughout, the laundered call-site cast gone (main.ts reads `installAssets(this.app.vault)`; `VendorVault` declares the measured DataAdapter members — `exists`/`readBinary`/`writeBinary`/`mkdir`, `obsidian.d.ts:3184/3222/3245/3293` — so no `as unknown as` stands between the real Vault and the leg); the declared set is one table (`declaredAssets`) read by install, re-vendor, and the completion guard; hd-f16 **re-anchored** at its number to drive the SHIPPED legs against the mirrored fake (fetch intercepted fixture-side). Machine line GREEN: typecheck 0, 17 × GREEN.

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
  **Dated status 2026-12-28 (packet landed, Dan's word "Implement the Heimdall fixes"):** shipped — `revendorAssets(vault, groups)` (`engines/tesseract.ts`, select-then-refresh over the SAME `declaredAssets` table, whole-set re-verify, loud verdict), settings-tab Models rows (three group toggles persisted in `HeimdallSettings.revendor` + `addButton` "Re-vendor now" — `Setting.addButton`/`ButtonComponent.setButtonText`/`onClick` measured at `obsidian.d.ts:8391/2340/2374`), hd-f16 re-anchored to drive the shipped leg (COMPLETE and INCOMPLETE verdicts both measured in the fixture: suspect left in core → `complete=false` naming it).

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
  **Dated status 2026-12-28 (Dan's word "Implement the Heimdall fixes"):** nothing authored — the ruling IS the shipped shape (file-menu/folder/files-menu items are in place; option a, active-leaf PDF recognition, stays unauthorized and deferred). The row notes the gap only.
  **Status 2026-12-15:** row authored (Dan's word) — the choice is logged, the packet is not.

- **HD19 — Language-packs settings row: read-only display leg DEAD: OPEN (2026-12-28), Dan's word owed on the shape choice.** The row grew with the HD14 2026-12-27 packet (`src/main.ts:440–445`) and is dead at the surface: its state string rides `.setValue(…).setDisabled(true)` — measured at the pane, a disabled text input renders **no value at all** (blank field, no control), so the computed `langPackState` (`src/main.ts:40`, filled from the vendor install) never reaches the surface. The row is GNDN: S4.2's observable ("reads not installed, never broken, never a silent half-state") has no carrier in the shipped shape — presence satisfied, nothing measurable. Shapes owed, one row edit at `src/main.ts:440–445`, nothing else:
  **Shape 1 (proposed):** placeholder carrier, `setDisabled(true)` kept — the state string rides `setPlaceholder(…)`; whether a disabled input renders its placeholder as visible text is runtime truth, smoke's measurement (measured: `node_modules/obsidian/obsidian.d.ts:1243` `setDisabled`, `:1263` `setPlaceholder` — the shipped `.d.ts` gives no rendering semantics).
  **Shape 2 (fallback if 1 measures blank):** plain editable text, no writes — drop `setDisabled`, keep `setValue(<state>)`; the value renders plainly, typing into it is a nuisance cost, not a correctness cost.
  Observable contract either way (the row's, and S4.2's): the pane text must quote `eng-fast — installed, eng-best — installed` against the intact vendor set, and `— not installed` for a shipped pack deleted from the vendor dir (delete stays Dan's, smoke-side act). No pins authored, no fixture re-anchor, no release act — next word authorizes the packet; commit/push and the release act each await their own word. The ruling (which shape lands) lives in the design doc's dated act — pointer only here.
  **Dated status 2026-12-28 (packet landed under the general word, Shape 1 as proposed):** Shape 1 is shipped (`src/main.ts` — the state string rides `setPlaceholder`, `setDisabled(true)` kept); `setPlaceholder` is declared `obsidian.d.ts:1263` on `AbstractTextComponent`, rendering truth stays smoke's — if the pane measures blank, Shape 2 lands on the next word.
- **HD20 — S4.1 tesseract spawn: inline-Lang flow dead at `initialize`: CLOSED by packet (2026-12-28, Dan's word "Fix 4.1, 8.1 and 8.2"; smoke re-verdict owed).** S4.1's carrier rows (`initialization failed`, then `Cannot read properties of undefined (reading 'resolve')`) are one chain, pinned in the shipped program: the inline-`Langs` value reaches `initialize` with its name riding `l.data` (`node_modules/tesseract.js/src/worker-script/index.js:238`), so `api.Init` is handed `"[object Uint8Array]"` (`:264`), the module FS looks for `./[object Uint8Array].traineddata`, `status === −1` → `:303` rejects; `createWorker.js:215` hands the SAME value to `loadLanguageInternal` and `initializeInternal`, so no option on `createWorker` can separate name from bytes. The load leg was always sound (`:164` names from `_lang.code`, `:171` writes `./eng.traineddata`); the second carrier line is client residue (`createWorker.js:196` reads `promises[promiseId].resolve` after `:199` deleted the entry). **Packet landed:** the library client is dropped (the only consumer, `src/engines/ocr-runtime.ts:21` import, removed) and the vendored program is driven by hand — `spawnTesseractFloor` (`src/engines/ocr-runtime.ts:118`) posts `load → loadLanguage(inline {code:"eng",data}) → initialize(langs:"eng" — the NAME, never the bytes) → setParameters(PSM)` over the measured `{jobId, workerId, action, status, data}` envelope, `cacheMethod "none"` keeps the flow IndexedDB-free (blob: workers run on an opaque origin), replies for closed jobs are ignored, not dereferenced; image input is raw PNG bytes (measured `utils/setImage.js`: `FS.writeFile('/input')`); confidence is `dump.js:80` `api.MeanTextConf()` — never a faked number. Machine line GREEN (typecheck 0, 17 × GREEN).
- **HD21 — S8.1/S8.2 image-PDF "converted, no results": dead-floor success-lie: CLOSED by packet (2026-12-28, same word; smoke re-verdict owed).** The FAIL was a lie in the shape, not a missing leg: on a spawn failure `floorTesseract` returned `{text:"", engine:"pdfjs", words:0}` and `convertSource` still wrote the note, dropped the job, and fired `Converted … (OCR floor …)` — Dan saw a note with no text plus a Notice that says it worked. **Packet landed:** `floorTesseract` returns `PageResult | null` (`src/main.ts:307` — the lying row is gone, the comment names it); the OCR run persists the job BEFORE the first page (`src/main.ts:200`), a dead leg calls `persistFailure` (`src/main.ts:214` — status `failed` + `{page, reason}` on the persisted job, Notice says no note written and names the retry command) at the two floor sites (`src/main.ts:244` re-route, `src/main.ts:271` floor leg) and returns — no note write, no queue clear; the item survives for "Heimdall: Resume pending conversions". The persist-with-resume Pass-when half of S4.1/S6.1 now has a carrier; the spawn-truth half stays smoke's.
- **HD22 — HEIC honesty: message shipped, carrier missing → menu carrier wired: CLOSED by packet (2026-12-28, Dan's word "Implement the Heimdall fixes").** The honest message was ALREADY in the shape — `pipeline/triage.ts` `heicMessage()` (fixture-attested via hd-f03's format sniff) — but had ZERO runtime call sites: right-clicking a `.heic` offered silence. Shipped: file-menu grows a `.heic` branch — item title + onClick Notice read the shape's OWN `heicMessage()` (`pipeline/triage.ts:25` — one wording, no restatement), nothing converted, nothing queued; files-menu grows the same honest item for selections containing HEIC(s). The row's other three expectations (no crash, no queue entry, no note) were and remain satisfied.
- **HD23 — Resume checkpoints + OCR-path provenance: leg unwired → wired: CLOSED by packet (2026-12-28, same word).** Measured before: `appendCheckpoint`/`resumePlan` had zero runtime call sites — a killed mid-run batch had nothing to skip. Shipped in `src/main.ts` OCR path: the job persists before page 1, the loop runs `resumePlan(job)` (completed pages skipped), each completed page — VLM or floor — is `appendCheckpoint`ed and `writeQueueState()`d the moment it lands (a kill loses ≤1 page), and the assembled note grows the provenance frontmatter (`renderFrontmatter` over a real `Provenance`: source/ISO-when/pages/engines-per-page/mean-confidence — the same receipts the born-digital path carries via `buildConvertedNote`). S5.1's "≤1 page lost" and provenance halves now have carriers; re-verdict is smoke's.

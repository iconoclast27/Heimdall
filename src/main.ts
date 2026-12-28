// main.ts — plugin wiring (M1): settings load/save, settings pane, queue persistence,
// born-digital conversion path end-to-end (palette + file-explorer menus).
// Heimdall reports what he sees — no interpretation, no verb that explains.
import { App, Menu, Notice, Plugin, PluginSettingTab, Setting, TFile, TFolder, TAbstractFile, MarkdownView } from "obsidian";
import { defaultSettings, normalizeSettings, parseOcrCandidateLines, type HeimdallSettings } from "./settings";
import { parseQueue, serializeQueue, pendingJobs, resumePlan, appendCheckpoint } from "./queue/state";
import { openPdf, pageText, type TextItem } from "./engines/pdfjs";
import { buildConvertedNote } from "./pipeline/convert";
import { noteBasename, renderFrontmatter, assembleNoteBody } from "./assemble/note";
import { renderLog, logLine } from "./core/log";
import { installAssets, revendorAssets, uninstallVendored } from "./engines/tesseract";
import { trace } from "./core/trace";
import { stripMarks } from "./pipeline/postprocess";
import { classify } from "./dispatch/classify";
import { escalateProbe } from "./dispatch/route";
import { ladderFor, firstHealthy } from "./engines/failover";
import { sanityCheck, reRouteOnLie, expectedChars } from "./dispatch/sanity";
import { markLowConfidence, dehyphenate, ligatureClean } from "./pipeline/postprocess";
import { interleave, embedPath } from "./assembly/harvest";
import { heicMessage } from "./pipeline/triage";
import { renderPage, canvasGrayscale, bootstrapTesseractReal, recognizeTesseract, sendVlm, canvasBase64, canvasPngBytes } from "./engines/ocr-runtime";

import { scaleFor } from "./pipeline/rasterize";
import type { Job, PageResult, EngineId, ContentClass, Provenance } from "./core/types";

export default class Heimdall extends Plugin {
    settings: HeimdallSettings = defaultSettings();
    queue: Job[] = [];
    // Measured at load from the vendor install (intact-vs-suspect, not bare presence):
    // each shipped pack reads installed-or-not-installed, never a silent half-state (S4.2).
    langPackState: Array<{ id: string; intact: boolean }> = [];

    async onload() {
        trace("load", "begin");
        this.settings = normalizeSettings(await this.loadData());
        this.queue = parseQueue(await this.readQueueState());
        trace("load", `settings normalized; queue loaded (${this.queue.length} jobs)`);
        this.addSettingTab(new HeimdallSettingsTab(this.app, this));
        try {
            const result = await installAssets(this.app.vault);
            if (result.suspect.length > 0) new Notice(`Heimdall: ${result.suspect.length} vendored asset(s) corrupt or stale (detected) — refreshed: ${result.suspect.join(", ")}`);
            if (result.downloaded.length > 0) new Notice(`Heimdall: vendored install assets (${result.downloaded.length} files)`);
            this.langPackState = ["eng-fast", "eng-best"].map(id => ({ id, intact: result.intact.includes(`langs/${id}.traineddata`) }));
        } catch (e) { new Notice("Heimdall: install-time vendored assets unavailable — offline-local install not completed"); trace("vendor", `install failed: ${String(e).slice(0, 140)}`); console.error(e); }
        this.addCommand({
            id: "show-conversion-log",
            name: "Heimdall: Show conversion log",
            callback: async () => {
                if (this.queue.length === 0) {
                    new Notice("No conversion jobs in the queue.");
                    return;
                }
                const job = this.queue.find(j => j.status === "done" || j.status === "failed") ?? this.queue[0];
                const lines = renderLog(job);
                new Notice(lines.length > 0 ? lines.join("\n") : `Log empty for ${job.sourcePath}`);
            },
        });
        this.addCommand({
            id: "strip-confidence-marks",
            name: "Heimdall: Strip confidence marks from note",
            callback: async () => {
                const path = this.activeFilePath();
                if (path === null) { new Notice("No note open."); return; }
                const raw = await this.app.vault.adapter.read(path);
                const stripped = stripMarks(raw);
                if (stripped === raw) { new Notice("No ==…== marks found."); return; }
                await this.app.vault.adapter.write(path, stripped);
                new Notice(`Stripped confidence marks from ${path}`);
            },
        });
        this.addCommand({
            id: "resume-pending-conversions",
            name: "Heimdall: Resume pending conversions",
            callback: async () => {
                const pending = pendingJobs(this.queue);
                if (pending.length === 0) {
                    new Notice("No pending conversions.");
                    return;
                }
                for (const job of pending) {
                    try {
                        await this.convertSource(job.sourcePath);
                    } catch (e) { console.error(e); }
                }
            },
        });
        this.addCommand({
            id: "convert-pdf-to-note",
            name: "Heimdall: Convert PDF to note",
            callback: async () => {
                const path = this.activeFilePath();
                if (path === null) {
                    new Notice("No PDF open — open a PDF to convert.");
                    return;
                }
                if (!path.toLowerCase().endsWith(".pdf")) {
                    new Notice(`${path} is not a PDF.`);
                    return;
                }
                try { await this.convertSource(path); } catch (e) { console.error(e); new Notice("Conversion failed"); }
            },
        });
        this.addCommand({
            id: "purge-vendored-assets",
            name: "Heimdall: Purge vendored assets",
            callback: async () => {
                // HD14 uninstall-removal half. No onUninstall hook exists in the shipped d.ts
                // (measured zero hits), so removal is an explicit act, never a lifecycle auto-fire:
                // the next load's install-time vendor then re-installs the whole declared set.
                const verdict = await uninstallVendored(this.app.vault);
                new Notice(`Heimdall: purged ${verdict.removed.length} vendored assets${verdict.failed.length > 0 ? ` (${verdict.failed.length} failed: ${verdict.failed.join(", ")})` : ""} — next load re-installs the whole declared set.`);
            },
        });
        this.registerEvent(this.app.workspace.on("file-menu", (menu: Menu, file: TAbstractFile) => {
            if (file instanceof TFile && file.path.toLowerCase().endsWith(".pdf")) {
                menu.addItem((item) => {
                    item.setTitle("Convert to vault note")
                        .setIcon("scan-text")
                        .onClick(async () => {
                            try { await this.convertSource(file.path); } catch (e) { console.error(e); new Notice("Conversion failed"); }
                        });
                });
            } else if (file instanceof TFile && file.path.toLowerCase().endsWith(".heic")) {
                // S2.1's honest message has a carrier now: the item exists for HEIC files and
                // says what the shape does — the wording is the shape's own heicMessage(),
                // nothing converted, nothing queued, one Notice.
                menu.addItem((item) => {
                    item.setTitle(heicMessage().replace(/\.$/, ""))
                        .setIcon("file-x")
                        .onClick(async () => {
                            new Notice(`Heimdall: ${heicMessage()}`);
                        });
                });
            } else if (file instanceof TFolder) {
                menu.addItem((item) => {
                    item.setTitle("Convert all PDFs in this folder")
                        .setIcon("scan-text")
                        .onClick(async () => {
                            try { await this.convertFolder(file as TFolder); } catch (e) { console.error(e); }
                        });
                });
            }
        }));
        this.registerEvent(this.app.workspace.on("files-menu", (menu: Menu, files: TAbstractFile[]) => {
            const pdfs = files.filter(f => f instanceof TFile && f.path.toLowerCase().endsWith(".pdf")) as TFile[];
            const heics = files.filter(f => f instanceof TFile && f.path.toLowerCase().endsWith(".heic")) as TFile[];
            if (heics.length > 0) {
                menu.addItem((item) => {
                    item.setTitle(`${heicMessage().replace(/\.$/, "")} (${heics.length})`)
                        .setIcon("file-x")
                        .onClick(async () => {
                            new Notice(`Heimdall: ${heics.length} HEIC file(s) — ${heicMessage()} Nothing queued for them.`);
                        });
                });
            }
            if (pdfs.length === 0) return;
            menu.addItem((item) => {
                item.setTitle(pdfs.length > 1 ? `Convert ${pdfs.length} PDFs to notes` : "Convert to vault note")
                    .setIcon("scan-text")
                    .onClick(async () => {
                        for (const f of pdfs) {
                            try { await this.convertSource(f.path); } catch (e) { console.error(e); }
                        }
                    });
            });
        }));
    }

    activeFilePath(): string | null {
        const leaf = this.app.workspace.activeLeaf;
        if (!leaf) return null;
        const view = leaf.view;
        if (view instanceof MarkdownView && view.file instanceof TFile) return view.file.path;
        return null;
    }

    // ── OCR floor path (runtime legs — in place; verification rides the whole-shape smoke) ──
    async convertSource(sourcePath: string): Promise<void> {
        trace("convert", "source: " + sourcePath);
        const settings = this.settings;
        const data = await this.app.vault.adapter.readBinary(sourcePath);
        const doc = await openPdf(data);
        const pagesTotal = doc.numPages;
        const pageItems: TextItem[][] = [];
        for (let p = 1; p <= pagesTotal; p++) {
            pageItems.push(await pageText(doc, p));
        }
        const textLayerVerified = pageItems.some(items => items.length > 0);
        trace("pdfjs", `pages=${pagesTotal}; text-layer=${textLayerVerified}`);
        const stem = noteBasename(sourcePath);

        // Born-digital: text layer verified → full-stop conversion.
        if (textLayerVerified) {
            const dir = settings.placeAsSibling
                ? (sourcePath.split("/").length > 1 ? sourcePath.split("/").slice(0, -1).join("/") : "")
                : settings.outputFolder;
            const existsCache = new Map<string, boolean>();
            for (let i = 0; i < 12; i++) {
                const name = i === 0 ? `${stem}.md` : `${stem} ${i}.md`;
                const path = dir === "" ? name : `${dir}/${name}`;
                existsCache.set(path, await this.app.vault.adapter.exists(path));
            }
            const exists = (path: string) => existsCache.get(path) ?? false;
            const conv = buildConvertedNote({
                sourcePath,
                pageItems,
                outputFolder: settings.outputFolder,
                placeAsSibling: settings.placeAsSibling,
                conflictPolicy: settings.conflictPolicy,
                exists,
                convertedAt: new Date().toISOString(),
                confidence: null,
            });
            try { await this.app.vault.adapter.mkdir(dir); } catch { /* exists */ }
            await this.app.vault.adapter.write(conv.outPath, conv.noteText);
            this.queue = this.queue.filter(j => j.id !== sourcePath);
            await this.writeQueueState();
            new Notice(`Converted ${sourcePath} → ${conv.outPath}`);
            return;
        }

        // OCR floor path — the run is a persisted job BEFORE the first page: a dead leg or a
        // kill mid-run leaves an item that "Heimdall: Resume pending conversions" retries,
        // never one that evaporates (S4.1's Pass-when names it).
        new Notice("Heimdall: text layer empty — OCR floor path");
        const pages: PageResult[] = [];
        const attachments: Array<{ path: string; bytes: Uint8Array }> = [];
        const dir = settings.placeAsSibling
            ? (sourcePath.split("/").length > 1 ? sourcePath.split("/").slice(0, -1).join("/") : "")
            : settings.outputFolder;
        try { await this.app.vault.adapter.mkdir(dir); } catch { /* exists */ }
        const outPath = dir === "" ? `${stem}.md` : `${dir}/${stem}.md`;
        const existing = this.queue.find(j => j.id === sourcePath);
        let job: Job = existing !== undefined
            ? { ...existing, status: "running" }
            : { id: sourcePath, sourcePath, outPath, pagesTotal, pagesDone: [], error: null, status: "running", startedAt: new Date().toISOString() };
        this.queue = this.queue.map(j => j.id === sourcePath ? job : j)
            .concat(existing !== undefined ? [] : [job]);
        await this.writeQueueState();
        trace("convert", `job persisted for resume (pages ${pagesTotal})`);
        // Resume skips completed pages (checkpoint law): a killed or failed run replays at most
        // one page — the completed ones are already in pagesDone and in the assembled note.
        const plan = resumePlan(job);
        job.pagesDone.forEach(r => pages.push(r));

        const candidates = settings.candidates ?? [];
        const firstCandidate = candidates[0] ?? null;

        // A leg that fails writes nothing and keeps the item: status "failed" + the reason,
        // so the persist Notice and the persisted job say the same thing.
        const persistFailure = async (page: number | null, reason: string): Promise<void> => {
            const failed: Job = { ...job, status: "failed", error: { page, reason } };
            this.queue = this.queue.map(j => j.id === sourcePath ? failed : j);
            await this.writeQueueState();
            trace("convert", `failure persisted (page ${page ?? "-"}: ${reason})`);
            new Notice(`Heimdall: ${page === null ? "conversion" : `p${page}`} — ${reason}. No note written; the job persists as failed — "Heimdall: Resume pending conversions" retries it.`);
        };

        for (const p of plan) {
            const start = Date.now();
            const scale = scaleFor(settings.dpi.ocr);
            const { canvas, width, height } = await renderPage(doc, p, scale);
            const { pixels } = canvasGrayscale(canvas);
            const className: ContentClass = classify(pixels, width, height, false);
            const wordEstimate = pixels.reduce((acc, v) => acc + (v < 128 ? 1 : 0), 0) / 36;
            const imageTokensCount = Math.ceil(width / 28) * Math.ceil(height / 28);
            const ladder = ladderFor(className, firstCandidate !== null, true, wordEstimate <= 400 && imageTokensCount <= settings.dpi.vlmLongEdge * 4);
            const firstEngine = firstHealthy(ladder, { "vlm": firstCandidate !== null, "ocr-server": firstCandidate !== null, "tesseract-fast": true, "tesseract-best": true });
            const enginesTried: EngineId[] = [];

            // ── M5 VLM dispatch leg ─────────────────────────────────────
            if (firstEngine === "vlm" && firstCandidate !== null) {
                try {
                    const { replyText, replyChars } = await sendVlm(firstCandidate as { endpoint: string; model: string; kind: "vlm" | "ocr-server" }, canvasBase64(canvas), wordEstimate, firstCandidate.model ?? "eng");
                    const lie = sanityCheck(wordEstimate, replyChars);
                    if (lie === "lie") {
                        // Re-route to tesseract-best (floor) — log the catch
                        enginesTried.push("vlm");
                        const floor = await this.floorTesseract(this.app.vault, p, className, canvas, settings);
                        if (floor === null) {
                            await persistFailure(p, "floor re-route failed");
                            return;
                        }
                        pages.push(floor);
                        job = appendCheckpoint(job, floor);
                        await this.writeQueueState();
                        console.log(logLine({ page: p, contentClass: className, engines: ["vlm", floor.engine], medianConf: floor.medianConf, words: floor.words, elapsedMs: Date.now() - start }));
                        continue;
                    }
                    const textOut = ligatureClean(dehyphenate(replyText));
                    const wordsCount = textOut.trim().split(/\s+/).filter(Boolean).length;
                    const vlmResult: PageResult = { page: p, text: textOut, engine: "vlm", escalations: [], medianConf: null, words: wordsCount };
                    pages.push(vlmResult);
                    enginesTried.push("vlm");
                    console.log(logLine({ page: p, contentClass: className, engines: ["vlm"], medianConf: null, words: wordsCount, elapsedMs: Date.now() - start }));
                    // M4 attachment: hash-named png from the canvas (smoke leg)
                    const png = canvasPngBytes(canvas);
                    if (png !== null) {
                        attachments.push({ path: `${dir}/assets/${embedPath(png).split("/")[1]}`, bytes: png });
                    }
                    // Checkpoint the moment the page completes — a kill mid-run loses ≤1 page.
                    job = appendCheckpoint(job, vlmResult);
                    await this.writeQueueState();
                    continue;
                } catch (e) {
                    console.error(`vlm send failed p${p}:`, e);
                }
            }

            // ── M2 tesseract floor leg ───────────────────────────────────
            const floor = await this.floorTesseract(this.app.vault, p, className, canvas, settings);
            if (floor === null) {
                // A dead floor leg is not a page: nothing is written, the item persists.
                await persistFailure(p, "tesseract floor unavailable");
                return;
            }
            pages.push(floor);
            enginesTried.push(floor.engine);
            console.log(logLine({ page: p, contentClass: className, engines: enginesTried, medianConf: floor.medianConf, words: floor.words, elapsedMs: Date.now() - start }));
            const png = canvasPngBytes(canvas);
            if (png !== null) {
                attachments.push({ path: `${dir}/assets/${embedPath(png).split("/")[1]}`, bytes: png });
            }
            // Checkpoint the moment the page completes — a kill mid-run loses ≤1 page.
            job = appendCheckpoint(job, floor);
            await this.writeQueueState();
        }

        // Write hash-named attachments (M4) — smoke leg
        for (const a of attachments) {
            try { await this.app.vault.adapter.mkdir(`${dir}/assets`); } catch { /* exists */ }
            await this.app.vault.adapter.writeBinary(a.path, a.bytes.buffer as ArrayBuffer);
        }

        // Write the assembled note — provenance receipts ride the OCR path too (S5.1: the
        // frontmatter carries source/when/pages/engines-per-page/confidence, same shape as
        // the born-digital path's buildConvertedNote).
        pages.sort((a, b) => a.page - b.page);
        const confs = pages.map(pg => pg.medianConf).filter((c): c is number => c !== null);
        const provenance: Provenance = {
            sourcePath,
            convertedAt: new Date().toISOString(),
            pages: pagesTotal,
            enginesPerPage: pages.map(pg => pg.engine),
            confidence: confs.length > 0 ? Math.round(confs.reduce((a, c) => a + c, 0) / confs.length) : null,
        };
        const assetRel = attachments.map(a => embedPath(a.bytes));
        const noteText = renderFrontmatter(provenance, provenance.enginesPerPage)
            + "\n\n" + assembleNoteBody(pages.map(pg => pg.text))
            + (assetRel.length ? "\n" + assetRel.map(p => `![[${p}]]`).join("\n") : "");
        await this.app.vault.adapter.write(outPath, noteText);
        this.queue = this.queue.filter(j => j.id !== sourcePath);
        await this.writeQueueState();
        new Notice(`Converted ${sourcePath} → ${outPath} (OCR floor — runtime legs in place)`);
    }


    // M2 tesseract floor retry — real spawn legs (HD14 amendment 2026-12-27; HD20 honesty,
    // 2026-12-28): a failed leg is NULL, not a PageResult-shaped lie. The caller persists the
    // job and writes no note; the old `{text:"", engine:"pdfjs"}` row is exactly what made S8.1
    // see a "converted" note with no results in it.
    // text and medianConf are the worker's own numbers — nothing is faked here anymore.
    async floorTesseract(vault: { configDir: string; adapter: { readBinary: (p: string) => Promise<ArrayBuffer> } },
                        page: number, className: ContentClass, canvas: HTMLCanvasElement,
                        settings: HeimdallSettings): Promise<PageResult | null> {
        const tess = await bootstrapTesseractReal(vault, "eng-best", className === "sparse" ? 6 : 3);
        if (tess === null) {
            new Notice(`Heimdall: p${page} — tesseract worker unavailable (spawn failed)`);
            return null;
        }
        const png = canvasPngBytes(canvas);
        if (png === null) {
            new Notice(`Heimdall: p${page} — PNG raster failed`);
            return null;
        }
        const recog = await recognizeTesseract(tess.worker, png);
        if (recog === null) {
            new Notice(`Heimdall: p${page} — tesseract recognize failed`);
            return null;
        }
        const conf = Math.round(recog.confidence);
        const textOut = ligatureClean(dehyphenate(recog.text));
        const wordsCount = textOut.trim().split(/\s+/).filter(Boolean).length;
        const marked = settings.confidenceMarking ? markLowConfidence(textOut.split(/\s+/).filter(Boolean).map(w => ({ word: w, conf })), settings.confidenceThreshold) : textOut;
        const escalated = escalateProbe("tesseract-best", conf, settings.confidenceThreshold, false);
        const finalEngine: EngineId = escalated.final === "tesseract-fast" ? "tesseract-fast" : "tesseract-best";
        return { page, text: marked, engine: finalEngine, escalations: escalated.escalations as EngineId[], medianConf: conf, words: wordsCount };
    }
    async convertFolder(folder: TFolder): Promise<void> {
        const settings = this.settings;
        const pdfs: TFile[] = [];
        const walk = (dir: TFolder) => {
            for (const file of dir.children ?? []) {
                const leaf = file;
                if (leaf instanceof TFolder) {
                    if (settings.folderRecursion) walk(leaf as TFolder);
                    continue;
                }
                if (leaf instanceof TFile && leaf.path.toLowerCase().endsWith(".pdf")) pdfs.push(leaf as TFile);
            }
        };
        walk(folder);
        for (const f of pdfs) {
            try { await this.convertSource(f.path); } catch (e) { console.error(e); }
        }
    }

    async onunload() {
        await this.writeQueueState();
        trace("unload", `queue persisted (${this.queue.length} jobs)`);
    }

    queuePath(): string {
        return `${this.app.vault.configDir}/plugins/heimdall/queue.json`;
    }

    async readQueueState(): Promise<string> {
        try {
            return await this.app.vault.adapter.read(this.queuePath());
        } catch {
            return "";
        }
    }

    async writeQueueState(): Promise<void> {
        try {
            await this.app.vault.adapter.mkdir(`${this.app.vault.configDir}/plugins/heimdall`);
        } catch { /* exists */ }
        await this.app.vault.adapter.write(this.queuePath(), serializeQueue(this.queue));
    }

    async updateSettings(patch: Partial<HeimdallSettings>): Promise<void> {
        this.settings = normalizeSettings({ ...this.settings, ...patch });
        await this.saveData(this.settings);
    }
}

class HeimdallSettingsTab extends PluginSettingTab {
    plugin: Heimdall;

    constructor(app: App, plugin: Heimdall) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        const { containerEl } = this;
        containerEl.empty();
        const s = this.plugin.settings;

        new Setting(containerEl)
            .setName("Output folder")
            .setDesc("Default destination for converted notes.")
            .addText(t => t.setValue(s.outputFolder).onChange(async v => {
                await this.plugin.updateSettings({ outputFolder: v });
                this.display();
            }));

        new Setting(containerEl)
            .setName("Place note as sibling of the source")
            .setDesc("Scanned PDF and its textual twin, adjacent — tidy for archives.")
            .addToggle(t => t.setValue(s.placeAsSibling).onChange(async v => {
                await this.plugin.updateSettings({ placeAsSibling: v });
            }));

        new Setting(containerEl)
            .setName("Conflict policy")
            .setDesc("Existing note: append a numbered version, or overwrite.")
            .addDropdown(d => d
                .addOption("append", "Append version")
                .addOption("overwrite", "Overwrite")
                .setValue(s.conflictPolicy)
                .onChange(async v => {
                    await this.plugin.updateSettings({ conflictPolicy: v as "append" | "overwrite" });
                }));

        new Setting(containerEl)
            .setName("Confidence marking")
            .setDesc("Wrap low-confidence OCR runs in ==highlights== — visible suspicion beats silent garbage.")
            .addToggle(t => t.setValue(s.confidenceMarking).onChange(async v => {
                await this.plugin.updateSettings({ confidenceMarking: v });
            }));

        new Setting(containerEl)
            .setName("Confidence threshold")
            .setDesc("Median word confidence below this escalates the page and marks it.")
            .addSlider(sl => sl
                .setLimits(0, 100, 5)
                .setValue(s.confidenceThreshold)
                .onChange(async (v: number) => {
                    await this.plugin.updateSettings({ confidenceThreshold: v });
                }));

        new Setting(containerEl)
            .setName("Queue concurrency")
            .setDesc("Local tenants share VRAM — courtesy is the resource. Ceiling 2.")
            .addDropdown(d => d
                .addOption("1", "Serial")
                .addOption("2", "Small batch")
                .setValue(String(s.maxConcurrency))
                .onChange(async v => {
                    await this.plugin.updateSettings({ maxConcurrency: Number(v) });
                }));

        new Setting(containerEl)
            .setName("Folder recursion")
            .setDesc("Folder conversion recurses into subfolders. Off by default — surprise recursive scans are unfriendly.")
            .addToggle(t => t.setValue(s.folderRecursion).onChange(async v => {
                await this.plugin.updateSettings({ folderRecursion: v });
            }));

        new Setting(containerEl)
            .setName("Paste/drop OCR")
            .setDesc("Offer OCR on pasted/dropped images. Clipboard autonomy defaults off.")
            .addToggle(t => t.setValue(s.pasteDropOcr).onChange(async v => {
                await this.plugin.updateSettings({ pasteDropOcr: v });
            }));

        new Setting(containerEl)
            .setName("Rasterization DPI")
            .setDesc("OCR / neural / VLM long-edge. pdfjs renders at scale = DPI/72 — the 72 default is the silent killer.")
            .addText(t => t.setValue(String(s.dpi.ocr)).onChange(async v => {
                await this.plugin.updateSettings({ dpi: { ...s.dpi, ocr: Number(v) } });
                this.display();
            }))
            .addText(t => t.setValue(String(s.dpi.neural)).onChange(async v => {
                await this.plugin.updateSettings({ dpi: { ...s.dpi, neural: Number(v) } });
                this.display();
            }))
            .addText(t => t.setValue(String(s.dpi.vlmLongEdge)).onChange(async v => {
                await this.plugin.updateSettings({ dpi: { ...s.dpi, vlmLongEdge: Number(v) } });
                this.display();
            }));

        new Setting(containerEl)
            .setName("Language packs — shipped set state")
            .setDesc("eng-fast + eng-best (adr-01): each shipped pack reads installed or not installed — measured against the declared content pins at load, never a silent half-state.")
            // HD19 Shape 1 (2026-12-28): the state rides the PLACEHOLDER — a disabled text
            // input's setValue renders blank at the surface (measured in the pane), so the old
            // row was GNDN. Whether a disabled input shows its placeholder is runtime truth,
            // smoke's measurement (obsidian.d.ts:1243 setDisabled / :1263 setPlaceholder give
            // no rendering semantics); Shape 2 is the fallback if this measures blank.
            .addText(t => t.setPlaceholder(
                this.plugin.langPackState.map(p => `${p.id} — ${p.intact ? "installed" : "not installed"}`).join(", ")
                || "not verified — vendored install incomplete",
            ).setDisabled(true));

        new Setting(containerEl)
            .setName("Strip confidence marks — hotkey")
            .setDesc("Optional binding for the palette command. Unset by default (adr-01 item 5).")
            .addText(t => t.setValue(s.stripMarksHotkey).onChange(async v => {
                await this.plugin.updateSettings({ stripMarksHotkey: v });
            }));

        new Setting(containerEl)
            .setName("Endpoint candidates (ordered ladder)")
            .setDesc("One per line: kind endpoint model — kind is vlm or ocr-server (OpenAI-compatible doors); first healthy candidate wins the route, the tesseract floor stays local (Blueprint §5.2). Malformed lines are dropped per field, never a throw.")
            .addTextArea(t => t.setValue(
                s.candidates.map(c => `${c.kind} ${c.endpoint} ${c.model}`).join("\n"),
            ).onChange(async v => {
                await this.plugin.updateSettings({ candidates: parseOcrCandidateLines(v) });
            }));

        // HD17 (2026-12-28): Models section — select-then-refresh. Toggles mark groups (persisted);
        // the button overwrites the selected groups' declared paths with fresh bytes and
        // re-verifies the WHOLE declared set — loud COMPLETE/INCOMPLETE verdict, never a silent skip.
        new Setting(containerEl)
            .setName("Re-vendor selected: worker script")
            .setDesc("Check to include worker.min.js in the refresh.")
            .addToggle(t => t.setValue(s.revendor.worker).onChange(async v => {
                await this.plugin.updateSettings({ revendor: { ...s.revendor, worker: v } });
            }));

        new Setting(containerEl)
            .setName("Re-vendor selected: core wasm pairs")
            .setDesc("Check to include all six declared tesseract-core pairs in the refresh.")
            .addToggle(t => t.setValue(s.revendor.core).onChange(async v => {
                await this.plugin.updateSettings({ revendor: { ...s.revendor, core: v } });
            }));

        new Setting(containerEl)
            .setName("Re-vendor selected: language packs")
            .setDesc("Check to include eng-fast/eng-best traineddata in the refresh.")
            .addToggle(t => t.setValue(s.revendor.langs).onChange(async v => {
                await this.plugin.updateSettings({ revendor: { ...s.revendor, langs: v } });
            }));

        new Setting(containerEl)
            .setName("Re-vendor now (selected groups)")
            .setDesc("Fresh bytes for the checked groups, then re-verify the whole declared set — the verdict is loud.")
            .addButton(b => b
                .setButtonText("Re-vendor now")
                .setIcon("refresh")
                .onClick(async () => {
                    const sel = this.plugin.settings.revendor;
                    const groups: Array<"worker" | "core" | "langs"> = [];
                    if (sel.worker) groups.push("worker");
                    if (sel.core) groups.push("core");
                    if (sel.langs) groups.push("langs");
                    if (groups.length === 0) { new Notice("Heimdall: re-vendor — nothing selected."); return; }
                    const verdict = await revendorAssets(this.app.vault, groups);
                    const what = verdict.refreshed.join(", ");
                    if (verdict.complete) new Notice(`Heimdall: re-vendor COMPLETE — ${verdict.refreshed.length} refreshed (${what}); whole declared set intact.`);
                    else new Notice(`Heimdall: re-vendor INCOMPLETE — refreshed ${what}; still missing ${verdict.missing.join(", ") || "none"}, suspect ${verdict.suspect.join(", ") || "none"}.`);
                }));
    }
}

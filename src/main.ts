// main.ts — plugin wiring (M0): settings load/save, settings pane, queue persistence.
// Conversion verbs land with M1; nothing here interprets — Heimdall reports what he sees.
import { App, Plugin, PluginSettingTab, Setting } from "obsidian";
import { defaultSettings, normalizeSettings, type HeimdallSettings } from "./settings";
import { parseQueue, serializeQueue } from "./queue/state";
import type { Job } from "./core/types";

export default class Heimdall extends Plugin {
    settings: HeimdallSettings = defaultSettings();
    queue: Job[] = [];

    async onload() {
        this.settings = normalizeSettings(await this.loadData());
        this.queue = parseQueue(await this.readQueueState());
        this.addSettingTab(new HeimdallSettingsTab(this.app, this));
    }

    async onunload() {
        // checkpoint law: current queue state survives the plugin session (Blueprint §8)
        await this.writeQueueState();
    }

    // Persistence law (adr-01 item 2): plugin dir — never a vault note (Muninn must not
    // index machine bookkeeping), never plugin data.json.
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
        } catch {
            // dir already exists — tolerated, never fatal
        }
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
            .setName("Language packs")
            .setDesc(`Installed: ${s.langs.join(", ")}. Shipped set is eng-fast + eng-best (adr-01); missing languages read "not installed", never "broken".`)
            .addText(t => t.setValue(s.langs.join(", ")).setDisabled(true));

        new Setting(containerEl)
            .setName("Strip confidence marks — hotkey")
            .setDesc("Optional binding for the palette command. Unset by default (adr-01 item 5).")
            .addText(t => t.setValue(s.stripMarksHotkey).onChange(async v => {
                await this.plugin.updateSettings({ stripMarksHotkey: v });
            }));

        new Setting(containerEl)
            .setName("Endpoint candidates")
            .setDesc("External OCR/VLM candidates (OpenAI-compatible, local doors) arrive with M3 — settings schema already carries the ordered ladder.")
            .addText(t => t.setValue(String(s.candidates.length)).setDisabled(true));
    }
}

// hd-f09.ts — M2 tesseract seam: call-config resolution, lang paths, pack validation (Blueprint §4.2).
import { buildTessCallConfig, isPackCompatible, langPath, roleForClass, pluginDir, tessCorePath, tessLangPath, tessWorkerPath } from "../engines/tesseract";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

// call-config: lang + psm + tessName; default AUTO
const auto = buildTessCallConfig("eng-fast");
check("config.lang", auto.lang === "eng-fast");
check("config.psm-default", auto.psm === 3);
check("config.tessName", auto.tessName === "eng-fast");
const block = buildTessCallConfig("eng-best", 6);
check("config.psm-6", block.psm === 6);
check("config.tessName-best", block.tessName === "eng-best");

// pack compatibility: matching versions OK, mismatch stale
check("pack.ok", isPackCompatible({ id: "eng-fast", traineddataVersion: 4, coreVersion: 4 }));
check("pack.stale", !isPackCompatible({ id: "eng-best", traineddataVersion: 4, coreVersion: 3 }));

// lang path: installed langs resolve, uninstalled null
check("path.fast", langPath(["eng-fast", "eng-best"], "eng-fast") === "langs/eng-fast.traineddata");
check("path.miss", langPath(["eng-fast"], "eng-best") === null);

// role: dense → best, sparse → fast (never global)
check("role.dense", roleForClass("dense") === "eng-best");
check("role.sparse", roleForClass("sparse") === "eng-fast");

// Option B plugin-dir asset paths: vendored under .obsidian/plugins/heimdall/
check("dir.root", pluginDir(".obsidian") === ".obsidian/plugins/heimdall");
check("core", tessCorePath(".obsidian") === ".obsidian/plugins/heimdall/core");
check("lang.fast", tessLangPath(".obsidian", "eng-fast") === ".obsidian/plugins/heimdall/langs/eng-fast.traineddata");
check("lang.best", tessLangPath(".obsidian", "eng-best") === ".obsidian/plugins/heimdall/langs/eng-best.traineddata");
check("worker", tessWorkerPath(".obsidian") === ".obsidian/plugins/heimdall/worker.min.js");

if (fails.length > 0) { console.log(`RED hd-f09: ${fails.join(", ")}`); process.exitCode = 1; }
else { console.log("GREEN hd-f09"); }

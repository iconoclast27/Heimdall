// esbuild.config.mjs — Heimdall plugin bundle
import esbuild from "esbuild";
import process from "node:process";
import { readFileSync } from "node:fs";

const prod = process.argv.includes("production");

// blob-URL worker lore (family pattern, fourth consumer): pdf.worker.min.mjs rides the bundle
// as a string constant; engines/pdfjs.ts bootstraps it as URL.createObjectURL(new Blob(...)).
const pdfWorkerText = {
    name: "pdf-worker-text",
    setup(build) {
        build.onResolve({ filter: /^pdf-worker-text$/ }, args => ({ path: args.path, namespace: "pdf-worker" }));
        build.onLoad({ filter: /^pdf-worker-text$/, namespace: "pdf-worker" }, () => ({
            contents: `export const WORKER_SRC = ${JSON.stringify(readFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "utf8"))};`,
            loader: "js",
        }));
    },
};

const tesseractBrowserOnly = {
    name: "tesseract-browser-only",
    setup(build) {
        // tesseract.js `main` (src/index.js) is the NODE entry: top-level requires of
        // worker_threads/fs/node-fetch would die at bundle init inside Obsidian. Types stay
        // the package-root d.ts (tsc resolves src/index.d.ts via the types field); esbuild
        // gets the webpack BROWSER build instead — measured 2026-12-27: zero node legs in
        // dist/tesseract.min.js, blob+importScripts spawn legs present.
        build.onResolve({ filter: /^tesseract\.js$/ }, () => ({ path: `${process.cwd()}/node_modules/tesseract.js/dist/tesseract.min.js` }));
    },
};

const context = await esbuild.context({
    entryPoints: ["src/main.ts"],
    bundle: true,
    format: "cjs",
    target: "es2022",
    platform: "browser",
    external: ["obsidian", "crypto", "fs", "path", "os", "module", "node:*", "http", "https", "stream", "url", "buffer", "util", "zlib", "net", "tls", "dns", "querystring", "events", "string_decoder"],
    plugins: [pdfWorkerText, tesseractBrowserOnly],
    outfile: "main.js",
    sourcemap: prod ? false : "inline",
    minify: prod,
    logLevel: "info",
});

if (prod) {
    await context.rebuild();
    process.exit(0);
} else {
    await context.watch();
}

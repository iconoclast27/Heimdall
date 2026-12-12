// Shim for the esbuild-injected worker source (esbuild.config.mjs "pdf-worker-text" plugin):
// pdf.worker.min.mjs rides the bundle as a string constant; engines/pdfjs.ts bootstraps it
// via URL.createObjectURL(new Blob(...)) at runtime — the blob-URL worker pattern (family lore).
declare module "pdf-worker-text" {
    export const WORKER_SRC: string;
}

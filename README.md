# Heimdall

**Heimdall is the watcher — the eyes, the one organ that never sleeps.** He sees a hundred leagues by day and night alike, watches the boundary (Bifröst), and reports what he observes — converted text, delivered into the vault. He reports, he does not interpret: he never summarizes, explains, or asks questions of the documents he sees — that belongs to Huginn. He is **standalone** by design, speaking to you and not to the other gods; converted notes are ordinary files, exactly what Muninn eats — and words ride Bragi's voice when they need to be spoken. Heimdall supplements the collective capability: the watcher at the boundary, whose text feeds the memory, the thought, and the speech of the whole family.

## Current status

Heimdall is a standalone plugin — no public API, no sibling contracts (the family communicates through the vault itself). Converted notes are plain Obsidian files that Muninn indexes and Bragi speaks when the moment calls for speech.

Non-goals (v1): no interpretation/summarization/Q&A over documents, no sibling contracts, no HEIC decoding, no hand-rolled OCR-layout → Markdown inference, no clipboard autonomy, no cloud requirement.

## Docs

- [`docs/Heimdall — Document Conversion Design Doc.md`](docs/Heimdall%20—%20Document%20Conversion%20Design%20Doc.md) — the design law of Heimdall (engine tiers, dispatcher, queue, tesseract floor).

## Build

```bash
npm install
npm run typecheck
npm run build
```

The production bundle is written to `main.js`.

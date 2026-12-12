// engines/vlm.ts — M3 OpenAI-VLM/OCR-server request seam (Blueprint §4.3/4.4).
// Pure: request-builder split from send; never executes the send.
import type { OcrCandidate } from "../core/types";

export const VERBATIM_PROMPT = "Transcribe this page verbatim. Preserve reading order. Output text only. Do not summarize, comment, or skip content.";

// Image tokens: ceil(w/28) * ceil(h/28) at the send-size raster (divisor tunable per host, default 28).
export function imageTokens(width: number, height: number, divisor: number = 28): number {
    return Math.ceil(width / divisor) * Math.ceil(height / divisor);
}

// VLM fitness gate (absolute rule, Blueprint §7.3): wordEstimate ≤ 400 and imageTokens ≤ budget.
export function passesVlmGate(
    wordEstimate: number,
    width: number,
    height: number,
    budget: number,
    divisor: number = 28,
): boolean {
    return wordEstimate <= 400 && imageTokens(width, height, divisor) <= budget;
}

// The request seam: body is /v1/chat/completions — one image_url base64 part + the verbatim prompt text part.
// max_tokens derives from the word-mass estimate (expected chars ≈ wordEstimate × 6; ~3 chars/token).
// temperature 0 always (contract enforcement).
export function buildChatRequest(
    candidate: OcrCandidate,
    imageBase64: string,
    wordEstimate: number,
    model: string,
): { url: string; body: Record<string, unknown> } {
    return {
        url: `${candidate.endpoint.replace(/\/$/, "")}/chat/completions`,
        body: {
            model,
            messages: [
                {
                    role: "user",
                    content: [
                        { type: "text", text: VERBATIM_PROMPT },
                        { type: "image_url", image_url: { url: `data:image/jpeg;base64,${imageBase64}` } },
                    ],
                },
            ],
            max_tokens: Math.max(1, Math.ceil((wordEstimate * 6) / 3)),
            temperature: 0,
        },
    };
}

// Dense-row fitness (§7): applies to healthy server candidates; outranks tesseract for dense pages.
export function denseRowFit(wordEstimate: number, imageTokens: number, budget: number): boolean {
    return wordEstimate <= 400 && imageTokens <= budget;
}

/**
 * Read-aloud from the server, for devices with no Bulgarian (or English) voice of their own. Gemini's TTS model
 * detects the language of the text itself, so one voice serves both languages. Pure: no network, no database.
 *
 * Bulgarian is in the model's language table (Gemini API docs, speech generation, checked 2026-11-29). The
 * model name can be changed with GEMINI_TTS_MODEL when Google renames it.
 */

export const SPEECH_MAX_CHARS = 3000;
export const SPEECH_VOICE = "Kore";
export const SPEECH_MODEL = "gemini-3.8-flash-tts";
export const SPEECH_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
/** Known TTS model names, tried after the configured one if Google answers that the model is unknown or busy. */
const SPEECH_FALLBACKS = ["gemini-3.1-flash-tts-preview", "gemini-2.5-pro-preview-tts"];
/** Time allowed for one model attempt (the route has 60 s in all, so two attempts must fit). */
export const SPEECH_ATTEMPT_MS = 25_000;

/** The model names to try in order: GEMINI_TTS_MODEL when set, then the known ones, without repeats. */
export function speechModels(configured: string | undefined = process.env.GEMINI_TTS_MODEL): string[] {
  return [...new Set([configured?.trim(), SPEECH_MODEL, ...SPEECH_FALLBACKS].filter((m): m is string => Boolean(m)))];
}

/** The request body for one read-aloud. */
export function speechRequest(text: string, model = process.env.GEMINI_TTS_MODEL?.trim() || SPEECH_MODEL) {
  return {
    model,
    input: [{ type: "user_input", content: [{ type: "text", text }] }],
    response_format: { type: "audio" },
    generation_config: { speech_config: [{ voice: SPEECH_VOICE }] },
  };
}

/** A text the server will read: not empty and not longer than the limit. */
export function readableText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > SPEECH_MAX_CHARS) return null;
  return text;
}

/** Mono, 16-bit little-endian PCM as WAV: the header is 44 bytes. */
export function wavFromPcm(pcm: Uint8Array, sampleRate = 24_000): Uint8Array {
  const out = new Uint8Array(44 + pcm.byteLength);
  const view = new DataView(out.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + pcm.byteLength, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per frame
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, "data");
  view.setUint32(40, pcm.byteLength, true);
  out.set(pcm, 44);
  return out;
}

function base64ToBytes(data: string): Uint8Array {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** The first audio payload in an interaction answer, as WAV bytes (raw PCM gets a header), or null. */
export function audioFromInteraction(body: unknown): Uint8Array | null {
  const found: string[] = [];
  // an audio part: its own mime type says so, or its type is audio, or it sits under an "output_audio" key
  const visit = (node: unknown, depth: number, key = "") => {
    if (depth > 8 || found.length > 0 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1, key);
      return;
    }
    const record = node as Record<string, unknown>;
    const isAudio = String(record.mime_type ?? "").startsWith("audio/") || record.type === "audio" || key === "output_audio";
    if (isAudio && typeof record.data === "string" && record.data.length > 0) {
      found.push(record.data);
      return;
    }
    for (const [name, value] of Object.entries(record)) visit(value, depth + 1, name);
  };
  visit(body, 0);
  const data = found[0];
  if (!data) return null;
  const bytes = base64ToBytes(data);
  const isWav = bytes.byteLength > 4 && String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "RIFF";
  return isWav ? bytes : wavFromPcm(bytes);
}

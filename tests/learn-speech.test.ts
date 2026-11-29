import { describe, expect, it } from "vitest";
import { audioFromInteraction, readableText, speechRequest, SPEECH_MAX_CHARS, SPEECH_MODEL, SPEECH_VOICE, wavFromPcm } from "@/lib/learn/speech";

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));

describe("read-aloud request", () => {
  it("sends the text as one user input, asks for audio and names the voice", () => {
    const body = speechRequest("Здравей", "gemini-test-tts");
    expect(body).toEqual({
      model: "gemini-test-tts",
      input: [{ type: "user_input", content: [{ type: "text", text: "Здравей" }] }],
      response_format: { type: "audio" },
      generation_config: { speech_config: [{ voice: SPEECH_VOICE }] },
    });
    expect(speechRequest("x").model).toBe(SPEECH_MODEL);
  });

  it("accepts only a non-empty text within the limit", () => {
    expect(readableText("  урок  ")).toBe("урок");
    expect(readableText("   ")).toBeNull();
    expect(readableText(42)).toBeNull();
    expect(readableText("a".repeat(SPEECH_MAX_CHARS))).not.toBeNull();
    expect(readableText("a".repeat(SPEECH_MAX_CHARS + 1))).toBeNull();
  });
});

describe("audio from the answer", () => {
  it("wraps raw 24 kHz PCM in a WAV header", () => {
    const pcm = new Uint8Array([1, 0, 2, 0, 3, 0, 4, 0]);
    const wav = wavFromPcm(pcm);
    expect(wav.byteLength).toBe(44 + pcm.byteLength);
    expect(ascii(wav, 0, 4)).toBe("RIFF");
    expect(ascii(wav, 8, 12)).toBe("WAVE");
    const view = new DataView(wav.buffer);
    expect(view.getUint32(24, true)).toBe(24_000);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(40, true)).toBe(pcm.byteLength);
    expect(wav.slice(44)).toEqual(pcm);
  });

  it("takes the audio from output_audio and keeps an answer that is already a WAV", () => {
    const pcm = new Uint8Array([9, 0, 8, 0]);
    const raw = audioFromInteraction({ output_audio: { data: b64(pcm) } });
    expect(raw && ascii(raw, 0, 4)).toBe("RIFF");
    const wav = wavFromPcm(pcm);
    const kept = audioFromInteraction({ steps: [{ content: [{ type: "audio", mime_type: "audio/wav", data: b64(wav) }] }] });
    expect(kept).toEqual(wav);
  });

  it("gives nothing when the answer holds no audio", () => {
    expect(audioFromInteraction({ status: "completed", steps: [{ content: [{ type: "text", text: "hi" }] }] })).toBeNull();
    expect(audioFromInteraction(null)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { SPEECH_MODEL, speechModels, wavFromPcm } from "@/lib/learn/speech";

describe("the read-aloud model names", () => {
  it("tries the configured model first, then the known ones, without repeats", () => {
    expect(speechModels("my-tts-model")).toEqual(["my-tts-model", SPEECH_MODEL, "gemini-3.1-flash-tts-preview", "gemini-2.5-pro-preview-tts"]);
    expect(speechModels(SPEECH_MODEL)[0]).toBe(SPEECH_MODEL);
    expect(new Set(speechModels(SPEECH_MODEL)).size).toBe(speechModels(SPEECH_MODEL).length);
  });

  it("falls back to the known names when nothing is configured or the value is blank", () => {
    expect(speechModels(undefined)[0]).toBe(SPEECH_MODEL);
    expect(speechModels("   ")[0]).toBe(SPEECH_MODEL);
  });
});

describe("the silent WAV that unlocks the player", () => {
  it("is a valid 24 kHz mono 16-bit WAV of the length it promises", () => {
    const wav = wavFromPcm(new Uint8Array(4800));
    const view = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(view.getUint32(24, true)).toBe(24_000);
    expect(wav.byteLength).toBe(44 + 4800);
  });
});

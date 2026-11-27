import { describe, expect, it } from "vitest";
import { detectImageType } from "@/lib/image";

const bytes = (...v: number[]) => new Uint8Array(v);
const text = (s: string) => new TextEncoder().encode(s);

describe("detectImageType", () => {
  it("recognises JPEG, PNG and WebP by their first bytes", () => {
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))).toBe("image/jpeg");
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toBe("image/png");
    expect(detectImageType(new Uint8Array([...text("RIFF"), 1, 2, 3, 4, ...text("WEBP")]))).toBe("image/webp");
  });
  it("refuses SVG, HTML, scripts, executables and empty files", () => {
    for (const bad of ['<svg xmlns="http://www.w3.org/2000/svg"></svg>', "<html><script>alert(1)</script>", "<?xml version", "MZ\u0090\u0000", "GIF89a....", "%PDF-1.7...."]) {
      expect(detectImageType(text(bad)), bad).toBeNull();
    }
    expect(detectImageType(new Uint8Array())).toBeNull();
  });
  it("is not fooled by a RIFF file that is not WebP (a WAV or AVI)", () => {
    expect(detectImageType(new Uint8Array([...text("RIFF"), 1, 2, 3, 4, ...text("WAVE")]))).toBeNull();
  });
  it("needs the whole PNG signature", () => {
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x00, 0x0a, 0x1a, 0x0a))).toBeNull();
  });
});

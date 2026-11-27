/**
 * What an uploaded file really is, from its first bytes. A file's name and the type the browser reports
 * can both be faked, so the server looks at the content: only real JPEG, PNG and WebP images pass
 * (so no SVG, HTML or script dressed up as a picture).
 */
export type ImageType = "image/jpeg" | "image/png" | "image/webp";

/** Enough bytes to tell the three formats apart. */
export const IMAGE_HEAD_BYTES = 12;

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.slice(from, to));

export function detectImageType(b: Uint8Array): ImageType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 4) === "PNG" && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return "image/webp";
  return null;
}

export const IMAGE_EXTENSION: Record<ImageType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * The rules for a file the person uploads for the CV: the kind (from the name) must be TXT, DOCX or PDF, the content
 * must look like that kind (not just the name), and the size is capped. Pure: unit-tested (tests/cv-upload.test.ts).
 */
// server actions accept at most 3 MB per request (next.config.ts), so a file must stay below that with the form around it
export const CV_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
export const CV_UPLOAD_TEXT_MAX = 20_000;
export const CV_UPLOAD_LIMIT = 5;

export type UploadKind = "txt" | "docx" | "pdf";

export function kindFromName(name: string): UploadKind | null {
  const ext = name.trim().toLowerCase().split(".").pop();
  return ext === "txt" || ext === "docx" || ext === "pdf" ? ext : null;
}

function startsWith(bytes: Uint8Array, text: string): boolean {
  return text.length <= bytes.length && [...text].every((c, i) => bytes[i] === c.charCodeAt(0));
}

/** The content matches the kind: PDF starts with %PDF-, DOCX is a zip archive, TXT is UTF-8 text without binary bytes. */
export function looksLike(kind: UploadKind, bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  if (kind === "pdf") return startsWith(bytes, "%PDF-");
  if (kind === "docx") return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return !/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text);
  } catch {
    return false;
  }
}

/**
 * What an uploaded "LinkedIn Save to PDF" file really is, from its first bytes. The file name and the type the browser
 * reports can both be faked, so only the content counts: a PDF starts with "%PDF-" (same idea as src/lib/image.ts).
 * 2 MB is the limit because server actions accept 3 MB in total (next.config.ts), with the form around the file.
 */
export const PDF_MAX_BYTES = 2 * 1024 * 1024;

/** How many leading bytes are needed to recognise a PDF. */
export const PDF_HEAD_BYTES = 5;

const MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

export function isPdf(head: Uint8Array): boolean {
  return head.length >= MAGIC.length && MAGIC.every((byte, i) => head[i] === byte);
}

/** Why a file is refused, or null when it may go on: empty/missing, over the limit, or not a PDF by content. */
export function pdfProblem(size: number, head: Uint8Array): "empty" | "size" | "type" | null {
  if (!Number.isFinite(size) || size <= 0) return "empty";
  if (size > PDF_MAX_BYTES) return "size";
  return isPdf(head) ? null : "type";
}

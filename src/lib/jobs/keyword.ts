/** Longest search keyword we keep. It is sent to the actors and used as the shared cache key. */
export const MAX_KEYWORD_LENGTH = 80;
export const MIN_KEYWORD_LENGTH = 2;

/**
 * The cache key and the actor input for a search: trimmed, lower case, one space between words, no control or
 * zero-width characters, capped. "  Junior   DEVELOPER " and "junior developer" are the same search, so a
 * finished run is reused for both.
 */
export function normalizeKeyword(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .slice(0, MAX_KEYWORD_LENGTH * 4) // never normalise an unbounded string
    .normalize("NFKC")
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ") // control, zero-width and line-separator characters
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_KEYWORD_LENGTH)
    .trim();
}

/**
 * A keyword needs at least two characters, one of them a letter or digit: "." or " - " is refused instead of searching
 * for nothing, but "C#", "C++" and ".NET" (real searches on a developer board) pass. A single "r" does not.
 */
export function isUsableKeyword(normalized: string): boolean {
  return normalized.length >= MIN_KEYWORD_LENGTH && /[\p{L}\p{N}]/u.test(normalized);
}

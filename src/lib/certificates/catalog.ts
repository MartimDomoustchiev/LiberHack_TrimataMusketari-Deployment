import raw from "@/data/certificates.json";
import { parseCatalog, type Certificate } from "@/lib/certificates/schema";

/**
 * The curated catalog, read once through the zod schema. An entry that fails it is left out (see parseCatalog), so a
 * typo in the JSON can never put an unchecked link or a made-up certificate on screen. The tests assert that the
 * shipped file has no errors.
 */
const parsed = parseCatalog(raw);
if (parsed.errors.length > 0) console.error("[certificates] catalog entries left out:", parsed.errors.length);

export const CATALOG: readonly Certificate[] = parsed.entries;
export const CATALOG_ERRORS: readonly string[] = parsed.errors;

const BY_ID = new Map(CATALOG.map((c) => [c.id, c]));

/** One entry by id, or undefined: the only way an id from a form or from the AI becomes a certificate. */
export function findCertificate(id: string): Certificate | undefined {
  return BY_ID.get(id);
}

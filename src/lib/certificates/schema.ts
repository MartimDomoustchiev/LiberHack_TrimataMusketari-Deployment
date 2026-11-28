import { z } from "zod";
import { normalizeSkill } from "@/lib/compat/contracts-shim";
import { isAllowedIssuerUrl } from "@/lib/certificates/url";

export const CERT_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type CertLevel = (typeof CERT_LEVELS)[number];

/**
 * One entry of the curated catalog (`src/data/certificates.json`).
 * - `issuerUrl` is the issuer's OWN official page: https, on that issuer's allowed domains (see url.ts).
 * - `skills` are already normalized skill keys (so they match requirements by exact key).
 * - `price` is a short, language-neutral amount ("USD 100") or "" when it is not known: then the screen says
 *   "see the price on the official page". Never guess a price.
 * - `language` is the two-letter code of the language the exam or course is in.
 * - `verifiedAt` (YYYY-MM-DD) and `verifiedBy` stay null until a PERSON has checked the entry on the issuer's site.
 *   They are both set or both null.
 */
export const CertificateSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id is lowercase letters, digits and dashes").max(60),
    name: z.string().trim().min(3).max(120),
    issuer: z.string().trim().min(2).max(60),
    issuerUrl: z.string().trim().max(300),
    skills: z
      .array(z.string().trim().min(1).max(60))
      .min(1)
      .max(8)
      .refine((list) => list.every((s) => normalizeSkill(s) === s), "skills must already be normalized")
      .refine((list) => new Set(list).size === list.length, "skills must be unique"),
    level: z.enum(CERT_LEVELS),
    price: z.string().trim().max(60),
    language: z.string().regex(/^[a-z]{2}$/, "language is a two-letter code"),
    verifiedAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    verifiedBy: z.string().trim().min(2).max(80).nullable(),
  })
  .refine((e) => isAllowedIssuerUrl(e.issuerUrl, e.issuer), { message: "issuerUrl must be https on the issuer's own domain", path: ["issuerUrl"] })
  .refine((e) => (e.verifiedAt === null) === (e.verifiedBy === null), { message: "verifiedAt and verifiedBy are both set or both null", path: ["verifiedBy"] });

export type Certificate = z.infer<typeof CertificateSchema>;

export type CatalogParse = { entries: Certificate[]; errors: string[] };

/**
 * Reads the catalog file's content: `{ certificates: [...] }`. An entry that fails the schema (or repeats an id) is
 * left out and reported in `errors`, so one bad entry never takes the page down; the tests assert that the
 * shipped file has no errors.
 */
export function parseCatalog(raw: unknown): CatalogParse {
  const list = raw && typeof raw === "object" ? (raw as { certificates?: unknown }).certificates : undefined;
  if (!Array.isArray(list)) return { entries: [], errors: ["certificates is not a list"] };
  const entries: Certificate[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  list.forEach((item, index) => {
    const parsed = CertificateSchema.safeParse(item);
    if (!parsed.success) {
      const id = item && typeof item === "object" && typeof (item as { id?: unknown }).id === "string" ? (item as { id: string }).id : `#${index}`;
      errors.push(`${id}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "entry"} ${i.message}`).join("; ")}`);
      return;
    }
    if (seen.has(parsed.data.id)) {
      errors.push(`${parsed.data.id}: duplicate id`);
      return;
    }
    seen.add(parsed.data.id);
    entries.push(parsed.data);
  });
  return { entries, errors };
}

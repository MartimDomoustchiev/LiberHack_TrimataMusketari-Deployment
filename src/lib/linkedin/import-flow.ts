import { ApifyError } from "@/lib/apify/client";
import type { ProfileFacts } from "@/lib/linkedin/facts-types";
import type { SkillEvidence } from "@/lib/contracts";
import { factsToEvidence } from "@/lib/linkedin/facts-to-evidence";
import { cooldownHoursLeft, isMuchThinner } from "@/lib/linkedin/limits";
import { compareNames, type AccountName } from "@/lib/linkedin/name-match";
import { factsCounts, factsFromActorItems, hasUsefulFacts, profileNameFromItems, substanceCount, type FactsCounts } from "@/lib/linkedin/parse";
import { fillTexts, planProfileFill, type FillField, type ProfileFields, type ProfileFill } from "@/lib/linkedin/profile-fill";
import { sanitizeRaw } from "@/lib/linkedin/sanitize";
import { parseLinkedInUrl } from "@/lib/linkedin/url";

/**
 * The whole LinkedIn import as plain logic over an injected data layer (`ImportDeps`), so the rules are unit-tested
 * with mocks: no network, no database, no Next.js here. The server action (src/app/actions/career-linkedin.ts) wires
 * the real thing and turns each failure reason into a friendly message.
 *
 * Order, and why:
 *   1. a strict LinkedIn address (nothing is spent on junk)
 *   2. one import at a time per user (this process)
 *   3. read linkedin_imports: a missing table or an unreadable row refuses BEFORE Apify is called, so no money is spent
 *      on data that cannot be saved; a row younger than 24 h refuses too (one saved import per user per day)
 *   4. reserve the attempt under the personal and shared Apify limits before calling the actor, so an attempt that
 *      fails, finds nothing or cannot be saved still counts
 *   5. call the actor; any failure -> friendly message (never the error text, which could echo the input)
 *   6. parse; no real content (private profile, a bare headline) -> refuse WITHOUT saving, so a stub never wipes good
 *      data and does not start the daily cooldown; far less than the last import -> refuse too (the PDF stays possible)
 *   7. the name on the profile must be alike to the account name, or the person confirms it is theirs (soft check)
 *   8. save raw + facts, fill only EMPTY public fields (after moderation), replace the "linkedin" skill evidence
 * The PDF fallback is the same from step 7, but it is limited by the AI quota instead of the attempts: it costs no
 * scraping money, and it must still work right after a scrape that found nothing.
 */

export type LastImport =
  | {
      state: "ok";
      fetchedAt: string | null;
      /** How many content entries the stored import holds (substanceCount); absent or 0 = nothing stored to protect. */
      entries?: number;
    }
  | { state: "not-ready" }
  | { state: "error" };
export type Outcome = "ok" | "not-ready" | "error";
export type ImportRecord = { url: string; raw: unknown; facts: ProfileFacts; fetchedAt: string };
/** What reading a PDF gives: the facts, and the name it shows (compared with the account name, never stored). */
export type PdfRead = { facts: ProfileFacts; name: string };
/** Whether one more paid scrape may start. `limit` = the daily attempts are used up; the rest are "do not start it". */
export type ScrapeAttempt = { ok: true } | { ok: false; reason: "limit" | "busy" | "not-configured" | "not-ready" | "error" };

export type ImportDeps = {
  now(): Date;
  /** When the user last imported (own row, newest first). */
  lastImport(userId: string): Promise<LastImport>;
  /** The actor call. Throws on any failure. */
  fetchProfile(username: string): Promise<unknown[]>;
  /**
   * Records ONE paid attempt for the user and says whether it may go ahead. Called before the actor, and it must fail
   * closed: when the count cannot be read or written, the answer is "do not start".
   */
  takeScrapeAttempt(userId: string): Promise<ScrapeAttempt>;
  /** Gemini reads the PDF into facts. Throws when every model fails. */
  readPdf(bytes: Uint8Array): Promise<PdfRead>;
  takeQuota(userId: string): Promise<{ ok: true } | { ok: false; message: string }>;
  save(userId: string, record: ImportRecord): Promise<Outcome>;
  /** The user's three fillable fields as they are NOW (the actor takes a while: they may have typed something meanwhile). */
  readProfileFields(userId: string): Promise<ProfileFields | null>;
  /** True when moderation blocks any of the texts. */
  isBlocked(texts: string[]): Promise<boolean>;
  /** Writes the fill; returns the fields that were really written (a field the user filled meanwhile is left alone). */
  writeProfileFields(userId: string, fill: ProfileFill): Promise<FillField[]>;
  replaceEvidence(userId: string, items: SkillEvidence[]): Promise<Outcome>;
};

export type ImportFailure =
  | {
      ok: false;
      reason:
        | "bad-url"
        | "busy"
        | "not-ready"
        | "check-failed"
        | "not-configured"
        | "attempts"
        | "capped"
        | "fetch-failed"
        | "empty"
        | "thinner"
        | "name-mismatch"
        | "save-failed"
        | "pdf-unreadable";
    }
  | { ok: false; reason: "cooldown"; hoursLeft: number }
  | { ok: false; reason: "quota"; message: string };

export type ImportSuccess = {
  ok: true;
  counts: FactsCounts;
  /** Public profile fields that were filled in (they were empty). */
  filled: FillField[];
  /** True when moderation blocked the texts that would have gone into the public profile. */
  skippedPublic: boolean;
  /** How many skills were written as evidence (0 when the evidence table is not ready yet). */
  evidenceCount: number;
};

export type ImportResult = ImportSuccess | ImportFailure;

const fail = (reason: Exclude<ImportFailure["reason"], "cooldown" | "quota">): ImportFailure => ({ ok: false, reason });

/** What the caller knows about the signed-in person, to check that the profile is theirs. */
export type ImportOptions = {
  /** The name on the account (from the session, never from the form). */
  account?: AccountName;
  /** The person ticked "my LinkedIn name is different, but this is mine". */
  confirmName?: boolean;
};

/** True when the profile shows a name and it does not look like the account's, and the person has not confirmed. */
const nameMismatch = (options: ImportOptions, scrapedName: string) => !options.confirmName && compareNames(options.account ?? {}, scrapedName) === "mismatch";

/** One import at a time per user in this process: stops a double click from starting two paid runs. (Across servers, see the 24 h check.) */
const inFlight = new Set<string>();

/** Logs what failed without any personal data: only the kind of Apify error and its HTTP status. */
function logFailure(where: string, err: unknown) {
  if (err instanceof ApifyError) console.error(`linkedin ${where} failed:`, err.kind, err.status ?? "");
  else console.error(`linkedin ${where} failed:`, err instanceof Error ? err.name : "unknown");
}

async function finishImport(deps: ImportDeps, userId: string, record: { url: string; raw: unknown; facts: ProfileFacts }): Promise<ImportResult> {
  const saved = await deps.save(userId, { ...record, fetchedAt: deps.now().toISOString() });
  if (saved === "not-ready") return fail("not-ready");
  if (saved === "error") return fail("save-failed");

  // fill only empty public fields, only after moderation; a failure here never undoes the saved import
  let filled: FillField[] = [];
  let skippedPublic = false;
  try {
    const current = await deps.readProfileFields(userId);
    if (current) {
      const fill = planProfileFill(current, record.facts);
      const texts = fillTexts(fill);
      if (texts.length > 0) {
        if (await deps.isBlocked(texts)) skippedPublic = true;
        else filled = await deps.writeProfileFields(userId, fill);
      }
    }
  } catch (err) {
    logFailure("profile fill", err);
  }

  let evidenceCount = 0;
  try {
    const evidence = factsToEvidence(record.facts, deps.now());
    // An import that yields no skill evidence at all (only education, say) leaves the old evidence alone: replacing
    // deletes first, and nothing here is worth wiping what an earlier import found.
    if (evidence.length > 0 && (await deps.replaceEvidence(userId, evidence)) === "ok") evidenceCount = evidence.length;
  } catch (err) {
    logFailure("evidence", err);
  }

  return { ok: true, counts: factsCounts(record.facts), filled, skippedPublic, evidenceCount };
}

/** Steps 1-8 for a pasted LinkedIn address. */
export async function runUrlImport(deps: ImportDeps, userId: string, rawUrl: unknown, options: ImportOptions = {}): Promise<ImportResult> {
  const target = parseLinkedInUrl(rawUrl);
  if (!target) return fail("bad-url");
  if (inFlight.has(userId)) return fail("busy");
  inFlight.add(userId);
  try {
    const last = await deps.lastImport(userId);
    if (last.state === "not-ready") return fail("not-ready");
    if (last.state === "error") return fail("check-failed");
    const hoursLeft = cooldownHoursLeft(last.fetchedAt, deps.now());
    if (hoursLeft > 0) return { ok: false, reason: "cooldown", hoursLeft };

    const attempt = await deps.takeScrapeAttempt(userId);
    if (!attempt.ok) {
      if (attempt.reason === "limit") return fail("attempts");
      if (attempt.reason === "busy") return fail("capped");
      if (attempt.reason === "not-ready") return fail("not-ready");
      return fail(attempt.reason === "not-configured" ? "not-configured" : "check-failed");
    }

    let items: unknown[];
    try {
      items = await deps.fetchProfile(target.username);
    } catch (err) {
      logFailure("actor", err);
      return fail(err instanceof ApifyError && err.kind === "not-configured" ? "not-configured" : "fetch-failed");
    }

    const facts = factsFromActorItems(items);
    if (!hasUsefulFacts(facts)) return fail("empty");
    if (nameMismatch(options, profileNameFromItems(items))) return fail("name-mismatch");
    if (isMuchThinner(last.entries ?? 0, substanceCount(facts))) return fail("thinner");
    return await finishImport(deps, userId, { url: target.url, raw: sanitizeRaw(items.slice(0, 3)), facts });
  } catch (err) {
    // a data-layer failure that nobody expected: a friendly message, never a blank error page
    logFailure("import", err);
    return fail("check-failed");
  } finally {
    inFlight.delete(userId);
  }
}

/** The PDF fallback. `bytes` have already been checked (2 MB at most, "%PDF-" at the start). */
export async function runPdfImport(deps: ImportDeps, userId: string, bytes: Uint8Array, options: ImportOptions = {}): Promise<ImportResult> {
  if (inFlight.has(userId)) return fail("busy");
  inFlight.add(userId);
  try {
    const last = await deps.lastImport(userId); // only to see that the table is there and readable: the daily limit is for the paid scrape
    if (last.state === "not-ready") return fail("not-ready");
    if (last.state === "error") return fail("check-failed");

    const quota = await deps.takeQuota(userId);
    if (!quota.ok) return { ok: false, reason: "quota", message: quota.message };

    let read: PdfRead;
    try {
      read = await deps.readPdf(bytes);
    } catch (err) {
      logFailure("pdf reading", err);
      return fail("pdf-unreadable");
    }
    const facts = read.facts;
    if (!hasUsefulFacts(facts)) return fail("pdf-unreadable");
    if (nameMismatch(options, read.name)) return fail("name-mismatch");
    // the PDF itself is not kept: raw holds what was read from it
    return await finishImport(deps, userId, { url: "", raw: { source: "pdf-upload", extracted: facts }, facts });
  } catch (err) {
    logFailure("pdf import", err);
    return fail("check-failed");
  } finally {
    inFlight.delete(userId);
  }
}

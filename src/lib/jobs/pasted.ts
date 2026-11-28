import { createHash } from "node:crypto";
import { isNotReady } from "@/lib/career/db";
import { hasRequirements } from "@/lib/compat/engine";
import { JOB_PROFILE_COLUMNS, jobProfileFromRow } from "@/lib/compat/job-profiles-core";
import { sanitizeRequirements } from "@/lib/compat/requirements-core";
import type { JobProfile } from "@/lib/contracts";
import { errorKind } from "@/lib/jobs/runs";
import { inferLevel } from "@/lib/jobs/level";
import { NotReadyError } from "@/lib/jobs/store";
import type { PageDeps } from "@/lib/jobs/types";

/**
 * "Paste the job text instead": a job built from text the person pasted. Nothing is fetched from any site.
 * The text is capped, and the model only ever reads a capped copy of it as DATA (never as instructions: that is said
 * in the system prompt of `extractRequirements`). The text itself is NOT saved anywhere: only the title and the
 * requirements go into a `job_profiles` row (source "role", NEVER a `liked_at`: only the careers area likes a career).
 * That table is readable by every signed-in user, and the title is whatever the person typed, so the title goes through
 * `moderationError` first (like a typed dream career does); the body is not stored and needs no moderation.
 * A paste that needs extraction takes one unit of the hourly AI quota, which bounds how many rows one person can create.
 */

export const MAX_PASTED_TEXT = 8000;
/** What the model gets to read. */
export const MAX_AI_TEXT = 6000;
const MAX_TITLE = 160;
const MIN_TOTAL = 30;

/** The first line is the title, the rest is the body. A one-line text is its own body, and its start is the title. */
export function parsePastedJob(raw: unknown): { title: string; body: string } | null {
  if (typeof raw !== "string") return null;
  const text = raw.slice(0, MAX_PASTED_TEXT * 2).replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").trim().slice(0, MAX_PASTED_TEXT);
  if (text.length < MIN_TOTAL) return null;
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return null;
  const clean = (s: string) => s.replace(/^[#>*\-–—•\s]+/u, "").trim();
  const first = clean(lines[0]);
  if (first.length < 3) return null;
  const title = first.length > MAX_TITLE ? `${first.slice(0, MAX_TITLE - 1).trimEnd()}…` : first;
  const body = lines.length > 1 ? lines.slice(1).join("\n") : text;
  return { title, body };
}

/**
 * The identity of one pasted text in `job_profiles.url` (unique): a site-relative key, like the one listings use
 * (`/internships/<id>`), made of a one-way hash of the normalised text. Without it a pasted job has no link, and
 * `saveJobProfile` would share ONE row between every link-less profile with the same title (first requirements win):
 * two different ads titled "Junior Developer", or a pasted ad and a recommended career with the same title, would show
 * the first one's requirements. With it, the same text always finds its own profile and different texts never meet.
 * The hash cannot be turned back into the text, and the key is never shown or used as a link (`safeHttpsUrl` drops it).
 */
export function pastedJobKey(parsed: { title: string; body: string }): string {
  const text = `${parsed.title}\n${parsed.body}`.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  return `/pasted-job/${createHash("sha256").update(text).digest("hex").slice(0, 32)}`;
}

export type PastedJobResult =
  | { ok: true; profileId: string }
  | { ok: false; reason: "too-short" | "quota" | "moderated" | "not-ready" | "error"; message?: string };

type PastedJobDeps = Pick<PageDeps, "lang" | "moderate" | "takeQuota" | "extractRequirements" | "saveJobProfile"> & {
  findPastedJobProfile?: (key: string) => Promise<JobProfile | null>;
};

async function findPastedJobProfile(key: string): Promise<JobProfile | null> {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { data, error } = await createAdminClient()
    .from("job_profiles")
    .select(JOB_PROFILE_COLUMNS)
    .eq("url", key)
    .eq("job_source", "role")
    .maybeSingle();
  if (isNotReady(error)) throw new NotReadyError();
  if (error) throw new Error("Could not look up pasted job profile", { cause: error });
  return jobProfileFromRow(data);
}

export async function createPastedJob(deps: PastedJobDeps, input: { text: unknown }): Promise<PastedJobResult> {
  const parsed = parsePastedJob(input.text);
  if (!parsed) return { ok: false, reason: "too-short" };
  try {
    const key = pastedJobKey(parsed);
    const existing = await (deps.findPastedJobProfile ?? findPastedJobProfile)(key);
    // A cached title was already moderated, and moderation can also call AI.
    if (existing && hasRequirements(existing)) return { ok: true, profileId: existing.id };

    const blocked = await deps.moderate([parsed.title]);
    if (blocked) return { ok: false, reason: "moderated", message: blocked };
    const quota = await deps.takeQuota("job-text");
    if (!quota.ok) return { ok: false, reason: "quota", message: quota.message };

    const level = inferLevel(parsed.title);
    // the quota unit is already taken above, so the guard only says yes
    const requirements = sanitizeRequirements(
      await deps
        .extractRequirements({
          title: parsed.title,
          description: parsed.body.slice(0, MAX_AI_TEXT),
          level,
          lang: deps.lang,
          guard: async () => true,
        })
        .catch(() => []),
      { level },
    );
    const saved = await deps.saveJobProfile({ source: "role", title: parsed.title, company: null, city: null, url: key, level, requirements });
    if (!saved) return { ok: false, reason: "not-ready" };
    return { ok: true, profileId: saved.id };
  } catch (err) {
    if (err instanceof NotReadyError) return { ok: false, reason: "not-ready" };
    console.error("createPastedJob failed:", errorKind(err));
    return { ok: false, reason: "error" };
  }
}

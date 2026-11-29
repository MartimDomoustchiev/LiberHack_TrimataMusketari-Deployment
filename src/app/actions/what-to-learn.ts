"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { generateStructured } from "@/lib/ai/claude";
import { cacheKey, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { takeAiQuota } from "@/lib/ai/usage";
import { isV3Enabled } from "@/lib/contracts/flags";
import type { Dict } from "@/lib/i18n/dictionaries";
import { getT } from "@/lib/i18n/server";
import { loadExternalJobPage, loadPastedJobPage } from "@/lib/jobs/job-page";
import { saveReport } from "@/lib/jobs/history";
import { pageDeps } from "@/lib/jobs/server";
import { LISTING_COLUMNS, isLive, skillMatch, type Listing } from "@/lib/listings";
import { reportPrompt, sanitizeReport, WhatToLearnSchema, type JobBrief, type WhatToLearnReport } from "@/lib/learn/what-to-learn";
import { requireUser } from "@/lib/session";

const KINDS = ["listing", "external", "pasted"] as const;
type Kind = (typeof KINDS)[number];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type WhatToLearnState = { ok: true; report: WhatToLearnReport } | { ok: false; error: string } | undefined;

/**
 * "What to learn" for one job, from the job's own text and the person's skills. The report is saved per person and
 * job for 6 hours (a repeat press is free). A new report costs one unit of the AI quota and goes to Claude (Haiku 5.5,
 * high effort). A job from another site must be one of the person's own runs (the job page's rule).
 */
export async function whatToLearn(_prev: WhatToLearnState, formData: FormData): Promise<WhatToLearnState> {
  const { supabase, user, profile } = await requireUser();
  const { lang, t } = await getT();
  const W = t.jobs.whatToLearn;
  if (profile.role === "employer") return { ok: false, error: W.employer };

  const kind = formData.get("kind");
  const id = formData.get("id");
  if (typeof kind !== "string" || !(KINDS as readonly string[]).includes(kind) || typeof id !== "string" || !UUID.test(id)) {
    return { ok: false, error: W.notFound };
  }
  const brief = await loadBrief(kind as Kind, id, { supabase, userId: user.id, profileSkills: profile.skills, t, lang });
  if (!brief) return { ok: false, error: W.notFound };

  const key = cacheKey(["what-to-learn-v1", lang, brief]);
  const job = { kind: kind as Kind, id, title: brief.title.slice(0, 200), company: (brief.company ?? "").slice(0, 120) };
  const saved = await readAiCache<WhatToLearnReport>(supabase, user.id, key);
  if (saved) {
    await saveReport(supabase, user.id, job, saved);
    return { ok: true, report: saved };
  }

  const quota = await takeAiQuota(supabase, user.id, "learn", t);
  if (!quota.ok) return { ok: false, error: quota.message };
  try {
    const { output } = await generateStructured({
      task: "learn",
      effort: "high",
      schema: WhatToLearnSchema,
      ...reportPrompt(brief, lang),
    });
    const report = sanitizeReport(output);
    if (report.learn.length === 0) return { ok: false, error: W.busy };
    await writeAiCache(supabase, user.id, key, report);
    await saveReport(supabase, user.id, job, report);
    return { ok: true, report };
  } catch (err) {
    console.error("[what-to-learn] the report failed:", err instanceof Error ? err.name : "error");
    return { ok: false, error: W.busy };
  }
}

type Context = {
  supabase: SupabaseClient;
  userId: string;
  profileSkills: string[];
  t: Dict;
  lang: "bg" | "en";
};

/** The job as the model may see it: its own text and skills, and how well the person matches them. */
async function loadBrief(kind: Kind, id: string, ctx: Context): Promise<JobBrief | null> {
  if (kind === "listing") {
    const { data } = await ctx.supabase.from("listings").select(LISTING_COLUMNS).eq("id", id).maybeSingle<Listing>();
    if (!data || !isLive(data)) return null;
    const match = skillMatch(data.skills, ctx.profileSkills);
    return {
      title: data.title,
      company: data.company,
      description: data.description || null,
      skills: data.skills,
      strengths: match.have,
      gaps: match.missing,
    };
  }
  if (!isV3Enabled()) return null;
  const deps = pageDeps(ctx.supabase, ctx.userId, ctx.t, ctx.lang);
  if (kind === "external") {
    const result = await loadExternalJobPage(deps, { userId: ctx.userId, jobId: id });
    if (!result.ok) return null;
    const { job, compat } = result.data;
    return labelsBrief({ title: job.title, company: job.company, description: job.description }, compat);
  }
  const result = await loadPastedJobPage(deps, { profileId: id });
  if (!result.ok) return null;
  const { profile, compat } = result.data;
  return labelsBrief({ title: profile.title, company: profile.company, description: null }, compat);
}

function labelsBrief(
  job: { title: string; company: string | null; description: string | null },
  compat: { strengths: { label: string }[]; gaps: { label: string }[] } | null,
): JobBrief {
  const strengths = (compat?.strengths ?? []).map((s) => s.label);
  const gaps = (compat?.gaps ?? []).map((g) => g.label);
  return { ...job, skills: [...new Set([...strengths, ...gaps])], strengths, gaps };
}

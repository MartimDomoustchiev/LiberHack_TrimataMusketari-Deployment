"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { csv, str, type ActionState } from "@/lib/form";
import { todayInSofia } from "@/lib/dates";
import { takeAiQuota } from "@/lib/ai/usage";
import { cacheKey, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { draftCoverLetter, MAX_LETTER } from "@/lib/ai/cover";
import { moderationError } from "@/lib/moderation";
import { stepCoversSkill } from "@/lib/paths";
import {
  CATEGORIES,
  EMPLOYER_STATUSES,
  LISTING_COLUMNS,
  SCHEDULES,
  WORKPLACES,
  skillMatch,
  type AddSkillsState,
  type Listing,
} from "@/lib/listings";
import type { Dict } from "@/lib/i18n/dictionaries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function revalidateListing(id?: string) {
  revalidatePath("/companies", "layout");
  revalidatePath("/internships");
  revalidatePath("/");
  if (id) revalidatePath(`/internships/${id}`);
}

/** Database messages (limits, permissions) as words people understand. */
function listingError(t: Dict, error: { code?: string; message?: string }): string {
  const m = error.message ?? "";
  if (/2 open listings/i.test(m)) return t.jobs.formErr.limit;
  if (/daily listing limit/i.test(m)) return t.jobs.formErr.daily;
  if (error.code === "42501" || /row-level security/i.test(m)) return t.jobs.formErr.verify;
  console.error("[listings]", error.code, m);
  return t.jobs.formErr.generic;
}

// ------------------------------------------------------------------ employers: listings
export async function saveListing(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireOnboarded();
  const { t } = await getT();
  const E = t.jobs.formErr;
  // a listing is posted for one of the person's companies (migration 75); the database checks the membership too
  const companyId = str(formData, "company_id", 40);
  if (!UUID.test(companyId)) return { error: E.verify };
  const { data: company } = await supabase.from("companies").select("id").eq("id", companyId).maybeSingle();
  if (!company) return { error: E.verify };

  const id = str(formData, "id", 40);
  const title = str(formData, "title", 120);
  if (title.length < 3) return { error: E.title };
  const category = str(formData, "category", 20);
  if (!(CATEGORIES as readonly string[]).includes(category)) return { error: E.category };
  const description = str(formData, "description", 5000);
  if (description.length < 30) return { error: E.description };
  const closesRaw = str(formData, "closes_at", 10);
  let closes_at: string | null = null;
  if (closesRaw) {
    if (!DAY.test(closesRaw) || Number.isNaN(Date.parse(closesRaw)) || closesRaw < todayInSofia()) return { error: E.closes };
    closes_at = closesRaw;
  }
  const workplace = str(formData, "workplace", 10);
  const schedule = str(formData, "schedule", 10);
  const paid = formData.get("paid") === "on";
  const row = {
    title,
    category,
    description,
    closes_at,
    kind: str(formData, "kind", 12) === "job" ? "job" : "internship",
    city: str(formData, "city", 60),
    workplace: (WORKPLACES as readonly string[]).includes(workplace) ? workplace : "onsite",
    schedule: (SCHEDULES as readonly string[]).includes(schedule) ? schedule : "full_time",
    is_summer: formData.get("is_summer") === "on",
    paid,
    pay_text: paid ? str(formData, "pay_text", 60) : "",
    term: str(formData, "term", 60),
    who_can_apply: str(formData, "who_can_apply", 200),
    skills: csv(str(formData, "skills", 600), 12, 40),
  };

  const blocked = await moderationError(t, [row.title, row.city, row.description, row.who_can_apply, row.pay_text, row.term, row.skills.join(", ")]);
  if (blocked) return { error: blocked };

  if (id) {
    if (!UUID.test(id)) return { error: E.generic };
    const { data, error } = await supabase.from("listings").update(row).eq("id", id).eq("company_id", companyId).select("id").maybeSingle();
    if (error) return { error: listingError(t, error) };
    if (!data) return { error: E.generic };
    revalidateListing(id);
    redirect(`/companies/${companyId}?notice=saved`);
  }

  const { data, error } = await supabase
    .from("listings")
    .insert({ ...row, employer_id: user.id, company_id: companyId, company: "" })
    .select("id")
    .single();
  if (error || !data) return { error: listingError(t, error ?? {}) };
  revalidateListing(data.id as string);
  redirect(`/companies/${companyId}?notice=published`);
}

export async function setListingStatus(id: string, status: "open" | "closed") {
  const { supabase } = await requireOnboarded();
  if (!UUID.test(id)) redirect("/companies");
  const { data: own } = await supabase.from("listings").select("company_id").eq("id", id).maybeSingle();
  const back = own?.company_id ? `/companies/${own.company_id}` : "/companies";
  const patch: { status: "open" | "closed"; closes_at?: null } = { status };
  if (status === "open") {
    // reopening an expired listing also removes its old closing date
    const { data } = await supabase.from("listings").select("closes_at").eq("id", id).maybeSingle();
    if (data?.closes_at && (data.closes_at as string) < todayInSofia()) patch.closes_at = null;
  }
  const { error } = await supabase.from("listings").update(patch).eq("id", id);
  revalidateListing(id);
  if (error) redirect(`${back}?error=${/2 open listings/i.test(error.message) ? "limit" : "save"}`);
  redirect(`${back}?notice=${status === "open" ? "reopened" : "closed"}`);
}

export async function deleteListing(id: string) {
  const { supabase } = await requireOnboarded();
  if (!UUID.test(id)) redirect("/companies");
  const { data: own } = await supabase.from("listings").select("company_id").eq("id", id).maybeSingle();
  const back = own?.company_id ? `/companies/${own.company_id}` : "/companies";
  const { data, error } = await supabase.from("listings").delete().eq("id", id).select("id");
  revalidateListing(id);
  if (error || !data?.length) redirect(`${back}?error=delete`);
  redirect(`${back}?notice=deleted`);
}

/** Employer moves an application along: viewed, interview, offer, not selected. */
export async function setApplicationStatus(formData: FormData) {
  const { supabase } = await requireOnboarded();
  const id = str(formData, "application_id", 40);
  const listingId = str(formData, "listing_id", 40);
  const status = str(formData, "status", 12);
  if (!UUID.test(id) || !UUID.test(listingId) || !(EMPLOYER_STATUSES as readonly string[]).includes(status)) redirect("/listings");
  const { error } = await supabase.from("applications").update({ status }).eq("id", id).eq("listing_id", listingId);
  revalidatePath(`/listings/${listingId}`);
  revalidatePath("/listings");
  revalidatePath("/applications");
  redirect(`/listings/${listingId}?notice=${error ? "status-error" : "status"}#app-${id}`);
}

/** Opening the applicants page marks new applications as viewed (called from the browser, not on prefetch). */
export async function markViewed(listingId: string) {
  const { supabase } = await requireOnboarded();
  if (!UUID.test(listingId)) return;
  await supabase.from("applications").update({ status: "viewed" }).eq("listing_id", listingId).eq("status", "applied");
  revalidatePath("/applications");
}

// ------------------------------------------------------------------ young people: apply, save, withdraw
export async function applyToListing(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireOnboarded();
  const { t } = await getT();
  const E = t.jobs.applyErr;
  if (profile.role === "employer") return { error: E.employer };
  const listingId = str(formData, "listing_id", 40);
  if (!UUID.test(listingId)) return { error: E.generic };
  // the browser sends line breaks as two characters; count them as one, like the counter next to the box does
  const letter = str(formData, "cover_letter", MAX_LETTER * 2).replace(/\r\n/g, "\n").slice(0, MAX_LETTER + 1);
  if (letter.length > MAX_LETTER) return { error: E.letter };
  const blockedLetter = await moderationError(t, [letter]);
  if (blockedLetter) return { error: blockedLetter };

  const { data: cv } = await supabase.from("cvs").select("summary, bullets, skills").eq("user_id", user.id).maybeSingle();
  const snapshot = cv
    ? {
        summary: (cv.summary as string) ?? "",
        bullets: ((cv.bullets as { text: string }[] | null) ?? []).slice(0, 20).map((b) => ({ text: String(b.text).slice(0, 240) })),
        skills: ((cv.skills as string[] | null) ?? []).slice(0, 20),
      }
    : {};

  const { error } = await supabase.from("applications").insert({ listing_id: listingId, applicant_id: user.id, cover_letter: letter, cv: snapshot });
  if (error) {
    if (error.code === "23505") return { error: E.already };
    if (/daily application limit/i.test(error.message)) return { error: E.tooMany };
    if (error.code === "42501" || /row-level security/i.test(error.message)) return { error: E.closed };
    console.error("[apply]", error.code, error.message);
    return { error: E.generic };
  }
  revalidatePath("/applications");
  revalidatePath(`/internships/${listingId}`);
  redirect("/applications?notice=sent");
}

/** AI first draft of a cover letter. Never touches what the person typed unless it succeeds. */
export async function draftCoverLetterAction(listingId: string): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const { supabase, user, profile } = await requireOnboarded();
  const { lang, t } = await getT();
  if (profile.role === "employer") return { ok: false, error: t.jobs.applyErr.employer };
  if (!UUID.test(listingId)) return { ok: false, error: t.jobs.applyErr.generic };
  const { data: listing } = await supabase.from("listings").select(LISTING_COLUMNS).eq("id", listingId).maybeSingle<Listing>();
  if (!listing) return { ok: false, error: t.jobs.applyErr.closed };

  // achievements and the dream go into the key too: new achievements must give a new letter
  const [{ data: achievements }, { data: path }] = await Promise.all([
    supabase.from("achievements").select("title, description, skills").eq("user_id", user.id).order("achieved_on", { ascending: false }).limit(12),
    supabase.from("paths").select("dream").eq("user_id", user.id).eq("is_active", true).maybeSingle(),
  ]);
  const facts = (achievements ?? []) as { title: string; description: string; skills: string[] }[];
  const dream = (path?.dream as string | undefined) ?? null;
  const key = cacheKey(["cover-v2", lang, listingId, profile.full_name, profile.headline, profile.bio, profile.skills, facts, dream]);
  const cached = await readAiCache<{ text: string }>(supabase, user.id, key);
  if (cached?.text) return { ok: true, text: cached.text };

  const quota = await takeAiQuota(supabase, user.id, "cover", t);
  if (!quota.ok) return { ok: false, error: quota.message };
  const text = await draftCoverLetter(profile, listing, facts, dream, t);
  if (!text) return { ok: false, error: t.jobs.aiBusy };
  await writeAiCache(supabase, user.id, key, { text });
  return { ok: true, text };
}

export async function withdrawApplication(id: string) {
  const { supabase, user } = await requireOnboarded();
  if (!UUID.test(id)) redirect("/applications");
  await supabase.from("applications").update({ status: "withdrawn" }).eq("id", id).eq("applicant_id", user.id);
  revalidatePath("/applications");
  redirect("/applications?notice=withdrawn");
}

export async function toggleSaved(listingId: string, save: boolean) {
  const { supabase, user } = await requireOnboarded();
  if (!UUID.test(listingId)) return;
  if (save) {
    const { error } = await supabase.from("saved_listings").insert({ user_id: user.id, listing_id: listingId });
    if (error && error.code !== "23505") console.error("[save]", error.code, error.message);
  } else {
    await supabase.from("saved_listings").delete().eq("user_id", user.id).eq("listing_id", listingId);
  }
  revalidatePath(`/internships/${listingId}`);
  revalidatePath("/applications");
}

/** The skills a role asks for that the person doesn't have yet become new steps on their path. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the (prev state, form data) signature is what useActionState passes
export async function addSkillsToPath(listingId: string, _prev: AddSkillsState, _formData: FormData): Promise<AddSkillsState> {
  const { supabase, user, profile } = await requireOnboarded();
  const { t } = await getT();
  if (!UUID.test(listingId) || profile.role === "employer") return { error: t.jobs.applyErr.generic };
  const { data: listing } = await supabase.from("listings").select("title, skills").eq("id", listingId).maybeSingle();
  if (!listing) return { error: t.jobs.applyErr.closed };
  const { data: path } = await supabase.from("paths").select("id").eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (!path) return { error: t.jobs.matchNoPath };

  const missing = skillMatch((listing.skills as string[]) ?? [], profile.skills).missing.slice(0, 5);
  const { data: steps } = await supabase.from("path_steps").select("title, position").eq("path_id", path.id).order("position", { ascending: false });
  const existing = (steps ?? []).map((s) => String(s.title).toLowerCase());
  let position = (steps?.[0]?.position as number | undefined) ?? 0;
  const rows = missing
    .map((skill) => ({ skill, title: t.jobs.learnStep(skill).slice(0, 80) }))
    // Exact matches still catch titles cut short by the length limit.
    .filter(({ skill, title }) => !existing.some((step) => step === title.toLowerCase() || stepCoversSkill(step, skill)))
    .map(({ title }) => ({ path_id: path.id, position: ++position, title, description: t.jobs.learnStepBody(String(listing.title)).slice(0, 400) }));
  if (rows.length) {
    const { error } = await supabase.from("path_steps").insert(rows);
    if (error) {
      console.error("[path from listing]", error.code, error.message);
      return { error: t.jobs.applyErr.generic };
    }
  }
  revalidatePath("/path");
  revalidatePath("/dashboard");
  revalidatePath(`/internships/${listingId}`);
  return { ok: true, added: rows.length };
}

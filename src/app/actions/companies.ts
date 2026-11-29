"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { str, type ActionState } from "@/lib/form";
import { moderationError } from "@/lib/moderation";
import { COMPANY_ABOUT_MAX, COMPANY_WEBSITE_MAX, normalizeWebsite } from "@/lib/company";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The company's own fields from the form (name, about, website), checked the same way as before. */
async function companyFields(formData: FormData, t: Awaited<ReturnType<typeof getT>>["t"]) {
  const name = str(formData, "name", 100);
  if (!name) return { error: t.companies.errName };
  const about = str(formData, "about", COMPANY_ABOUT_MAX);
  const website = normalizeWebsite(str(formData, "website", 400));
  if (website === null) return { error: t.companies.errWebsite };
  const blocked = await moderationError(t, [name, about]);
  if (blocked) return { error: blocked };
  return { name, about, website: website.slice(0, COMPANY_WEBSITE_MAX) };
}

/** Creates a company; the person is its first owner. Goes to the company's page. */
export async function createCompany(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireOnboarded();
  const { t } = await getT();
  const fields = await companyFields(formData, t);
  if ("error" in fields) return { error: fields.error };
  const { data, error } = await supabase.rpc("create_company", { p_name: fields.name, p_about: fields.about, p_website: fields.website });
  if (error || typeof data !== "string") return { error: t.companies.errGeneric };
  revalidatePath("/companies", "layout");
  redirect(`/companies/${data}?notice=created`);
}

/** Changes a company's name, about and website (any of its owners). */
export async function updateCompany(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireOnboarded();
  const { t } = await getT();
  const id = str(formData, "id", 40);
  if (!UUID.test(id)) return { error: t.profileActions.errSettings };
  const fields = await companyFields(formData, t);
  if ("error" in fields) return { error: fields.error };
  const { error } = await supabase.from("companies")
    .update({ name: fields.name, about: fields.about, website: fields.website }).eq("id", id);
  if (error) return { error: t.profileActions.errSettings };
  revalidatePath("/companies", "layout");
  return { ok: true, message: t.companies.saved };
}

/** Adds an owner with his owner code. Any owner of the company can do it. */
export async function addCompanyOwner(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireOnboarded();
  const { t } = await getT();
  const id = str(formData, "id", 40);
  const code = str(formData, "code", 20);
  if (!UUID.test(id) || !code) return { error: t.companies.ownerErrCode };
  const { error } = await supabase.rpc("add_company_owner", { cid: id, code });
  if (error) {
    const m = error.message ?? "";
    if (/no person has this code/i.test(m)) return { error: t.companies.ownerErrCode };
    if (/already an owner/i.test(m)) return { error: t.companies.ownerErrAlready };
    if (/too many attempts/i.test(m)) return { error: t.companies.ownerErrTooMany };
    return { error: t.profileActions.errSettings };
  }
  revalidatePath(`/companies/${id}`);
  return { ok: true, message: t.companies.ownerAdded };
}

/** The creator removes another owner. */
export async function removeCompanyOwner(id: string, userId: string) {
  const { supabase } = await requireOnboarded();
  if (!UUID.test(id) || !UUID.test(userId)) redirect("/companies");
  await supabase.rpc("remove_company_owner", { cid: id, uid: userId });
  revalidatePath(`/companies/${id}`);
}

/** Leaves a company. The last owner leaving deletes the company and its listings. */
export async function leaveCompany(id: string) {
  const { supabase } = await requireOnboarded();
  if (!UUID.test(id)) redirect("/companies");
  await supabase.rpc("leave_company", { cid: id });
  revalidatePath("/companies", "layout");
  redirect("/companies?notice=left");
}

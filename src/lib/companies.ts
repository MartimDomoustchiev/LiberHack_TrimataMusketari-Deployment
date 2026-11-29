import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Companies of the signed-in person (migration 75). Reads go through row security: a person sees only the companies
 * they own, and only their own listings and conversations. Changes go through the functions in that migration.
 */
export type Company = { id: string; name: string; about: string; website: string; created_by: string; created_at: string };
export type CompanyRow = Company & { live: number };
export type Owner = { user_id: string; full_name: string; avatar_path: string | null; is_creator: boolean };

/** The person's companies, oldest first, each with how many of its listings are live now. */
export async function listMyCompanies(supabase: SupabaseClient): Promise<CompanyRow[]> {
  const { data, error } = await supabase.from("companies")
    .select("id, name, about, website, created_by, created_at").order("created_at").order("id")
    .returns<Company[]>();
  if (error || !data) return [];
  if (data.length === 0) return [];
  const today = new Date().toISOString().slice(0, 10);
  const { data: live } = await supabase.from("listings").select("company_id")
    .in("company_id", data.map((c) => c.id)).eq("status", "open")
    .or(`closes_at.is.null,closes_at.gte.${today}`)
    .returns<{ company_id: string }[]>();
  const counts = new Map<string, number>();
  for (const row of live ?? []) counts.set(row.company_id, (counts.get(row.company_id) ?? 0) + 1);
  return data.map((c) => ({ ...c, live: counts.get(c.id) ?? 0 }));
}

/** One company, if the person is one of its owners (otherwise null: row security hides it). */
export async function getCompany(supabase: SupabaseClient, id: string): Promise<Company | null> {
  const { data } = await supabase.from("companies").select("id, name, about, website, created_by, created_at")
    .eq("id", id).maybeSingle<Company>();
  return data ?? null;
}

/** The owners of a company (only for its owners, the function checks). */
export async function getOwners(supabase: SupabaseClient, companyId: string): Promise<Owner[]> {
  const { data, error } = await supabase.rpc("company_owners", { cid: companyId });
  if (error || !Array.isArray(data)) return [];
  return data as Owner[];
}

/** The person's own owner code, shown in Settings -> Account (null before migration 75). */
export async function getOwnerCode(supabase: SupabaseClient): Promise<string | null> {
  const { data, error } = await supabase.rpc("my_owner_code");
  if (error || typeof data !== "string" || !data) return null;
  return data;
}

/** The ids of the companies the person owns (for choosing which conversations are "about my company"). */
export async function myCompanyIds(supabase: SupabaseClient): Promise<string[]> {
  const { data } = await supabase.from("company_members").select("company_id").returns<{ company_id: string }[]>();
  return (data ?? []).map((r) => r.company_id);
}

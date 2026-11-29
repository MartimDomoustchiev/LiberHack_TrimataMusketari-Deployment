import type { SupabaseClient } from "@supabase/supabase-js";

/** The limits of the company fields (migration 74 checks the same). The company name itself is cut at 100. */
export const COMPANY_ABOUT_MAX = 1000;
export const COMPANY_WEBSITE_MAX = 200;

/**
 * A company's website as a safe link: the text people type ("acme.example", "https://acme.example/team") becomes
 * https://..., anything that is not a plain http(s) link to a real host is refused. Empty stays empty.
 * Returns "" (nothing to save), the link, or null (not a usable link).
 */
export function normalizeWebsite(raw: string): string | null {
  const text = raw.trim();
  if (!text) return "";
  if (text.length > COMPANY_WEBSITE_MAX) return null;
  if (/\s/.test(text)) return null;
  if (text.startsWith("/")) return null; // "//host" or a path is not a website
  // no scheme typed: assume https; a typed scheme must be http or https (javascript:, data:, ftp: are refused)
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/]*:\d+(\/|$)/.test(text);
  const candidate = hasScheme ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  // a real host: at least one dot, letters, digits and hyphens only (no "localhost", no bare IP-less words)
  // (the URL parser has already turned Cyrillic and other non-Latin domains into ASCII "xn--" form)
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/i.test(url.hostname)) return null;
  const out = url.toString().replace(/\/$/, "");
  return out.length <= COMPANY_WEBSITE_MAX ? out : null;
}

/** The host of a link without "www.", for the text of the link ("acme.example"). */
export function websiteLabel(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return link;
  }
}

export type CompanyExtras = { about: string; website: string };

const MISSING_COLUMN = new Set(["42703", "PGRST204", "PGRST205"]);
export const isMissingColumn = (error: { code?: string | null } | null | undefined) => Boolean(error?.code && MISSING_COLUMN.has(error.code));

/** The person's own about and website; null before migration 74 (the columns do not exist yet). Never throws. */
export async function loadCompanyExtras(supabase: SupabaseClient, userId: string): Promise<CompanyExtras | null> {
  const { data, error } = await supabase.from("profiles").select("company_about, company_website").eq("id", userId).maybeSingle();
  if (error || !data) return null;
  return { about: String(data.company_about ?? ""), website: String(data.company_website ?? "") };
}

/** What the public listing page shows about a company (company_card_by_id, migration 75); null when there is nothing. */
export async function loadCompanyCard(supabase: SupabaseClient, companyId: string): Promise<CompanyExtras | null> {
  const { data, error } = await supabase.rpc("company_card_by_id", { cid: companyId });
  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) return null;
  const about = String(row.about ?? "").trim();
  const website = String(row.website ?? "").trim();
  return about || website ? { about, website } : null;
}

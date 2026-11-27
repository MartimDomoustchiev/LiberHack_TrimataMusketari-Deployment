import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import { siteUrl } from "@/lib/site-url";
import { todayInSofia } from "@/lib/dates";

// listings change all day; the sitemap is rebuilt at most once an hour
export const revalidate = 3600;

const PAGES = ["/", "/internships", "/employers", "/pricing", "/privacy", "/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const entries: MetadataRoute.Sitemap = PAGES.map((path) => ({
    url: `${base}${path === "/" ? "" : path}`,
    changeFrequency: path === "/internships" ? "daily" : "monthly",
    priority: path === "/" ? 1 : path === "/internships" ? 0.9 : 0.5,
  }));

  // open listings, read the way a signed-out visitor reads them (the public policy on listings)
  try {
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await anon
      .from("listings")
      .select("id, updated_at")
      .eq("status", "open")
      .or(`closes_at.is.null,closes_at.gte.${todayInSofia()}`)
      .order("created_at", { ascending: false })
      .limit(5000);
    if (error) console.error("[sitemap]", error.code, error.message);
    for (const l of data ?? []) {
      entries.push({ url: `${base}/internships/${l.id}`, lastModified: new Date(l.updated_at as string), changeFrequency: "weekly", priority: 0.8 });
    }
  } catch (err) {
    console.error("[sitemap] listings failed", err instanceof Error ? err.message : err);
  }
  return entries;
}

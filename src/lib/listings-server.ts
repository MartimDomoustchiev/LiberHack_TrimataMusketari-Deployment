import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLive, isMissingTable } from "@/lib/listings";

export type HomeStats = {
  open: number | null;
  internships: number | null;
  jobs: number | null;
  paid: number | null;
  companies: number;
  people: number;
};

/**
 * Real numbers for the home page (never invented): live listings, how many are paid, verified
 * employers and young people on OneForAll. Listing numbers are null until migration 8 runs.
 */
export async function homeStats(): Promise<HomeStats> {
  try {
    const admin = createAdminClient();
    const [employers, people, listings] = await Promise.all([
      admin.from("profiles").select("id").eq("role", "employer").eq("is_verified", true),
      admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "youth").eq("onboarded", true),
      admin.from("listings").select("employer_id, paid, kind, status, closes_at").eq("status", "open").limit(5000),
    ]);
    const verified = new Set((employers.data ?? []).map((r) => r.id as string));
    const live = listings.error
      ? null
      : (listings.data ?? []).filter((l) => verified.has(l.employer_id as string) && isLive(l as { status: "open"; closes_at: string | null }));
    if (listings.error && !isMissingTable(listings.error)) console.error("[home] listings count failed", listings.error.message);
    return {
      open: live ? live.length : null,
      internships: live ? live.filter((l) => l.kind === "internship").length : null,
      jobs: live ? live.filter((l) => l.kind === "job").length : null,
      paid: live ? live.filter((l) => l.paid).length : null,
      companies: verified.size,
      people: people.count ?? 0,
    };
  } catch (err) {
    console.error("[home] stats failed", err instanceof Error ? err.message : err);
    return { open: null, internships: null, jobs: null, paid: null, companies: 0, people: 0 };
  }
}

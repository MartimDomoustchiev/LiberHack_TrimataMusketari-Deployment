import { saysRemote } from "@/lib/jobs/activity";
import { compatibility, hasRequirements } from "@/lib/compat/engine";
import type { ExternalSourceId } from "@/lib/jobs/types";
import type { SkillKey } from "@/lib/contracts";
import { requirementsFromTechStack } from "@/lib/compat/requirements-core";
import { inferLevel } from "@/lib/jobs/level";
import { safeHttpsUrl } from "@/lib/jobs/urls";
import type { ExternalJobRow } from "@/lib/jobs/types";

/**
 * What one result card needs, as plain JSON: it is sent to the browser by the polling API and merged there.
 * It deliberately has NO description: full ad texts are shown only on the job page, to the signed-in user who asked.
 * Pure: no Next.js and no database, so the client bundle can import it.
 */
export type JobCardData = {
  /** Unique in a list: "ext:<id>" or "own:<id>". */
  key: string;
  origin: "external" | "listing";
  id: string;
  source: ExternalSourceId | "listing";
  /** "dev.bg", or "OneForAll" for our own listings. */
  siteName: string;
  title: string;
  company: string | null;
  city: string | null;
  salaryText: string | null;
  postedAt: string | null;
  remote?: boolean;
  /** Our own page for it: /jobs/<id> for an ad from another site, /internships/<id> for our own listing. */
  href: string;
  /** The original post on the other site: https only; null for our own listings. */
  originalUrl: string | null;
  /** Compatibility 0-100, or null when we can't tell (no requirements): then the card shows no percentage. */
  percent: number | null;
  /** Other sites with the same ad (after de-duplication), as site names. */
  alsoOn: string[];
};

/** How much of each scraped text a card shows. */
const SHOW = { title: 160, company: 100, city: 80, salary: 120 } as const;

function clip(value: string | null | undefined, max: number): string | null {
  if (!value) return null;
  const text = value.trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/**
 * A card for an ad read from another site. The percentage comes from the site's tech stack only (dev.bg gives one),
 * turned into requirements by the compat agent's `requirementsFromTechStack`, so a card, the job page and every other
 * page agree. There is NO model call per ad: an ad without a tech stack shows no percentage on its card, and its
 * page reads the description once.
 */
export function toExternalCard(job: ExternalJobRow, levels: Map<SkillKey, number>, siteName: string): JobCardData {
  const requirements = requirementsFromTechStack(job.techStack, inferLevel(job.title));
  return {
    key: `ext:${job.id}`,
    origin: "external",
    id: job.id,
    source: job.source,
    siteName,
    title: clip(job.title, SHOW.title) ?? "",
    company: clip(job.company, SHOW.company),
    city: clip(job.city, SHOW.city),
    salaryText: clip(job.salaryText, SHOW.salary),
    postedAt: job.postedAt,
    ...(job.remote || saysRemote(job.city, job.description) || saysRemote(job.title) ? { remote: true } : {}),
    href: `/jobs/${job.id}`,
    originalUrl: safeHttpsUrl(job.url),
    percent: hasRequirements({ requirements }) ? compatibility(levels, { requirements }).percent : null,
    alsoOn: [],
  };
}

/** The fields of one of our own listings (`listings` table) that a card uses. */
export type ListingLike = {
  id: string;
  title: string;
  company: string;
  city: string;
  kind: "internship" | "job";
  paid: boolean;
  pay_text: string;
  skills: string[];
  created_at: string;
};

export function toListingCard(listing: ListingLike, levels: Map<SkillKey, number>, siteName: string): JobCardData {
  const requirements = requirementsFromTechStack(listing.skills ?? [], listing.kind === "internship" ? "intern" : "junior");
  return {
    key: `own:${listing.id}`,
    origin: "listing",
    id: listing.id,
    source: "listing",
    siteName,
    title: clip(listing.title, SHOW.title) ?? "",
    company: clip(listing.company, SHOW.company),
    city: clip(listing.city, SHOW.city),
    salaryText: listing.paid ? clip(listing.pay_text, SHOW.salary) : null,
    postedAt: listing.created_at,
    href: `/internships/${listing.id}`,
    originalUrl: null,
    percent: hasRequirements({ requirements }) ? compatibility(levels, { requirements }).percent : null,
    alsoOn: [],
  };
}

import Link from "next/link";
import { Card } from "@/components/ui";
import type { ListingMatch } from "@/lib/career/listing-match";
import type { Dict } from "@/lib/i18n/dictionaries";

/** The one or two jobs of the app that fit best right now. */
export function FreshJobs({ items, t }: { items: ListingMatch[]; t: Dict }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="fresh-title" className="space-y-3">
      <h2 id="fresh-title" className="font-heading text-lg font-bold text-heading sm:text-xl">{t.dashboard.freshTitle}</h2>
      <ul className="stagger grid gap-3 sm:grid-cols-2">
        {items.map((job) => (
          <li key={job.id}>
            <Link href={`/internships/${job.id}`} className="block">
              <Card interactive className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold break-words text-heading">{job.title}</p>
                  <p className="text-sm text-muted">{[job.company, job.city].filter(Boolean).join(" · ")}</p>
                </div>
                <span className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-sm font-bold text-lagoon-ink">{t.jobs.matchBadge(Math.round(job.percent))}</span>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

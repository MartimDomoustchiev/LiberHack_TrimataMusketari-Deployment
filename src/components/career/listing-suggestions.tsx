import Link from "next/link";
import { Card, Tag, btn } from "@/components/ui";
import type { ListingMatch } from "@/lib/career/listing-match";
import type { CareerDict } from "@/lib/i18n/career";
import "@/styles/career.css";

/**
 * The jobs of the app ranked by fit. When the person has several paths, a row of links shows only the jobs that match
 * one path (`?path=<id>`). Server component.
 */
export function ListingSuggestions({ items, c, paths, selectedPathId }: {
  items: ListingMatch[];
  c: CareerDict;
  paths: { id: string; dream: string }[];
  selectedPathId: string | null;
}) {
  const T = c.careers;
  return (
    <section aria-label={T.suggestionsTitle} className="space-y-4">
      {paths.length > 0 && (
        <nav aria-label={T.suggestionsPath} className="flex flex-wrap gap-2">
          <Link href="/internships" className={`press rounded-full px-4 py-2 text-sm font-bold ${selectedPathId ? "border border-border text-heading" : "bg-brand text-brand-fg"}`}>
            {T.suggestionsAll}
          </Link>
          {paths.map((p) => (
            <Link
              key={p.id}
              href={`/internships?path=${p.id}`}
              className={`press rounded-full px-4 py-2 text-sm font-bold ${selectedPathId === p.id ? "bg-brand text-brand-fg" : "border border-border text-heading"}`}
            >
              {p.dream}
            </Link>
          ))}
        </nav>
      )}
      {items.length === 0 ? (
        <Card><p className="text-sm text-muted">{T.suggestionsEmpty}</p></Card>
      ) : (
        <ul className="stagger grid gap-4 lg:grid-cols-2">
          {items.map((m) => (
            <li key={m.id}>
              <Card interactive className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-heading text-lg font-bold break-words text-heading">{m.title}</h3>
                    <p className="text-sm text-muted">{[m.company, m.city].filter(Boolean).join(" · ")}</p>
                  </div>
                  <Tag tone="lagoon">{m.percent}%</Tag>
                </div>
                {m.strengths.length > 0 && (
                  <p className="text-sm"><span className="font-bold text-muted">{T.suggestionsHave}: </span>{m.strengths.join(", ")}</p>
                )}
                {m.gaps.length > 0 && (
                  <p className="text-sm"><span className="font-bold text-muted">{T.suggestionsLearn}: </span>{m.gaps.join(", ")}</p>
                )}
                <Link href={`/internships/${m.id}`} className={`${btn} cr-3d w-full`}>{T.suggestionsView}</Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

import { openPath, deletePath } from "@/app/actions/path";
import { CompatBar } from "@/components/career/compat-bar";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Card, btn } from "@/components/ui";
import "@/styles/career.css";
import type { Compat } from "@/lib/contracts";
import type { CareerDict } from "@/lib/i18n/career";

export type PathRow = { id: string; dream: string; is_active: boolean; compat: Compat | null };

/**
 * The person's paths at the top of the career page, each one laid out like the chosen career: the % of the path's skills,
 * what to learn next (More info), and Go to my path / More info / Delete in one row. Server component.
 */
export function MyPathsSection({ paths, c }: { paths: PathRow[]; c: CareerDict }) {
  const T = c.careers;
  return (
    <ul className="stagger space-y-4">
      {paths.map((p) => (
        <li key={p.id}>
          <section aria-label={p.dream} className="rounded-2xl border border-accent/40 bg-brand-soft p-4 sm:p-6">
            <p className="text-xs font-bold text-flame-ink">{T.pathLabel}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="min-w-0 font-heading text-2xl font-bold break-words text-heading">{p.dream}</h2>
            </div>
            {p.compat && (
              <div className="mt-3">
                <Card className="bg-surface">
                  <CompatBar view="summary" compat={p.compat} labels={c.compat.bar} />
                </Card>
              </div>
            )}
            <div className="mt-3 grid grid-cols-3 gap-3">
              <form action={openPath.bind(null, p.id)} className="w-full">
                <button type="submit" className={`${btn} cr-3d w-full`}>{T.goToPath}</button>
              </form>
              {p.compat ? (
                <details className="group open:col-span-3">
                  <summary className="flex min-h-11 w-full cursor-pointer list-none items-center justify-center gap-2 rounded-full border border-border bg-surface px-5 text-sm font-bold text-heading transition hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
                    {T.moreInfo}
                  </summary>
                  <div className="mt-3">
                    <Card className="bg-surface">
                      <CompatBar view="details" maxGaps={8} compat={p.compat} labels={c.compat.bar} />
                    </Card>
                  </div>
                </details>
              ) : (
                <span className="flex min-h-11 items-center justify-center text-sm text-muted">{T.suggestionsEmpty}</span>
              )}
              <ConfirmDelete
                action={deletePath.bind(null, p.id)}
                label={T.deletePath}
                text={T.deletePath}
                confirmLabel={T.deletePathConfirm}
                fill
              />
            </div>
          </section>
        </li>
      ))}
    </ul>
  );
}

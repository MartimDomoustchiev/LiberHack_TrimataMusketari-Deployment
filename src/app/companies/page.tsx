import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, Plus } from "lucide-react";
import { ClearNotice } from "@/components/clear-notice";
import { Card, EmptyState, PageHeader, btn, textLink } from "@/components/ui";
import { listMyCompanies } from "@/lib/companies";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.companies.title };
}

/**
 * Companies as bubbles, one under the other. With exactly one company the tab opens it straight away.
 */
export default async function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  const [sp, { t }, { supabase }] = await Promise.all([searchParams, getT(), requireOnboarded()]);
  const C = t.companies;
  const companies = await listMyCompanies(supabase);
  if (companies.length === 1 && typeof sp.notice !== "string") redirect(`/companies/${companies[0].id}`);
  const notice = typeof sp.notice === "string" ? sp.notice : "";

  return (
    <div className="space-y-6">
      {notice && <ClearNotice />}
      <PageHeader icon={Building2} tone="flame" title={C.title} subtitle={C.sub}
        action={<Link href="/companies/new" className={btn}><Plus size={18} aria-hidden="true" /> {C.add}</Link>} />
      {notice === "created" && <p role="status" className="rounded-2xl bg-success-soft px-4 py-3 font-semibold text-success">{C.created}</p>}
      {notice === "left" && <p role="status" className="rounded-2xl bg-success-soft px-4 py-3 font-semibold text-success">{C.left}</p>}
      {companies.length === 0 ? (
        <EmptyState icon={Building2} tone="flame" title={C.empty} body={C.emptyBody} href="/companies/new" cta={C.add} />
      ) : (
        <ul className="space-y-3">
          {companies.map((c) => (
            <li key={c.id}>
              <Link href={`/companies/${c.id}`} className="block rounded-2xl">
                <Card className="flex flex-wrap items-center gap-4 transition hover:-translate-y-0.5 hover:border-brand hover:shadow-lift">
                  <div className="min-w-0 flex-[1_1_14rem]">
                    <p className="font-heading text-lg font-bold text-heading">{c.name}</p>
                    {c.about && <p className="mt-1 line-clamp-2 text-sm text-muted">{c.about}</p>}
                  </div>
                  <p className="text-sm font-semibold text-heading">{C.live(c.live)}</p>
                  <span className={`${textLink} text-sm font-bold text-brand`}>{C.open} →</span>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

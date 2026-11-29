import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { ClearNotice } from "@/components/clear-notice";
import { Card, EmptyState, PageHeader, btn } from "@/components/ui";
import { CompanyLogo } from "@/components/listing-ui";
import { InviteScene } from "@/components/invite-scene";
import { Tilt } from "@/components/tilt";
import { listMyCompanies } from "@/lib/companies";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import "@/styles/jobs.css";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.companies.title };
}

/**
 * The person's companies, one under the other: choose one to open its page (listings, settings, owners). Always the
 * list, also with one company, so "New company" is always there.
 */
export default async function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  const [sp, { t }, { supabase }] = await Promise.all([searchParams, getT(), requireOnboarded()]);
  const C = t.companies;
  const companies = await listMyCompanies(supabase);
  const notice = typeof sp.notice === "string" ? sp.notice : "";

  return (
    <div className="relative isolate space-y-6">
      {/* soft shapes drifting behind the page (decorative) */}
      <div className="jb-ambient" aria-hidden="true"><i /><i /><i /></div>
      {notice && <ClearNotice />}
      <PageHeader icon={Building2} tone="flame" title={C.title} subtitle={C.sub}
        action={<Link href="/companies/new" className={btn}><Plus size={18} aria-hidden="true" /> {C.add}</Link>} />
      {notice === "created" && <p role="status" className="scale-in rounded-2xl bg-success-soft px-4 py-3 font-semibold text-success">{C.created}</p>}
      {notice === "left" && <p role="status" className="scale-in rounded-2xl bg-success-soft px-4 py-3 font-semibold text-success">{C.left}</p>}
      {companies.length === 0 ? (
        <InviteScene><EmptyState icon={Building2} tone="flame" title={C.empty} body={C.emptyBody} href="/companies/new" cta={C.add} /></InviteScene>
      ) : (
        <ul className="stagger grid gap-4 sm:grid-cols-2">
          {companies.map((c) => (
            <li key={c.id}>
              <Tilt className="h-full">
                <Link href={`/companies/${c.id}`} className="block h-full rounded-2xl">
                  <Card className="flex h-full items-start gap-4 transition-colors hover:border-brand">
                    <span className="jb-bubble-logo inline-flex shrink-0"><CompanyLogo name={c.name} size={56} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-heading text-lg font-bold wrap-anywhere text-heading">{c.name}</p>
                      {c.about && <p className="mt-1 line-clamp-2 text-sm text-muted">{c.about}</p>}
                    </div>
                  </Card>
                </Link>
              </Tilt>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

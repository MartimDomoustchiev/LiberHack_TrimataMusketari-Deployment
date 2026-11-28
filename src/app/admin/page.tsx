import { notFound } from "next/navigation";
import { Flag, ShieldCheck } from "lucide-react";
import { getOptionalUser, requireOnboarded } from "@/lib/session";
import { closeReport, removeReportedPhoto } from "@/app/actions/admin";
import { avatarUrl } from "@/lib/anonymous";
import { Avatar, Card, PageHeader, Tag, btn, btnGhost } from "@/components/ui";
import type { Profile } from "@/lib/types";
import { formatDate, getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  // anyone who is not an admin gets a 404, so the tab title must not give away that this page exists
  const [{ t }, { profile }] = await Promise.all([getT(), getOptionalUser()]);
  return { title: profile?.is_admin ? t.titles.admin : t.titles.notFound };
}

type ReportRow = {
  id: string;
  target: string;
  reason: string;
  status: "open" | "closed";
  created_at: string;
  reporter_id: string;
  reporter_name: string;
  reported_id: string;
  reported_name: string;
  reported_role: Profile["role"];
  reported_headline: string;
  reported_bio: string;
  reported_avatar_path: string | null;
};

export default async function AdminPage() {
  const { supabase, profile } = await requireOnboarded();
  if (!profile.is_admin) notFound();
  const { t } = await getT();
  const A = t.admin;

  // admin_reports() lists reports for admins only (migration 11); empty until that migration runs
  const { data: reportData } = await supabase.rpc("admin_reports");
  const reports = ((reportData ?? []) as ReportRow[]).filter((r) => r.status === "open");
  const R = t.report;

  return (
    <div className="space-y-8">
      <PageHeader icon={ShieldCheck} tone="lagoon" title={A.title} subtitle={A.sub} />

      <section className="space-y-3" aria-labelledby="reports">
        <h2 id="reports" className="flex items-center gap-2 text-2xl font-bold">
          <Flag size={20} className="text-danger" aria-hidden="true" /> {R.sectionTitle} ({reports.length})
        </h2>
        {reports.length === 0 ? (
          <p className="text-sm text-muted">{R.noneOpen}</p>
        ) : (
          <ul className="space-y-3">
            {reports.map((r) => (
              <li key={r.id}>
                <Card className="space-y-3">
                  <div className="flex flex-wrap items-start gap-4">
                    <Avatar name={r.reported_name} size={48} src={avatarUrl(r.reported_avatar_path)} />
                    <div className="min-w-0 flex-[1_1_14rem]">
                      <p className="flex flex-wrap items-center gap-2 font-heading text-lg font-bold text-heading">
                        {r.reported_name}
                        <Tag tone="peach">{R.target[r.target] ?? r.target}</Tag>
                      </p>
                      {r.reported_headline && <p className="text-sm text-muted">{r.reported_headline}</p>}
                      {r.reported_bio && <p className="mt-1 text-sm">{r.reported_bio}</p>}
                    </div>
                  </div>
                  <p className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">&ldquo;{r.reason}&rdquo;</p>
                  <p className="text-xs text-muted">
                    {R.reportedBy(r.reporter_name)} · {formatDate(t, r.created_at)}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {r.reported_avatar_path && (
                      <form action={removeReportedPhoto.bind(null, r.id, r.reported_id)}>
                        <button className={btnGhost}>{R.removePhoto}</button>
                      </form>
                    )}
                    <form action={closeReport.bind(null, r.id)}>
                      <button className={btn}>{R.close}</button>
                    </form>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

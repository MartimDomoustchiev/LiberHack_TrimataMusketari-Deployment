import { notFound } from "next/navigation";
import { BadgeCheck, Briefcase, Building, Clock, Flag, ShieldCheck, ShieldOff } from "lucide-react";
import { getOptionalUser, requireOnboarded } from "@/lib/session";
import { closeReport, removeReportedPhoto, setVerified } from "@/app/actions/admin";
import { avatarUrl } from "@/lib/anonymous";
import { Avatar, Card, EmptyState, IconTile, PageHeader, Tag, btn, btnGhost } from "@/components/ui";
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

type Row = Pick<Profile, "id" | "role" | "full_name" | "company_name" | "headline" | "verification_note" | "is_verified"> & { created_at: string };

export default async function AdminPage() {
  const { supabase, profile } = await requireOnboarded();
  if (!profile.is_admin) notFound();
  const { t } = await getT();
  const A = t.admin;

  // admin_review_profiles() returns verification notes to admins only (migration 7);
  // before that migration, read the table directly.
  let rows: Row[] = [];
  const { data: reviewed, error: rpcError } = await supabase.rpc("admin_review_profiles");
  if (!rpcError) {
    rows = (reviewed ?? []) as Row[];
  } else {
    const { data } = await supabase
      .from("profiles")
      .select("id, role, full_name, company_name, headline, verification_note, is_verified, created_at")
      .in("role", ["employer", "experienced"])
      .eq("onboarded", true)
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<Row[]>();
    rows = data ?? [];
  }
  // admin_reports() lists reports for admins only (migration 11); empty until that migration runs
  const { data: reportData } = await supabase.rpc("admin_reports");
  const reports = ((reportData ?? []) as ReportRow[]).filter((r) => r.status === "open");
  const R = t.report;

  const pending = rows.filter((r) => !r.is_verified);
  const verified = rows.filter((r) => r.is_verified);

  const Person = ({ r }: { r: Row }) => (
    <Card className="flex flex-wrap items-center gap-4">
      <Avatar name={r.role === "employer" ? r.company_name || r.full_name : r.full_name} size={48} />
      <div className="min-w-0 flex-[1_1_14rem]">
        <p className="flex flex-wrap items-center gap-2 font-heading text-lg font-bold text-heading">
          {r.role === "employer" && r.company_name ? `${r.company_name} · ${r.full_name}` : r.full_name}
          <Tag tone={r.role === "employer" ? "sun" : "lagoon"}>{t.common.roles[r.role]}</Tag>
        </p>
        {r.headline && <p className="text-sm text-muted">{r.headline}</p>}
        <p className="mt-1 text-sm">
          <span className="font-bold text-heading">{A.note}</span>{" "}
          {r.verification_note ? <span className="break-all">{r.verification_note}</span> : <span className="text-muted">{A.noNote}</span>}
        </p>
        <p className="text-xs text-muted">{A.joined(formatDate(t, r.created_at))}</p>
      </div>
      <form action={setVerified.bind(null, r.id, !r.is_verified)}>
        {r.is_verified ? (
          <button className={btnGhost}>
            <ShieldOff size={16} aria-hidden="true" /> {A.unverify}
          </button>
        ) : (
          <button className={btn}>
            <BadgeCheck size={16} aria-hidden="true" /> {A.verify}
          </button>
        )}
      </form>
    </Card>
  );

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

      <section className="space-y-3" aria-labelledby="pending">
        <h2 id="pending" className="flex items-center gap-2 text-2xl font-bold">
          <Clock size={20} className="text-sun-ink" aria-hidden="true" /> {A.pending} ({pending.length})
        </h2>
        {pending.length === 0 ? (
          <EmptyState icon={Building} tone="lagoon" title={A.nonePending} body="" />
        ) : (
          <ul className="space-y-3">
            {pending.map((r) => (
              <li key={r.id}>
                <Person r={r} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="verified">
        <h2 id="verified" className="flex items-center gap-2 text-2xl font-bold">
          <IconTile icon={Briefcase} tone="lagoon" size="sm" /> {A.verifiedList} ({verified.length})
        </h2>
        {verified.length === 0 ? (
          <p className="text-sm text-muted">{A.noneVerified}</p>
        ) : (
          <ul className="space-y-3">
            {verified.map((r) => (
              <li key={r.id}>
                <Person r={r} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

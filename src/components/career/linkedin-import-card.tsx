import { isV3Enabled } from "@/lib/compat/contracts-shim";
import { getCareerT } from "@/lib/career/t";
import { formatDate } from "@/lib/i18n/server";
import { loadImportSummary } from "@/lib/linkedin/facts";
import { getOptionalUser } from "@/lib/session";
import { LinkedInImportForm, type ExistingImport } from "@/components/career/linkedin-import-form";

/**
 * The optional "Add your LinkedIn profile" card: a link field, the consent line and box, the "Upload your LinkedIn PDF"
 * alternative, a skip, and a short result. Server component: it reads the user's own import summary and passes plain
 * strings to the client form. Renders nothing when FEATURE_V3 is off, when nobody is signed in or the account is an
 * employer (the import is for people looking for work), and when the table does not exist yet (nothing could be saved).
 * Shown on the onboarding page above the existing form; `compact` (for /career) renders nothing once an import exists.
 * It does not redirect: unlike requireV3Page, it must work for people who have not finished onboarding.
 */
export async function LinkedInImportCard({ compact = false }: { compact?: boolean } = {}) {
  if (!isV3Enabled()) return null;
  const { supabase, user, profile } = await getOptionalUser();
  if (!user || !profile || profile.role === "employer") return null;

  const summary = await loadImportSummary(supabase, user.id);
  if (summary.state === "not-ready") return null;
  if (compact && summary.state === "ok") return null;

  const { c, t } = await getCareerT();
  const existing: ExistingImport | null =
    summary.state === "ok"
      ? {
          dateLabel: summary.fetchedAt ? formatDate(t, summary.fetchedAt) : "",
          counts: summary.counts,
          reimportInHours: summary.reimportInHours,
        }
      : null;
  return <LinkedInImportForm text={c.linkedin} existing={existing} compact={compact} />;
}

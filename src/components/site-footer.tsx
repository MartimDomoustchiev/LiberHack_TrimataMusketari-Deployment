import { LogoMark } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

/** Site-wide footer: the brand tagline and the copyright line. */
export async function SiteFooter() {
  const { t } = await getT();

  return (
    <footer className="no-print border-t border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-sm text-muted sm:px-6">
        <span className="flex items-center gap-2">
          <LogoMark size={22} />
          <span>{t.common.appTagline}</span>
        </span>
        <span>{t.jobs.footer.copyright}</span>
      </div>
    </footer>
  );
}

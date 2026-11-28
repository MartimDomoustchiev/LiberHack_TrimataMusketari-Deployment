import type { ReactNode } from "react";
import { Award, FileText, Route, Search } from "lucide-react";
import { LogoMark } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

const ICONS = [Route, Award, FileText, Search];

/** Two-column layout for sign-in and sign-up: colourful story panel + form. */
export async function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { t } = await getT();
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border border-border bg-surface shadow-card md:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink-band p-10 md:block">
        <span className="absolute -left-16 -top-16 h-64 w-64 rounded-full bg-[#dfbfa0]/15 blur-3xl" aria-hidden="true" />
        <span className="absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-[#a16d54]/20 blur-3xl" aria-hidden="true" />
        <span className="absolute bottom-24 left-10 h-32 w-32 rounded-full bg-[#dfbfa0]/10 blur-3xl" aria-hidden="true" />
        <div className="relative [--accent:#a16d54] [--lagoon:#f6ece1] [--sand:#dfbfa0]">
          <LogoMark size={44} />
          <p className="mt-6 font-heading text-4xl font-bold leading-tight text-white">{t.auth.shellTitle}</p>
          <ul className="mt-8 space-y-4">
            {t.auth.points.map((text, i) => {
              const Icon = ICONS[i % ICONS.length];
              return (
                <li key={text} className="flex items-center gap-3 text-[#f6ece1]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#f6ece1]" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  {text}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="p-6 sm:p-10">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mb-6 mt-1 text-muted">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

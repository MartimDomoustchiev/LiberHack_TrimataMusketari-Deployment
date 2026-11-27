import type { ReactNode } from "react";
import { Award, FileText, Route, Search } from "lucide-react";
import { LogoMark } from "@/components/ui";

const POINTS = [
  { icon: Route, text: "A step-by-step path to your dream job" },
  { icon: Award, text: "Log what you do. Small things count" },
  { icon: FileText, text: "An AI CV built from real achievements" },
  { icon: Search, text: "Get found by employers who see progress" },
];

/** Two-column layout for sign-in and sign-up: colourful story panel + form. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[2rem] border border-border bg-surface shadow-lift md:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-[#264653] p-10 md:block">
        <span className="absolute -left-16 -top-16 h-64 w-64 rounded-full bg-[#e76f51]/45 blur-3xl" aria-hidden="true" />
        <span className="absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-[#2a9d8f]/50 blur-3xl" aria-hidden="true" />
        <span className="absolute bottom-24 left-10 h-32 w-32 rounded-full bg-[#e9c46a]/30 blur-3xl" aria-hidden="true" />
        <div className="relative">
          <LogoMark size={44} />
          <p className="mt-6 font-heading text-4xl font-bold leading-tight text-[#fbf6ec]">Your progress is your CV.</p>
          <ul className="mt-8 space-y-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-[#e9dfcf]">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#e9c46a]" aria-hidden="true">
                  <Icon size={18} />
                </span>
                {text}
              </li>
            ))}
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

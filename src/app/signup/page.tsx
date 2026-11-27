import Link from "next/link";
import { Briefcase, Building, GraduationCap } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { signUp } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { IconTile, input, label, hint, type IconType, type Tone } from "@/components/ui";

export const metadata = { title: "Create account" };

const ROLES: [string, string, string, IconType, Tone][] = [
  ["youth", "I'm starting out", "Build a path, log progress, get a CV", GraduationCap, "flame"],
  ["experienced", "I'm experienced", "Be found, mentor and endorse", Briefcase, "lagoon"],
  ["employer", "I'm hiring", "Search talent and send messages", Building, "sun"],
];

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  const preset = typeof sp.role === "string" ? sp.role : "youth";
  return (
    <AuthShell title="Create your account" subtitle="Free, and takes less than a minute.">
      <ActionForm action={signUp} submitLabel="Create account" pendingLabel="Creating…">
        <fieldset>
          <legend className={label}>I am…</legend>
          <div className="grid gap-2">
            {ROLES.map(([value, title, desc, icon, tone]) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-border bg-surface-2 p-3 transition hover:border-accent-2 has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
              >
                <IconTile icon={icon} tone={tone} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-heading">{title}</span>
                  <span className="block text-xs text-muted">{desc}</span>
                </span>
                <input type="radio" name="role" value={value} defaultChecked={preset === value} required className="h-4 w-4" />
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="full_name" className={label}>Full name</label>
          <input id="full_name" name="full_name" autoComplete="name" required className={input} />
        </div>
        <div>
          <label htmlFor="email" className={label}>Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className={input} />
        </div>
        <div>
          <label htmlFor="password" className={label}>Password</label>
          <input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required className={input} />
          <p className={hint}>At least 8 characters.</p>
        </div>
      </ActionForm>
      <p className="mt-6 text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-bold text-brand">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

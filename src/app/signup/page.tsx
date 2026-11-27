import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { signUp } from "@/app/actions/auth";
import { Card, input, label } from "@/components/ui";

const ROLES = [
  ["youth", "I'm starting out", "Build a path, log progress, get a CV"],
  ["experienced", "I'm experienced", "Be found, mentor and endorse"],
  ["employer", "I'm hiring", "Search talent and send messages"],
] as const;

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  const preset = typeof sp.role === "string" ? sp.role : "youth";
  return (
    <div className="mx-auto max-w-md">
      <Card className="space-y-4">
        <h1 className="text-2xl font-bold">Create your account</h1>
        <ActionForm action={signUp} submitLabel="Create account" pendingLabel="Creating…">
          <fieldset>
            <legend className={label}>I am…</legend>
            <div className="space-y-2">
              {ROLES.map(([value, title, desc]) => (
                <label key={value} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                  <input type="radio" name="role" value={value} defaultChecked={preset === value} required className="mt-1" />
                  <span>
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-xs text-muted">{desc}</span>
                  </span>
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
            <p className="mt-1 text-xs text-muted">At least 8 characters.</p>
          </div>
        </ActionForm>
        <p className="text-sm text-muted">
          Already have an account? <Link href="/login" className="font-semibold text-brand">Sign in</Link>
        </p>
      </Card>
    </div>
  );
}

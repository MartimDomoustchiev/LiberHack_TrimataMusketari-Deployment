import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { signIn } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { input, label } from "@/components/ui";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  return (
    <AuthShell title="Welcome back 👋" subtitle="Sign in to keep building your path.">
      {sp.verify === "failed" && (
        <p role="alert" className="mb-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
          That verification link didn&apos;t work. If you already clicked it, your email may be confirmed, so try signing in. Otherwise request a new link.
        </p>
      )}
      <ActionForm action={signIn} submitLabel="Sign in" pendingLabel="Signing in…">
        <div>
          <label htmlFor="email" className={label}>Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className={input} />
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className={label}>Password</label>
            <Link href="/forgot-password" className="text-xs font-bold text-brand">
              Forgot password?
            </Link>
          </div>
          <input id="password" name="password" type="password" autoComplete="current-password" required className={input} />
        </div>
      </ActionForm>
      <p className="mt-6 text-sm text-muted">
        New here?{" "}
        <Link href="/signup" className="font-bold text-brand">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

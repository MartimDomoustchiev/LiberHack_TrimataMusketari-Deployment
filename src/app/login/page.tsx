import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { signIn } from "@/app/actions/auth";
import { Card, input, label } from "@/components/ui";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-md">
      <Card className="space-y-4">
        <h1 className="text-2xl font-bold">Welcome back</h1>
        {sp.verify === "failed" && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            That verification link didn&apos;t work. If you already clicked it, your email may be confirmed, so try signing in. Otherwise request a new link.
          </p>
        )}
        <ActionForm action={signIn} submitLabel="Sign in" pendingLabel="Signing in…">
          <div>
            <label htmlFor="email" className={label}>Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required className={input} />
          </div>
          <div>
            <label htmlFor="password" className={label}>Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required className={input} />
          </div>
        </ActionForm>
        <p className="text-sm text-muted">
          New here? <Link href="/signup" className="font-semibold text-brand">Create an account</Link>
        </p>
      </Card>
    </div>
  );
}

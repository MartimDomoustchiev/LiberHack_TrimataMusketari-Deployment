import Link from "next/link";
import { btn, btnGhost, Card } from "@/components/ui";

const ROLES = [
  {
    title: "I'm starting out",
    body: "Pick a dream career, get a step-by-step path, log what you do and build a CV that proves it.",
    cta: "Start my path",
    role: "youth",
  },
  {
    title: "I'm experienced",
    body: "Show what you've done and what you're open to. Be found by the right employers, and endorse young talent.",
    cta: "Create my profile",
    role: "experienced",
  },
  {
    title: "I'm hiring",
    body: "Describe who you need in plain words. See real progress and proof, not just a CV.",
    cta: "Find talent",
    role: "employer",
  },
] as const;

const STEPS = [
  ["1", "Pick a dream", "Tell us the job you want. AI builds your step-by-step path."],
  ["2", "Log what you do", "Every project, course or task you finish moves you forward and builds your profile."],
  ["3", "Get a real CV", "One click turns your log into a CV. Every line is tied to something you actually did."],
  ["4", "Get found", "Employers search by proof and progress, then message you directly."],
] as const;

export default function Home() {
  return (
    <div className="space-y-16">
      <section className="py-8 text-center sm:py-14">
        <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-brand">First job? Start here.</p>
        <h1 className="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight sm:text-6xl">
          Your progress is your CV.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">
          Build a career path, log what you actually do, and get discovered by employers.
          For young people starting out and experienced people who are hard to find.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/signup?role=youth" className={btn}>
            Start my path
          </Link>
          <Link href="/login" className={btnGhost}>
            Sign in
          </Link>
        </div>
      </section>

      <section aria-labelledby="how" className="space-y-6">
        <h2 id="how" className="text-2xl font-bold tracking-tight">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([n, title, body]) => (
            <li key={n}>
              <Card className="h-full">
                <span className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">
                  {n}
                </span>
                <p className="font-semibold">{title}</p>
                <p className="mt-1 text-sm text-muted">{body}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="who" className="space-y-6">
        <h2 id="who" className="text-2xl font-bold tracking-tight">
          Who it&apos;s for
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {ROLES.map((r) => (
            <Card key={r.role} className="flex flex-col">
              <p className="text-lg font-semibold">{r.title}</p>
              <p className="mt-2 flex-1 text-sm text-muted">{r.body}</p>
              <Link href={`/signup?role=${r.role}`} className={`${btnGhost} mt-4`}>
                {r.cta}
              </Link>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}

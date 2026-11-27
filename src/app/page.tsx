import Link from "next/link";
import { btn, btnGhost, Card } from "@/components/ui";

const ROLES = [
  {
    title: "I'm starting out",
    body: "Pick a dream career, get a step-by-step path, log what you do and build a CV that proves it.",
    cta: "Start my path",
    role: "youth",
    bar: "bg-accent",
  },
  {
    title: "I'm experienced",
    body: "Show what you've done and what you're open to. Be found by the right employers, and endorse young talent.",
    cta: "Create my profile",
    role: "experienced",
    bar: "bg-accent-2",
  },
  {
    title: "I'm hiring",
    body: "Describe who you need in plain words. See real progress and proof, not just a CV.",
    cta: "Find talent",
    role: "employer",
    bar: "bg-sand",
  },
] as const;

const STEPS = [
  ["1", "Pick a dream", "Tell us the job you want. AI builds your step-by-step path."],
  ["2", "Log what you do", "Every project, course or task you finish moves you forward and builds your profile."],
  ["3", "Get a real CV", "One click turns your log into a CV. Every line is tied to something you actually did."],
  ["4", "Get found", "Employers search by proof and progress, then message you directly."],
] as const;

const PREVIEW_STEPS = [
  ["Learn design basics", true],
  ["Master a design tool", true],
  ["Design your first logo", true],
  ["Build a small portfolio", false],
  ["Apply for an internship", false],
] as const;

/** Static product preview for the hero: a path card with an endorsement and a match badge. */
function HeroPreview() {
  return (
    <div className="relative mx-auto w-full max-w-sm" aria-hidden="true">
      <div className="absolute -right-6 -top-6 h-40 w-40 rounded-full bg-accent-2/30 blur-2xl" />
      <div className="absolute -bottom-8 -left-6 h-40 w-40 rounded-full bg-sand/40 blur-2xl" />
      <div className="relative rotate-1 rounded-3xl border border-border bg-surface p-5 shadow-card">
        <p className="text-xs font-bold uppercase tracking-wide text-brand">Path to</p>
        <p className="font-heading text-xl font-bold text-heading">Graphic designer</p>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-sand-soft">
          <div className="h-full w-3/5 rounded-full bg-linear-to-r from-accent to-accent-2" />
        </div>
        <ol className="mt-4 space-y-2.5 text-sm">
          {PREVIEW_STEPS.map(([title, done], i) => (
            <li key={title} className="flex items-center gap-3">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  done ? "bg-success text-surface" : "border-2 border-accent-2 text-heading"
                }`}
              >
                {done ? "✓" : i + 1}
              </span>
              <span className={done ? "text-muted line-through" : "font-semibold"}>{title}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="relative -mt-4 ml-8 -rotate-2 rounded-2xl border-l-4 border-accent bg-surface p-3 text-sm shadow-card">
        <p className="italic">“Clean concepts, readable at small sizes.”</p>
        <p className="mt-1 text-xs text-muted">Ivana, senior UX designer</p>
      </div>
      <span className="absolute -right-2 top-24 rotate-6 rounded-full bg-sand px-3 py-1 text-xs font-bold text-on-sand shadow-card">
        92% match
      </span>
    </div>
  );
}

export default function Home() {
  return (
    <div className="space-y-20">
      <section className="-mx-4 grid items-center gap-12 overflow-x-clip px-4 py-6 sm:py-12 md:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="mb-4 inline-flex rounded-full bg-sand-soft px-3 py-1 text-sm font-bold text-heading">
            First job? Start here.
          </p>
          <h1 className="text-5xl font-bold leading-[1.05] sm:text-6xl">
            Your{" "}
            <span className="relative whitespace-nowrap">
              <span className="relative z-10">progress</span>
              <span className="absolute inset-x-0 bottom-1 z-0 h-3 rounded-full bg-sand/70" aria-hidden="true" />
            </span>{" "}
            is your CV.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted">
            Build a career path, log what you actually do, and get discovered by employers. For young people
            starting out, and experienced people who are hard to find.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup?role=youth" className={btn}>
              Start my path
            </Link>
            <Link href="/signup?role=employer" className={btnGhost}>
              I&apos;m hiring
            </Link>
          </div>
          <p className="mt-6 text-sm text-muted">
            <strong className="text-heading">1 in 7</strong> young Bulgarians neither work nor study (Eurostat, 2025).
            We help them take the first step.
          </p>
        </div>
        <HeroPreview />
      </section>

      <section aria-labelledby="how" className="space-y-6">
        <h2 id="how" className="text-3xl font-bold">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([n, title, body]) => (
            <li key={n}>
              <Card className="h-full">
                <span className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-sand font-heading text-base font-bold text-on-sand">
                  {n}
                </span>
                <p className="font-heading text-lg font-bold text-heading">{title}</p>
                <p className="mt-1 text-sm text-muted">{body}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="who" className="space-y-6">
        <h2 id="who" className="text-3xl font-bold">
          Who it&apos;s for
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {ROLES.map((r) => (
            <Card key={r.role} className="relative flex flex-col overflow-hidden pt-7">
              <span className={`absolute inset-x-0 top-0 h-1.5 ${r.bar}`} aria-hidden="true" />
              <p className="font-heading text-xl font-bold text-heading">{r.title}</p>
              <p className="mt-2 flex-1 text-sm text-muted">{r.body}</p>
              <Link href={`/signup?role=${r.role}`} className={`${btnGhost} mt-5`}>
                {r.cta}
              </Link>
            </Card>
          ))}
        </div>
      </section>

      <section className="relative overflow-hidden rounded-3xl bg-[#264653] px-6 py-12 text-center sm:px-12">
        <span className="absolute -left-10 -top-10 h-40 w-40 rounded-full bg-accent/40 blur-2xl" aria-hidden="true" />
        <span className="absolute -bottom-12 -right-8 h-44 w-44 rounded-full bg-sand/30 blur-2xl" aria-hidden="true" />
        <h2 className="relative text-3xl font-bold text-[#fbf6ec] sm:text-4xl">All for one, one for all.</h2>
        <p className="relative mx-auto mt-3 max-w-xl text-[#e9dfcf]">
          Young people get a path. Experienced people get found and pass on what they know. Employers get proof.
        </p>
        <Link
          href="/signup"
          className="relative mt-6 inline-flex rounded-full bg-accent-2 px-6 py-3 text-sm font-bold text-[#264653] shadow-sm transition hover:brightness-105"
        >
          Join free
        </Link>
      </section>
    </div>
  );
}

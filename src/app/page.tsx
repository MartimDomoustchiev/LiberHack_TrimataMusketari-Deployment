import Link from "next/link";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Briefcase,
  Building,
  Check,
  FileText,
  GraduationCap,
  HeartHandshake,
  Search,
  Sparkles,
  Target,
  WandSparkles,
} from "lucide-react";
import { Avatar, IconTile, Tag, btn, btnGhost, type IconType, type Tone } from "@/components/ui";

const STEPS: { icon: IconType; tone: Tone; title: string; body: string }[] = [
  { icon: Target, tone: "flame", title: "Pick a dream", body: "Type the job you want. AI builds a clear, step-by-step path for you." },
  { icon: Award, tone: "lagoon", title: "Log what you do", body: "Projects, courses, volunteering. Each one moves your path forward." },
  { icon: FileText, tone: "sun", title: "Get a real CV", body: "One click turns your log into a CV. Every line is something you really did." },
  { icon: Search, tone: "peach", title: "Get found", body: "Employers search by proof and progress, then message you directly." },
];

const ROLES: { icon: IconType; tone: Tone; title: string; body: string; cta: string; role: string; points: string[] }[] = [
  {
    icon: GraduationCap,
    tone: "flame",
    title: "I'm starting out",
    body: "No experience yet? Perfect. Start here.",
    cta: "Start my path",
    role: "youth",
    points: ["AI career path", "Achievement log", "AI CV builder"],
  },
  {
    icon: Briefcase,
    tone: "lagoon",
    title: "I'm experienced",
    body: "Be found for the right role, and help young people grow.",
    cta: "Create my profile",
    role: "experienced",
    points: ["Show what you're open to", "Get found by employers", "Endorse young talent"],
  },
  {
    icon: Building,
    tone: "sun",
    title: "I'm hiring",
    body: "Describe who you need. See proof, not just CVs.",
    cta: "Find talent",
    role: "employer",
    points: ["Plain-language search", "Explained AI matches", "Message candidates"],
  },
];

const PREVIEW = [
  ["Learn design basics", "done"],
  ["Master a design tool", "done"],
  ["Design your first logo", "done"],
  ["Build a small portfolio", "next"],
  ["Apply for an internship", "todo"],
] as const;

/** Static product preview: floating cards showing the path, an endorsement, the AI CV and a match. */
function HeroPreview() {
  return (
    <div className="relative mx-auto h-[430px] w-full max-w-md" aria-hidden="true">
      <div className="absolute left-0 right-6 top-4 rounded-3xl border border-border bg-surface p-5 shadow-lift">
        <div className="flex items-center gap-3">
          <IconTile icon={Target} tone="flame" size="sm" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">My path</p>
            <p className="font-heading text-lg font-bold leading-tight text-heading">Graphic designer</p>
          </div>
          <span className="ml-auto rounded-full bg-lagoon-soft px-2 py-0.5 text-xs font-bold text-lagoon-ink">60%</span>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-sand-soft">
          <div className="h-full w-3/5 rounded-full bg-linear-to-r from-accent via-accent-2 to-sand" />
        </div>
        <ol className="mt-4 space-y-2.5 text-sm">
          {PREVIEW.map(([title, state], i) => (
            <li key={title} className="flex items-center gap-3">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  state === "done"
                    ? "bg-lagoon text-white"
                    : state === "next"
                      ? "animate-soft-pulse bg-accent text-white"
                      : "border-2 border-border text-muted"
                }`}
              >
                {state === "done" ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span className={state === "done" ? "text-muted line-through" : state === "next" ? "font-bold text-heading" : "text-muted"}>
                {title}
              </span>
              {state === "next" && <span className="ml-auto rounded-full bg-flame-soft px-2 py-0.5 text-[10px] font-bold text-flame-ink">NEXT</span>}
            </li>
          ))}
        </ol>
      </div>

      <div className="absolute -right-2 top-0 rotate-6 rounded-2xl bg-sand px-3 py-2 text-sm font-bold text-on-sand shadow-lift">
        92% match ✨
      </div>

      <div className="absolute bottom-16 left-6 right-0 -rotate-2 rounded-2xl border border-border bg-surface p-3.5 shadow-lift">
        <div className="flex items-center gap-2.5">
          <Avatar name="Ivana Koleva" size={34} />
          <div className="min-w-0">
            <p className="text-sm font-bold text-heading">Ivana endorsed your logo</p>
            <p className="truncate text-xs text-muted">“Clean concepts, readable at small sizes.”</p>
          </div>
          <BadgeCheck className="ml-auto shrink-0 text-lagoon" size={20} />
        </div>
      </div>

      <div className="absolute bottom-0 left-0 flex rotate-1 items-center gap-2.5 rounded-2xl bg-[#264653] px-4 py-3 text-sm font-bold text-white shadow-lift">
        <WandSparkles size={18} className="text-[#e9c46a]" />
        Your CV is ready
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="space-y-24">
      {/* hero */}
      <section className="relative -mt-8 pb-6 pt-10 sm:pt-16">
        <div
          className="bg-mesh pointer-events-none absolute inset-y-0 left-1/2 -z-10 w-screen -translate-x-1/2 [mask-image:linear-gradient(to_bottom,black_65%,transparent)]"
          aria-hidden="true"
        />
        <div className="grid items-center gap-12 md:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-surface/80 px-3 py-1.5 text-sm font-bold text-heading shadow-card">
              <Sparkles size={15} className="text-accent" aria-hidden="true" />
              AI-powered first-job platform
            </p>
            <h1 className="text-5xl font-bold leading-[1.04] sm:text-6xl lg:text-7xl">
              Your <span className="text-gradient">progress</span> is your CV.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              Pick a dream job, follow a step-by-step path, log what you actually do, and get discovered by employers who
              see real progress.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup?role=youth" className={`${btn} px-6 py-3 text-base`}>
                Start my path <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link href="/signup?role=employer" className={`${btnGhost} px-6 py-3 text-base`}>
                I&apos;m hiring
              </Link>
            </div>
            <div className="mt-8 flex items-center gap-3">
              <div className="flex -space-x-2.5">
                {["Teodora M", "Georgi P", "Elena D", "Viktor A"].map((n) => (
                  <span key={n} className="rounded-full ring-2 ring-background">
                    <Avatar name={n} size={34} />
                  </span>
                ))}
              </div>
              <p className="text-sm text-muted">
                <strong className="text-heading">1 in 7</strong> young Bulgarians neither work nor study.
                <br className="hidden sm:block" /> We help them take the first step.
              </p>
            </div>
          </div>
          <HeroPreview />
        </div>
      </section>

      {/* how it works */}
      <section aria-labelledby="how" className="space-y-8">
        <div className="text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-brand">How it works</p>
          <h2 id="how" className="mt-2 text-4xl font-bold">
            From dream to first job in 4 steps
          </h2>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="group relative rounded-3xl border border-border bg-surface p-6 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
              <span className="absolute right-5 top-4 font-heading text-5xl font-bold text-border transition group-hover:text-sand" aria-hidden="true">
                {i + 1}
              </span>
              <IconTile icon={s.icon} tone={s.tone} size="lg" />
              <p className="mt-4 font-heading text-xl font-bold text-heading">{s.title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* who it's for */}
      <section aria-labelledby="who" className="space-y-8">
        <div className="text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-lagoon-ink">For everyone</p>
          <h2 id="who" className="mt-2 text-4xl font-bold">
            Who it&apos;s for
          </h2>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {ROLES.map((r) => (
            <div
              key={r.role}
              className={`flex flex-col rounded-3xl p-6 shadow-card transition hover:-translate-y-1 hover:shadow-lift ${
                r.tone === "flame" ? "bg-flame-soft" : r.tone === "lagoon" ? "bg-lagoon-soft" : "bg-sun-soft"
              }`}
            >
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-surface shadow-card" aria-hidden="true">
                <r.icon
                  size={26}
                  className={r.tone === "flame" ? "text-flame-ink" : r.tone === "lagoon" ? "text-lagoon-ink" : "text-sun-ink"}
                />
              </span>
              <p className="mt-4 font-heading text-2xl font-bold text-heading">{r.title}</p>
              <p className="mt-1 text-sm text-foreground/80">{r.body}</p>
              <ul className="mt-4 flex-1 space-y-2 text-sm font-semibold text-heading">
                {r.points.map((pt) => (
                  <li key={pt} className="flex items-center gap-2">
                    <Check size={16} strokeWidth={3} className="shrink-0 text-lagoon-ink" aria-hidden="true" />
                    {pt}
                  </li>
                ))}
              </ul>
              <Link href={`/signup?role=${r.role}`} className={`${btn} mt-6`}>
                {r.cta} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* skills strip */}
      <section className="flex flex-wrap justify-center gap-2" aria-label="Example skills people log">
        {["Figma", "Teamwork", "JavaScript", "First aid", "Social media", "Photoshop", "Video editing", "Public speaking", "Excel", "Customer service", "Python", "Illustration"].map(
          (s) => (
            <Tag key={s}>{s}</Tag>
          ),
        )}
      </section>

      {/* closing band */}
      <section className="relative overflow-hidden rounded-[2rem] bg-[#264653] px-6 py-14 text-center sm:px-12">
        <span className="absolute -left-16 -top-16 h-56 w-56 rounded-full bg-[#e76f51]/45 blur-3xl" aria-hidden="true" />
        <span className="absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-[#2a9d8f]/50 blur-3xl" aria-hidden="true" />
        <span className="absolute left-1/2 top-0 h-40 w-40 -translate-x-1/2 rounded-full bg-[#e9c46a]/25 blur-3xl" aria-hidden="true" />
        <HeartHandshake size={40} className="relative mx-auto text-[#e9c46a]" aria-hidden="true" />
        <h2 className="relative mt-4 text-4xl font-bold text-[#fbf6ec] sm:text-5xl">All for one, one for all.</h2>
        <p className="relative mx-auto mt-4 max-w-xl text-lg text-[#e9dfcf]">
          Young people get a path. Experienced people get found and pass on what they know. Employers get proof.
        </p>
        <Link
          href="/signup"
          className="relative mt-8 inline-flex items-center gap-2 rounded-full bg-[#f4a261] px-7 py-3.5 font-bold text-[#264653] shadow-lift transition hover:-translate-y-0.5 hover:brightness-105"
        >
          Join free <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}

/**
 * Seeds demo data into the Supabase project named in .env.local.
 * Creates real, already-confirmed auth users with the service-role key (server only).
 *
 *   SEED_PASSWORD=choose-a-password npm run seed -- --yes
 *
 * Safe to re-run: existing demo users are reused and their demo data is replaced.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.SEED_PASSWORD;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
if (!password || password.length < 8) throw new Error("Set SEED_PASSWORD (min 8 chars) for the demo accounts");
if (!process.argv.includes("--yes")) {
  console.error(`This will write demo data to ${url}\nRe-run with --yes to continue.`);
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

type Ach = { title: string; description: string; skills: string[]; days: number; step?: number; proof?: string };
type Person = {
  email: string;
  name: string;
  role: "youth" | "experienced" | "employer";
  headline: string;
  city: string;
  bio?: string;
  skills?: string[];
  open_to?: string[];
  company?: string;
  dream?: string;
  steps?: [string, string][];
  doneSteps?: number;
  fresh?: boolean; // confirmed account that has not onboarded yet (for the live demo)
  achievements?: Ach[];
};

const DESIGN_STEPS: [string, string][] = [
  ["Learn design basics", "Colour, type and layout. Finish one beginner course."],
  ["Master a design tool", "Get comfortable with Figma or Photoshop."],
  ["Design your first logo", "Make a logo for a friend, club or imaginary brand."],
  ["Build a small portfolio", "Collect 3 pieces with a short note on each."],
  ["Get feedback from a pro", "Show your work to a working designer."],
  ["Apply for an internship", "Message studios and apply for junior roles."],
];
const WEB_STEPS: [string, string][] = [
  ["Learn HTML, CSS and JavaScript", "Finish a beginner web course."],
  ["Build a personal website", "Publish a simple site about you."],
  ["Learn a framework", "Pick React and build a small app."],
  ["Contribute to a project", "Fix a bug or help on an open-source project."],
  ["Build a portfolio project", "Ship one app you are proud of."],
  ["Apply for junior roles", "Apply and practise interview questions."],
];
const CARE_STEPS: [string, string][] = [
  ["Explore nursing careers", "Talk to a nurse and read about the training."],
  ["Complete first-aid training", "Get a first-aid certificate."],
  ["Volunteer in a care setting", "Help at a clinic, hospice or charity."],
  ["Apply to a nursing programme", "Prepare documents and apply."],
];

const people: Person[] = [
  { email: "teodora@demo.oneforall.test", name: "Teodora Marinova", role: "youth", headline: "Aspiring graphic designer", city: "Sofia",
    bio: "17, loves posters and branding.", skills: ["Teamwork"], dream: "Graphic designer", steps: DESIGN_STEPS, doneSteps: 3,
    achievements: [
      { title: "Designed a logo for the school robotics club", description: "Made 3 concepts, the club voted for mine and now uses it on shirts.", skills: ["Figma", "Logo design"], days: 40, step: 3 },
      { title: "Poster for the charity concert", description: "Designed the A3 poster, printed 50 copies.", skills: ["Photoshop", "Illustration"], days: 20 },
      { title: "Finished a 6-week Figma course", description: "Completed all exercises.", skills: ["Figma", "UI design"], days: 70, step: 2 },
    ] },
  { email: "georgi@demo.oneforall.test", name: "Georgi Petrov", role: "youth", headline: "Learning web development", city: "Plovdiv",
    skills: ["HTML"], dream: "Web developer", steps: WEB_STEPS, doneSteps: 2,
    achievements: [
      { title: "Built a personal website", description: "Plain HTML and CSS, hosted for free.", skills: ["HTML", "CSS"], days: 55, step: 2 },
      { title: "Completed a JavaScript course", description: "Finished all 40 lessons.", skills: ["JavaScript"], days: 30, step: 1 },
    ] },
  { email: "elena@demo.oneforall.test", name: "Elena Dimitrova", role: "youth", headline: "Future nurse", city: "Varna",
    dream: "Nurse", steps: CARE_STEPS, doneSteps: 2,
    achievements: [
      { title: "First-aid certificate", description: "Two-day course with the Red Cross.", skills: ["First aid"], days: 90, step: 2 },
      { title: "Volunteered at a care home", description: "Weekly visits, helped with activities.", skills: ["Empathy", "Communication"], days: 25, step: 3 },
    ] },
  { email: "viktor@demo.oneforall.test", name: "Viktor Angelov", role: "youth", headline: "Video editing and social media", city: "Sofia",
    dream: "Social media manager", steps: DESIGN_STEPS.slice(0, 4), doneSteps: 1,
    achievements: [
      { title: "Ran the school Instagram for a term", description: "Posted 3 times a week, followers grew from 200 to 650.", skills: ["Social media", "Content creation"], days: 35 },
      { title: "Edited 5 short videos", description: "Used CapCut for the school sports day.", skills: ["Video editing", "CapCut"], days: 15 },
    ] },

  { email: "petar@demo.oneforall.test", name: "Petar Stoyanov", role: "experienced", headline: "Senior DevOps engineer, 15 years", city: "Sofia",
    bio: "Built and ran infrastructure for fintech and e-commerce teams.", skills: ["Kubernetes", "AWS", "CI/CD", "Terraform"], open_to: ["advisory", "part-time", "mentoring"],
    achievements: [
      { title: "Migrated a payment platform to Kubernetes", description: "Zero-downtime migration of 40 services.", skills: ["Kubernetes", "AWS"], days: 400 },
      { title: "Cut deploy time from 40 to 6 minutes", description: "Rebuilt the CI/CD pipeline.", skills: ["CI/CD"], days: 250 },
    ] },
  { email: "ivana@demo.oneforall.test", name: "Ivana Koleva", role: "experienced", headline: "Senior UX designer", city: "Sofia",
    bio: "10 years designing products. Happy to review juniors' work.", skills: ["UX design", "Figma", "User research"], open_to: ["mentoring", "part-time"],
    achievements: [{ title: "Redesigned a banking app", description: "Task success rate up 28% in user tests.", skills: ["UX design", "User research"], days: 300 }] },
  { email: "nikolay@demo.oneforall.test", name: "Nikolay Hristov", role: "experienced", headline: "Marketing director, hospitality", city: "Varna",
    skills: ["Marketing strategy", "Social media", "Branding"], open_to: ["full-time", "advisory"] },

  { email: "maria@demo.oneforall.test", name: "Maria Ivanova", role: "youth", headline: "", city: "", fresh: true },

  { email: "pixel@demo.oneforall.test", name: "Daniela Todorova", role: "employer", headline: "Design studio hiring juniors", city: "Sofia", company: "Pixel Studio" },
  { email: "technova@demo.oneforall.test", name: "Stefan Iliev", role: "employer", headline: "Software company", city: "Plovdiv", company: "TechNova" },
];

async function findUserId(email: string): Promise<string | null> {
  for (let page = 1; page < 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureUser(p: Person): Promise<string> {
  const { data, error } = await admin.auth.admin.createUser({
    email: p.email,
    password,
    email_confirm: true,
    user_metadata: { role: p.role, full_name: p.name },
  });
  if (!error && data.user) return data.user.id;
  const existing = await findUserId(p.email);
  if (!existing) throw error ?? new Error(`could not create ${p.email}`);
  return existing;
}

const day = (daysAgo: number) => new Date(Date.now() - daysAgo * 864e5).toISOString().slice(0, 10);
function must<T>(r: { data: unknown; error: { message: string } | null }, what: string): T {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as T;
}

async function seedPerson(p: Person): Promise<{ id: string; achievementIds: string[] }> {
  const id = await ensureUser(p);

  // reset previous demo data for a clean re-run
  await admin.from("paths").delete().eq("user_id", id);
  await admin.from("achievements").delete().eq("user_id", id);

  if (p.fresh) {
    // the demo user starts at onboarding with no path, no achievements, not discoverable
    const { error: freshError } = await admin
      .from("profiles")
      .update({ full_name: p.name, headline: "", city: "", bio: "", declared_skills: [], skills: [], open_to: [], is_discoverable: false, onboarded: false })
      .eq("id", id);
    if (freshError) throw freshError;
    await admin.from("cvs").delete().eq("user_id", id);
    await admin.from("messages").delete().or(`sender_id.eq.${id},recipient_id.eq.${id}`);
    await admin.from("ai_usage").delete().eq("user_id", id);
    console.log(`✓ ${p.role.padEnd(11)} ${p.name}  <${p.email}>  (fresh: starts at onboarding)`);
    return { id, achievementIds: [] };
  }

  const { error } = await admin
    .from("profiles")
    .update({
      full_name: p.name,
      headline: p.headline,
      city: p.city,
      bio: p.bio ?? "",
      company_name: p.company ?? "",
      declared_skills: p.skills ?? [],
      skills: p.skills ?? [],
      open_to: p.open_to ?? [],
      is_discoverable: p.role !== "employer",
      onboarded: true,
    })
    .eq("id", id);
  if (error) throw error;

  const stepIds: string[] = [];
  if (p.dream && p.steps) {
    const path = must<{ id: string }>(await admin.from("paths").insert({ user_id: id, dream: p.dream }).select("id").single(), "path");
    const rows = must<{ id: string; position: number }[]>(
      await admin
        .from("path_steps")
        .insert(p.steps.map(([title, description], i) => ({ path_id: path.id, position: i + 1, title, description, done: i < (p.doneSteps ?? 0) })))
        .select("id, position")
        .order("position"),
      "steps",
    );
    for (const r of rows) stepIds.push(r.id as string);
  }

  const achievementIds: string[] = [];
  for (const a of p.achievements ?? []) {
    const row = must<{ id: string }>(
      await admin
        .from("achievements")
        .insert({
          user_id: id,
          title: a.title,
          description: a.description,
          skills: a.skills,
          achieved_on: day(a.days),
          step_id: a.step ? (stepIds[a.step - 1] ?? null) : null,
          proof_url: a.proof ?? null,
        })
        .select("id")
        .single(),
      "achievement",
    );
    achievementIds.push(row.id as string);
  }

  // derived skills = declared + achievement skills
  const all = [...new Set([...(p.skills ?? []), ...(p.achievements ?? []).flatMap((a) => a.skills)])];
  if (all.length) await admin.from("profiles").update({ skills: all }).eq("id", id);

  console.log(`✓ ${p.role.padEnd(11)} ${p.name}  <${p.email}>`);
  return { id, achievementIds };
}

async function main() {
  const seeded = new Map<string, { id: string; achievementIds: string[] }>();
  for (const p of people) seeded.set(p.email, await seedPerson(p));

  // Ivana (experienced) endorses Teodora's logo project
  const ivana = seeded.get("ivana@demo.oneforall.test")!;
  const teodora = seeded.get("teodora@demo.oneforall.test")!;
  const logo = teodora.achievementIds[0];
  await admin.from("endorsements").delete().eq("achievement_id", logo);
  const { error } = await admin.from("endorsements").insert({
    achievement_id: logo,
    endorser_id: ivana.id,
    comment: "I reviewed the three concepts. Clean, readable at small sizes, and she explained her choices well.",
  });
  if (error) throw error;
  console.log("✓ endorsement: Ivana → Teodora's logo");
  console.log(`\nDone. Demo logins use the SEED_PASSWORD you provided. Fresh youth (starts at onboarding): maria@demo.oneforall.test. Employer: pixel@demo.oneforall.test`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

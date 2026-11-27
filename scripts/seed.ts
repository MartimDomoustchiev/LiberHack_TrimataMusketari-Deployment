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
  verified?: boolean; // employers / experienced: checked by the team (default true)
  admin?: boolean;
  note?: string; // how the team can verify them
  achievements?: Ach[];
};

// Demo data is in Bulgarian, the app's default language.
const DESIGN_STEPS: [string, string][] = [
  ["Научи основите на дизайна", "Цветове, шрифтове и композиция. Завърши един курс за начинаещи."],
  ["Овладей дизайн програма", "Свикни с Figma или Photoshop."],
  ["Направи първото си лого", "Създай лого за приятел, клуб или измислена марка."],
  ["Събери малко портфолио", "Събери 3 проекта с кратка бележка към всеки."],
  ["Поискай обратна връзка от професионалист", "Покажи работата си на дизайнер от практиката."],
  ["Кандидатствай за стаж", "Пиши на студия и кандидатствай за начални позиции."],
];
const WEB_STEPS: [string, string][] = [
  ["Научи HTML, CSS и JavaScript", "Завърши курс по уеб за начинаещи."],
  ["Направи личен сайт", "Публикувай прост сайт за себе си."],
  ["Научи framework", "Избери React и направи малко приложение."],
  ["Включи се в проект", "Поправи грешка или помогни в open-source проект."],
  ["Направи проект за портфолиото", "Пусни едно приложение, с което се гордееш."],
  ["Кандидатствай за junior позиции", "Кандидатствай и се упражнявай за интервюта."],
];
const CARE_STEPS: [string, string][] = [
  ["Разбери повече за професията на медицинска сестра", "Поговори с медицинска сестра и прочети за обучението."],
  ["Мини курс по първа помощ", "Вземи сертификат за първа помощ."],
  ["Стани доброволец в грижата за хора", "Помагай в клиника, хоспис или благотворителна организация."],
  ["Кандидатствай за програма по здравни грижи", "Подготви документите и кандидатствай."],
];

const people: Person[] = [
  { email: "teodora@demo.oneforall.test", name: "Теодора Маринова", role: "youth", headline: "Бъдещ графичен дизайнер", city: "София",
    bio: "На 17 години, обича плакати и брандинг.", skills: ["Работа в екип"], dream: "Графичен дизайнер", steps: DESIGN_STEPS, doneSteps: 3,
    achievements: [
      { title: "Лого за училищния клуб по роботика", description: "Направих 3 идеи, клубът избра моята и вече я носи на тениските си.", skills: ["Figma", "Лого дизайн"], days: 40, step: 3 },
      { title: "Плакат за благотворителен концерт", description: "Направих плакат формат A3, отпечатани бяха 50 броя.", skills: ["Photoshop", "Илюстрация"], days: 20 },
      { title: "Завърших 6-седмичен курс по Figma", description: "Направих всички упражнения.", skills: ["Figma", "UI дизайн"], days: 70, step: 2 },
    ] },
  { email: "georgi@demo.oneforall.test", name: "Георги Петров", role: "youth", headline: "Уча уеб програмиране", city: "Пловдив",
    skills: ["HTML"], dream: "Уеб програмист", steps: WEB_STEPS, doneSteps: 2,
    achievements: [
      { title: "Направих личен сайт", description: "Само с HTML и CSS, публикуван безплатно.", skills: ["HTML", "CSS"], days: 55, step: 2 },
      { title: "Завърших курс по JavaScript", description: "Минах всичките 40 урока.", skills: ["JavaScript"], days: 30, step: 1 },
    ] },
  { email: "elena@demo.oneforall.test", name: "Елена Димитрова", role: "youth", headline: "Бъдеща медицинска сестра", city: "Варна",
    dream: "Медицинска сестра", steps: CARE_STEPS, doneSteps: 2,
    achievements: [
      { title: "Сертификат по първа помощ", description: "Двудневен курс с Българския Червен кръст.", skills: ["Първа помощ"], days: 90, step: 2 },
      { title: "Доброволец в дом за възрастни хора", description: "Посещения всяка седмица, помагах в заниманията.", skills: ["Емпатия", "Комуникация"], days: 25, step: 3 },
    ] },
  { email: "viktor@demo.oneforall.test", name: "Виктор Ангелов", role: "youth", headline: "Видео монтаж и социални мрежи", city: "София",
    dream: "Мениджър социални мрежи", steps: DESIGN_STEPS.slice(0, 4), doneSteps: 1,
    achievements: [
      { title: "Водих училищния Instagram цял срок", description: "Публикувах 3 пъти седмично, последователите станаха от 200 на 650.", skills: ["Социални мрежи", "Съдържание"], days: 35 },
      { title: "Монтирах 5 кратки видеа", description: "С CapCut, за спортния празник на училището.", skills: ["Видео монтаж", "CapCut"], days: 15 },
    ] },

  { email: "petar@demo.oneforall.test", name: "Петър Стоянов", role: "experienced", headline: "Senior DevOps инженер, 15 години опит", city: "София",
    bio: "Изграждал и поддържал инфраструктура за финтех и онлайн търговия.", skills: ["Kubernetes", "AWS", "CI/CD", "Terraform"], open_to: ["advisory", "part-time", "mentoring"],
    achievements: [
      { title: "Преместих платежна платформа в Kubernetes", description: "Миграция на 40 услуги без прекъсване.", skills: ["Kubernetes", "AWS"], days: 400 },
      { title: "Съкратих времето за деплой от 40 на 6 минути", description: "Изградих наново CI/CD процеса.", skills: ["CI/CD"], days: 250 },
    ] },
  { email: "ivana@demo.oneforall.test", name: "Ивана Колева", role: "experienced", headline: "Senior UX дизайнер", city: "София",
    bio: "10 години създавам продукти. С удоволствие преглеждам работата на начинаещи.", skills: ["UX дизайн", "Figma", "Потребителски проучвания"], open_to: ["mentoring", "part-time"],
    achievements: [{ title: "Нов дизайн на банково приложение", description: "Успеваемостта на задачите в тестовете с потребители се повиши с 28%.", skills: ["UX дизайн", "Потребителски проучвания"], days: 300 }] },
  { email: "nikolay@demo.oneforall.test", name: "Николай Христов", role: "experienced", headline: "Маркетинг директор, туризъм и хотелиерство", city: "Варна",
    skills: ["Маркетинг стратегия", "Социални мрежи", "Брандинг"], open_to: ["full-time", "advisory"] },

  { email: "maria@demo.oneforall.test", name: "Мария Иванова", role: "youth", headline: "", city: "", fresh: true },

  { email: "pixel@demo.oneforall.test", name: "Даниела Тодорова", role: "employer", headline: "Дизайн студио, търсим начинаещи", city: "София", company: "Pixel Studio" },
  { email: "technova@demo.oneforall.test", name: "Стефан Илиев", role: "employer", headline: "Софтуерна компания", city: "Пловдив", company: "TechNova",
    verified: false, note: "technova.bg, ЕИК 204512345" },
  { email: "admin@demo.oneforall.test", name: "Екипът на OneForAll", role: "experienced", headline: "Проверява работодатели и ментори", city: "София",
    skills: ["Общност"], admin: true },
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
  // re-run: the demo login always uses the SEED_PASSWORD given now
  const { error: updateError } = await admin.auth.admin.updateUserById(existing, { password, email_confirm: true });
  if (updateError) throw updateError;
  return existing;
}

/** Only rows between two demo accounts; conversations with real people are never touched. */
let demoIds: string[] = [];
const betweenDemo = (a: string, b: string, id: string) =>
  `and(${a}.eq.${id},${b}.in.(${demoIds.join(",")})),and(${b}.eq.${id},${a}.in.(${demoIds.join(",")}))`;

const day = (daysAgo: number) => new Date(Date.now() - daysAgo * 864e5).toISOString().slice(0, 10);
function must<T>(r: { data: unknown; error: { message: string } | null }, what: string): T {
  if (r.error || r.data === null || r.data === undefined) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as T;
}

let warnedFlags = false;

async function seedPerson(p: Person, id: string): Promise<{ id: string; achievementIds: string[] }> {
  // reset previous demo data for a clean re-run
  await admin.from("connections").delete().or(betweenDemo("requester_id", "addressee_id", id));
  await admin.from("messages").delete().or(betweenDemo("sender_id", "recipient_id", id));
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
      is_discoverable: p.role !== "employer" && !p.admin,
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

  // verification flags (migration 20261125000004). Skipped with a note if that migration hasn't run yet.
  if (p.role !== "youth") {
    const { error: flagError } = await admin
      .from("profiles")
      .update({ is_verified: p.verified ?? true, is_admin: p.admin ?? false, verification_note: p.note ?? "" })
      .eq("id", id);
    // demo starts on the free plan (ignored if the premium migration hasn't run)
    await admin
      .from("profiles")
      .update({ plan: "free", plan_renews_at: null, stripe_subscription_id: null })
      .eq("id", id);
    if (flagError && !warnedFlags) {
      warnedFlags = true;
      console.warn(`  (verification columns not found, run supabase/migrations/20261125000004_verification.sql: ${flagError.message})`);
    }
  }

  // derived skills = declared + achievement skills
  const all = [...new Set([...(p.skills ?? []), ...(p.achievements ?? []).flatMap((a) => a.skills)])];
  if (all.length) await admin.from("profiles").update({ skills: all }).eq("id", id);

  console.log(`✓ ${p.role.padEnd(11)} ${p.name}  <${p.email}>`);
  return { id, achievementIds };
}

async function main() {
  const seeded = new Map<string, { id: string; achievementIds: string[] }>();
  const ids: string[] = [];
  for (const p of people) ids.push(await ensureUser(p));
  demoIds = ids;
  for (const [i, p] of people.entries()) seeded.set(p.email, await seedPerson(p, ids[i]));

  // Ivana (experienced) endorses Teodora's logo project
  const ivana = seeded.get("ivana@demo.oneforall.test")!;
  const teodora = seeded.get("teodora@demo.oneforall.test")!;
  const logo = teodora.achievementIds[0];
  await admin.from("endorsements").delete().eq("achievement_id", logo);
  const { error } = await admin.from("endorsements").insert({
    achievement_id: logo,
    endorser_id: ivana.id,
    comment: "Прегледах трите идеи. Изчистени, четими и в малък размер, а тя добре обясни избора си.",
  });
  if (error) throw error;
  console.log("✓ endorsement: Ivana → Teodora's logo");
  console.log(`\nDone. Demo logins use the SEED_PASSWORD you provided. Fresh youth (starts at onboarding): maria@demo.oneforall.test. Employer: pixel@demo.oneforall.test. Admin: admin@demo.oneforall.test (TechNova waits for verification)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

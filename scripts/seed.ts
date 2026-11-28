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
  // Since migration 73 sign-up makes everybody an ordinary person (role youth), whatever role is asked for, so the
  // demo "employer" accounts are ordinary accounts with a company name after the first seed; the role here only picks the demo data.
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
  premium?: boolean; // demo employer on the paid plan (no Stripe subscription behind it)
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

  // more (fictional) companies, so the internship board looks like the real thing
  { email: "morskibriz@demo.oneforall.test", name: "Гергана Николова", role: "employer", headline: "Хотели на морето", city: "Варна", company: "Морски бриз Хотели" },
  { email: "datalab@demo.oneforall.test", name: "Мартин Колев", role: "employer", headline: "Анализ на данни и AI", city: "София", company: "DataLab София" },
  { email: "finplus@demo.oneforall.test", name: "Радослава Пенева", role: "employer", headline: "Счетоводство и финанси за малкия бизнес", city: "София", company: "Финанси Плюс" },
  { email: "impuls@demo.oneforall.test", name: "Борис Ганев", role: "employer", headline: "Рекламна агенция", city: "Пловдив", company: "Импулс Реклама", premium: true },
  { email: "medika@demo.oneforall.test", name: "Анелия Стоева", role: "employer", headline: "Медицински център", city: "Варна", company: "Медика Център" },
  { email: "kodstart@demo.oneforall.test", name: "Иван Маринов", role: "employer", headline: "Школа по програмиране за деца", city: "Бургас", company: "КодСтарт Академия" },
  { email: "zelena@demo.oneforall.test", name: "Петя Русева", role: "employer", headline: "Соларни системи и съхранение на енергия", city: "Стара Загора", company: "Зелена енергия БГ" },
];

// ------------------------------------------------------------------ internship board (migration 8)
type DemoListing = {
  by: string; // employer email
  title: string;
  category: string;
  kind?: "internship" | "job";
  city?: string;
  workplace?: "onsite" | "hybrid" | "remote";
  schedule?: "full_time" | "part_time";
  summer?: boolean;
  pay?: string; // empty = unpaid
  term?: string;
  who?: string;
  skills: string[];
  days: number; // posted this many days ago
  text: string;
};

const LISTINGS: DemoListing[] = [
  { by: "pixel@demo.oneforall.test", title: "Стажант графичен дизайн", category: "design", city: "София", workplace: "hybrid", schedule: "part_time",
    pay: "€6 на час", term: "януари – април 2027", who: "Ученици и студенти над 16 г. с няколко свои проекта", skills: ["Figma", "Photoshop", "Лого дизайн", "Илюстрация"], days: 2,
    text: "Pixel Studio прави брандинг и уебсайтове за малки български марки. Търсим стажант, който обича типографията и не се страхува от празен лист.\n\nКакво ще правиш:\n• помагаш с лога, постове и плакати за реални клиенти;\n• подготвяш файлове за печат и за уеб;\n• всяка седмица получаваш обратна връзка от старши дизайнер.\n\nКакво ще научиш: как изглежда истински проект от брифа до предаването, и как да защитиш идеята си пред клиент." },
  { by: "impuls@demo.oneforall.test", title: "Стажант социални мрежи", category: "marketing", city: "София", workplace: "remote", schedule: "part_time", summer: true,
    pay: "€500 на месец", term: "юли – септември 2027", who: "Хора, които вече водят профил в Instagram или TikTok", skills: ["Социални мрежи", "Съдържание", "Видео монтаж", "Canva"], days: 5,
    text: "Търсим някого, който разбира как говорят младите онлайн, за да води профилите на трима наши клиенти.\n\nКакво ще правиш:\n• планираш постове и кратки видеа;\n• монтираш Reels и TikTok клипове;\n• следиш резултатите и предлагаш какво да опитаме.\n\nРаботиш дистанционно, с една среща на седмица с екипа." },
  { by: "morskibriz@demo.oneforall.test", title: "Летен стаж на рецепция", category: "hospitality", city: "Варна", workplace: "onsite", schedule: "full_time", summer: true,
    pay: "€900 на месец + квартира", term: "юни – септември 2027", who: "Студенти по туризъм или хора с добър английски", skills: ["Английски", "Комуникация", "Обслужване на клиенти"], days: 1,
    text: "Хотел „Морски бриз“ в Златни пясъци търси стажанти за рецепцията през летния сезон.\n\nКакво ще правиш:\n• посрещаш гости от цяла Европа;\n• работиш с резервационната система;\n• помагаш на гостите с екскурзии и препоръки.\n\nОсигуряваме квартира и храна, а най-добрите стажанти каним и за следващия сезон." },
  { by: "morskibriz@demo.oneforall.test", title: "Аниматор в детски клуб", category: "hospitality", kind: "job", city: "Варна", workplace: "onsite", schedule: "full_time", summer: true,
    pay: "€850 на месец", term: "юни – август 2027", who: "Над 18 г., с опит с деца (лагери, школи, доброволчество)", skills: ["Работа с деца", "Английски", "Креативност"], days: 8,
    text: "Търсим енергични аниматори за детския клуб на хотела.\n\nКакво ще правиш:\n• водиш игри, работилници и мини диско за деца от 4 до 12 г.;\n• подготвяш вечерни програми с екипа;\n• грижиш се всички да са в безопасност.\n\nОпитът с деца от училище, лагер или доброволчество се брои." },
  { by: "datalab@demo.oneforall.test", title: "Стажант анализ на данни", category: "data", city: "София", workplace: "hybrid", schedule: "part_time",
    pay: "€8 на час", term: "целогодишно, 20 ч. седмично", who: "Студенти по математика, информатика или икономика", skills: ["Excel", "SQL", "Python", "Визуализация на данни"], days: 0,
    text: "DataLab помага на магазини и общини да вземат решения с данни.\n\nКакво ще правиш:\n• почистваш и обединяваш таблици;\n• пишеш SQL заявки и прости Python скриптове;\n• правиш графики, които всеки може да разбере.\n\nИмаш ментор, който преглежда кода ти всяка седмица." },
  { by: "datalab@demo.oneforall.test", title: "Етикетиране на данни за AI (начинаещи)", category: "data", kind: "job", city: "", workplace: "remote", schedule: "part_time",
    pay: "€7 на час", term: "гъвкаво работно време", who: "Над 18 г., внимателни към детайла, с добър английски", skills: ["Внимание към детайла", "Английски", "Excel"], days: 3,
    text: "Помагаш да обучим AI модели, като проверяваш и описваш примери: текстове, снимки и разговори.\n\nКакво ще правиш:\n• оценяваш отговори по ясни правила;\n• отбелязваш грешки и странни случаи;\n• даваш идеи как да подобрим инструкциите.\n\nИзцяло дистанционно, работиш когато ти е удобно." },
  { by: "finplus@demo.oneforall.test", title: "Стажант финанси и счетоводство", category: "finance", city: "София", workplace: "onsite", schedule: "full_time", summer: true,
    pay: "€700 на месец", term: "юли – август 2027", who: "Студенти по икономика или финанси", skills: ["Excel", "Счетоводство", "Математика"], days: 4,
    text: "Финанси Плюс води счетоводството на над 200 малки фирми.\n\nКакво ще правиш:\n• въвеждаш и проверяваш документи;\n• подготвяш справки в Excel;\n• виждаш как се затваря един финансов месец.\n\nПодходящо за първи стаж: обучаваме те от самото начало." },
  { by: "impuls@demo.oneforall.test", title: "Стажант копирайтър", category: "marketing", city: "Пловдив", workplace: "hybrid", schedule: "part_time",
    term: "февруари – май 2027", who: "Хора, които обичат да пишат (блог, училищен вестник, сценарии)", skills: ["Писане", "Социални мрежи", "Креативност"], days: 6,
    text: "Импулс Реклама търси млад копирайтър за кампании на местни марки.\n\nКакво ще правиш:\n• пишеш текстове за постове, банери и радио;\n• участваш в брейнсторми за нови кампании;\n• учиш се да пишеш кратко и с ясна цел.\n\nСтажът е неплатен, но завършва с препоръка и 3 реални кампании в портфолиото ти." },
  { by: "impuls@demo.oneforall.test", title: "Младши акаунт мениджър", category: "marketing", kind: "job", city: "Пловдив", workplace: "onsite", schedule: "full_time",
    pay: "€1 100 на месец", term: "постоянна работа", who: "Без нужда от опит, с желание за работа с хора", skills: ["Комуникация", "Организираност", "Английски"], days: 10,
    text: "Първа работа за човек, който обича да организира и да говори с хора.\n\nКакво ще правиш:\n• поддържаш връзка с клиентите на агенцията;\n• следиш сроковете по проектите;\n• подготвяш кратки отчети след всяка кампания." },
  { by: "medika@demo.oneforall.test", title: "Доброволчески стаж в регистратура", category: "healthcare", city: "Варна", workplace: "onsite", schedule: "part_time",
    term: "целогодишно", who: "Ученици над 16 г., които мислят за медицина", skills: ["Първа помощ", "Комуникация", "Емпатия"], days: 2,
    text: "Искаш да разбереш как изглежда работата в болница отвътре? Медика Център приема доброволци в регистратурата.\n\nКакво ще правиш:\n• посрещаш пациенти и ги насочваш;\n• помагаш с графика на прегледите;\n• наблюдаваш работата на медицинските сестри.\n\nСлед стажа получаваш сертификат и препоръка за кандидатстване." },
  { by: "medika@demo.oneforall.test", title: "Помощник на медицинска сестра (лято)", category: "healthcare", kind: "job", city: "Варна", workplace: "onsite", schedule: "full_time", summer: true,
    pay: "€950 на месец", term: "юли – септември 2027", who: "Студенти по здравни грижи или със сертификат по първа помощ", skills: ["Първа помощ", "Емпатия", "Работа в екип"], days: 12,
    text: "Търсим помощници за летния сезон, когато пациентите в града са двойно повече.\n\nКакво ще правиш:\n• помагаш при подготовката на пациентите;\n• грижиш се за консумативите;\n• работиш рамо до рамо с опитни медицински сестри." },
  { by: "kodstart@demo.oneforall.test", title: "Асистент-учител по програмиране за деца", category: "education", kind: "job", city: "Бургас", workplace: "onsite", schedule: "part_time",
    pay: "€10 на час", term: "съботи и недели", who: "Ученици от 11–12 клас и студенти, които програмират", skills: ["JavaScript", "Scratch", "Работа с деца"], days: 1,
    text: "В КодСтарт децата от 8 до 14 г. правят игри и сайтове. Търсим асистенти за уикенд групите.\n\nКакво ще правиш:\n• помагаш на децата, когато заседнат;\n• подготвяш малки задачи и примери;\n• водиш част от урока с подкрепа от учителя." },
  { by: "kodstart@demo.oneforall.test", title: "Стажант уеб програмиране", category: "engineering", city: "Бургас", workplace: "hybrid", schedule: "part_time",
    pay: "€5 на час", term: "март – юни 2027", who: "Хора, които вече са направили поне един сайт", skills: ["HTML", "CSS", "JavaScript", "Git"], days: 0,
    text: "Помогни ни да направим новия сайт и платформата за домашни на школата.\n\nКакво ще правиш:\n• правиш страници с HTML, CSS и JavaScript;\n• работиш с Git заедно с двама програмисти;\n• тестваш как сайтът изглежда на телефон.\n\nВсеки код минава преглед, така че ще научиш много и бързо." },
  { by: "zelena@demo.oneforall.test", title: "Стажант инженер соларни системи", category: "engineering", city: "Стара Загора", workplace: "onsite", schedule: "full_time", summer: true,
    pay: "€800 на месец", term: "юли – август 2027", who: "Студенти по електротехника, енергетика или машинно инженерство", skills: ["AutoCAD", "Физика", "Excel"], days: 7,
    text: "Зелена енергия БГ проектира соларни централи за покриви на училища и фирми.\n\nКакво ще правиш:\n• помагаш с чертежи в AutoCAD;\n• ходиш на обекти с инженерите;\n• правиш изчисления за производството на енергия." },
  { by: "zelena@demo.oneforall.test", title: "Изследователски стаж: съхранение на енергия", category: "research", city: "", workplace: "remote", schedule: "part_time",
    pay: "€6 на час", term: "целогодишно", who: "Студенти по химия, физика или инженерни науки", skills: ["Python", "Химия", "Английски"], days: 9,
    text: "Изследваме кои батерии са най-подходящи за малки соларни системи.\n\nКакво ще правиш:\n• събираш данни от научни статии;\n• сравняваш резултати с прости Python скриптове;\n• пишеш кратки обобщения за екипа." },
  // waits for verification, so it stays hidden until an admin checks TechNova
  { by: "technova@demo.oneforall.test", title: "Junior QA тестер", category: "engineering", kind: "job", city: "Пловдив", workplace: "hybrid", schedule: "full_time",
    pay: "€1 200 на месец", term: "постоянна работа", who: "Без опит, с внимание към детайла", skills: ["Тестване", "Английски", "Внимание към детайла"], days: 1,
    text: "Търсим младши тестер, който да проверява новите версии на нашите приложения преди пускане.\n\nКакво ще правиш:\n• следваш тестови сценарии;\n• описваш намерените грешки ясно;\n• учиш се да автоматизираш тестове." },
];

/** Listings are matched by employer + title, so re-running keeps their ids (and real people's applications). */
async function seedListings(ids: Map<string, string>): Promise<Map<string, string>> {
  const byTitle = new Map<string, string>();
  const probe = await admin.from("listings").select("id").limit(1);
  if (probe.error) {
    console.warn(`  (listings table not found, run supabase/migrations/20261126000008_internships.sql: ${probe.error.message})`);
    return byTitle;
  }
  for (const l of LISTINGS) {
    const employer = ids.get(l.by)!;
    const row = {
      employer_id: employer,
      title: l.title,
      category: l.category,
      kind: l.kind ?? "internship",
      city: l.city ?? "",
      workplace: l.workplace ?? "onsite",
      schedule: l.schedule ?? "full_time",
      is_summer: l.summer ?? false,
      paid: Boolean(l.pay),
      pay_text: l.pay ?? "",
      term: l.term ?? "",
      who_can_apply: l.who ?? "",
      description: l.text,
      skills: l.skills,
      status: "open",
      closes_at: null,
      created_at: new Date(Date.now() - l.days * 864e5 - 3 * 3600e3).toISOString(),
    };
    const { data: existing } = await admin.from("listings").select("id").eq("employer_id", employer).eq("title", l.title).maybeSingle();
    if (existing) {
      const { created_at: _keep, ...rest } = row;
      void _keep;
      must(await admin.from("listings").update(rest).eq("id", existing.id).select("id").single(), `listing ${l.title}`);
      byTitle.set(l.title, existing.id as string);
    } else {
      const created = must<{ id: string }>(await admin.from("listings").insert(row).select("id").single(), `listing ${l.title}`);
      byTitle.set(l.title, created.id);
    }
  }
  console.log(`✓ ${LISTINGS.length} listings on the internship board`);
  return byTitle;
}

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
      .update(
        p.premium
          ? { plan: "premium", plan_renews_at: new Date(Date.now() + 30 * 864e5).toISOString(), stripe_subscription_id: null }
          : { plan: "free", plan_renews_at: null, stripe_subscription_id: null },
      )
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

  // internship board: listings, a few applications at different stages, saved listings
  const idByEmail = new Map(people.map((p, i) => [p.email, ids[i]]));
  const listingIds = await seedListings(idByEmail);
  if (listingIds.size) {
    const youth = people.filter((p) => p.role === "youth").map((p) => idByEmail.get(p.email)!);
    const demoListingIds = [...listingIds.values()];
    await admin.from("applications").delete().in("applicant_id", youth).in("listing_id", demoListingIds);
    await admin.from("saved_listings").delete().in("user_id", youth).in("listing_id", demoListingIds);
    const apps: { who: string; title: string; status: string; letter: string }[] = [
      { who: "teodora@demo.oneforall.test", title: "Стажант графичен дизайн", status: "interview",
        letter: "Здравейте! Казвам се Теодора и от две години правя лога и плакати. Логото ми за училищния клуб по роботика вече е на тениските на клуба, а плакатът за благотворителния концерт беше отпечатан в 50 броя. Искам да видя как работи истинско студио и да се уча от вас.\n\nТеодора" },
      { who: "viktor@demo.oneforall.test", title: "Стажант социални мрежи", status: "viewed",
        letter: "Здравейте! Цял срок водих Instagram профила на училището и последователите станаха от 200 на 650. Монтирам кратки видеа в CapCut и ще се радвам да помагам на вашите клиенти.\n\nВиктор" },
      { who: "georgi@demo.oneforall.test", title: "Стажант уеб програмиране", status: "applied", letter: "" },
      { who: "elena@demo.oneforall.test", title: "Доброволчески стаж в регистратура", status: "applied",
        letter: "Здравейте! Искам да стана медицинска сестра. Имам сертификат по първа помощ и всяка седмица помагам като доброволка в дом за възрастни хора.\n\nЕлена" },
    ];
    for (const a of apps) {
      const listingId = listingIds.get(a.title);
      if (!listingId) continue;
      const created = must<{ id: string }>(
        await admin
          .from("applications")
          .insert({ listing_id: listingId, applicant_id: idByEmail.get(a.who)!, cover_letter: a.letter, cv: {} })
          .select("id")
          .single(),
        "application",
      );
      if (a.status !== "applied") await admin.from("applications").update({ status: a.status }).eq("id", created.id);
    }
    for (const [who, title] of [["teodora@demo.oneforall.test", "Стажант социални мрежи"], ["georgi@demo.oneforall.test", "Стажант анализ на данни"]]) {
      await admin.from("saved_listings").insert({ user_id: idByEmail.get(who)!, listing_id: listingIds.get(title)! });
    }
    await admin.from("messages").insert({
      sender_id: idByEmail.get("pixel@demo.oneforall.test")!,
      recipient_id: idByEmail.get("teodora@demo.oneforall.test")!,
      body: "Здравей, Теодора! Хареса ни логото за клуба по роботика. Удобно ли ти е кратко онлайн интервю в четвъртък в 16:00?",
    });
    console.log(`✓ ${apps.length} applications (one at the interview stage) and 2 saved listings`);
  }
  console.log(`\nDone. Demo logins use the SEED_PASSWORD you provided. Fresh youth (starts at onboarding): maria@demo.oneforall.test. Employer: pixel@demo.oneforall.test. Admin: admin@demo.oneforall.test (TechNova waits for verification)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

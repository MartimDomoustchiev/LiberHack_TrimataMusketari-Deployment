/** Local screenshots from the live app. Dimensions describe the JPEGs in public/pitch. */
const phone = { width: 739, height: 1600 };
const web = { width: 1600, height: 1000 };

export const PITCH_SCREENSHOTS = {
  "phone-path": { ...phone, alt: "Карта с нива, бутон Старт и талисманът лисица" },
  "phone-lesson": { ...phone, alt: "Урок „Клиент и сървър“ с четири карти и осем въпроса" },
  "phone-card": { ...phone, alt: "Карта, която обяснява какво са клиент и сървър" },
  "phone-question": { ...phone, alt: "Въпрос с четири отговора за модела клиент–сървър" },
  "phone-why": { ...phone, alt: "Приложението обяснява защо кабелът е грешен отговор и браузърът е верният" },
  "phone-jobs": { ...phone, alt: "Търсене на работа и стажове на телефон" },
  "phone-home": { ...phone, alt: "Началният екран на телефон с карта за деня и поредица от дни" },
  "web-path": { ...web, url: "/path", alt: "Карта на пътя за фронтенд разработчик с първи етап по HTML и CSS" },
  "web-log": { ...web, url: "/log", alt: "Форма за постижение и дневник с три записа" },
  "web-cv-doc": { width: 1600, height: 1274, url: "/cv", alt: "CV на Мария Петрова с резюме, опит и умения" },
  "web-jobs": { ...web, url: "/internships", alt: "Екран за търсене на работа и обяви от други сайтове" },
  "web-home": { ...web, url: "/dashboard", alt: "Начална страница с поздрав, карта за деня, поредица и цел" },
};

export type PitchScreenshot = keyof typeof PITCH_SCREENSHOTS;
export type PhoneScreenshot = Extract<PitchScreenshot, `phone-${string}`>;
export type WebScreenshot = Exclude<PitchScreenshot, PhoneScreenshot>;

type Captioned<T> = { image: T; caption: string };
type Stat = { value: string; label: string };

export type PitchSlide = { title: string; subtitle: string } & (
  | { kind: "title"; shots: [WebScreenshot, PhoneScreenshot]; foot: string }
  | { kind: "problem"; stats: Stat[]; source: string }
  | { kind: "solution"; shots: [Captioned<WebScreenshot>, Captioned<WebScreenshot>, Captioned<WebScreenshot>]; note: string }
  | { kind: "path"; shots: [PhoneScreenshot, PhoneScreenshot]; points: [string, string, string] }
  | { kind: "lesson"; shots: [Captioned<PhoneScreenshot>, Captioned<PhoneScreenshot>] }
  | { kind: "feedback"; shots: [PhoneScreenshot]; callouts: [string, string] }
  | { kind: "jobs"; shots: [WebScreenshot, PhoneScreenshot]; badges: string[] }
  | { kind: "cv"; shots: [WebScreenshot, WebScreenshot]; caption: string }
  | { kind: "product"; shots: [WebScreenshot]; badges: string[] }
  | { kind: "model"; shots: [PhoneScreenshot]; price: Stat; costs: Stat[]; note: string }
  | { kind: "close"; shots: [PhoneScreenshot, PhoneScreenshot, PhoneScreenshot]; links: { label: string; href: string }[] }
);

/** The presentation at /pitch. Figures come from docs/IDEA.md and the product's measured AI costs. */
export const PITCH: PitchSlide[] = [
  {
    kind: "title",
    title: "OneForAll",
    subtitle: "От първия стаж до мечтаната работа.",
    foot: "Трите мускетари · LiberHack",
    shots: ["web-path", "phone-path"],
  },
  {
    kind: "problem",
    title: "Проблемът",
    subtitle: "Младите търсят посока. Работодателите търсят доказателства.",
    stats: [
      { value: "13,8%", label: "от младите (15–29) нито учат, нито работят · 2-ро място в ЕС" },
      { value: "11,5%", label: "безработица под 25 г." },
      { value: "0", label: "платформи с път, доказан напредък и обяви на едно място" },
    ],
    source: "Eurostat, БТА, Trading Economics",
  },
  {
    kind: "solution",
    title: "Решението",
    subtitle: "Една мечта, един път.",
    shots: [
      { image: "web-path", caption: "Учиш като игра" },
      { image: "web-log", caption: "Записваш постижения" },
      { image: "web-cv-doc", caption: "AI пише CV-то ти" },
    ],
    note: "Кандидатстваш за актуални обяви",
  },
  {
    kind: "path",
    title: "Моят път",
    subtitle: "Ученето е игра.",
    shots: ["phone-path", "phone-lesson"],
    points: ["Карта с нива и етапи", "Интервю с AI в края на етапа", "XP, поредица от дни, звезди"],
  },
  {
    kind: "lesson",
    title: "Урокът",
    subtitle: "Кратко. Ясно. Веднага въпрос.",
    shots: [
      { image: "phone-card", caption: "1. Мини карта" },
      { image: "phone-question", caption: "2. Въпрос" },
    ],
  },
  {
    kind: "feedback",
    title: "Учиш от грешките",
    subtitle: "Всеки грешен отговор се обяснява.",
    shots: ["phone-why"],
    callouts: ["Защо отговорът ти е грешен", "Защо верният е верен"],
  },
  {
    kind: "jobs",
    title: "Работа",
    subtitle: "Всички актуални обяви на едно място.",
    shots: ["web-jobs", "phone-jobs"],
    badges: ["LinkedIn · dev.bg · jobtiger · zaplata", "AI маха изтеклите обяви", "Търсене + филтри"],
  },
  {
    kind: "cv",
    title: "Постижения → CV",
    subtitle: "Всеки ред в CV-то е истински.",
    shots: ["web-log", "web-cv-doc"],
    caption: "Записваш какво си направил. AI пише CV-то. PDF с един клик.",
  },
  {
    kind: "product",
    title: "Как работи",
    subtitle: "Истински продукт, не макет.",
    shots: ["web-home"],
    badges: ["Next.js", "Supabase (RLS)", "Claude AI", "Expo (телефон)", "Vercel"],
  },
  {
    kind: "model",
    title: "Модел",
    subtitle: "Безплатно за всички.",
    shots: ["phone-home"],
    price: { value: "€0", label: "за младите и за компаниите" },
    costs: [
      { value: "≈ $0,004", label: "AI за един път" },
      { value: "≈ $0,02", label: "AI за един урок" },
    ],
    note: "Следващо: училища, университети, Агенцията по заетостта.",
  },
  {
    kind: "close",
    title: "Всички за един",
    subtitle: "Напредъкът ти е твоето CV.",
    shots: ["phone-path", "phone-why", "phone-jobs"],
    links: [
      { label: "Покажи играта", href: "/path" },
      { label: "Покажи обявите", href: "/internships" },
      { label: "Покажи CV-то", href: "/cv" },
    ],
  },
];

/**
 * The pitch deck shown at /pitch (admins only). Plain data, so the slides can be edited without touching the layout.
 * Facts come from docs/IDEA.md (Eurostat, BTA, Trading Economics) and from what the product does today.
 * Since 2026-11-28 everything is free: the old premium plan in docs/ECONOMICS.md no longer applies.
 */

export type PitchSlide =
  | { kind: "title"; eyebrow: string; title: string; subtitle: string; foot: string }
  | { kind: "stats"; eyebrow: string; title: string; stats: { value: string; label: string }[]; note: string; source: string }
  | { kind: "points"; eyebrow: string; title: string; points: { title: string; body: string }[] }
  | { kind: "flow"; eyebrow: string; title: string; steps: string[]; note: string }
  | { kind: "close"; title: string; subtitle: string; links: { label: string; href: string }[] };

export const PITCH: PitchSlide[] = [
  {
    kind: "title",
    eyebrow: "Трите мускетари · LiberHack",
    title: "OneForAll",
    subtitle: "От първия стаж до мечтаната работа. Път, който се учи като игра, и работа от всички сайтове на едно място.",
    foot: "Всички за един: напредъкът ти е твоето CV.",
  },
  {
    kind: "stats",
    eyebrow: "Проблемът",
    title: "Младите не знаят пътя. Работодателите не виждат кой е подходящ.",
    stats: [
      { value: "13,8%", label: "от младите българи (15–29) нито учат, нито работят, 2-ро място в ЕС (2025)" },
      { value: "11,5%", label: "безработица под 25 години (май 2026)" },
      { value: "0", label: "български платформи с път, доказан напредък и обяви в едно, които открихме" },
    ],
    note: "Сайтовете за обяви са списъци. LinkedIn награждава тези, които вече имат опит и контакти.",
    source: "Eurostat, БТА, Trading Economics",
  },
  {
    kind: "flow",
    eyebrow: "Решението",
    title: "Една мечта, един път до нея",
    steps: [
      "Пишеш мечтаната работа",
      "AI строи път от етапи и уроци",
      "Учиш като в игра",
      "Записваш постиженията си",
      "AI пише CV от тях",
      "Кандидатстваш за актуални обяви",
    ],
    note: "Уебсайт и приложение за телефон, с едни и същи раздели: Моят път · Работа · CV.",
  },
  {
    kind: "points",
    eyebrow: "Моят път",
    title: "Ученето е игра",
    points: [
      { title: "Карта с нива", body: "Всеки етап е свят, всеки урок е ниво, а в края на етапа има интервю с AI." },
      { title: "Кратко и ясно", body: "3–4 мини карти, веднага въпроси за тях и кратко резюме в края." },
      { title: "Учиш от грешките", body: "След всеки грешен отговор виждаш защо е грешен и защо верният е верен." },
      { title: "Мотивация", body: "XP, поредица от дни и звезди за всяко ниво. Пътят може да има стотици уроци." },
    ],
  },
  {
    kind: "points",
    eyebrow: "Работа",
    title: "Всички обяви на едно място, само актуалните",
    points: [
      { title: "Отвсякъде", body: "Нашите обяви плюс LinkedIn, dev.bg, jobtiger.bg и zaplata.bg, събрани автоматично." },
      { title: "Само отворени", body: "Старите и затворените обяви се скриват. Остават само тези, за които още може да се кандидатства." },
      { title: "Колко ти пасва", body: "Всяка обява показва процент съвпадение с уменията ти, с филтри по сайт, град и дата." },
      { title: "Компании", body: "Всеки може да добави компания и да публикува обяви безплатно. Кандидатите пишат директно от обявата." },
    ],
  },
  {
    kind: "points",
    eyebrow: "CV и постижения",
    title: "Всеки ред в CV-то е нещо, което наистина си направил",
    points: [
      { title: "Дневник", body: "Проект, курс, състезание, доброволчество. И малките неща се броят." },
      { title: "AI CV", body: "С един клик AI пише CV-то от постиженията. Всеки ред сочи към истински запис и може да се редактира." },
      { title: "PDF", body: "Готово за печат или изпращане." },
    ],
  },
  {
    kind: "points",
    eyebrow: "Как работи",
    title: "Истински продукт, не макет",
    points: [
      { title: "Уеб", body: "Next.js на Vercel, Supabase с правила за достъп до всеки ред в базата." },
      { title: "AI", body: "Claude пише пътя, уроците и обясненията. Интервюто и наставникът оценяват отговорите." },
      { title: "Обяви", body: "Скрейпъри за 4 сайта с дневен лимит и общ кеш, а уеб търсене като резерва." },
      { title: "Телефон", body: "Приложение с Expo, със същите данни и същите действия като сайта." },
    ],
  },
  {
    kind: "stats",
    eyebrow: "Модел",
    title: "Безплатно за всички",
    stats: [
      { value: "€0", label: "за младите и за компаниите, които публикуват обяви" },
      { value: "≈ $0,004", label: "AI разход за един кариерен път" },
      { value: "≈ $0,02", label: "AI разход за един урок, който после се ползва отново" },
    ],
    note: "Лимити на заявките пазят бюджета. Следващо: партньорства с училища, университети и Агенцията по заетостта.",
    source: "Измерено в продукта, ноември 2026",
  },
  {
    kind: "close",
    title: "Всички за един",
    subtitle: "Напредъкът ти е твоето CV.",
    links: [
      { label: "Покажи играта", href: "/path" },
      { label: "Покажи обявите", href: "/internships" },
      { label: "Покажи CV-то", href: "/cv" },
    ],
  },
];

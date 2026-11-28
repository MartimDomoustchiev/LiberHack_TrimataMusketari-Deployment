import type { Lang } from "./dictionaries";

/**
 * Draft texts of the privacy policy and the terms of use (Bulgarian and English).
 * Text in [square brackets] is a placeholder the owner fills in before launch (see problems.md);
 * the drafts should be read by a lawyer, because the site is used by teenagers.
 */
export type LegalDoc = {
  title: string;
  updatedLabel: string;
  updated: string;
  intro: string;
  sections: { heading: string; body: string[] }[];
};

const CONTROLLER = "[Име на администратора на данни, адрес]";
const CONTACT = "[имейл за контакт]";

const bgPrivacy: LegalDoc = {
  title: "Политика за поверителност",
  updatedLabel: "Последна актуализация",
  updated: "28 ноември 2026 г.",
  intro:
    "OneForAll помага на млади хора да намерят първия си стаж и работа. Тук обясняваме простичко какви данни пазим, защо, кой ги вижда и какви са правата ти.",
  sections: [
    {
      heading: "Кой отговаря за данните ти",
      body: [`Администратор на личните данни е ${CONTROLLER}. За въпроси и искания пиши на ${CONTACT}.`],
    },
    {
      heading: "Кой може да ползва OneForAll",
      body: [
        "Сайтът е за хора на 14 или повече години. Ако си под 18, препоръчваме родител или настойник да знае, че ползваш сайта.",
        "Работодателите и менторите трябва да бъдат проверени от нас, преди да могат да пишат на млади хора.",
      ],
    },
    {
      heading: "Какви данни събираме",
      body: [
        "Акаунт: имейл и парола (паролата се пази само като защитен хеш).",
        "Профил: име, град, заглавие, описание, умения, снимка (по желание) и за работодатели: име на фирмата.",
        "Какво правиш в сайта: кариерен път, постижения, CV, кандидатури, съобщения, покани за връзка, запазени обяви и подадени доклади.",
        "Технически данни: бисквитки за вход, език и тема. Не използваме реклами и не следим поведението ти в други сайтове.",
      ],
    },
    {
      heading: "Защо ги обработваме",
      body: [
        "За да ти предоставим услугата (договор): профил, път, CV, кандидатури и съобщения.",
        "Със съгласието ти: показване на профила ти на работодатели и менторите, когато включиш „Видим за работодатели“, и снимката ти.",
        "За сигурност и безопасност (законен интерес): проверка на текстове за неподходящо съдържание, преглед на подадени доклади, ограничения срещу злоупотреби.",
      ],
    },
    {
      heading: "Кой какво вижда",
      body: [
        "Другите членове и проверените работодатели виждат публичните части на профила ти: име, град, заглавие, описание, умения, снимка, постижения и препоръки.",
        "„Видим за работодатели“ определя дали работодатели и ментори могат да те намерят в търсенето.",
        "Съобщенията се виждат само от участниците в разговора. Администраторите виждат подадените доклади и съдържанието, за което са подадени.",
      ],
    },
    {
      heading: "Доставчици, които ни помагат",
      body: [
        "Supabase (база данни, вход, снимки; сървър в Ирландия, ЕС), Vercel (хостинг), Google Gemini (изкуствен интелект, включително като резервен вариант за кариерния път и уроците), Anthropic (Claude за кариерния път и уроците, както и за проверка на текст, когато Gemini не даде отговор), Apify (чете публични обяви от български сайтове за работа и LinkedIn Jobs по ключови думи или по линк към обява), Resend (имейли) и Stripe (плащания на работодатели). Apify чете един публичен профил в LinkedIn само ако поискаш да го импортираме и дадеш линк към него.",
        "Някои доставчици могат да обработват данни извън ЕС със защитни мерки по закон, например стандартни договорни клаузи.",
      ],
    },
    {
      heading: "Изкуствен интелект",
      body: [
        "В зависимост от функцията изпращаме на Google Gemini или Anthropic (Claude) данни като целта ти за учене, избраната от теб работа, нивата на уменията ти, какво правиш в уроците и част от текстовете, които пишеш. Използваме тези данни, за да изготвим кариерен път, уроци, CV или мотивационно писмо за теб, да ти дадем обратна връзка за ученето и да проверим текст за неподходящо съдържание. Не добавяме имейла и паролата ти за вход към тези заявки. Доставчиците на изкуствен интелект могат да обработват тези данни извън ЕС при описаните по-горе защитни мерки. Ако качиш профила си от LinkedIn като PDF файл, съдържанието му се изпраща на Google Gemini, за да го прочете; ползваме го само за да попълним профила и уменията ти. Резултатите са чернови: ти решаваш какво да запазиш и изпратиш. Не вземаме решения за кандидатури с изкуствен интелект.",
      ],
    },
    {
      heading: "Колко дълго пазим данните",
      body: [
        "Докато имаш акаунт. Когато го изтриеш от Настройки, профилът, пътят, постиженията, CV-то, кандидатурите, съобщенията и снимките ти се изтриват. Копия в резервни архиви изчезват в рамките на разумен срок.",
      ],
    },
    {
      heading: "Твоите права",
      body: [
        "Имаш право да поискаш достъп до данните си, да ги поправиш, да ги изтриеш, да ограничиш обработването им, да ги пренесеш и да възразиш. Профила си можеш да променяш и изтриваш сам от Настройки.",
        `За всичко друго пиши на ${CONTACT}. Имаш право и да подадеш жалба до Комисията за защита на личните данни (cpdp.bg).`,
      ],
    },
    {
      heading: "Бисквитки",
      body: ["Използваме само необходимите бисквитки: за вход в акаунта, за избрания език и за цветната тема. Не използваме бисквитки за реклама или проследяване."],
    },
    {
      heading: "Промени",
      body: ["Ако променим тази политика, ще обновим датата отгоре. За важни промени ще те уведомим в сайта."],
    },
  ],
};

const enPrivacy: LegalDoc = {
  title: "Privacy policy",
  updatedLabel: "Last updated",
  updated: "28 November 2026",
  intro:
    "OneForAll helps young people find their first internship and job. Here we explain in plain words what data we keep, why, who sees it and what your rights are.",
  sections: [
    {
      heading: "Who is responsible for your data",
      body: [`The data controller is [Name of the data controller, address]. For questions and requests write to [contact email].`],
    },
    {
      heading: "Who can use OneForAll",
      body: [
        "The site is for people aged 14 or older. If you are under 18, we recommend that a parent or guardian knows you use the site.",
        "Employers and mentors must be verified by us before they can message young people.",
      ],
    },
    {
      heading: "What data we collect",
      body: [
        "Account: email and password (the password is stored only as a protected hash).",
        "Profile: name, city, headline, about text, skills, photo (optional) and, for employers, the company name.",
        "What you do on the site: career path, achievements, CV, applications, messages, connection requests, saved listings and reports you send.",
        "Technical: cookies for sign-in, language and theme. We do not use ads and do not track you on other sites.",
      ],
    },
    {
      heading: "Why we process it",
      body: [
        "To provide the service (contract): profile, path, CV, applications and messages.",
        "With your consent: showing your profile to employers and mentors when you turn on “Visible to employers”, and your photo.",
        "For safety and security (legitimate interest): checking texts for inappropriate content, reviewing reports, limits against abuse.",
      ],
    },
    {
      heading: "Who sees what",
      body: [
        "Other members and verified employers see the public parts of your profile: name, city, headline, about text, skills, photo, achievements and endorsements.",
        "“Visible to employers” decides whether employers and mentors can find you in search.",
        "Messages are seen only by the people in the conversation. Admins see reports and the content they are about.",
      ],
    },
    {
      heading: "Providers that help us",
      body: [
        "Supabase (database, sign-in, photos; server in Ireland, EU), Vercel (hosting), Google Gemini (artificial intelligence, including as a fallback for career paths and lessons), Anthropic (Claude for career paths and lessons, and for checking text when Gemini gives no answer), Apify (reads public job ads from Bulgarian job sites and LinkedIn Jobs using search terms or a link to an ad), Resend (emails) and Stripe (payments for employers). Apify reads one public LinkedIn profile only if you ask us to import it and provide the link.",
        "Some providers may process data outside the EU with safeguards required by law, such as standard contractual clauses.",
      ],
    },
    {
      heading: "Artificial intelligence",
      body: [
        "Depending on the feature, we send Google Gemini or Anthropic (Claude) information such as your learning goal, your chosen job, your skill levels, what you do in lessons and some of the text you write. We use this information to draft a career path, lessons, a CV or a cover letter for you, to give you feedback on your learning and to check text for inappropriate content. We do not add your sign-in email or password to these requests. AI providers may process this data outside the EU under the safeguards described above. If you upload your LinkedIn profile as a PDF file, its content is sent to Google Gemini to be read; we use it only to fill in your profile and skills. The results are drafts: you decide what to keep and send. We do not make decisions about applications with AI.",
      ],
    },
    {
      heading: "How long we keep data",
      body: [
        "As long as you have an account. When you delete it in Settings, your profile, path, achievements, CV, applications, messages and photos are deleted. Copies in backups disappear within a reasonable time.",
      ],
    },
    {
      heading: "Your rights",
      body: [
        "You can ask for access to your data, to correct it, to delete it, to restrict its processing, to move it and to object. You can change and delete your profile yourself in Settings.",
        "For anything else write to [contact email]. You can also complain to the Commission for Personal Data Protection (cpdp.bg).",
      ],
    },
    {
      heading: "Cookies",
      body: ["We use only the necessary cookies: for signing in, for the chosen language and for the colour theme. We use no advertising or tracking cookies."],
    },
    {
      heading: "Changes",
      body: ["If we change this policy we will update the date above. For important changes we will tell you on the site."],
    },
  ],
};

const bgTerms: LegalDoc = {
  title: "Условия за ползване",
  updatedLabel: "Последна актуализация",
  updated: "27 ноември 2026 г.",
  intro: "С регистрацията си приемаш тези условия. Те са кратки и целят да пазят всички, които ползват OneForAll.",
  sections: [
    {
      heading: "Кой може да ползва сайта",
      body: ["Трябва да си на 14 или повече години, да даваш верни данни и да имаш само един акаунт. Пази паролата си за себе си."],
    },
    {
      heading: "Какво публикуваш",
      body: [
        "Текстовете, постиженията и снимките, които добавяш, са твои и трябва да са верни. Не добавяй обидно, сексуално или опасно съдържание, чужди лични данни, нито се представяй за друг.",
        "Проверяваме текстовете автоматично и можем да откажем или премахнем съдържание, което нарушава тези правила. Всеки може да докладва профил или разговор с бутона „Докладвай“.",
      ],
    },
    {
      heading: "Работодатели и ментори",
      body: [
        "Работодателите публикуват само истински обяви и пишат на кандидати само във връзка с работа или стаж. Кандидатите не плащат за кандидатстване.",
        "Работодателите и менторите са проверени от нас, но не гарантираме за всяка обява. Ако нещо те притеснява, докладвай го.",
      ],
    },
    {
      heading: "Помощ от изкуствен интелект",
      body: ["Кариерният път, CV-то и писмата от изкуствен интелект са чернови и може да съдържат грешки. Ти отговаряш за това, което запазваш и изпращаш."],
    },
    {
      heading: "Премиум за работодатели",
      body: ["Премиумът се плаща през Stripe, месечно или годишно, и може да се отмени по всяко време от страницата за абонамента. Младите хора ползват OneForAll безплатно."],
    },
    {
      heading: "Край на ползването",
      body: [
        "Можеш да изтриеш акаунта си по всяко време от Настройки. Можем да спрем акаунт, който нарушава тези условия или застрашава други.",
      ],
    },
    {
      heading: "Отговорност",
      body: [
        "OneForAll се предоставя „както е“. Не гарантираме, че ще намериш стаж или работа. Не носим отговорност за решенията на работодатели или за договорености извън сайта.",
      ],
    },
    {
      heading: "Закон и контакт",
      body: [`Прилага се българското право. За въпроси: ${CONTACT} (${CONTROLLER}).`],
    },
  ],
};

const enTerms: LegalDoc = {
  title: "Terms of use",
  updatedLabel: "Last updated",
  updated: "27 November 2026",
  intro: "By signing up you accept these terms. They are short and meant to protect everyone who uses OneForAll.",
  sections: [
    {
      heading: "Who can use the site",
      body: ["You must be 14 or older, give true information and have only one account. Keep your password to yourself."],
    },
    {
      heading: "What you post",
      body: [
        "The texts, achievements and photos you add are yours and must be true. Do not add offensive, sexual or dangerous content or other people's personal data, and do not pretend to be someone else.",
        "We check texts automatically and may refuse or remove content that breaks these rules. Anyone can report a profile or a conversation with the “Report” button.",
      ],
    },
    {
      heading: "Employers and mentors",
      body: [
        "Employers post only real listings and write to applicants only about work or internships. Applicants never pay to apply.",
        "Employers and mentors are verified by us, but we cannot vouch for every listing. If something worries you, report it.",
      ],
    },
    {
      heading: "Help from artificial intelligence",
      body: ["The career path, CV and letters from AI are drafts and may contain mistakes. You are responsible for what you save and send."],
    },
    {
      heading: "Premium for employers",
      body: ["Premium is paid through Stripe, monthly or yearly, and can be cancelled at any time on the billing page. Young people use OneForAll for free."],
    },
    {
      heading: "Ending use",
      body: ["You can delete your account at any time in Settings. We may suspend an account that breaks these terms or puts others at risk."],
    },
    {
      heading: "Liability",
      body: [
        "OneForAll is provided “as is”. We do not promise you will find an internship or job. We are not responsible for employers' decisions or for arrangements made outside the site.",
      ],
    },
    {
      heading: "Law and contact",
      body: ["Bulgarian law applies. Questions: [contact email] ([Name of the data controller, address])."],
    },
  ],
};

export const LEGAL: Record<Lang, { privacy: LegalDoc; terms: LegalDoc }> = {
  bg: { privacy: bgPrivacy, terms: bgTerms },
  en: { privacy: enPrivacy, terms: enTerms },
};

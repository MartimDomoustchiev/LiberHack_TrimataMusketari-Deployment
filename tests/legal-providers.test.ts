import { describe, expect, it } from "vitest";
import { LEGAL } from "@/lib/i18n/legal";

// Stripe is gone: everything is free (migration 71), so no payments are processed.
const providers = ["Supabase", "Vercel", "Google Gemini", "Anthropic", "Resend"];

describe.each([
  {
    lang: "bg",
    date: "28 ноември 2026 г.",
    providersHeading: "Доставчици, които ни помагат",
    aiHeading: "Изкуствен интелект",
    linkedin: "Anthropic търси публична информация за LinkedIn профила само когато поискаш импорт с линк към собствения си профил.",
    placeholders: ["[Име на администратора на данни, адрес]", "[имейл за контакт]"],
    aiDetails: [
      "целта ти за учене", "избраната от теб работа", "нивата на уменията ти",
      "какво правиш в уроците", "текстовете, които пишеш",
      "извън ЕС при описаните по-горе защитни мерки",
      "качиш профила си от LinkedIn като PDF файл, съдържанието му се изпраща на Google Gemini",
    ],
    headings: [
      "Кой отговаря за данните ти",
      "Кой може да ползва OneForAll",
      "Какви данни събираме",
      "Защо ги обработваме",
      "Кой какво вижда",
      "Доставчици, които ни помагат",
      "Изкуствен интелект",
      "Колко дълго пазим данните",
      "Твоите права",
      "Бисквитки",
      "Промени",
    ],
  },
  {
    lang: "en",
    date: "28 November 2026",
    providersHeading: "Providers that help us",
    aiHeading: "Artificial intelligence",
    linkedin: "Anthropic searches public LinkedIn information only when you request an import using your own profile link.",
    placeholders: ["[Name of the data controller, address]", "[contact email]"],
    aiDetails: [
      "your learning goal", "your chosen job", "your skill levels",
      "what you do in lessons", "the text you write",
      "outside the EU under the safeguards described above",
      "upload your LinkedIn profile as a PDF file, its content is sent to Google Gemini",
    ],
    headings: [
      "Who is responsible for your data",
      "Who can use OneForAll",
      "What data we collect",
      "Why we process it",
      "Who sees what",
      "Providers that help us",
      "Artificial intelligence",
      "How long we keep data",
      "Your rights",
      "Cookies",
      "Changes",
    ],
  },
] as const)("$lang privacy policy", ({ lang, date, providersHeading, aiHeading, linkedin, placeholders, aiDetails, headings }) => {
  const { updated, sections } = LEGAL[lang].privacy;

  it("names the providers and describes the request-only LinkedIn import", () => {
    const body = sections.find(({ heading }) => heading === providersHeading)?.body.join(" ") ?? "";
    for (const provider of providers) expect(body).toContain(`${provider} (`);
    expect(body).toContain(linkedin);
  });

  it("describes the information sent to AI providers and cross-border processing", () => {
    const body = sections.find(({ heading }) => heading === aiHeading)?.body.join(" ") ?? "";
    for (const detail of ["Google Gemini", "Anthropic (Claude)", ...aiDetails]) expect(body).toContain(detail);
  });

  it("keeps the controller and contact placeholders in the controller section", () => {
    const body = sections.find(({ heading }) => heading === headings[0])?.body.join(" ") ?? "";
    for (const placeholder of placeholders) expect(body).toContain(placeholder);
  });

  it("updates the date and keeps the original section order and paragraph counts", () => {
    expect(updated).toBe(date);
    expect(sections.map(({ heading }) => heading)).toEqual(headings);
    expect(sections.map(({ body }) => body.length)).toEqual([1, 2, 4, 3, 3, 2, 1, 1, 2, 1, 1]);
  });
});

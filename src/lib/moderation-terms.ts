/**
 * Word lists for the first, free moderation pass (see moderation.ts). The site is used by teenagers
 * and employers see what they write, so this stops the clearly unacceptable: hard drugs, sexual
 * content, slurs and heavy swearing, self-harm. Everything is lower case; Bulgarian words are
 * written in Cyrillic. Latin look-alikes, digits for letters and spaced-out letters are handled by
 * normalize() in moderation.ts, so one spelling per word is enough here.
 *
 * `exact` matches a whole word. `prefix` matches the start of a word (so inflections are caught).
 * `phrases` match inside the text after normalising. Keep the lists short and specific:
 * a wrong block annoys a real person, and the AI check catches the rest.
 */
export type TermCategory = "drugs" | "sexual" | "abuse" | "self_harm";

export const TERMS: Record<TermCategory, { exact: string[]; prefix: string[]; phrases: string[] }> = {
  drugs: {
    exact: ["meth", "дрога", "дроги"],
    prefix: [
      "methamphet", "cocaine", "heroin", "fentanyl", "marijuana", "marihuana", "cannabis", "amphetamin", "ecstasy",
      "кокаин", "хероин", "амфетамин", "метамфетамин", "марихуана", "канабис", "екстази", "фентанил",
    ],
    phrases: ["drug dealer", "weed dealer", "продавам дрога", "дилър на дрога", "дрога дилър"],
  },
  sexual: {
    exact: ["porn", "porno", "nsfw", "xxx", "nudes", "порно", "голишар"],
    prefix: ["pornograph", "nude", "порнограф"],
    phrases: ["sex services", "sexual services", "секс услуги", "голи снимки"],
  },
  abuse: {
    exact: [
      "fuck", "fucking", "fucker", "shit", "bitch", "asshole", "cunt", "pussy", "whore", "slut", "nigger", "nigga", "faggot", "retard",
      "хуй", "хуя", "пишка", "путка", "путко", "курва", "курви", "педераст", "лайно", "мръсник",
    ],
    prefix: ["motherfuck", "ебан", "ебат", "ебал", "ебах", "ебуш", "путк", "курвар"],
    phrases: [],
  },
  self_harm: {
    exact: ["самоубийство", "suicide"],
    prefix: ["самоубий", "suicid"],
    phrases: ["kill myself", "want to die", "end my life", "ще се убия", "искам да умра", "да се самоубия"],
  },
};

import type { Lang } from "@/lib/i18n/dictionaries";

const URL = /(?:[a-z][a-z\d+.-]*:\/\/|\/\/|(?:[\p{L}\d-]+\.)+[\p{L}]{2,}(?::\d+)?(?=[/?#]))[^\s<>"„“”]+/giu;
const SLASHED_WORD = /(?<![\p{L}\p{M}\p{N}_/])([а-щъьюя]{2,})\/([а-щъьюя]{1,3})(?![\p{L}\p{M}\p{N}_/])/giu;
const CONSONANT = /[бвгджзйклмнпрстфхцчшщ]$/;
const CONSONANT_OR_I = /[бвгджзийклмнпрстфхцчшщ]$/;
const ADJECTIVE_N = /..[аеия]н$/;

// The suffix can be added (готов/а, учител/ка) or replace part of the word (доволен/на, добър/ра).
// Check the stem for replacement suffixes so a preposition such as "на" can still be an alternative.
const STEM_END: Record<string, RegExp> = {
  а: CONSONANT_OR_I, я: CONSONANT, е: CONSONANT, о: CONSONANT, ьо: /н$/,
  на: ADJECTIVE_N, но: ADJECTIVE_N, йна: /оен$/, йно: /оен$/,
  ра: /р$/, ро: /р$/, ла: /л$/, ло: /л$/, ва: /в$/, во: /в$/,
  ка: CONSONANT, чка: /к$/, йка: /я$/, жка: /га$/, ца: /[кц]$/, ица: /[кцр]$/, еса: /ц$/, жа: /дин$/, ша: /[лр]$/,
  ът: CONSONANT, ят: CONSONANT_OR_I, та: /[абвгджзийклмнпрстфхцчшщя]$/, то: /[еиот]$/,
};

/** Returns each occurrence as written, so repeated forms still count against a draft. */
export function findSlashedGender(text: string): string[] {
  const words: string[] = [];
  for (const [word, stem, suffix] of text.replace(URL, " ").matchAll(SLASHED_WORD)) {
    if (STEM_END[suffix.toLowerCase()]?.test(stem.toLowerCase())) words.push(word);
  }
  return words;
}

export function hasSlashedGender(text: string): boolean {
  return findSlashedGender(text).length > 0;
}

export function neutralRetryInstruction(words: readonly string[], lang: Lang): string {
  const forms = [...new Set(words)].join(", ");
  return lang === "bg"
    ? `Преработи изреченията, в които се срещат формите ${forms}. Използвай глаголи и съществителни вместо прилагателни и минали причастия, които обозначават род. Върни целия текст без форми за род с наклонена черта и запази фактите.`
    : `Rephrase the sentences containing ${forms}. Use verbs and nouns in place of gendered adjectives or past participles. Return the full text without slashed gender forms and preserve the facts.`;
}

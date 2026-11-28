import type { SalaryPeriodLabels, SalaryWordLabels } from "@/lib/i18n/career/cards";

/**
 * Fills `{name}` placeholders in a string from the strings files ("{site} didn't answer"). A placeholder without
 * a value is left as it is. Pure, so client components can use it.
 */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}

/** "Posted 25 Nov 2026": only when the value is a real date (actors sometimes give "2 days ago", which is not shown). */
export function validDate(value: string | null | undefined): string | null {
  if (!value) return null;
  return Number.isFinite(Date.parse(value)) ? value : null;
}

function formatSalarySuffix(value: string, periods: SalaryPeriodLabels): string {
  const text = value.trimEnd();
  const period = Object.entries(periods).find(([suffix]) => text.endsWith(suffix));
  if (!period) return value;
  const [suffix, translation] = period;
  return text.slice(0, -suffix.length) + translation + value.slice(text.length);
}

const ABBREVIATIONS = new Set(["лв", "ч", "дн", "седм", "мес", "год"]);

function wordLabel(labels: Record<string, string>, word: string): string | undefined {
  return Object.hasOwn(labels, word) ? labels[word] : undefined;
}

function matchCase(word: string, label: string): string {
  if (word === word.toUpperCase()) return label.toUpperCase();
  if (word[0] === word[0].toUpperCase()) return label[0].toUpperCase() + label.slice(1);
  return label;
}

function translatePeriod(word: string, dot: string, afterSlash: boolean, labels: SalaryWordLabels): string | undefined {
  const key = word.toLowerCase();
  // A rate slash gives `ч` and `ч.` the meaning "hour". Bare forms can also abbreviate част.
  if (key === "ч" && !afterSlash) return;
  const rate = afterSlash ? wordLabel(labels.slashPeriods, key) : undefined;
  const label = rate ?? wordLabel(labels.periods, key);
  if (label) return matchCase(word, label) + (ABBREVIATIONS.has(key) ? "" : dot);
}

function translateSalaryWords(value: string, labels: SalaryWordLabels): string {
  const currencies = [...Object.keys(labels.currencies), "bgn", "eur"];
  // Digits can touch units. A run of letters is only split for a known currency followed by a known period.
  return value.replace(/([\p{L}\p{M}_]+)(\.?)/gu, (token, word: string, dot: string, offset: number) => {
    const key = word.toLowerCase();
    const currency = currencies.find((prefix) => key.startsWith(prefix));
    if (currency) {
      const label = wordLabel(labels.currencies, currency) ?? word.slice(0, currency.length);
      if (currency === key) return label + (ABBREVIATIONS.has(key) ? "" : dot);
      const period = translatePeriod(word.slice(currency.length), dot, false, labels);
      if (period) return label + period;
    }

    const before = value.slice(0, offset);
    const period = translatePeriod(word, dot, /\/\s*$/.test(before), labels);
    if (period) return period;

    const after = value.slice(offset + word.length);
    // "на" alone is a plain preposition; "на месец", "на час" ... is "per month", "per hour". A bare "ч" never counts as the
    // period here because translatePeriod leaves it alone without a rate slash.
    const per = wordLabel(labels.per, key);
    const nextWord = /^\s+([\p{L}\p{M}_]+)/u.exec(after)?.[1]?.toLowerCase();
    if (per && nextWord && nextWord !== "ч" && wordLabel(labels.periods, nextWord) && !/\p{N}$/u.test(before)) {
      return matchCase(word, per) + dot;
    }

    const modifier = wordLabel(labels.modifiers, key);
    if (modifier && !/\p{N}$/u.test(before) && !/^\p{N}/u.test(after)) return matchCase(word, modifier) + dot;
    return token;
  });
}

/** A period table on its own localizes only saved suffixes. The English cards also supply word labels. */
export function formatSalaryText(value: string | null, periods: SalaryPeriodLabels, words?: SalaryWordLabels | null): string | null {
  if (!value) return value;
  const text = formatSalarySuffix(value, periods);
  return words ? translateSalaryWords(text, words) : text;
}

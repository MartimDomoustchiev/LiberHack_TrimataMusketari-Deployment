import type { SalaryPeriodLabels } from "@/lib/i18n/career/cards";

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

/** Translate only the suffix so the saved amounts and currency keep their original formatting. */
export function formatSalaryText(value: string | null, periods: SalaryPeriodLabels): string | null {
  if (!value) return value;
  const text = value.trimEnd();
  const period = Object.entries(periods).find(([suffix]) => text.endsWith(suffix));
  if (!period) return value;
  const [suffix, translation] = period;
  return text.slice(0, -suffix.length) + translation + value.slice(text.length);
}

import type { FactsCounts } from "@/lib/linkedin/parse";

/**
 * Small text helpers for the LinkedIn card. Screen text lives in src/lib/i18n/career/linkedin.ts as plain strings with
 * {name} placeholders (so the whole object can be handed to a client component); this fills them in.
 */

export function fillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

export type CountLabels = { experience: string; education: string; skills: string; languages: string; certifications: string; projects: string };

/** "Experience: 3 · Education: 2 · Skills: 12": only the parts that are not empty. No plurals, so it reads right in both languages. */
export function formatCounts(counts: FactsCounts, labels: CountLabels): string {
  const order: (keyof CountLabels)[] = ["experience", "education", "skills", "languages", "certifications", "projects"];
  return order
    .filter((k) => counts[k] > 0)
    .map((k) => `${labels[k]}: ${counts[k]}`)
    .join(" · ");
}

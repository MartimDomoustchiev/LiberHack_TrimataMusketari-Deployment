import type { CvDocument } from "@/lib/cv-export/document";

/** The CV as plain text: the same rows as the Word file, one line each (bullets start with "- "). */
export function buildCvText(cv: CvDocument): string {
  const out: string[] = [cv.name];
  if (cv.headline) out.push(cv.headline);
  for (const section of cv.sections) {
    out.push("", section.title.toUpperCase());
    for (const row of section.rows) {
      const head = [row.label, row.heading].filter(Boolean).join(" — ");
      if (head) out.push(head);
      for (const paragraph of row.paragraphs ?? []) out.push(paragraph);
      for (const bullet of row.bullets ?? []) out.push(`- ${bullet}`);
      for (const detail of row.details ?? []) out.push(`${detail.label}: ${detail.value}`);
    }
  }
  return `${out.join("\n")}\n`;
}

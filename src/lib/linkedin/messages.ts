import type { linkedinEn } from "@/lib/i18n/career/linkedin";
import { fillTemplate, formatCounts } from "@/lib/linkedin/format";
import type { ImportFailure, ImportSuccess } from "@/lib/linkedin/import-flow";
import type { FillField } from "@/lib/linkedin/profile-fill";

/** The card's texts (one language). */
export type LinkedInText = typeof linkedinEn;

/** Pure: turns a failure reason into the message shown to the person. Never includes anything from the error itself. */
export function failureMessage(text: LinkedInText, failure: ImportFailure, common: { notReady: string; errGeneric: string }): string {
  switch (failure.reason) {
    case "bad-url":
      return text.errUrl;
    case "busy":
      return text.errBusy;
    case "not-ready":
      return common.notReady;
    case "check-failed":
      return common.errGeneric;
    case "not-configured":
      return text.errNotConfigured;
    case "attempts":
      return text.errAttempts;
    case "capped":
      return text.errCapped;
    case "fetch-failed":
      return text.errFetch;
    case "empty":
      return text.errEmpty;
    case "thinner":
      return text.errThinner;
    case "name-mismatch":
      return text.errNameMismatch;
    case "save-failed":
      return text.errSave;
    case "pdf-unreadable":
      return text.errPdfRead;
    case "cooldown":
      return fillTemplate(text.errCooldown, { hours: failure.hoursLeft });
    case "quota":
      return failure.message;
  }
}

/** The short result after a successful import: what was read, and which empty profile fields were filled in. */
export function successMessage(text: LinkedInText, success: ImportSuccess): string {
  const fieldName: Record<FillField, string> = { headline: text.fieldHeadline, city: text.fieldCity, skills: text.fieldSkills };
  const counts = formatCounts(success.counts, {
    experience: text.countExperience,
    education: text.countEducation,
    skills: text.countSkills,
    languages: text.countLanguages,
    certifications: text.countCertificates,
    projects: text.countProjects,
  });
  return [
    text.okImported,
    counts ? `${counts}.` : "",
    success.filled.length > 0 ? fillTemplate(text.okFilled, { fields: success.filled.map((f) => fieldName[f]).join(", ") }) : "",
    success.skippedPublic ? text.okSkippedPublic : "",
  ]
    .filter(Boolean)
    .join(" ");
}

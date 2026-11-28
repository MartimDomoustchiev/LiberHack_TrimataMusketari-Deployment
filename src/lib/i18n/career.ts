import { commonBg, commonEn } from "@/lib/i18n/career/common";
import { linkedinBg, linkedinEn } from "@/lib/i18n/career/linkedin";
import { compatBg, compatEn } from "@/lib/i18n/career/compat";
import { careersBg, careersEn } from "@/lib/i18n/career/careers";
import { certificatesBg, certificatesEn } from "@/lib/i18n/career/certificates";
import { positionsBg, positionsEn } from "@/lib/i18n/career/positions";
import { jobsBg, jobsEn } from "@/lib/i18n/career/jobs";
import { handoffBg, handoffEn } from "@/lib/i18n/career/handoff";
import { cardsBg, cardsEn } from "@/lib/i18n/career/cards";

/**
 * All screen text for the profile & jobs part (Denislav), Bulgarian first with an English twin.
 * It is split into one file per task (`career/*.ts`) so parallel work never edits the same file.
 * Read it in server code with `getCareerT()` from `@/lib/career/t`; this file stays free of server-only code,
 * so client components can take the pieces they need as props.
 */
export const careerEn = {
  common: commonEn,
  linkedin: linkedinEn,
  compat: compatEn,
  careers: careersEn,
  certificates: certificatesEn,
  positions: positionsEn,
  jobs: jobsEn,
  handoff: handoffEn,
  cards: cardsEn,
};

export const careerBg: typeof careerEn = {
  common: commonBg,
  linkedin: linkedinBg,
  compat: compatBg,
  careers: careersBg,
  certificates: certificatesBg,
  positions: positionsBg,
  jobs: jobsBg,
  handoff: handoffBg,
  cards: cardsBg,
};

export type CareerDict = typeof careerEn;

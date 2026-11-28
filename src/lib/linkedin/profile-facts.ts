// The CV export's view of the user's imported LinkedIn facts (DEN-1 data, read by MAR-4).
import "server-only";
import { normalizeSkill, type SkillKey } from "@/lib/contracts";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getProfileFacts as readProfileFacts } from "@/lib/linkedin/facts";
import { emptyProfileFacts, type ProfileFacts as ImportedFacts } from "@/lib/linkedin/facts-types";
import { createClient } from "@/lib/supabase/server";

/** Parsed facts from the user's own profile export. Dates retain the precision of the export. */
export type ProfileFacts = {
  headline: string | null;
  location: string | null;
  experience: {
    title: string;
    company: string;
    from: string | null;
    to: string | null;
    description: string | null;
  }[];
  education: {
    school: string;
    degree: string | null;
    field: string | null;
    from: string | null;
    to: string | null;
  }[];
  skills: { skill: SkillKey; label: string; endorsementCount: number | null }[];
  languages: { name: string; proficiency: string | null }[];
  certifications: {
    name: string;
    issuer: string | null;
    issuedOn: string | null;
    credentialUrl: string | null;
  }[];
  projects: { name: string; description: string | null; url: string | null }[];
};

const optional = (value: string) => value.trim() || null;

/** Map the stored import facts (empty strings for missing text) to the fields the CV prints. */
export function toCvFacts(facts: ImportedFacts): ProfileFacts {
  return {
    headline: optional(facts.headline),
    location: optional(facts.location),
    experience: facts.experience.map((job) => ({ ...job, description: optional(job.description) })),
    education: facts.education.map((study) => ({ ...study, degree: optional(study.degree), field: optional(study.field) })),
    skills: facts.skills.filter(({ name }) => name.trim()).map(({ name, endorsements }) => ({
      skill: normalizeSkill(name),
      label: name.trim(),
      endorsementCount: endorsements > 0 ? endorsements : null,
    })),
    languages: facts.languages.map(({ name, level }) => ({ name, proficiency: optional(level) })),
    certifications: facts.certifications.map(({ name, issuer, issuedAt, url }) => ({
      name,
      issuer: optional(issuer),
      issuedOn: issuedAt,
      credentialUrl: url,
    })),
    projects: facts.projects.map((project) => ({ ...project, description: optional(project.description) })),
  };
}

/** Load the user's newest LinkedIn import for the CV export; empty while v3 is off or nothing was imported. */
export async function getProfileFacts(userId: string): Promise<ProfileFacts> {
  if (!isV3Enabled()) return toCvFacts(emptyProfileFacts());
  return toCvFacts(await readProfileFacts(await createClient(), userId));
}

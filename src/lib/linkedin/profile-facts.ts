// owner: Denislav, task DEN-1
import "server-only";
import { normalizeSkill, type SkillKey } from "@/lib/contracts";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getProfileFacts as readProfileFacts } from "@/lib/linkedin/facts";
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

/** Load the user's imported facts in the format used by the CV export. */
export async function getProfileFacts(userId: string): Promise<ProfileFacts> {
  if (isV3Enabled()) {
    const facts = await readProfileFacts(await createClient(), userId);
    return {
      headline: facts.headline || null,
      location: facts.location || null,
      experience: facts.experience,
      education: facts.education,
      skills: facts.skills.map(({ name, endorsements }) => ({
        skill: normalizeSkill(name),
        label: name,
        endorsementCount: endorsements,
      })),
      languages: facts.languages.map(({ name, level }) => ({ name, proficiency: level || null })),
      certifications: facts.certifications.map(({ name, issuer, issuedAt, url }) => ({
        name,
        issuer: issuer || null,
        issuedOn: issuedAt,
        credentialUrl: url,
      })),
      projects: facts.projects,
    };
  }
  return {
    headline: null,
    location: null,
    experience: [],
    education: [],
    skills: [],
    languages: [],
    certifications: [],
    projects: [],
  };
}

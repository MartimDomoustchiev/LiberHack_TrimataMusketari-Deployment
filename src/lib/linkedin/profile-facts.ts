// owner: Denislav, task DEN-1
import "server-only";
import type { SkillKey } from "@/lib/contracts";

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

/** Return empty profile facts until the PDF import is wired up. */
export async function getProfileFacts(userId: string): Promise<ProfileFacts> {
  void userId;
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

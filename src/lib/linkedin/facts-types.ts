/** Public profile facts parsed from a user's own LinkedIn URL or PDF. */
export type ProfileFacts = {
  headline: string;
  location: string;
  summary: string;
  experience: { title: string; company: string; from: string | null; to: string | null; description: string }[];
  education: { school: string; degree: string; field: string; from: string | null; to: string | null }[];
  skills: { name: string; endorsements: number }[];
  languages: { name: string; level: string }[];
  certifications: { name: string; issuer: string; issuedAt: string | null; url: string | null }[];
  projects: { name: string; description: string; url: string | null }[];
};

/** Create empty facts for a profile with no usable import. */
export function emptyProfileFacts(): ProfileFacts {
  return {
    headline: "",
    location: "",
    summary: "",
    experience: [],
    education: [],
    skills: [],
    languages: [],
    certifications: [],
    projects: [],
  };
}

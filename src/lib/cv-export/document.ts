import type { Lang } from "@/lib/i18n/dictionaries";
import { coachBg, coachEn } from "@/lib/i18n/coach";
import type { ProfileFacts } from "@/lib/linkedin/profile-facts";
import type { Achievement, Cv, Profile } from "@/lib/types";

const languageSkills = ["listening", "reading", "spokenInteraction", "spokenProduction", "writing"] as const;
type LanguageSkill = (typeof languageSkills)[number];
type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

type CvLanguageFact = ProfileFacts["languages"][number] & {
  levels?: Partial<Record<LanguageSkill, CefrLevel>>;
};

type CvFacts = Omit<ProfileFacts, "languages"> & { languages: readonly CvLanguageFact[] };

export type CvPhoto = { png: Uint8Array; width: number; height: number };

type CvProfile = Pick<Profile, "id" | "full_name" | "city" | "headline" | "skills"> & {
  email?: string | null;
  photo?: CvPhoto;
};

export type CvDocumentRow = {
  label?: string;
  heading?: string;
  paragraphs?: string[];
  bullets?: string[];
  details?: { label: string; value: string }[];
};

export type CvDocument = {
  lang: Lang;
  name: string;
  headline: string;
  photo?: CvPhoto;
  sections: { title: string; rows: CvDocumentRow[] }[];
};

function clean(value: string | null | undefined): string {
  // XML 1.0 accepts tabs and line breaks, but excludes other C0 controls and U+FFFE/U+FFFF.
  const invalid = /[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/gu;
  return (value ?? "").toWellFormed().replace(invalid, "").trim();
}

function textParts(...values: (string | null | undefined)[]): string[] {
  return values.map(clean).filter(Boolean);
}

function dateRange(from: string | null, to: string | null): string {
  const [start, end] = [clean(from), clean(to)];
  return start === end ? start : textParts(start, end).join(" – ");
}

function uniqueSkills(values: string[]): string[] {
  const seen = new Set<string>();
  return values.map(clean).filter((value) => {
    const key = value.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Merge the saved CV and visible profile facts for both Europass export formats. */
export function buildCvDocument({ cv, profile, achievements, facts, lang }: {
  cv: Pick<Cv, "summary" | "bullets" | "skills">;
  profile: CvProfile;
  achievements: readonly Pick<Achievement, "id" | "user_id">[];
  facts: CvFacts;
  lang: Lang;
}): CvDocument {
  const t = (lang === "bg" ? coachBg : coachEn).cvExport;
  const ownIds = new Set(achievements.filter((item) => item.user_id === profile.id).map((item) => item.id));
  const bullets = cv.bullets.filter((bullet) => ownIds.has(bullet.achievement_id)).map((bullet) => bullet.text);
  const importedSkills = facts.skills.map((skill) => skill.label);
  const skills = uniqueSkills([...cv.skills, ...profile.skills, ...importedSkills]);
  const sections: CvDocument["sections"] = [
    {
      title: t.personal,
      rows: [
        { label: t.city, paragraphs: textParts(clean(profile.city) || facts.location) },
        { label: t.email, paragraphs: textParts(profile.email) },
        { label: t.summary, paragraphs: textParts(cv.summary) },
      ],
    },
    {
      title: t.experience,
      rows: facts.experience.map((job) => ({
        label: dateRange(job.from, job.to),
        heading: clean(job.title),
        paragraphs: textParts(job.company, job.description),
      })),
    },
    {
      title: t.education,
      rows: facts.education.map((study) => {
        const qualification = textParts(study.degree, study.field).join(" · ");
        return {
          label: dateRange(study.from, study.to),
          heading: qualification || clean(study.school),
          paragraphs: textParts(qualification ? study.school : null),
        };
      }),
    },
    {
      title: t.languages,
      rows: facts.languages.filter((language) => clean(language.name)).map((language) => ({
        label: clean(language.name),
        paragraphs: textParts(language.proficiency),
        details: languageSkills.flatMap((skill) => {
          const level = language.levels?.[skill];
          return level && /^[ABC][12]$/.test(level) ? [{ label: t.languageSkills[skill], value: level }] : [];
        }),
      })),
    },
    { title: t.skills, rows: [{ paragraphs: textParts(skills.join(" · ")) }] },
    {
      title: t.certificates,
      rows: facts.certifications.map((certificate) => ({
        label: clean(certificate.issuedOn),
        heading: clean(certificate.name),
        paragraphs: textParts(certificate.issuer, certificate.credentialUrl),
      })),
    },
    {
      title: t.projects,
      rows: [
        ...facts.projects.map((project) => ({
          heading: clean(project.name),
          paragraphs: textParts(project.description, project.url),
        })),
        { bullets: textParts(...bullets) },
      ],
    },
  ];

  for (const section of sections) {
    section.rows = section.rows.filter((row) => {
      // Date labels alone don't describe a job, education or certificate. Language names are data.
      return row.heading || row.paragraphs?.length || row.bullets?.length || row.details?.length
        || (section.title === t.languages && row.label);
    });
  }

  return {
    lang,
    name: clean(profile.full_name),
    headline: clean(profile.headline) || clean(facts.headline),
    photo: profile.photo,
    sections: sections.filter((section) => section.rows.length > 0),
  };
}

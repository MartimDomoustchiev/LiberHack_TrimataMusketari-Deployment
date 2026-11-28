import { z } from "zod";
import { emptyProfileFacts, type ProfileFacts } from "@/lib/compat/contracts-shim";
import { cleanText, httpsUrlOrNull, isRecord, normKey, normaliseDate, rangeFromText, toCount, type Rec } from "@/lib/linkedin/sanitize";

/**
 * Actor output (or the Gemini PDF reading) -> ProfileFacts.
 *
 * HONESTY NOTE: the real output shape of `apimaestro/linkedin-profile-full-sections-scraper` is NOT confirmed
 * (the actor page does not document it and no real run has been done from here). This parser is therefore
 * deliberately tolerant: it accepts the key names the plan and similar actors use plus plausible variants
 * (snake_case, camelCase, nested under basic_info / profile / data), unwraps {items: [...]} lists, reads dates
 * as strings, numbers or {year, month} objects, and treats everything it does not recognise as empty. It never
 * throws. Once a real run exists, replace tests/fixtures/v3/linkedin-profile.json with an anonymised copy and
 * tighten the alias lists below.
 */

// ---------------------------------------------------------------- the strict shape that is stored and read back

const CAP = {
  headline: 300,
  location: 200,
  summary: 3000,
  title: 200,
  company: 200,
  description: 2000,
  school: 200,
  degree: 200,
  field: 200,
  skill: 80,
  language: 80,
  level: 80,
  cert: 200,
  issuer: 200,
  project: 200,
  projectDescription: 1000,
} as const;
const MAX = { experience: 40, education: 20, skills: 100, languages: 20, certifications: 40, projects: 30 } as const;

const dateField = z.string().regex(/^\d{4}(-\d{2})?$/).nullable();
const urlField = z.string().max(500).regex(/^https:\/\//).nullable();

/** What `linkedin_imports.facts` holds. Reading it back goes through this schema, so bad stored data is ignored. */
export const ProfileFactsSchema = z.object({
  headline: z.string().max(CAP.headline),
  location: z.string().max(CAP.location),
  summary: z.string().max(CAP.summary),
  experience: z
    .array(z.object({ title: z.string().max(CAP.title), company: z.string().max(CAP.company), from: dateField, to: dateField, description: z.string().max(CAP.description) }))
    .max(MAX.experience),
  education: z
    .array(z.object({ school: z.string().max(CAP.school), degree: z.string().max(CAP.degree), field: z.string().max(CAP.field), from: dateField, to: dateField }))
    .max(MAX.education),
  skills: z.array(z.object({ name: z.string().max(CAP.skill), endorsements: z.number().int().min(0).max(100_000) })).max(MAX.skills),
  languages: z.array(z.object({ name: z.string().max(CAP.language), level: z.string().max(CAP.level) })).max(MAX.languages),
  certifications: z
    .array(z.object({ name: z.string().max(CAP.cert), issuer: z.string().max(CAP.issuer), issuedAt: dateField, url: urlField }))
    .max(MAX.certifications),
  projects: z.array(z.object({ name: z.string().max(CAP.project), description: z.string().max(CAP.projectDescription), url: urlField })).max(MAX.projects),
});

/** Validates data read from the database. Null when it is not a valid ProfileFacts (the caller then treats it as empty). */
export function parseStoredFacts(value: unknown): ProfileFacts | null {
  const parsed = ProfileFactsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

// ---------------------------------------------------------------- tolerant reading

/** One object's keys, compared without case, spaces, dashes or underscores. */
type Scope = Map<string, unknown>;

function scopeOf(rec: Rec): Scope {
  const scope: Scope = new Map();
  for (const [key, value] of Object.entries(rec).slice(0, 300)) {
    const k = normKey(key);
    if (k && !scope.has(k)) scope.set(k, value);
  }
  return scope;
}

/** Objects that may hold the profile fields one level down. */
const NESTED = ["basicinfo", "profile", "data", "result", "person", "personal", "details", "overview"];

function scopesFor(root: Rec): Scope[] {
  const top = scopeOf(root);
  const scopes = [top];
  for (const key of NESTED) {
    const inner = top.get(key);
    if (isRecord(inner)) scopes.push(scopeOf(inner));
  }
  return scopes;
}

/** The first alias (strongest first) that gives a usable value in any scope. */
function first<T>(scopes: Scope[], aliases: readonly string[], accept: (value: unknown) => T | null): T | null {
  for (const alias of aliases) {
    for (const scope of scopes) {
      if (!scope.has(alias)) continue;
      const result = accept(scope.get(alias));
      if (result !== null && result !== undefined && (result as unknown) !== "") return result;
    }
  }
  return null;
}

const WRAPPERS = ["items", "values", "data", "entries", "elements", "list", "results", "nodes"];

/** An array, or an object that wraps one ({items: [...]}). Else null. */
function asList(value: unknown, depth = 0): unknown[] | null {
  if (Array.isArray(value)) return value;
  if (isRecord(value) && depth < 2) {
    const scope = scopeOf(value);
    for (const key of WRAPPERS) {
      const inner = scope.get(key);
      if (inner !== undefined) {
        const list = asList(inner, depth + 1);
        if (list) return list;
      }
    }
  }
  return null;
}

function listOf(scopes: Scope[], aliases: readonly string[]): unknown[] {
  const list = first(scopes, aliases, (v) => {
    const l = asList(v);
    return l && l.length > 0 ? l : null;
  });
  return (list ?? []).slice(0, 150);
}

const text = (max: number, multiline = false) => (v: unknown) => cleanText(v, max, multiline);

function locationText(value: unknown): string | null {
  if (isRecord(value)) {
    const s = [scopeOf(value)];
    const full = first(s, ["full", "fulllocation", "text", "name", "display", "default", "linkedinname"], text(CAP.location));
    if (full) return full;
    const parts = ["city", "state", "region", "country", "countryname"]
      .map((k) => first(s, [k], text(80)))
      .filter((p): p is string => Boolean(p));
    return parts.length > 0 ? cleanText(parts.join(", "), CAP.location) : null;
  }
  return cleanText(value, CAP.location) || null;
}

type Dates = { from: string | null; to: string | null };

const START = ["startdate", "start", "startedon", "from", "startsat", "datestart", "begin", "startyear"];
const END = ["enddate", "end", "endedon", "to", "endsat", "dateend", "until", "endyear"];

/** from/to of one entry: separate fields, a nested period object, or a text range like "Jan 2020 - Present". null = ongoing or unknown. */
function datesOf(scopes: Scope[]): Dates {
  const holders = [...scopes];
  const period = first(scopes, ["timeperiod", "dates", "daterange", "period", "dateinterval"], (v) => (isRecord(v) ? v : null));
  if (period) holders.push(scopeOf(period));
  let from = normaliseDate(first(holders, START, (v) => v));
  let to = normaliseDate(first(holders, END, (v) => v));
  if (from === null && to === null) {
    const range = first(scopes, ["duration", "daterange", "dates", "period", "timeperiod", "dateinterval", "date"], (v) => (typeof v === "string" ? v : null));
    if (range) ({ from, to } = rangeFromText(range));
  }
  const current = first(scopes, ["iscurrent", "current", "ispresent", "ongoing", "stillworking", "currentlyworking"], (v) => (v === true || v === "true" ? true : null));
  if (current) to = null;
  return { from, to };
}

const SUB_ROLES = ["roles", "positions", "subroles", "breakdown", "groupedpositions"];

type Experience = ProfileFacts["experience"][number];

/** One job. LinkedIn groups several roles under one company; each role becomes its own entry with that company. */
function experienceEntries(item: unknown, inheritedCompany = "", depth = 0): Experience[] {
  if (!isRecord(item)) return [];
  const s = [scopeOf(item)];
  const company = first(s, ["company", "companyname", "organization", "organisation", "employer"], text(CAP.company)) ?? inheritedCompany;
  const subs = depth < 1 ? listOf(s, SUB_ROLES) : [];
  const nested = subs.flatMap((sub) => experienceEntries(sub, company, depth + 1));
  if (nested.length > 0) return nested.slice(0, MAX.experience);
  const title = first(s, ["title", "position", "role", "jobtitle", "positiontitle", "designation"], text(CAP.title)) ?? "";
  if (!title && !company) return [];
  const description = first(s, ["description", "summary", "details", "responsibilities"], text(CAP.description, true)) ?? "";
  return [{ title, company, ...datesOf(s), description }];
}

type Education = ProfileFacts["education"][number];

function educationEntry(item: unknown): Education | null {
  if (!isRecord(item)) return null;
  const s = [scopeOf(item)];
  const school = first(s, ["school", "schoolname", "institution", "institutionname", "university", "college", "organization", "name"], text(CAP.school)) ?? "";
  const degree = first(s, ["degree", "degreename", "qualification"], text(CAP.degree)) ?? "";
  const field = first(s, ["field", "fieldofstudy", "major", "studyfield", "subject", "specialization"], text(CAP.field)) ?? "";
  if (!school && !degree && !field) return null;
  return { school, degree, field, ...datesOf(s) };
}

function skillEntry(item: unknown): { name: string; endorsements: number } | null {
  if (typeof item === "string" || typeof item === "number") {
    const name = cleanText(item, CAP.skill);
    return name ? { name, endorsements: 0 } : null;
  }
  if (!isRecord(item)) return null;
  const s = [scopeOf(item)];
  const name = first(s, ["name", "skill", "skillname", "title", "text", "label"], text(CAP.skill));
  if (!name) return null;
  const endorsements = toCount(first(s, ["endorsements", "endorsementcount", "endorsementscount", "numendorsements", "endorsed", "endorsedby", "endorsers"], (v) => v));
  return { name, endorsements };
}

function languageEntries(scopes: Scope[]): ProfileFacts["languages"] {
  const found = first(scopes, ["languages", "language", "spokenlanguages"], (v) => v);
  const list = asList(found);
  if (list) {
    return list.slice(0, 40).flatMap((item) => {
      if (typeof item === "string") {
        const name = cleanText(item, CAP.language);
        return name ? [{ name, level: "" }] : [];
      }
      if (!isRecord(item)) return [];
      const s = [scopeOf(item)];
      const name = first(s, ["name", "language", "title", "text"], text(CAP.language));
      if (!name) return [];
      return [{ name, level: first(s, ["level", "proficiency", "proficiencylevel", "fluency"], text(CAP.level)) ?? "" }];
    });
  }
  if (isRecord(found)) {
    // a {English: "Native", Bulgarian: "Native"} map
    return Object.entries(found)
      .slice(0, 40)
      .flatMap(([name, level]) => (typeof level === "string" && cleanText(name, CAP.language) ? [{ name: cleanText(name, CAP.language), level: cleanText(level, CAP.level) }] : []));
  }
  return [];
}

function certificationEntry(item: unknown): ProfileFacts["certifications"][number] | null {
  if (typeof item === "string") {
    const name = cleanText(item, CAP.cert);
    return name ? { name, issuer: "", issuedAt: null, url: null } : null;
  }
  if (!isRecord(item)) return null;
  const s = [scopeOf(item)];
  const name = first(s, ["name", "title", "certificate", "certification", "license"], text(CAP.cert));
  if (!name) return null;
  const issuer = first(s, ["issuer", "authority", "issuingorganization", "issuedby", "organization", "company", "companyname"], text(CAP.issuer)) ?? "";
  const issued = first(s, ["issuedat", "issuedate", "issueddate", "issuedon", "issued", "date", "startdate", "startsat"], (v) =>
    typeof v === "string" ? v.replace(/^\s*(issued|издаден[оа]?)\s+/iu, "") : v,
  );
  const url = httpsUrlOrNull(first(s, ["url", "credentialurl", "credentialurl2", "link", "certificateurl", "verifyurl"], (v) => v));
  return { name, issuer, issuedAt: normaliseDate(issued), url };
}

function projectEntry(item: unknown): ProfileFacts["projects"][number] | null {
  if (!isRecord(item)) return null;
  const s = [scopeOf(item)];
  const name = first(s, ["name", "title"], text(CAP.project));
  if (!name) return null;
  const description = first(s, ["description", "summary", "details"], text(CAP.projectDescription, true)) ?? "";
  const url = httpsUrlOrNull(first(s, ["url", "link", "projecturl", "website"], (v) => v));
  return { name, description, url };
}

/** Builds ProfileFacts from one object (an actor item, or the model's answer in our own field names). Never throws. */
export function factsFromRecord(root: unknown): ProfileFacts {
  if (!isRecord(root)) return emptyProfileFacts();
  try {
    const scopes = scopesFor(root);
    const location =
      first(scopes, ["location", "geolocation", "locationname", "geolocationname"], locationText) ??
      locationText({ city: first(scopes, ["city"], text(80)), country: first(scopes, ["country", "countryname"], text(80)) }) ??
      "";

    const seenSkills = new Set<string>();
    const skills = listOf(scopes, ["skills", "skill", "topskills", "skilllist"])
      .map(skillEntry)
      .filter((s): s is { name: string; endorsements: number } => {
        if (!s) return false;
        const key = s.name.toLowerCase();
        if (seenSkills.has(key)) return false;
        seenSkills.add(key);
        return true;
      })
      .slice(0, MAX.skills);

    const candidate: ProfileFacts = {
      headline: first(scopes, ["headline", "occupation", "tagline", "subtitle", "title", "position", "jobtitle"], text(CAP.headline)) ?? "",
      location,
      summary: first(scopes, ["about", "summary", "bio", "aboutme", "description"], text(CAP.summary, true)) ?? "",
      experience: listOf(scopes, ["experience", "experiences", "workexperience", "positions", "employment", "jobs", "position"])
        .flatMap((item) => experienceEntries(item))
        .slice(0, MAX.experience),
      education: listOf(scopes, ["education", "educations", "schools", "studies"])
        .map(educationEntry)
        .filter((e): e is Education => e !== null)
        .slice(0, MAX.education),
      skills,
      languages: languageEntries(scopes).slice(0, MAX.languages),
      certifications: listOf(scopes, ["certifications", "certificates", "licensesandcertifications", "licensescertifications", "licenses", "certification"])
        .map(certificationEntry)
        .filter((c): c is NonNullable<typeof c> => c !== null)
        .slice(0, MAX.certifications),
      projects: listOf(scopes, ["projects", "project"])
        .map(projectEntry)
        .filter((p): p is NonNullable<typeof p> => p !== null)
        .slice(0, MAX.projects),
    };
    // the strict schema is the last gate: whatever is stored is guaranteed to read back
    return parseStoredFacts(candidate) ?? emptyProfileFacts();
  } catch {
    return emptyProfileFacts();
  }
}

/**
 * How much real content there is: experience, education, skills, certificates and projects. A headline, an "about"
 * text, a location or a language list alone is NOT content: that is what a private or half-loaded profile shows.
 */
export function substanceCount(facts: ProfileFacts): number {
  return facts.experience.length + facts.education.length + facts.skills.length + facts.certifications.length + facts.projects.length;
}

/**
 * True when there is something worth saving. A thin stub (a headline and a city) is not: saving it would replace a
 * richer earlier import, wipe its skill evidence and start the daily cooldown for nothing.
 */
export function hasUsefulFacts(facts: ProfileFacts): boolean {
  return substanceCount(facts) > 0;
}

/** The actor returns a list of items (one per username). Takes the first one that gives useful facts. */
export function factsFromActorItems(items: unknown): ProfileFacts {
  const list = Array.isArray(items) ? items.slice(0, 3) : [];
  for (const item of list) {
    const facts = factsFromRecord(item);
    if (hasUsefulFacts(facts)) return facts;
  }
  return emptyProfileFacts();
}

// ---------------------------------------------------------------- the person's name (kept in memory only)

/**
 * The full name the actor (or the PDF reading) shows, ONLY to compare it with the name on the signed-in account (see
 * name-match.ts). It is never stored, never logged and never part of ProfileFacts. UNVERIFIED shape, like the rest:
 * `basic_info.fullname` is the plan's guess; first/last name fields and a "full name" key are accepted too. The bare
 * key "name" is accepted only inside a profile-like object, never at the top level of an item (it could be anything).
 */
export function profileNameFromRecord(root: unknown): string {
  if (!isRecord(root)) return "";
  try {
    const scopes = scopesFor(root);
    const full = first(scopes.slice(1), ["name"], text(120)) ?? first(scopes, ["fullname", "displayname", "personname"], text(120));
    if (full) return full;
    const given = first(scopes, ["firstname", "givenname"], text(60)) ?? "";
    const family = first(scopes, ["lastname", "surname", "familyname"], text(60)) ?? "";
    return cleanText(`${given} ${family}`, 120);
  } catch {
    return "";
  }
}

/** The name of the first of the (at most three) items that shows one. */
export function profileNameFromItems(items: unknown): string {
  for (const item of (Array.isArray(items) ? items : []).slice(0, 3)) {
    const name = profileNameFromRecord(item);
    if (name) return name;
  }
  return "";
}

/**
 * Gemini's reading of a LinkedIn "Save to PDF" file, in our own field names. A profile PDF shows no endorsement
 * counts, so they are forced to 0 here: the model cannot raise anyone's evidence level by inventing them.
 */
export function factsFromPdfOutput(output: unknown): ProfileFacts {
  const facts = factsFromRecord(output);
  return { ...facts, skills: facts.skills.map((s) => ({ name: s.name, endorsements: 0 })) };
}

// ---------------------------------------------------------------- small summaries

export type FactsCounts = { experience: number; education: number; skills: number; languages: number; certifications: number; projects: number };

export function factsCounts(facts: ProfileFacts): FactsCounts {
  return {
    experience: facts.experience.length,
    education: facts.education.length,
    skills: facts.skills.length,
    languages: facts.languages.length,
    certifications: facts.certifications.length,
    projects: facts.projects.length,
  };
}

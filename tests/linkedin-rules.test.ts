import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ApifyError } from "@/lib/apify/client";
import { emptyProfileFacts, type ProfileFacts } from "@/lib/linkedin/facts-types";
import { careerBg, careerEn } from "@/lib/i18n/career";
import { linkedinBg, linkedinEn } from "@/lib/i18n/career/linkedin";
import { fetchLinkedInProfile } from "@/lib/linkedin/fetch-profile";
import { fillTemplate, formatCounts } from "@/lib/linkedin/format";
import {
  IMPORT_COOLDOWN_MS,
  LINKEDIN_ACTOR,
  LINKEDIN_TIMEOUT_MS,
  SCRAPE_ATTEMPTS_PER_DAY,
  SCRAPE_ROUTE,
  THINNER_RATIO,
  actorInput,
  cooldownHoursLeft,
  isMuchThinner,
} from "@/lib/linkedin/limits";
import { failureMessage, successMessage, type LinkedInText } from "@/lib/linkedin/messages";
import {
  FILL_CITY_MAX,
  FILL_HEADLINE_MAX,
  FILL_SKILLS_COUNT,
  FILL_SKILL_MAX,
  cityFromLocation,
  fillTexts,
  filledFields,
  pickDeclaredSkills,
  planProfileFill,
} from "@/lib/linkedin/profile-fill";
import type { ImportFailure } from "@/lib/linkedin/import-flow";

const facts = (partial: Partial<ProfileFacts> = {}): ProfileFacts => ({ ...emptyProfileFacts(), ...partial });
const empty = { headline: "", city: "", declared_skills: [] as string[] };

// JS `\b` does not see Cyrillic letters as word characters, so these use Unicode lookarounds and the `u` flag
const word = (alternatives: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, "iu");
const FORMAL_YOU = word("вие|вас|вам|ви|ваш\\p{L}*");
const GENDERED_FOR_READER = word("сам|сама|готов|готова|уверен|уверена|доволен|доволна|сигурен|сигурна");

describe("the actor call", () => {
  it("uses the documented actor and input, 120 s, and sends the token only in the Authorization header", async () => {
    expect(LINKEDIN_ACTOR).toBe("apimaestro/linkedin-profile-full-sections-scraper");
    expect(actorInput("ivan-test")).toEqual({ usernames: ["ivan-test"], includeEmail: false });
    expect(LINKEDIN_TIMEOUT_MS).toBe(120_000);

    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ headline: "x" }]), { status: 200, headers: { "content-type": "application/json" } }));
    const items = await fetchLinkedInProfile("ivan-test", { fetchImpl, token: "SECRET-TOKEN" });
    expect(items).toEqual([{ headline: "x" }]);

    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toContain("https://api.apify.com/v2/acts/apimaestro~linkedin-profile-full-sections-scraper/run-sync-get-dataset-items");
    expect(String(url)).toContain("timeout=120");
    expect(String(url)).not.toContain("SECRET-TOKEN");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ usernames: ["ivan-test"], includeEmail: false });
    expect(init.body).not.toContain("SECRET-TOKEN");
    expect(init.headers.Authorization).toBe("Bearer SECRET-TOKEN");
  });

  it("fails with a clear kind when there is no token, without making a request", async () => {
    const fetchImpl = vi.fn();
    const err = await fetchLinkedInProfile("ivan-test", { fetchImpl, token: " " }).catch((e) => e);
    expect(err).toBeInstanceOf(ApifyError);
    expect(err.kind).toBe("not-configured");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("never puts the token or the response in an error", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "SECRET-TOKEN ivan-test" }), { status: 403 }));
    const err = await fetchLinkedInProfile("ivan-test", { fetchImpl, token: "SECRET-TOKEN" }).catch((e) => e);
    expect(err.kind).toBe("http");
    expect(String(err.message)).not.toMatch(/SECRET-TOKEN|ivan-test/);
  });
});

describe("cooldownHoursLeft", () => {
  const now = new Date("2026-11-28T12:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  it("is one day", () => expect(IMPORT_COOLDOWN_MS).toBe(86_400_000));
  it("counts the hours left, rounded up, at least 1", () => {
    expect(cooldownHoursLeft(ago(0), now)).toBe(24);
    expect(cooldownHoursLeft(ago(2 * 3_600_000), now)).toBe(22);
    expect(cooldownHoursLeft(ago(23.5 * 3_600_000), now)).toBe(1);
    expect(cooldownHoursLeft(ago(IMPORT_COOLDOWN_MS - 1), now)).toBe(1);
  });
  it("allows the import from exactly 24 hours on", () => {
    expect(cooldownHoursLeft(ago(IMPORT_COOLDOWN_MS), now)).toBe(0);
    expect(cooldownHoursLeft(ago(IMPORT_COOLDOWN_MS * 30), now)).toBe(0);
  });
  it("allows it when there is no usable time: a bad row must not lock someone out", () => {
    for (const bad of [null, undefined, "", "yesterday", "not a date"]) expect(cooldownHoursLeft(bad, now)).toBe(0);
  });
  it("treats a few minutes in the future as clock skew (still cooling down) and a far future as a bad row", () => {
    expect(cooldownHoursLeft(new Date(now.getTime() + 60_000).toISOString(), now)).toBe(24);
    expect(cooldownHoursLeft(new Date(now.getTime() + 3_600_000).toISOString(), now)).toBe(0);
  });
});

describe("filling empty profile fields", () => {
  it("fills headline, city and skills when they are empty", () => {
    const fill = planProfileFill(empty, facts({ headline: "Junior web developer", location: "Sofia, Sofia City, Bulgaria", skills: [{ name: "React", endorsements: 5 }] }));
    expect(fill).toEqual({ headline: "Junior web developer", city: "Sofia", declared_skills: ["React"] });
    expect(filledFields(fill)).toEqual(["headline", "city", "skills"]);
  });

  it("leaves a field alone when the user already wrote something", () => {
    const f = facts({ headline: "From LinkedIn", location: "Plovdiv, Bulgaria", skills: [{ name: "React", endorsements: 0 }] });
    expect(planProfileFill({ headline: "Mine", city: "", declared_skills: [] }, f)).toEqual({ city: "Plovdiv", declared_skills: ["React"] });
    expect(planProfileFill({ headline: "", city: "Varna", declared_skills: [] }, f)).toEqual({ headline: "From LinkedIn", declared_skills: ["React"] });
    expect(planProfileFill({ headline: "", city: "", declared_skills: ["Cooking"] }, f)).toEqual({ headline: "From LinkedIn", city: "Plovdiv" });
    expect(planProfileFill({ headline: "a", city: "b", declared_skills: ["c"] }, f)).toEqual({});
  });

  it("does not fill from nothing", () => {
    expect(planProfileFill(empty, facts())).toEqual({});
    expect(fillTexts({})).toEqual([]);
    expect(filledFields({})).toEqual([]);
  });

  it("cuts the headline and city to the profile form's limits", () => {
    const fill = planProfileFill(empty, facts({ headline: "H".repeat(300), location: `${"C".repeat(150)}, Bulgaria` }));
    expect(fill.headline).toHaveLength(FILL_HEADLINE_MAX);
    expect(fill.city).toHaveLength(FILL_CITY_MAX);
  });

  it("takes the first part of the location as the city", () => {
    expect(cityFromLocation("Sofia, Sofia City, Bulgaria")).toBe("Sofia");
    expect(cityFromLocation("  Varna ,  Bulgaria ")).toBe("Varna");
    expect(cityFromLocation("София, България")).toBe("София");
    expect(cityFromLocation("")).toBe("");
  });

  it("does not put a country or a region into the PUBLIC city field", () => {
    // a lone part is a country or a region (LinkedIn writes "City, Region, Country")
    for (const location of ["Bulgaria", "  Varna  ", "Greater Sofia Metropolitan Area", "България", ",", " , ", "Sofia,"]) {
      expect(cityFromLocation(location), location).toBe("");
    }
    // a region or metro area in the first place is not a city either
    for (const location of ["Greater Sofia Metropolitan Area, Bulgaria", "Sofia Region, Bulgaria", "Софийска област, България", "Plovdiv Province, Bulgaria"]) {
      expect(cityFromLocation(location), location).toBe("");
    }
    expect(planProfileFill(empty, facts({ headline: "H", location: "Bulgaria" }))).toEqual({ headline: "H" });
  });

  it("picks the most endorsed skills, without commas, at most 12, each at most 40 characters", () => {
    const skills = [
      { name: "Teamwork", endorsements: 0 },
      { name: "React", endorsements: 9 },
      { name: "react", endorsements: 1 },
      { name: "Business Intelligence, BI", endorsements: 4 },
      { name: "x".repeat(41), endorsements: 100 },
      { name: "  ", endorsements: 50 },
      ...Array.from({ length: 30 }, (_, i) => ({ name: `Skill ${i}`, endorsements: 0 })),
    ];
    const picked = pickDeclaredSkills(skills);
    expect(picked.slice(0, 3)).toEqual(["React", "Business Intelligence BI", "Teamwork"]); // by endorsements, then profile order
    expect(picked).toHaveLength(FILL_SKILLS_COUNT);
    expect(picked.every((s) => !s.includes(",") && s.length <= FILL_SKILL_MAX)).toBe(true);
    expect(new Set(picked.map((s) => s.toLowerCase())).size).toBe(picked.length);
  });

  it("lists every text that would become public, for the moderation check", () => {
    expect(fillTexts({ headline: "A", city: "B", declared_skills: ["C", "D"] })).toEqual(["A", "B", "C, D"]);
  });
});

describe("the paid-attempt and re-import rules", () => {
  it("allows 3 paid attempts a day, counted in ai_usage under a route name of at most 20 characters", () => {
    expect(SCRAPE_ATTEMPTS_PER_DAY).toBe(3);
    expect(SCRAPE_ROUTE).toBe("linkedin_url");
    expect(SCRAPE_ROUTE.length).toBeLessThanOrEqual(20);
  });

  it("calls a re-import much thinner when it holds less than half of the stored one", () => {
    expect(THINNER_RATIO).toBe(0.5);
    expect(isMuchThinner(20, 9)).toBe(true);
    expect(isMuchThinner(20, 10)).toBe(false); // exactly half is still fine
    expect(isMuchThinner(20, 25)).toBe(false);
    expect(isMuchThinner(1, 0)).toBe(true);
    // nothing stored: nothing to protect
    expect(isMuchThinner(0, 0)).toBe(false);
    expect(isMuchThinner(0, 5)).toBe(false);
  });
});

describe("messages", () => {
  const common = { notReady: "NOT READY", errGeneric: "GENERIC" };
  const failures: ImportFailure[] = [
    { ok: false, reason: "bad-url" },
    { ok: false, reason: "busy" },
    { ok: false, reason: "not-ready" },
    { ok: false, reason: "check-failed" },
    { ok: false, reason: "not-configured" },
    { ok: false, reason: "fetch-failed" },
    { ok: false, reason: "empty" },
    { ok: false, reason: "save-failed" },
    { ok: false, reason: "pdf-unreadable" },
    { ok: false, reason: "cooldown", hoursLeft: 7 },
    { ok: false, reason: "quota", message: "QUOTA TEXT" },
    { ok: false, reason: "attempts" },
    { ok: false, reason: "thinner" },
    { ok: false, reason: "name-mismatch" },
    { ok: false, reason: "capped" },
  ];

  it("has a message for every failure, in both languages, with no unfilled placeholder", () => {
    for (const text of [linkedinEn, linkedinBg]) {
      for (const failure of failures) {
        const message = failureMessage(text, failure, common);
        expect(message.length).toBeGreaterThan(5);
        expect(message).not.toMatch(/\{\w+\}/);
      }
    }
    expect(failureMessage(linkedinEn, failures[9], common)).toContain("7");
    expect(failureMessage(linkedinBg, failures[9], common)).toContain("7");
    expect(failureMessage(linkedinEn, failures[2], common)).toBe("NOT READY");
    expect(failureMessage(linkedinEn, failures[10], common)).toBe("QUOTA TEXT");
    // the shared daily Apify limit has its own text, not "the profile may be private"
    expect(failureMessage(linkedinEn, failures[14], common)).toBe(linkedinEn.errCapped);
    expect(failureMessage(linkedinBg, failures[14], common)).toBe(linkedinBg.errCapped);
  });

  it("tells the person to try tomorrow or use the PDF after the daily attempts, without the false 'you imported recently'", () => {
    for (const text of [linkedinEn, linkedinBg]) {
      const message = failureMessage(text, { ok: false, reason: "attempts" }, common);
      expect(message).toBe(text.errAttempts);
      expect(message).toMatch(/PDF/);
      expect(message).not.toBe(failureMessage(text, { ok: false, reason: "cooldown", hoursLeft: 3 }, common));
    }
  });

  it("explains a name mismatch and a much thinner result, and points to the PDF where it helps", () => {
    expect(failureMessage(linkedinEn, { ok: false, reason: "name-mismatch" }, common)).toBe(linkedinEn.errNameMismatch);
    expect(failureMessage(linkedinBg, { ok: false, reason: "name-mismatch" }, common)).toBe(linkedinBg.errNameMismatch);
    expect(failureMessage(linkedinEn, { ok: false, reason: "thinner" }, common)).toMatch(/PDF/);
    expect(failureMessage(linkedinBg, { ok: false, reason: "thinner" }, common)).toMatch(/PDF/);
    // the message never carries the other person's name: it is generic
    expect(linkedinEn.errNameMismatch).not.toMatch(/\{/);
  });

  it("uses 'частен' (private) and not 'личен' (personal) for a hidden profile", () => {
    for (const bg of Object.values(linkedinBg)) expect(bg).not.toMatch(word("личен|лична|лично")); // "публичен" (public) is fine
    expect(linkedinBg.errFetch).toMatch(/частен/);
    expect(linkedinBg.errEmpty).toMatch(/частен/);
  });

  it("offers the PDF alternative when the link cannot be read", () => {
    for (const reason of ["not-configured", "fetch-failed", "empty"] as const) {
      expect(failureMessage(linkedinEn, { ok: false, reason }, common)).toMatch(/PDF/);
      expect(failureMessage(linkedinBg, { ok: false, reason }, common)).toMatch(/PDF/);
    }
  });

  it("summarises a success: what was read and what was filled in", () => {
    const ok = { ok: true as const, counts: { experience: 3, education: 2, skills: 12, languages: 0, certifications: 0, projects: 0 }, filled: ["headline", "skills"] as const, skippedPublic: false, evidenceCount: 12 };
    expect(successMessage(linkedinEn, { ...ok, filled: [...ok.filled] })).toBe("Your profile is imported. Experience: 3 · Education: 2 · Skills: 12. We filled in your headline, skills.");
    expect(successMessage(linkedinBg, { ...ok, filled: [...ok.filled] })).toBe("Профилът ти е импортиран. Опит: 3 · Образование: 2 · Умения: 12. Попълнихме: заглавие, умения.");
    expect(successMessage(linkedinEn, { ...ok, filled: [], skippedPublic: true })).toContain("did not copy");
    expect(successMessage(linkedinEn, { ...ok, filled: [] })).not.toMatch(/filled/);
  });

  it("fills templates and formats counts without plurals", () => {
    expect(fillTemplate("in {hours} h, {unknown}", { hours: 3 })).toBe("in 3 h, {unknown}");
    expect(formatCounts({ experience: 0, education: 0, skills: 0, languages: 0, certifications: 0, projects: 0 }, { experience: "E", education: "D", skills: "S", languages: "L", certifications: "C", projects: "P" })).toBe("");
  });
});

describe("the texts", () => {
  const flat = (o: Record<string, unknown>) => Object.entries(o);
  const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  const EMOJI = /\p{Extended_Pictographic}/u;

  it("has the same keys in Bulgarian and English, and every string is filled in", () => {
    expect(Object.keys(linkedinBg).sort()).toEqual(Object.keys(linkedinEn).sort());
    for (const [key, en] of flat(linkedinEn)) {
      const bg = (linkedinBg as Record<string, unknown>)[key];
      expect(typeof en, key).toBe("string");
      expect(typeof bg, key).toBe("string");
      expect((en as string).trim().length, key).toBeGreaterThan(1);
      expect((bg as string).trim().length, key).toBeGreaterThan(1);
      expect(placeholders(bg as string), key).toEqual(placeholders(en as string));
    }
  });

  it("is plain strings only, so the whole object can go to a client component", () => {
    for (const value of [...Object.values(linkedinEn), ...Object.values(linkedinBg)]) expect(typeof value).toBe("string");
    expect(careerEn.linkedin).toBe(linkedinEn);
    expect(careerBg.linkedin).toBe(linkedinBg);
  });

  it("has no emoji", () => {
    for (const value of [...Object.values(linkedinEn), ...Object.values(linkedinBg)]) expect(value).not.toMatch(EMOJI);
  });

  it("is Bulgarian where it should be, with the informal 'ти' and not the formal 'Вие'", () => {
    for (const [key, bg] of flat(linkedinBg) as [string, string][]) {
      if (key === "urlPlaceholder") continue; // an example address
      expect(bg, key).toMatch(/[а-яА-Я]/);
      expect(bg, key).not.toMatch(FORMAL_YOU);
    }
    expect(linkedinBg.reading).toBe("Чета профила ти…");
    expect(linkedinEn.reading).toBe("Reading your profile…");
    expect(linkedinEn.consentLine).toBe("We read your public profile once to suggest careers and build your path.");
  });

  it("uses no masculine or feminine forms for the reader", () => {
    for (const [key, bg] of Object.entries(linkedinBg)) expect(bg, key).not.toMatch(GENDERED_FOR_READER);
  });

  it("the checks above really do see whole Cyrillic words (they would catch a slip)", () => {
    expect("Можеш да го добавиш сам по-долу.").toMatch(GENDERED_FOR_READER);
    expect("Ти си готова да започнеш").toMatch(GENDERED_FOR_READER);
    expect("Вие можете да продължите").toMatch(FORMAL_YOU);
    expect("Вашият профил").toMatch(FORMAL_YOU);
    expect("Можеш да го добавиш по-долу. Самостоятелно. Ново.").not.toMatch(GENDERED_FOR_READER);
    expect("Преглед на видео и вашите").toMatch(FORMAL_YOU);
    expect("Видео и визия").not.toMatch(FORMAL_YOU);
  });

  it("types the Bulgarian texts from the English ones", () => {
    const text: LinkedInText = linkedinBg;
    expect(text.title).toBe("Добави LinkedIn профила си");
  });
});

describe("the page that hosts the import card", () => {
  const source = readFileSync(new URL("../src/app/onboarding/page.tsx", import.meta.url), "utf8");

  it("sets maxDuration at the PAGE level, long enough for the 120 s actor plus the request margin and the saving", () => {
    // Next.js: a Server Action takes the maxDuration of the page that uses it
    // (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/maxDuration.md)
    const match = /export const maxDuration = (\d+);/.exec(source);
    expect(match, "export const maxDuration").not.toBeNull();
    expect(Number(match?.[1])).toBeGreaterThanOrEqual(LINKEDIN_TIMEOUT_MS / 1000 + 10 + 10); // 120 s run, +10 s request margin in runSync, +10 s to save
  });

  it("shows the card above the existing form and leaves the existing form as it was", () => {
    expect(source.indexOf("<LinkedInImportCard />")).toBeGreaterThan(-1);
    expect(source.indexOf("<LinkedInImportCard />")).toBeLessThan(source.indexOf("<ActionForm"));
    expect(source).toContain("action={completeOnboarding}");
    expect(source).toContain("<ProfileFields profile={profile} t={t} onboarding />");
  });
});

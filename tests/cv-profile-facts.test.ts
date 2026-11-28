import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/linkedin/facts", () => ({ getProfileFacts: vi.fn() }));

import { emptyProfileFacts } from "@/lib/linkedin/facts-types";
import { toCvFacts } from "@/lib/linkedin/profile-facts";

describe("toCvFacts (LinkedIn import -> CV export)", () => {
  it("turns empty imported text into null and keeps real values", () => {
    const cv = toCvFacts({
      ...emptyProfileFacts(),
      headline: " ",
      location: "Plovdiv",
      experience: [{ title: "Intern", company: "Fictional Studio", from: "2025-06", to: null, description: "" }],
      education: [{ school: "Example School", degree: "", field: "Computing", from: "2023", to: null }],
      languages: [{ name: "English", level: "" }],
      certifications: [{ name: "Example Cert", issuer: "", issuedAt: "2025-01", url: null }],
      projects: [{ name: "Portfolio", description: "", url: "https://example.com" }],
    });
    expect(cv.headline).toBeNull();
    expect(cv.location).toBe("Plovdiv");
    expect(cv.experience[0]).toMatchObject({ title: "Intern", description: null });
    expect(cv.education[0]).toMatchObject({ degree: null, field: "Computing" });
    expect(cv.languages).toEqual([{ name: "English", proficiency: null }]);
    expect(cv.certifications).toEqual([{ name: "Example Cert", issuer: null, issuedOn: "2025-01", credentialUrl: null }]);
    expect(cv.projects[0]).toMatchObject({ description: null, url: "https://example.com" });
  });

  it("uses the shared skill keys, so imported skills match lesson and interview evidence", () => {
    const cv = toCvFacts({
      ...emptyProfileFacts(),
      skills: [{ name: "Node.js", endorsements: 0 }, { name: "  ", endorsements: 3 }, { name: "UI Design", endorsements: 4 }],
    });
    expect(cv.skills).toEqual([
      { skill: "node-js", label: "Node.js", endorsementCount: null },
      { skill: "ui-design", label: "UI Design", endorsementCount: 4 },
    ]);
  });
});

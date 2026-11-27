import { describe, expect, it } from "vitest";
import { sanitizeCv } from "@/lib/ai/cv";
import { sanitizeRanking, keywordScore, normalizeScore, type Candidate } from "@/lib/ai/match";

const achievements = [
  { id: "a1", skills: ["Figma", "Logo design"] },
  { id: "a2", skills: ["Photoshop"] },
];

describe("sanitizeCv", () => {
  it("drops bullets that cite an unknown achievement id", () => {
    const cv = sanitizeCv(
      {
        summary: "A motivated young designer.",
        bullets: [
          { achievementId: "a1", text: "Designed a logo for the school club" },
          { achievementId: "made-up", text: "Led a team of 40 people at a big company" },
        ],
        skills: ["Figma"],
      },
      achievements,
      [],
    );
    expect(cv.bullets).toHaveLength(1);
    expect(cv.bullets[0].achievement_id).toBe("a1");
  });

  it("drops duplicate bullets for the same achievement", () => {
    const cv = sanitizeCv(
      {
        summary: "A motivated young designer.",
        bullets: [
          { achievementId: "a1", text: "First version" },
          { achievementId: "a1", text: "Second version" },
        ],
        skills: [],
      },
      achievements,
      [],
    );
    expect(cv.bullets).toHaveLength(1);
  });

  it("keeps only skills that exist in the user's data, ignoring case", () => {
    const cv = sanitizeCv(
      { summary: "A motivated young designer.", bullets: [], skills: ["figma", "Kubernetes", "PHOTOSHOP"] },
      achievements,
      [],
    );
    expect(cv.skills.sort()).toEqual(["Figma", "Photoshop"]);
  });
});

const candidates: Candidate[] = [
  {
    id: "c1",
    role: "youth",
    headline: "Aspiring graphic designer",
    city: "Sofia",
    skills: ["Figma", "Illustration"],
    open_to: [],
    dream: "Graphic designer",
    achievements: [{ id: "x1", title: "Logo for school club", skills: ["Figma"] }],
    endorsement_count: 1,
  },
  {
    id: "c2",
    role: "experienced",
    headline: "Senior DevOps engineer",
    city: "Plovdiv",
    skills: ["Kubernetes"],
    open_to: ["advisory"],
    dream: null,
    achievements: [],
    endorsement_count: 0,
  },
];

describe("sanitizeRanking", () => {
  it("drops unknown candidates and reasons with no valid evidence", () => {
    const ranked = sanitizeRanking(
      [
        { candidateId: "ghost", score: 99, reason: "Does not exist", evidence: ["skills"] },
        { candidateId: "c1", score: 80, reason: "Made a logo", evidence: ["not-a-real-id"] },
        { candidateId: "c2", score: 60, reason: "Senior and open to advisory", evidence: ["open_to"] },
      ],
      candidates,
    );
    expect(ranked.map((r) => r.candidateId)).toEqual(["c2"]);
  });

  it("accepts achievement ids as evidence and sorts by score", () => {
    const ranked = sanitizeRanking(
      [
        { candidateId: "c2", score: 40, reason: "Experienced engineer", evidence: ["skills"] },
        { candidateId: "c1", score: 90, reason: "Logged a logo project", evidence: ["x1"] },
      ],
      candidates,
    );
    expect(ranked.map((r) => r.candidateId)).toEqual(["c1", "c2"]);
  });
});

describe("keywordScore", () => {
  it("scores candidates by how many query words appear in their data", () => {
    expect(keywordScore("junior designer in Sofia", candidates[0])).toBeGreaterThan(
      keywordScore("junior designer in Sofia", candidates[1]),
    );
  });
});

describe("normalizeScore", () => {
  it("turns a 0-1 score into a percentage and clamps to 0-100", () => {
    expect(normalizeScore(0.87)).toBe(87);
    expect(normalizeScore(72.4)).toBe(72);
    expect(normalizeScore(250)).toBe(100);
    expect(normalizeScore(-5)).toBe(0);
  });
});

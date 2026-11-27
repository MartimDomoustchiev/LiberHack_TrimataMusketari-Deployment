import { describe, expect, it } from "vitest";
import { formatDay, pastOrToday, todayInSofia } from "@/lib/dates";
import { canNetwork, connectionState, isPremium, type Connection } from "@/lib/types";
import { keywordEvidence, keywordRanking, type Candidate } from "@/lib/ai/match";
import { cooldownMs } from "@/lib/ai/model";

describe("dates in Sofia time", () => {
  it("today rolls over at Sofia midnight, not UTC midnight", () => {
    // 23:30 UTC on 25 Nov is already 26 Nov in Sofia (UTC+2)
    expect(todayInSofia(new Date("2026-11-25T23:30:00Z"))).toBe("2026-11-26");
  });
  it("a plain date is never shifted to another day", () => {
    expect(formatDay("en-GB", "2026-03-01")).toContain("1");
    expect(formatDay("en-GB", "2026-03-01")).toContain("Mar");
  });
  it("future dates become today, bad dates are rejected", () => {
    const now = new Date("2026-11-25T10:00:00Z");
    expect(pastOrToday("2030-01-01", now)).toBe("2026-11-25");
    expect(pastOrToday("2026-11-01", now)).toBe("2026-11-01");
    expect(pastOrToday("2026-13-45", now)).toBeNull();
    expect(pastOrToday("yesterday", now)).toBeNull();
  });
});

describe("premium", () => {
  const now = Date.parse("2026-11-25T12:00:00Z");
  it("is active until 3 days after the paid period", () => {
    expect(isPremium({ plan: "premium", plan_renews_at: "2026-11-24T00:00:00Z" }, now)).toBe(true);
    expect(isPremium({ plan: "premium", plan_renews_at: "2026-11-20T00:00:00Z" }, now)).toBe(false);
    expect(isPremium({ plan: "free", plan_renews_at: "2026-12-24T00:00:00Z" }, now)).toBe(false);
  });
});

describe("network", () => {
  const row = (over: Partial<Connection>): Connection => ({
    id: "c1", requester_id: "me", addressee_id: "them", status: "pending", note: "", created_at: "", ...over,
  });
  it("only a pending request can be withdrawn; a decline is not announced", () => {
    expect(connectionState("me", "them", [row({})])).toEqual({ kind: "sent", id: "c1", cancellable: true });
    expect(connectionState("me", "them", [row({ status: "declined" })])).toEqual({ kind: "sent", id: "c1", cancellable: false });
  });
  it("the receiver can still accept a request they declined", () => {
    const s = connectionState("them", "me", [row({ status: "declined" })]);
    expect(s).toMatchObject({ kind: "incoming", declinedBefore: true });
  });
  it("mentors join the network only once verified", () => {
    expect(canNetwork({ role: "youth" })).toBe(true);
    expect(canNetwork({ role: "experienced", is_verified: false })).toBe(false);
    expect(canNetwork({ role: "experienced", is_verified: true })).toBe(true);
    expect(canNetwork({ role: "employer", is_verified: true })).toBe(false);
  });
});

describe("keyword matches explain what matched", () => {
  const c: Candidate = {
    id: "u1", role: "youth", headline: "Junior designer", city: "Varna", skills: ["Figma"], open_to: [], dream: null,
    achievements: [{ id: "a1", title: "Logo for a bakery", skills: ["Illustrator"] }], endorsement_count: 0,
  };
  it("lists the fields and achievements that contain the words", () => {
    expect(keywordEvidence("figma logo", c)).toEqual(["skills", "a1"]);
    expect(keywordRanking("varna", [c])[0].evidence).toEqual(["city"]);
  });
});

describe("AI cooldown", () => {
  it("waits long only when the daily quota or credits are used up", () => {
    expect(cooldownMs(new Error("Quota exceeded for metric GenerateRequestsPerDayPerProjectPerModel"))).toBe(600_000);
    expect(cooldownMs(new Error("Your prepayment credits are depleted"))).toBe(600_000);
    expect(cooldownMs(new Error("429 Too Many Requests"))).toBe(60_000);
    expect(cooldownMs(new Error("503 overloaded"))).toBe(0);
  });
});

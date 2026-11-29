import { describe, expect, it } from "vitest";
import { NEW_HOURS, applyBoardFilters, formatPay, isFresh, parseFilters, searchWords } from "@/lib/listings";

/** Records every filter call, like the Supabase query builder would receive it. */
function recorder() {
  const calls: string[] = [];
  const q: Record<string, (...args: unknown[]) => unknown> = {};
  for (const name of ["eq", "ilike", "or"]) {
    q[name] = (...args) => {
      calls.push(`${name}(${args.join(", ")})`);
      return q;
    };
  }
  return { q, calls };
}

describe("searchWords", () => {
  it("is case-insensitive and finds the category a single word names", () => {
    expect(searchWords("DESIGN")).toEqual({ words: ["design"], category: "design" });
    expect(searchWords("дизайн")).toEqual({ words: ["дизайн"], category: "design" });
  });
  it("keeps several words, without a category, and drops short words and wildcards", () => {
    expect(searchWords("web  design % a")).toEqual({ words: ["web", "design"], category: null });
    expect(searchWords("web it")).toEqual({ words: ["web"], category: null });
  });
  it("lets a two-letter word search only the category it names, and ignores other short words", () => {
    expect(searchWords("it")).toEqual({ words: [], category: "engineering" });
    expect(searchWords("ит")).toEqual({ words: [], category: "engineering" });
    expect(searchWords("xx")).toEqual({ words: [], category: null });
  });
  it("is empty for an empty search", () => {
    expect(searchWords("   ")).toEqual({ words: [], category: null });
  });
});

describe("applyBoardFilters", () => {
  const base = parseFilters({});
  it("always limits to open listings of the chosen kind that are not closed", () => {
    const { q, calls } = recorder();
    applyBoardFilters(q, base, "2026-11-27");
    expect(calls).toContain("eq(status, open)");
    expect(calls).toContain("eq(kind, internship)");
    expect(calls).toContain("or(closes_at.is.null,closes_at.gte.2026-11-27)");
  });
  it("includes jobs and internships together when no kind is selected", () => {
    const { q, calls } = recorder();
    applyBoardFilters(q, { ...base, kind: undefined }, "2026-11-27");
    expect(calls).toEqual(["eq(status, open)", "or(closes_at.is.null,closes_at.gte.2026-11-27)"]);
  });
  it("searches skills and descriptions through search_text, and the category for one word", () => {
    const { q, calls } = recorder();
    applyBoardFilters(q, { ...base, q: "Figma" }, "2026-11-27");
    expect(calls).toContain("or(search_text.ilike.*figma*)");
    const second = recorder();
    applyBoardFilters(second.q, { ...base, q: "DESIGN" }, "2026-11-27");
    expect(second.calls).toContain("or(search_text.ilike.*design*,category.eq.design)");
  });
  it("searches a category only for a two-letter category word", () => {
    const { q, calls } = recorder();
    applyBoardFilters(q, { ...base, q: "ux" }, "2026-11-27");
    expect(calls).toContain("eq(category, design)");
    expect(calls.some((c) => c.includes("search_text"))).toBe(false);
  });
  it("requires every word when there are several", () => {
    const { q, calls } = recorder();
    applyBoardFilters(q, { ...base, q: "web design" }, "2026-11-27");
    expect(calls).toContain("ilike(search_text, %web%)");
    expect(calls).toContain("ilike(search_text, %design%)");
  });
});

describe("isFresh", () => {
  it("uses one window for the badge and the count", () => {
    const now = Date.parse("2026-11-27T12:00:00Z");
    expect(isFresh(new Date(now - (NEW_HOURS - 1) * 3_600_000).toISOString(), now)).toBe(true);
    expect(isFresh(new Date(now - (NEW_HOURS + 1) * 3_600_000).toISOString(), now)).toBe(false);
  });
});

describe("formatPay", () => {
  const en = { locale: "en-GB", jobs: { unpaid: "Unpaid" } };
  const bg = { locale: "bg-BG", jobs: { unpaid: "Неплатен" } };
  it("translates common Bulgarian pay words in English mode only", () => {
    expect(formatPay({ paid: true, pay_text: "€5 на час" }, en, "Paid")).toBe("€5 per hour");
    expect(formatPay({ paid: true, pay_text: "€900 на месец + квартира" }, en, "Paid")).toBe("€900 per month + accommodation");
    expect(formatPay({ paid: true, pay_text: "€5 на час" }, bg, "Платен")).toBe("€5 на час");
  });
  it("leaves unknown text alone and handles unpaid or empty pay", () => {
    expect(formatPay({ paid: true, pay_text: "Stipend of 300" }, en, "Paid")).toBe("Stipend of 300");
    expect(formatPay({ paid: false, pay_text: "€5" }, en, "Paid")).toBe("Unpaid");
    expect(formatPay({ paid: true, pay_text: "  " }, en, "Paid")).toBe("Paid");
  });
  it("does not change words that only contain a Bulgarian pay word", () => {
    expect(formatPay({ paid: true, pay_text: "нетология" }, en, "Paid")).toBe("нетология");
  });
});

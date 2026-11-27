import { describe, expect, it } from "vitest";
import { boardHref, companyInitials, daysAgo, isLive, isMissingTable, parseFilters, safeSearchTerm, skillMatch } from "@/lib/listings";
import { cleanLetter } from "@/lib/ai/cover";

describe("board filters", () => {
  it("reads only known values from the address", () => {
    const f = parseFilters({ category: "data", kind: "job", remote: "1", paid: "0", page: "3", q: "  дизайн  " });
    expect(f).toMatchObject({ category: "data", kind: "job", remote: true, paid: false, page: 3, q: "дизайн" });
    expect(parseFilters({ category: "hacking", kind: "x", page: "-5" })).toMatchObject({ category: "", kind: "internship", page: 1 });
    expect(parseFilters({ page: "999999" }).page).toBe(500);
  });

  it("builds links that keep the other filters and go back to page 1", () => {
    const f = parseFilters({ category: "design", city: "София", page: "4" });
    expect(boardHref(f, { paid: true })).toBe("/internships?category=design&city=%D0%A1%D0%BE%D1%84%D0%B8%D1%8F&paid=1");
    expect(boardHref(f, { page: 2 })).toContain("page=2");
    expect(boardHref(parseFilters({}))).toBe("/internships");
  });

  it("removes characters that would break the database filter", () => {
    expect(safeSearchTerm("a,b)(c*d%e_f\\g:h.i")).toBe("a b c d e f g h i");
    expect(safeSearchTerm("  ,,  ")).toBe("");
  });
});

describe("skills match", () => {
  it("counts the role's skills the person has, ignoring case and duplicates", () => {
    const m = skillMatch(["Figma", "photoshop", "Figma", "Лого дизайн", " "], ["figma", "Photoshop", "Excel"]);
    expect(m.have).toEqual(["Figma", "photoshop"]);
    expect(m.missing).toEqual(["Лого дизайн"]);
    expect(m.pct).toBe(67);
  });
  it("is 0% (not NaN) when the role lists no skills", () => {
    expect(skillMatch([], ["Figma"])).toEqual({ pct: 0, have: [], missing: [] });
  });
});

describe("listing helpers", () => {
  const now = new Date("2026-11-26T10:00:00Z");
  it("hides closed listings and ones past their closing day (Sofia time)", () => {
    expect(isLive({ status: "open", closes_at: null }, now)).toBe(true);
    expect(isLive({ status: "open", closes_at: "2026-11-26" }, now)).toBe(true);
    expect(isLive({ status: "open", closes_at: "2026-11-25" }, now)).toBe(false);
    expect(isLive({ status: "closed", closes_at: null }, now)).toBe(false);
    // 23:30 UTC on the 25th is already the 26th in Sofia
    expect(isLive({ status: "open", closes_at: "2026-11-25" }, new Date("2026-11-25T23:30:00Z"))).toBe(false);
  });
  it("counts days in Sofia", () => {
    expect(daysAgo("2026-11-26T08:00:00Z", now)).toBe(0);
    expect(daysAgo("2026-11-24T08:00:00Z", now)).toBe(2);
    expect(daysAgo("2030-01-01T00:00:00Z", now)).toBe(0);
  });
  it("makes logo initials", () => {
    expect(companyInitials("Pixel Studio")).toBe("PS");
    expect(companyInitials("„Морски бриз“ Хотели")).toBe("МБ");
    expect(companyInitials("DataLab")).toBe("DA");
    expect(companyInitials("")).toBe("?");
  });
  it("recognises a missing table (migration not run yet)", () => {
    expect(isMissingTable({ code: "PGRST205", message: "Could not find the table" })).toBe(true);
    expect(isMissingTable({ code: "42P01" })).toBe(true);
    expect(isMissingTable({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isMissingTable(null)).toBe(false);
  });
});

describe("AI cover letter cleanup", () => {
  it("strips markdown and placeholders and caps the length", () => {
    const out = cleanLetter("# Мотивационно писмо\n\n**Здравейте!** Аз съм [Вашето име].\n\n\n\nПоздрави");
    expect(out).toBe("Мотивационно писмо\n\nЗдравейте! Аз съм .\n\nПоздрави");
    expect(cleanLetter("x".repeat(5000))).toHaveLength(3000);
  });
});

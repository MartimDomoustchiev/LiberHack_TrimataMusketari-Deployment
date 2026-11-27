import { describe, expect, it } from "vitest";
import { checkFullName, checkNameParts, cleanName, joinName, isValidNamePart } from "@/lib/names";

describe("checkFullName", () => {
  it("accepts a first and a last name, in any alphabet", () => {
    for (const ok of ["Мария Петрова", "Ян Ли", "Анна-Мария Георгиева", "O'Brien Smith", "José Núñez", "Ivan Ivanov Petrov", "  Мария   Петрова  "]) {
      expect(checkFullName(ok), ok).toBe("ok");
    }
  });
  it("asks for both names", () => {
    for (const bad of ["", "Мария", "Мария ", "   "]) expect(checkFullName(bad), bad).toBe("words");
  });
  it("refuses one-letter names, digits and symbols", () => {
    for (const bad of ["A B", "Мария П", "М Петрова", "Мария П.", "Ivan 3rd", "Мария Петрова1", "Мария -Петрова", "Мария Петрова-", "@@ ##"]) {
      expect(checkFullName(bad), bad).toBe("letters");
    }
  });
});

describe("cleanName", () => {
  it("trims and collapses spaces", () => {
    expect(cleanName("  Мария   Петрова ")).toBe("Мария Петрова");
  });
});

describe("checkNameParts", () => {
  const ok = (first: string, middle: string, last: string) => checkNameParts({ first, middle, last });
  it("needs a first and a last name, and the middle name is optional", () => {
    expect(ok("Мария", "Иванова", "Петрова")).toEqual({ ok: true, parts: { first: "Мария", middle: "Иванова", last: "Петрова" } });
    expect(ok("Мария", "", "Петрова").ok).toBe(true);
    expect(ok("", "Иванова", "Петрова")).toEqual({ ok: false, part: "first" });
    expect(ok("Мария", "Иванова", "")).toEqual({ ok: false, part: "last" });
  });
  it("points at the part that is wrong", () => {
    expect(ok("М", "Иванова", "Петрова")).toEqual({ ok: false, part: "first" });
    expect(ok("Мария", "И1", "Петрова")).toEqual({ ok: false, part: "middle" });
    expect(ok("Мария", "Иванова", "П.")).toEqual({ ok: false, part: "last" });
  });
  it("accepts hyphenated names and trims spaces", () => {
    expect(ok("  Анна-Мария ", "", " Георгиева ")).toEqual({ ok: true, parts: { first: "Анна-Мария", middle: "", last: "Георгиева" } });
  });
  it("refuses a part that is too long", () => {
    expect(isValidNamePart("А".repeat(41))).toBe(false);
    expect(isValidNamePart("А".repeat(40))).toBe(true);
  });
});

describe("joinName", () => {
  it("joins the parts, skipping an empty middle name", () => {
    expect(joinName({ first: "Мария", middle: "Иванова", last: "Петрова" })).toBe("Мария Иванова Петрова");
    expect(joinName({ first: "Мария", middle: "", last: "Петрова" })).toBe("Мария Петрова");
  });
});

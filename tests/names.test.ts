import { describe, expect, it } from "vitest";
import { checkFullName, cleanName } from "@/lib/names";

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

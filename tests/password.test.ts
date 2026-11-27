import { describe, expect, it } from "vitest";
import { passwordProblem, passwordStrength } from "@/lib/password";

describe("passwordStrength", () => {
  it("refuses short passwords", () => {
    expect(passwordStrength("Ab1!").ok).toBe(false);
    expect(passwordStrength("").score).toBe(0);
  });
  it("refuses well-known passwords and their obvious variants", () => {
    for (const bad of ["password", "Password1!", "qwerty123", "12345678", "aaaaaaaa", "abcdefgh", "Парола2026!", "iloveyou", "Admin12345"]) {
      expect(passwordProblem(bad), bad).toBe("common");
    }
  });
  it("needs three kinds of characters", () => {
    expect(passwordProblem("alllowercaseletters")).toBe("weak");
    expect(passwordProblem("onlylower1234")).toBe("weak"); // lowercase + digits = 2 kinds
    expect(passwordProblem("Abcdefg1")).toBeNull(); // lower, upper, digit = 3 kinds, 8 characters
  });
  it("grades by kinds and length", () => {
    expect(passwordStrength("Abcdefg1").level).toBe("fair");
    expect(passwordStrength("Abcdefg1xyz9").level).toBe("good");
    expect(passwordStrength("Zebra-Lantern-42").level).toBe("strong");
    expect(passwordStrength("Пролет-в-Пловдив7").level).toBe("strong");
  });
  it("counts Cyrillic letters like any other letters", () => {
    expect(passwordProblem("Кафе-Лъвов-9")).toBeNull();
  });
});

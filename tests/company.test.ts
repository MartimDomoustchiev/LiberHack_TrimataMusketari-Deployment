import { describe, expect, it } from "vitest";
import { hasCompany, needsVerification, type Profile } from "@/lib/types";

describe("hasCompany", () => {
  it("is true only when the company name is not empty", () => {
    expect(hasCompany({ company_name: "Acme Studio" })).toBe(true);
    expect(hasCompany({ company_name: "  A  " })).toBe(true);
    expect(hasCompany({ company_name: "" })).toBe(false);
    expect(hasCompany({ company_name: "   " })).toBe(false);
  });

  it("copes with a missing value (an older row or a partial select)", () => {
    expect(hasCompany({ company_name: undefined as unknown as string })).toBe(false);
    expect(hasCompany({ company_name: null as unknown as string })).toBe(false);
  });
});

describe("needsVerification", () => {
  it("is gone: nobody waits for approval, whatever the role", () => {
    for (const role of ["youth", "experienced", "employer"] as const) {
      expect(needsVerification({ role, is_verified: false } as Profile)).toBe(false);
    }
  });
});

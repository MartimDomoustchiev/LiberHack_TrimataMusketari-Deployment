import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/safe-next";

describe("safeNext", () => {
  it("allows paths on this site", () => {
    expect(safeNext("/reset-password")).toBe("/reset-password");
  });
  it("blocks other sites and odd values", () => {
    expect(safeNext("https://evil.com")).toBe("/dashboard");
    expect(safeNext("//evil.com")).toBe("/dashboard");
    expect(safeNext("/\\evil.com")).toBe("/dashboard");
    expect(safeNext(null)).toBe("/dashboard");
  });
  it("blocks tricks the URL parser would turn into another site", () => {
    expect(safeNext("/\t/evil.com")).toBe("/dashboard");
    expect(safeNext("/\n/evil.com")).toBe("/dashboard");
    expect(safeNext("/\r/evil.com")).toBe("/dashboard");
    expect(safeNext("/\t\\evil.com")).toBe("/dashboard");
    expect(safeNext("/a\\b")).toBe("/dashboard");
  });
  it("keeps normal paths with a query or hash", () => {
    expect(safeNext("/internships?q=design&page=2")).toBe("/internships?q=design&page=2");
    expect(safeNext("/path#step-3")).toBe("/path#step-3");
  });
});

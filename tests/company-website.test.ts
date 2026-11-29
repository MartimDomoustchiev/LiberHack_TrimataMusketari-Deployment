import { describe, expect, it } from "vitest";
import { COMPANY_WEBSITE_MAX, isMissingColumn, normalizeWebsite, websiteLabel } from "@/lib/company";

describe("normalizeWebsite", () => {
  it("leaves empty alone", () => {
    expect(normalizeWebsite("")).toBe("");
    expect(normalizeWebsite("   ")).toBe("");
  });

  it("turns what people type into an https link", () => {
    expect(normalizeWebsite("acme.example")).toBe("https://acme.example");
    expect(normalizeWebsite("  www.acme.example/team ")).toBe("https://www.acme.example/team");
    expect(normalizeWebsite("https://acme.example/")).toBe("https://acme.example");
    expect(normalizeWebsite("http://acme.example/a?b=1")).toBe("http://acme.example/a?b=1");
    expect(normalizeWebsite("acme.example:8080/x")).toBe("https://acme.example:8080/x");
  });

  it("accepts Cyrillic domains", () => {
    expect(normalizeWebsite("пример.бг")).toBe("https://xn--e1afmkfd.xn--90ae");
  });

  it.each([
    "javascript:alert(1)", "data:text/html,hi", "ftp://acme.example", "file:///etc/passwd", "mailto:a@b.co",
    "https://user:pass@acme.example", "localhost", "http://localhost:3000", "acme", "https://", "not a link", "acme .example",
    "https://acme..example", "https://-acme.example", "//acme.example",
  ])("refuses %s", (text) => {
    expect(normalizeWebsite(text)).toBeNull();
  });

  it("refuses a link longer than the limit", () => {
    expect(normalizeWebsite(`https://${"a".repeat(COMPANY_WEBSITE_MAX)}.example`)).toBeNull();
  });
});

describe("websiteLabel", () => {
  it("shows the host without www", () => {
    expect(websiteLabel("https://www.acme.example/team")).toBe("acme.example");
    expect(websiteLabel("not a link")).toBe("not a link");
  });
});

describe("isMissingColumn", () => {
  it("knows the codes for a column or table that does not exist yet", () => {
    expect(isMissingColumn({ code: "42703" })).toBe(true);
    expect(isMissingColumn({ code: "PGRST204" })).toBe(true);
    expect(isMissingColumn({ code: "23505" })).toBe(false);
    expect(isMissingColumn(null)).toBe(false);
  });
});

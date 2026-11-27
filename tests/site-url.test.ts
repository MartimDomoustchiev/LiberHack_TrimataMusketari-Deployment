import { describe, expect, it } from "vitest";
import { siteUrl } from "@/lib/site-url";

describe("siteUrl", () => {
  it("uses the configured address", () => {
    expect(siteUrl({ SITE_URL: "https://oneforall.bg/" })).toBe("https://oneforall.bg");
  });
  it("on Vercel uses the production domain, never a deployment URL", () => {
    expect(siteUrl({ VERCEL: "1", VERCEL_PROJECT_PRODUCTION_URL: "liber-hack-trimata-musketari.vercel.app" })).toBe(
      "https://liber-hack-trimata-musketari.vercel.app",
    );
  });
  it("on Vercel ignores a localhost address copied from a local env file", () => {
    expect(
      siteUrl({ VERCEL: "1", NEXT_PUBLIC_SITE_URL: "http://localhost:3000", VERCEL_PROJECT_PRODUCTION_URL: "liber-hack-trimata-musketari.vercel.app" }),
    ).toBe("https://liber-hack-trimata-musketari.vercel.app");
  });
  it("falls back to localhost for local development", () => {
    expect(siteUrl({})).toBe("http://localhost:3000");
  });
});

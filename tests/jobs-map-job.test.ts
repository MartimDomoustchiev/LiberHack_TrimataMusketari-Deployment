import { describe, expect, it } from "vitest";
import { buildExternalJob, fieldSpec } from "@/lib/jobs/map-job";
import { hostMatches } from "@/lib/jobs/map-helpers";

// The shared mapper's own rules, with a made-up site so no real source can hide a gap in it.

const matches = (url: URL): boolean => hostMatches(url.hostname, "example.test");
const site = { id: "dev.bg" as const, matches };

describe("fieldSpec", () => {
  it("tries a site's own names first and then the common ones, without repeats", () => {
    const spec = fieldSpec({ city: ["location"] });
    expect(spec.city[0]).toBe("location");
    expect(spec.city).toEqual(["location", "city", "locations"]);
    expect(new Set(spec.title).size).toBe(spec.title.length);
  });

  it("`exact` keeps only the site's own names for that key and leaves the other keys merged", () => {
    const spec = fieldSpec({ city: ["city"], exact: ["city"] });
    expect(spec.city).toEqual(["city"]);
    expect(spec.company).toContain("companyName"); // not listed under exact: still merged
  });

  it("an exact key with no names of its own reads nothing", () => {
    expect(fieldSpec({ exact: ["city"] }).city).toEqual([]);
  });
});

describe("buildExternalJob", () => {
  const ad = "https://www.example.test/ad/1";

  it("reads only the exact names for an exact key: a common name never fills it", () => {
    const spec = fieldSpec({ city: ["city"], exact: ["city"] });
    expect(buildExternalJob(site, { title: "T", url: ad, city: null, location: "Other Region" }, spec)?.city).toBeNull();
    expect(buildExternalJob(site, { title: "T", url: ad, city: "Sofia", location: "Other Region" }, spec)?.city).toBe("Sofia");
    // without `exact` the common name is the fallback
    expect(buildExternalJob(site, { title: "T", url: ad, location: "Other Region" }, fieldSpec({ city: ["city"] }))?.city).toBe("Other Region");
  });

  it("drops the item when a site-specific canonical form says the link is not one ad (no generic fallback)", () => {
    const onlyAds = fieldSpec({ canonicalUrl: (u) => (/^\/ad\/\d+$/.test(u.pathname) ? u.href : null) });
    expect(buildExternalJob(site, { title: "T", url: "https://www.example.test/ad/12" }, onlyAds)?.url).toBe("https://www.example.test/ad/12");
    for (const notAnAd of ["https://www.example.test/profile/x", "https://www.example.test/", "https://www.example.test/ad/12/apply"]) {
      expect(buildExternalJob(site, { title: "T", url: notAnAd }, onlyAds), notAnAd).toBeNull();
    }
    // the same links are kept as ads by a site with no canonical form of its own
    expect(buildExternalJob(site, { title: "T", url: "https://www.example.test/profile/x" }, fieldSpec({}))?.url).toBe("https://www.example.test/profile/x");
  });

  it("drops the item when a canonical form moves the link off the site", () => {
    const evil = fieldSpec({ canonicalUrl: () => "https://evil.example/ad/1" });
    expect(buildExternalJob(site, { title: "T", url: ad }, evil)).toBeNull();
  });

  it("never throws when the canonical form throws", () => {
    const boom = fieldSpec({
      canonicalUrl: () => {
        throw new Error("boom");
      },
    });
    expect(buildExternalJob(site, { title: "T", url: ad }, boom)).toBeNull();
  });
});

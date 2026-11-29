import { describe, expect, it } from "vitest";
import type { ExternalJob } from "@/lib/contracts";
import { isJobtigerAdPath, jobtigerBg } from "@/lib/jobs/sources/jobtiger-bg";
import fixture from "./fixtures/v3/jobs-jobtiger_bg.json";

const job = (o: Partial<ExternalJob> & Pick<ExternalJob, "sourceJobId" | "url" | "title">): ExternalJob => ({
  source: "jobtiger.bg",
  company: null,
  city: null,
  salaryText: null,
  postedAt: null,
  description: null,
  techStack: [],
  ...o,
});

describe("jobtiger.bg source", () => {
  it("maps the fixture to ExternalJob and drops the two bad items (DEN-6 done-when)", () => {
    const mapped = fixture.items.map((item) => jobtigerBg.toExternalJob(item));
    expect(mapped).toEqual([
      job({
        sourceJobId: "9000011",
        url: "https://www.jobtiger.bg/obiavi-za-rabota/junior-ofis-asistent-9000011-1",
        title: "Junior офис асистент (м/ж)",
        company: "Example Ltd",
        city: "София", // `city`, not the region-like `location`
        salaryText: "1000 - 1500 BGN", // monthly is the usual pay: no period symbol
        postedAt: "2026-11-04T00:00:00.000Z",
        validThrough: "2026-12-04",
        description: "Подпомагаш екипа с документи.\n\nИзисквания: Word, Excel.",
      }),
      job({
        sourceJobId: "9000012", // a number in the item
        url: "https://www.jobtiger.bg/obiavi-za-rabota/stajant-marketing-9000012-1",
        title: "Стажант маркетинг",
        company: "Test Studio Ltd",
        city: "Пловдив",
        salaryText: "1200+ BGN", // "1 200", "bgn", "MONTH"
        postedAt: "2026-11-05T00:00:00.000Z", // only the day-first "05.11.2026" is there
        description: "Социални мрежи и съдържание.", // HTML description, no markdown
      }),
      job({
        sourceJobId: "obiavi-za-rabota/prodavach-konsultant-9000013-1",
        url: "https://www.jobtiger.bg/obiavi-za-rabota/prodavach-konsultant-9000013-1",
        title: "Продавач-консултант",
      }),
      null, // plain http
      null, // link on example.com
    ]);
  });

  it("prefers datePosted over postedAt", () => {
    const out = jobtigerBg.toExternalJob({
      title: "A",
      url: "https://www.jobtiger.bg/obiavi-za-rabota/a-1",
      datePosted: "2026-11-04",
      postedAt: "09.11.2026",
    });
    expect(out?.postedAt).toBe("2026-11-04T00:00:00.000Z");
  });

  it("uses the documented search input", () => {
    expect(jobtigerBg.searchInput("junior developer", 20)).toEqual({
      searchQuery: "junior developer",
      maxResults: 20,
      fetchDetails: true,
    });
  });

  it("clamps the keyword and the result count", () => {
    expect(jobtigerBg.searchInput(`${"й".repeat(120)}`, 70)).toEqual({
      searchQuery: "й".repeat(80),
      maxResults: 50,
      fetchDetails: true,
    });
  });

  it("opens a single ad link through startUrls with details, capped to one result", () => {
    expect(jobtigerBg.urlInput("https://www.jobtiger.bg/obiavi-za-rabota/a-9000100-1?utm_medium=x#y")).toEqual({
      startUrls: [{ url: "https://www.jobtiger.bg/obiavi-za-rabota/a-9000100-1" }],
      maxResults: 1,
      fetchDetails: true,
    });
  });

  it("opens an ad link with or without a trailing slash and with only an id after the slug", () => {
    for (const ad of [
      "https://www.jobtiger.bg/obiavi-za-rabota/junior-ofis-asistent-9000011-1",
      "https://www.jobtiger.bg/obiavi-za-rabota/junior-ofis-asistent-9000011-1/",
      "https://jobtiger.bg/obiavi-za-rabota/stajant-marketing-9000012",
    ]) {
      expect(jobtigerBg.urlInput(ad), ad).not.toBeNull();
    }
    expect(isJobtigerAdPath(new URL("https://www.jobtiger.bg/obiavi-za-rabota/a-9000100-1"))).toBe(true);
  });

  it("refuses every jobtiger.bg page that is not ONE ad: home, listings, company pages, searches (paste the text instead)", () => {
    for (const notAnAd of [
      "https://www.jobtiger.bg/",
      "https://www.jobtiger.bg",
      "https://www.jobtiger.bg/obiavi-za-rabota",
      "https://www.jobtiger.bg/obiavi-za-rabota/",
      "https://www.jobtiger.bg/obiavi-za-rabota/it",
      "https://www.jobtiger.bg/obiavi-za-rabota/it?page=2",
      "https://www.jobtiger.bg/obiavi-za-rabota/sofia-2026",
      "https://www.jobtiger.bg/FeaturedEmpl.php?infid=123456",
      "https://www.jobtiger.bg/?search=developer",
      "https://www.jobtiger.bg/obiavi-za-rabota/9000011-1/more",
      // a trailing number alone is not enough: the path must be under /obiavi-za-rabota/ with ONE slug
      "https://www.jobtiger.bg/company/example-ltd-123456",
      "https://www.jobtiger.bg/some-page-9000100-1",
      "https://www.jobtiger.bg/obiavi-za-rabota/it/a-9000100-1",
      "https://www.jobtiger.bg/obiavi-za-rabota/-9000100-1/",
    ]) {
      expect(jobtigerBg.urlInput(notAnAd), notAnAd).toBeNull();
    }
    expect(isJobtigerAdPath(new URL("https://www.jobtiger.bg/"))).toBe(false);
  });

  it("never shows the region as the city: `city` is read alone, `location` and `region` are ignored", () => {
    const ad = "https://www.jobtiger.bg/obiavi-za-rabota/x-9000100-1";
    expect(jobtigerBg.toExternalJob({ title: "T", url: ad, city: null, location: "Other Bulgarian" })?.city).toBeNull();
    expect(jobtigerBg.toExternalJob({ title: "T", url: ad, location: "Other Bulgarian", region: "Other Bulgarian" })?.city).toBeNull();
    expect(jobtigerBg.toExternalJob({ title: "T", url: ad, city: "София", location: "Other Bulgarian" })?.city).toBe("София");
  });

  it("refuses links that are not https on jobtiger.bg", () => {
    for (const bad of [
      "http://www.jobtiger.bg/obiavi-za-rabota/a-9000100-1",
      "https://jobtiger.bg.evil.com/x",
      "https://evil-jobtiger.bg/x",
      "https://www.jobs.bg/job/1",
      "https://jobtiger.bg@evil.com/x",
      "ftp://jobtiger.bg/x",
      "",
    ]) {
      expect(jobtigerBg.urlInput(bad), bad).toBeNull();
    }
  });

  it("matches jobtiger.bg and its subdomains, never a look-alike", () => {
    const m = (host: string) => jobtigerBg.matches(new URL(`https://${host}/x`));
    expect(m("jobtiger.bg")).toBe(true);
    expect(m("www.jobtiger.bg")).toBe(true);
    for (const host of ["evil-jobtiger.bg", "jobtiger.bg.evil.com", "myjobtiger.bg", "jobtiger.com", "dev.bg"]) {
      expect(m(host), host).toBe(false);
    }
  });
});

import { describe, expect, it } from "vitest";
import type { ExternalJob } from "@/lib/compat/contracts-shim";
import { zaplataBg } from "@/lib/jobs/sources/zaplata-bg";
import fixture from "./fixtures/v3/jobs-zaplata_bg.json";

const job = (o: Partial<ExternalJob> & Pick<ExternalJob, "sourceJobId" | "url" | "title">): ExternalJob => ({
  source: "zaplata_bg",
  company: null,
  city: null,
  salaryText: null,
  postedAt: null,
  description: null,
  techStack: [],
  ...o,
});

describe("zaplata.bg source", () => {
  it("maps the fixture to ExternalJob and drops the two bad items (DEN-6 done-when)", () => {
    const mapped = fixture.items.map((item) => zaplataBg.toExternalJob(item));
    expect(mapped).toEqual([
      job({
        sourceJobId: "job/9000021", // the actor gives no id: it comes from the link
        url: "https://www.zaplata.bg/job/9000021",
        title: "Оператор склад",
        company: "Example Ltd",
        city: "София",
        postedAt: "2026-11-01T00:00:00.000Z",
      }),
      job({
        sourceJobId: "job/9000022",
        url: "https://www.zaplata.bg/job/9000022/", // utm_campaign and the fragment are gone
        title: "Junior счетоводител",
        company: "Пример ЕООД",
        city: "Бургас",
        postedAt: "2026-11-01T00:00:00.000Z", // "01.11.2026", day first
        description: "Водене на първични документи.\nРабота с Excel.",
      }),
      job({ sourceJobId: "job/9000023", url: "https://zaplata.bg/job/9000023", title: "Шофьор" }),
      null, // link on example.com
      null, // no title
    ]);
  });

  it("never takes `scrapedAt` or the echoed `postedAfter` for the posting date", () => {
    const out = zaplataBg.toExternalJob({
      title: "A",
      url: "https://www.zaplata.bg/job/1",
      scrapedAt: "2026-11-27",
      postedAfter: "2026-11-01",
    });
    expect(out?.postedAt).toBeNull();
  });

  it("uses the documented search input", () => {
    expect(zaplataBg.searchInput("junior developer", 20)).toEqual({
      searchQuery: "junior developer",
      maxDaysOld: 30,
      maxResults: 20,
      skipReposts: true,
    });
  });

  it("does not ask for ad details: the page documents nothing that fetchDetails adds (one extra request per ad)", () => {
    expect(zaplataBg.searchInput("junior developer", 20)).not.toHaveProperty("fetchDetails");
  });

  it("clamps the keyword and the result count", () => {
    expect(zaplataBg.searchInput("\u0000‮  счетоводител ", Number.NaN)).toMatchObject({ searchQuery: "счетоводител", maxResults: 20 });
    expect(zaplataBg.searchInput("x".repeat(300), 0).maxResults).toBe(1);
    expect((zaplataBg.searchInput("x".repeat(300), 0).searchQuery as string).length).toBe(80);
  });

  it("cannot open a single link yet: the user pastes the text instead", () => {
    expect(zaplataBg.urlInput("https://www.zaplata.bg/job/9000021")).toBeNull();
    expect(zaplataBg.urlInput("https://zaplata.bg/")).toBeNull();
    expect(zaplataBg.urlInput("")).toBeNull();
  });

  it("matches zaplata.bg and its subdomains, never a look-alike", () => {
    const m = (host: string) => zaplataBg.matches(new URL(`https://${host}/x`));
    expect(m("zaplata.bg")).toBe(true);
    expect(m("www.zaplata.bg")).toBe(true);
    for (const host of ["evil-zaplata.bg", "zaplata.bg.evil.com", "myzaplata.bg", "zaplata.bgx", "jobs.bg"]) {
      expect(m(host), host).toBe(false);
    }
  });
});

import { describe, expect, it } from "vitest";
import * as web from "@/lib/jobs/filters";
import * as mobile from "../mobile/src/features/internships/external-filters";

const now = Date.parse("2026-11-29T12:00:00Z");
const jobs = [
  { id: "older", source: "dev.bg", city: "Sofia", postedAt: "2026-11-05", percent: 97 },
  { id: "new", source: "linkedin.com", city: "София", postedAt: "2026-11-28", percent: 60, remote: true },
  { id: "undated", source: "jobtiger.bg", city: "Дистанционно", postedAt: null, percent: 55 },
  { id: "yesterday", source: "zaplata.bg", city: "Варна", postedAt: "2026-11-27", percent: null },
];

describe.each([["website", web], ["mobile", mobile]] as const)("%s external job filters", (_, m) => {
  const filter = (override: Partial<web.ExternalJobFilters> = {}) =>
    m.filterExternalJobs(jobs, { ...m.DEFAULT_EXTERNAL_FILTERS, ...override }, now).map(job => job.id);

  it("filters by site, city and explicit remote work", () => {
    expect(filter({ site: "dev.bg" })).toEqual(["older"]);
    expect(filter({ place: "sofia" })).toEqual(["older", "new"]);
    expect(filter({ place: m.REMOTE_PLACE })).toEqual(["new", "undated"]);
    expect(filter({ place: "varna", site: "dev.bg" })).toEqual([]);
    expect(m.externalJobCities(jobs, "bg-BG")).toEqual([
      { value: "varna", label: "Варна" }, { value: "sofia", label: "София" },
    ]);
  });

  it("filters by posting date and keeps unknown dates in the unfiltered set", () => {
    expect(filter({ days: "7" })).toEqual(["new", "yesterday"]);
    expect(filter({ days: "30" })).toEqual(["older", "new", "yesterday"]);
    expect(filter()).toContain("undated");
  });

  it("sorts by best match or newest without changing the loaded cards", () => {
    expect(filter()).toEqual(["older", "new", "undated", "yesterday"]);
    expect(filter({ sort: "newest" })).toEqual(["new", "yesterday", "older", "undated"]);
    expect(jobs[0].id).toBe("older");
  });
});

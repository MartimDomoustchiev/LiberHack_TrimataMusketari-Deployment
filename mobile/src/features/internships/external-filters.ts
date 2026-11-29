// Parity: keep this in sync with src/lib/jobs/filters.ts. The app cannot import website modules.
export const FILTER_SITES = [
  { value: "linkedin.com", label: "LinkedIn" },
  { value: "dev.bg", label: "dev.bg" },
  { value: "jobtiger.bg", label: "jobtiger.bg" },
  { value: "zaplata.bg", label: "zaplata.bg" },
] as const;

export type ExternalJobFilters = {
  site: string;
  place: string;
  days: "" | "7" | "30";
  sort: "match" | "newest";
};

export const DEFAULT_EXTERNAL_FILTERS: ExternalJobFilters = { site: "", place: "", days: "", sort: "match" };
export const REMOTE_PLACE = "remote";

type FilterableJob = {
  source: string;
  city: string | null;
  remote?: boolean;
  postedAt: string | null;
  percent: number | null;
};

const DAY_MS = 86_400_000;
const citiesInBothLanguages = [
  ["София", "Sofia"], ["Пловдив", "Plovdiv"], ["Варна", "Varna"], ["Бургас", "Burgas"], ["Русе", "Ruse"],
  ["Стара Загора", "Stara Zagora"], ["Велико Търново", "Veliko Tarnovo"], ["Благоевград", "Blagoevgrad"],
] as const;
const normalizePlace = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const cityNames = new Map(citiesInBothLanguages.flatMap(names => names.map(name => [normalizePlace(name), names] as const)));
const cityValue = (city: string) => normalizePlace(cityNames.get(normalizePlace(city))?.[1] ?? city);
const remoteOnly = /^(?:remote|fully remote|remote work|дистанционно|дистанционна работа|работа от вкъщи)$/iu;
const places = (job: FilterableJob) => (job.city ?? "").split(/[,/·;]/).map(part => part.trim()).filter(Boolean);
const cityParts = (job: FilterableJob) => places(job).filter(part => !remoteOnly.test(part));
function date(job: FilterableJob): number {
  const time = Date.parse(job.postedAt ?? "");
  return Number.isFinite(time) ? time : -Infinity;
}

export function hasExternalFilters(filters: ExternalJobFilters): boolean {
  return !!(filters.site || filters.place || filters.days || filters.sort !== "match");
}

export function externalJobCities(jobs: readonly FilterableJob[], locale: string) {
  const cities = new Map<string, string>();
  for (const job of jobs) {
    for (const city of cityParts(job)) {
      const value = cityValue(city);
      const names = cityNames.get(value);
      if (!cities.has(value)) cities.set(value, names?.[locale.startsWith("bg") ? 0 : 1] ?? city);
    }
  }
  return [...cities].map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
}

export function filterExternalJobs<T extends FilterableJob>(
  jobs: readonly T[], filters: ExternalJobFilters, now: number,
): T[] {
  const cutoff = filters.days ? now - Number(filters.days) * DAY_MS : -Infinity;
  return jobs.filter(job =>
    (!filters.site || job.source === filters.site)
    && (!filters.place || (filters.place === REMOTE_PLACE
      ? job.remote === true || places(job).some(part => remoteOnly.test(part))
      : cityParts(job).some(city => cityValue(city) === filters.place)))
    && (!filters.days || (date(job) >= cutoff && date(job) <= now + DAY_MS)),
  ).sort((a, b) => {
    const newestFirst = date(b) - date(a) || 0;
    const bestMatch = (b.percent ?? -1) - (a.percent ?? -1);
    return filters.sort === "newest" ? newestFirst || bestMatch : bestMatch || newestFirst;
  });
}

"use client";

import { input } from "@/components/ui";
import type { JobsLabels } from "@/lib/i18n/career/jobs";
import type { JobCardData } from "@/lib/jobs/cards";
import { externalJobCities, FILTER_SITES, REMOTE_PLACE, type ExternalJobFilters } from "@/lib/jobs/filters";

export function ExternalJobFilterControls({ cards, filters, change, labels, locale }: {
  cards: JobCardData[];
  filters: ExternalJobFilters;
  change: (filters: ExternalJobFilters) => void;
  labels: JobsLabels;
  locale: string;
}) {
  const cities = externalJobCities(cards, locale);
  const controls = [
    { key: "site", label: labels.filterSite, options: [{ value: "", label: labels.filterAllSites }, ...FILTER_SITES] },
    { key: "place", label: labels.filterPlace, options: [
      { value: "", label: labels.filterAnywhere },
      { value: REMOTE_PLACE, label: labels.filterRemote },
      ...cities,
    ] },
    { key: "days", label: labels.filterDays, options: [
      { value: "", label: labels.filterAnyDate },
      { value: "7", label: labels.filter7Days },
      { value: "30", label: labels.filter30Days },
    ] },
    { key: "sort", label: labels.filterSort, options: [
      { value: "match", label: labels.filterMatch },
      { value: "newest", label: labels.filterNewest },
    ] },
  ] as const;

  return <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
    {controls.map(({ key, label, options }) => (
      <label key={key} className="min-w-0 text-xs font-semibold text-muted">
        {label}
        <select className={`${input} mt-1 min-h-10 text-sm`} value={filters[key]}
          onChange={(event) => change({ ...filters, [key]: event.target.value })}>
          {options.map(({ value, label: name }) => <option key={value} value={value}>{name}</option>)}
        </select>
      </label>
    ))}
  </div>;
}

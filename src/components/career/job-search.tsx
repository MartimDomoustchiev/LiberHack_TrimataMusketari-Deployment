"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Globe, Search } from "lucide-react";
import { ExternalJobFilterControls } from "@/components/career/external-job-filters";
import { JobCard } from "@/components/career/job-card";
import { MorphButton } from "@/components/career/morph-button";
import { Reveal } from "@/components/reveal";
import { Card, input, label as labelClass } from "@/components/ui";
import "@/styles/career.css";
import type { JobsLabels } from "@/lib/i18n/career/jobs";
import type { JobCardData } from "@/lib/jobs/cards";
import { DEFAULT_EXTERNAL_FILTERS, filterExternalJobs, hasExternalFilters } from "@/lib/jobs/filters";
import { fill } from "@/lib/jobs/format";
import { mergeAndRank } from "@/lib/jobs/merge";
import { pollRun, type RunResponse } from "@/lib/jobs/poll";
import type { RunStatus } from "@/lib/jobs/types";

type Site = { id: string; source: string; name: string; status: RunStatus; count: number };
type StartResponse = { runs?: { id: string; source: string; name: string }[]; own?: JobCardData[]; error?: string };

/** What went wrong with the start request, as a sentence from the strings. */
function startError(status: number, code: string | undefined, labels: JobsLabels): string {
  if (status === 400) return labels.errInvalidKeyword;
  if (status === 429) return labels.errLimit;
  if (code === "not-configured") return labels.errNotConfigured;
  if (code === "busy") return labels.errBusy;
  if (code === "not-ready") return labels.errNotReady;
  return labels.errGeneric;
}

/**
 * The search box and the live results. One POST starts the runs; then every run is polled on its own (see `pollRun`),
 * and a site's ads appear the moment that site answers. All ads are merged, de-duplicated and ranked by compatibility
 * in the browser (`mergeAndRank`). A site that fails or is too slow shows "didn't answer" and hides nothing else.
 * Client component because of the polling; it gets plain-string labels as a prop (no functions cross the boundary).
 */
export function JobSearch({ labels, locale, dream = null, stored = [], board }: {
  labels: JobsLabels;
  locale: string;
  /** The learner's dream job: fills the box, and is searched automatically once a day when nothing is stored for it. */
  dream?: string | null;
  /** Initial ads from the board feed or the learner's dream search. */
  stored?: JobCardData[];
  board?: { content: ReactNode; hasDreamMatches: boolean };
}) {
  const [keyword, setKeyword] = useState(dream ?? "");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [own, setOwn] = useState<JobCardData[]>([]);
  const [byRun, setByRun] = useState<Record<string, JobCardData[]>>({});
  const [filters, setFilters] = useState(DEFAULT_EXTERNAL_FILTERS);
  const [filterTime, setFilterTime] = useState(0);
  /** The run ids of the current search (a new array for every search): the effect below polls them. */
  const [runIds, setRunIds] = useState<string[]>([]);

  // Polling: one loop per run, started when a search starts and stopped when the next one starts or the page closes.
  useEffect(() => {
    if (runIds.length === 0) return;
    const controller = new AbortController();
    for (const runId of runIds) {
      void pollRun(
        runId,
        controller.signal,
        (data: RunResponse) => {
          setSites((prev) => prev.map((s) => (s.id === data.run.id ? { ...s, status: data.run.status, count: data.jobs.length } : s)));
          if (data.run.status === "done") setByRun((prev) => ({ ...prev, [data.run.id]: data.jobs }));
        },
        (reason) => {
          if (reason === "not-ready") setError(labels.errNotReady);
          setSites((prev) => prev.map((site) =>
            site.id === runId && site.status === "running" ? { ...site, status: "failed" } : site,
          ));
        },
      );
    }
    return () => controller.abort();
  }, [runIds, labels.errNotReady]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await startSearch(keyword);
  }

  function changeFilters(next: typeof filters) {
    setFilters(next);
    setFilterTime(Date.now());
  }

  async function startSearch(word: string) {
    if (starting || sites.some((s) => s.status === "running")) return;
    changeFilters(DEFAULT_EXTERNAL_FILTERS);
    setStarting(true);
    setError(null);
    try {
      const res = await fetch("/api/jobs/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: word }),
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as StartResponse | null;
      if (!res.ok || !data || !Array.isArray(data.runs)) {
        // the other sites could not be searched, but our own listings still come back with the error
        setError(startError(res.status, data?.error, labels));
        setSites([]);
        setRunIds([]);
        setByRun({});
        setOwn(Array.isArray(data?.own) ? data.own : []);
        return;
      }
      setByRun({});
      setOwn(Array.isArray(data.own) ? data.own : []);
      setSites(data.runs.map((r) => ({ ...r, status: "running" as const, count: 0 })));
      setRunIds(data.runs.map((r) => r.id));
    } catch {
      setError(labels.errGeneric);
    } finally {
      setStarting(false);
    }
  }

  // Nothing stored for the dream job yet: search for it once a day on this device (the free Apify plan allows only a
  // few searches a day for everyone, and a search from the shared 6-hour cache costs nothing).
  const autoSearch = useRef(startSearch);
  useEffect(() => {
    autoSearch.current = startSearch;
  });
  useEffect(() => {
    if (!dream || stored.length > 0) return;
    const key = `jobs-auto:${dream.toLowerCase()}:${new Date().toISOString().slice(0, 10)}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      return; // no storage (private mode): don't search on every visit
    }
    const t = window.setTimeout(() => void autoSearch.current(dream), 0);
    return () => window.clearTimeout(t);
  }, [dream, stored.length]);

  const running = sites.some((s) => s.status === "running");
  const answered = sites.filter((s) => s.status !== "running").length;
  const searched = sites.length > 0 || own.length > 0;
  const external = useMemo(() => searched ? Object.values(byRun).flat() : stored, [byRun, searched, stored]);
  const filtered = hasExternalFilters(filters);
  const matching = !searched && board && !filtered ? external : filterExternalJobs(external, filters, filterTime);
  const order = ["listing", ...sites.map(site => site.source)];
  const cards = searched
    ? filtered
      ? [...filterExternalJobs(mergeAndRank(matching, order), filters, filterTime), ...mergeAndRank(own)]
      : mergeAndRank([...own, ...external], order)
    : matching;
  const filterControls = external.length > 0 && (
    <ExternalJobFilterControls cards={external} filters={filters} change={changeFilters} labels={labels} locale={locale} />
  );
  const filterEmpty = filtered && external.length > 0 && matching.length === 0 && (
    <div className="rise flex flex-wrap items-center gap-2 rounded-2xl bg-surface-2 px-4 py-2 text-sm text-heading">
      <p role="status">{labels.filterNone}</p>
      <button type="button" className="min-h-11 font-bold text-brand underline underline-offset-4"
        onClick={() => changeFilters(DEFAULT_EXTERNAL_FILTERS)}>{labels.filterClear}</button>
    </div>
  );
  const allFailed = sites.length > 0 && !running && sites.every((s) => s.status === "failed");

  function siteLine(site: Site): string {
    if (site.status === "running") return fill(labels.statusSearching, { site: site.name });
    if (site.status === "failed") return fill(labels.statusFailed, { site: site.name });
    return site.count > 0 ? fill(labels.statusDone, { site: site.name, n: site.count }) : fill(labels.statusNone, { site: site.name });
  }

  const searchCard = (
    <Card>
      <h2 className="font-heading text-lg font-bold text-heading">{labels.searchTitle}</h2>
      <form onSubmit={onSubmit} className="mt-3 space-y-3">
        <div>
          <label htmlFor="job-keyword" className={labelClass}>
            {labels.searchLabel}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="job-keyword"
              name="keyword"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              maxLength={80}
              required
              autoComplete="off"
              placeholder={labels.searchPlaceholder}
              className={board ? `${input} min-w-0` : input}
            />
            <MorphButton busy={starting || running} busyLabel={labels.searchBusy} className="shrink-0">
              <Search size={16} aria-hidden="true" />
              {labels.searchButton}
            </MorphButton>
          </div>
          <p className="mt-1.5 text-xs text-muted">{labels.searchHint}</p>
        </div>
        {error && (
          <p key={error} role="alert" className="shake rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
      </form>
    </Card>
  );

  return (
    <div className="space-y-5">
      {board ? <Reveal>{searchCard}</Reveal> : searchCard}

      {searched && (
        <section aria-labelledby="job-results-title" className="space-y-3">
          <h2 id="job-results-title" className="font-heading text-lg font-bold text-heading">
            {labels.resultsTitle}
          </h2>
          {sites.length > 0 && (
          <ul aria-label={labels.statusTitle} className="flex flex-wrap gap-2">
            {sites.map((site) => (
              <li
                key={site.id}
                // a site that has answered pops once, so the eye finds what just arrived
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${site.status === "running" ? "" : "tick-pop"} ${
                  site.status === "failed" ? "border-danger/40 bg-danger-soft text-danger" : "border-border bg-surface-2 text-heading"
                }`}
              >
                <span
                  aria-hidden="true"
                  data-live={site.status === "running"}
                  className={`cr-dot ${site.status === "running" ? "bg-brand" : site.status === "failed" ? "bg-danger" : "bg-success"}`}
                />
                {siteLine(site)}
              </li>
            ))}
          </ul>
          )}
          {sites.length > 0 && (
            <p role="status" className="text-sm text-muted">
              {fill(labels.summary, { n: cards.length, done: answered, total: sites.length })}
            </p>
          )}
          {sites.length > 0 && (
            // how many sites have answered, as a bar (the words above say the same)
            <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-sand-soft">
              <div
                className="h-full w-full origin-left rounded-full bg-brand transition-transform duration-500 ease-out"
                style={{ transform: `scaleX(${answered / sites.length})` }}
              />
            </div>
          )}
          {filterControls}
          {filterEmpty}
          {cards.length > 0 ? (
            <ul className="stagger space-y-3">
              {cards.map((card) => (
                <JobCard key={card.key} card={card} labels={labels} locale={locale} preferOriginal={Boolean(board)} />
              ))}
            </ul>
          ) : (
            !running && !filterEmpty && <p className="rise rounded-2xl bg-surface-2 px-4 py-3 text-sm text-heading">{allFailed ? labels.resultsAllFailed : labels.resultsNone}</p>
          )}
        </section>
      )}

      {board?.content}
      {!searched && stored.length > 0 && (board || dream) && (
        <section aria-labelledby="job-stored-title" className={board ? "mt-10 space-y-3" : "space-y-3"}>
          {board ? (
            <h2 id="job-stored-title" className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
              <Globe size={24} className="shrink-0 text-accent" aria-hidden="true" /> {labels.boardTitle}
            </h2>
          ) : (
            <h2 id="job-stored-title" className="font-heading text-lg font-bold text-heading">{labels.storedTitle}</h2>
          )}
          {dream && (!board || (board.hasDreamMatches && !filtered)) && (
            <p className="text-sm text-muted">{fill(board ? labels.boardPriorityNote : labels.storedNote, { dream })}</p>
          )}
          {filterControls}
          {filterEmpty}
          {cards.length > 0 && <ul className="stagger space-y-3">
            {cards.map((card) => <JobCard key={card.key} card={card} labels={labels} locale={locale} preferOriginal={Boolean(board)} />)}
          </ul>}
        </section>
      )}
    </div>
  );
}

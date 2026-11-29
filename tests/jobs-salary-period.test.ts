import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { JobCard } from "@/components/career/job-card";
import { ExternalJobDetail } from "@/components/career/job-detail";
import { careerBg, careerEn } from "@/lib/i18n/career";
import { toExternalCard } from "@/lib/jobs/cards";
import { formatSalaryText } from "@/lib/jobs/format";
import { salaryText } from "@/lib/jobs/map-helpers";
import type { ExternalJobRow } from "@/lib/jobs/types";

vi.mock("@/components/career/job-educate-button", () => ({ EducateButton: () => null }));
vi.mock("@/components/what-to-learn", () => ({ WhatToLearnPanel: () => null }));
vi.mock("@/components/job-view-tracker", () => ({ JobViewTracker: () => null }));
vi.mock("@/components/job-save", () => ({ JobSaveForm: () => null }));
vi.mock("@/lib/jobs/history", () => ({ jobFlags: async () => ({ starred: false, report: null }) }));
// The detail page imports the server action (and so `server-only` modules); a salary test needs neither.
vi.mock("@/app/actions/career-jobs", () => ({ educateForJob: vi.fn() }));

const AMOUNT = "1 234,50 - 2 500,25 EUR";
const bg = careerBg.cards.salaryPeriods;
const en = careerEn.cards.salaryPeriods;

describe("salary periods", () => {
  it.each([
    ["/h", "/час"],
    ["/d", "/ден"],
    ["/wk", "/седмица"],
    ["/yr", "/година"],
    ["/mo", "/месец"],
    ["/month", "/месец"],
    [" per month", "/месец"],
  ])("localizes %s without reformatting the amount or currency", (suffix, bulgarian) => {
    const text = AMOUNT + suffix;
    expect(formatSalaryText(text, bg)).toBe(AMOUNT + bulgarian);
    expect(formatSalaryText(text, en)).toBe(text);
    expect(formatSalaryText(text, bg, careerBg.cards.salaryWords)).toBe(AMOUNT + bulgarian);
    expect(formatSalaryText(text, en, careerEn.cards.salaryWords)).toBe(text);
  });

  it.each([null, "", AMOUNT, AMOUNT + "/fortnight", AMOUNT + "/wk + bonus", AMOUNT + "/час"])(
    "preserves salary text without a recognized suffix (%s)",
    (text) => {
      expect(formatSalaryText(text, bg)).toBe(text);
      expect(formatSalaryText(text, en)).toBe(text);
    },
  );

  it.each([
    {
      saved: salaryText({ min: 1000.5, max: 1200, currency: "EUR", period: "weekly" }),
      raw: "1000.5 - 1200 EUR/wk",
      bulgarian: "1000.5 - 1200 EUR/седмица",
      english: "1000.5 - 1200 EUR/wk",
    },
    {
      saved: "5лв/ЧАС",
      raw: "5лв/ЧАС",
      bulgarian: "5лв/ЧАС",
      english: "5BGN/HOUR",
    },
    {
      saved: AMOUNT + "/час",
      raw: AMOUNT + "/час",
      bulgarian: AMOUNT + "/час",
      english: AMOUNT + "/hour",
    },
  ])("keeps $raw serializable and localizes it on the card and detail page", ({ saved, raw, bulgarian, english }) => {
    const job: ExternalJobRow = {
      id: "00000000-0000-4000-8000-000000000001",
      source: "jobtiger.bg",
      sourceJobId: "1",
      title: "Junior Developer",
      company: null,
      city: null,
      salaryText: saved,
      postedAt: null,
      description: null,
      url: "https://www.jobtiger.bg/obiavi-za-rabota/1",
      techStack: [],
      fetchedAt: "2026-11-28T00:00:00.000Z",
      jobProfileId: null,
    };
    const card = toExternalCard(job, new Map(), "JobTiger");
    expect(card.salaryText).toBe(raw);
    expect(JSON.parse(JSON.stringify(card))).toEqual(card);

    const cases = [
      { c: careerBg, locale: "bg-BG", expected: bulgarian },
      { c: careerEn, locale: "en-GB", expected: english },
    ];
    for (const { c, locale, expected } of cases) {
      const cardMarkup = renderToStaticMarkup(createElement(JobCard, { card, locale, labels: c.jobs }));
      const detailMarkup = renderToStaticMarkup(createElement(ExternalJobDetail, {
        job: { ...job, siteName: card.siteName }, compat: null, profileId: null, c, locale,
      }));
      expect(cardMarkup).toContain(expected);
      expect(detailMarkup).toContain(expected);
    }
  });
});

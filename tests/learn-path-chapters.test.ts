import { createClient } from "@supabase/supabase-js";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PathChapters } from "@/components/learn/path/path-chapters";
import { PathChaptersWithInterviews } from "@/components/learn/path/path-chapters-with-interviews";
import { coachCopy } from "@/lib/i18n/coach";
import { learnPathBg, learnPathEn } from "@/lib/i18n/learn-path";
import {
  buildPathView, type AttemptRow, type ChapterRow, type LessonRow, type StepRow,
} from "@/lib/learn/path-view";

vi.mock("server-only", () => ({}));
vi.mock("next/link", () => ({
  default: ({ href, className, children }: { href: string; className?: string; children: ReactNode }) =>
    createElement("a", { href, className }, children),
}));

function makePath(chapterCount: number, stepCount: number, allDone = false) {
  const chapters: ChapterRow[] = [];
  const steps: StepRow[] = [];
  const lessons: LessonRow[] = [];
  const attempts: AttemptRow[] = [];
  for (let c = 1; c <= chapterCount; c++) {
    const chapterId = `c${c}`;
    chapters.push({
      id: chapterId, title: `Web skills ${c}`, goal: `Build project ${c}`, sort_order: c,
      job_level: c < 4 ? "junior" : "mid", test_out: c === 2 || c === 4 || c === 12,
    });
    for (let s = 1; s <= stepCount; s++) {
      const stepId = `${chapterId}-s${s}`;
      const done = allDone || (c === 1 && chapterCount > 1) || (c === 3 && s <= 2);
      steps.push({
        id: stepId, chapter_id: chapterId, position: steps.length + 1,
        title: `Step ${c}.${s}`, description: `Instructions for ${c}.${s}`,
        done: done && !(c === 3 && s === 2),
      });
      const lessonCount = s % 4 === 1 ? 2 : 1;
      for (let l = 1; l <= lessonCount; l++) {
        const id = `${stepId}-l${l}`;
        lessons.push({ id, step_id: stepId, sort_order: l, title: `Lesson ${c}.${s}.${l}` });
        if (done) attempts.push({ lesson_id: id, correct: 2, total: 2 });
      }
    }
  }
  return buildPathView({ chapters, steps, lessons, attempts, progress: [], passedChapterIds: new Set(["c2"]) })!;
}

function chapterMarkup(html: string) {
  return [...html.matchAll(/<details\b[^>]*\bid="chapter-([^"]+)"[^>]*>/g)].map(([tag, id], index, matches) => ({
    id,
    open: /\sopen(?:=|\s|>)/.test(tag),
    html: html.slice(matches[index].index, matches[index + 1]?.index),
  }));
}

const languages = [
  { lang: "en", copy: learnPathEn },
  { lang: "bg", copy: learnPathBg },
] as const;

describe("path chapters", () => {
  it.each(languages)("keeps a 300-lesson path navigable in $lang", async ({ lang, copy }) => {
    const view = makePath(12, 20);
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/rest/v1/path_chapters");
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        user_id: "eq.learner",
        path_id: "eq.path",
        "interview_sessions.user_id": "eq.learner",
        "interview_sessions.status": "eq.active",
        "interview_sessions.limit": "1",
        "chapter_interviews.user_id": "eq.learner",
        "chapter_interviews.order": "passed.desc,created_at.desc",
        "chapter_interviews.limit": "1",
      });
      return Response.json(view.chapters.map(({ id }) => ({
        id,
        interview_sessions: id === "c12" ? [{ id: "active-session" }] : [],
        chapter_interviews: id === "c2" || id === "c4"
          ? [{ passed: id === "c2", created_at: new Date().toISOString() }]
          : [],
      })));
    });
    const supabase = createClient("https://supabase.example.test", "test-key", { global: { fetch } });
    const html = renderToStaticMarkup(await PathChaptersWithInterviews({
      dream: "Web developer", view, compat: null, lang, copy, supabase, userId: "learner", pathId: "path",
    }));
    expect(fetch).toHaveBeenCalledTimes(1);

    const chapters = chapterMarkup(html);
    expect(chapters).toHaveLength(12);
    expect(chapters.filter(({ open }) => open).map(({ id }) => id)).toEqual(["c3"]);
    const summaries = chapters.map((chapter) => chapter.html.match(/<summary\b[^>]*>.*?<\/summary>/)?.[0]);
    expect(summaries[0]).toContain(`aria-label="${copy.chapterTitle(1, "Web skills 1")}. ${copy.levels.junior}. ${copy.chapterLessonCount(25, 25)}. ${copy.chapterStates.done}."`);
    expect(summaries[0]).toContain(`>${copy.chapterLessonCount(25, 25)}</span>`);
    expect(summaries[0]).toContain(`>${copy.chapterStates.done}</span>`);
    expect(summaries[1]).toContain(copy.chapterStates.skipped);
    expect(summaries[2]).toContain(copy.chapterStates.current);
    expect(summaries[3]).toContain(`${copy.levels.mid}. ${copy.lessonCount(25)}. ${copy.chapterStates.upcoming}.`);
    expect(summaries[3]).toContain(`>${copy.levels.mid}</span>`);
    expect(summaries[3]).toContain(`>${copy.lessonCount(25)}</span>`);

    const stepDetails = [...chapters[2].html.matchAll(/(<details\b[^>]*>)\s*<summary\b[^>]*aria-label="([^"]+)"[^>]*>(.*?)<\/summary>/g)].slice(1);
    expect(stepDetails.map(([, , label]) => label)).toEqual([
      `Step 3.1. ${copy.stepDone}. ${copy.stepProgress(2, 2)}.`,
      `Step 3.2. ${copy.stepDone}. ${copy.stepProgress(1, 1)}.`,
    ]);
    expect(stepDetails.some(([, tag]) => /\sopen(?:=|\s|>)/.test(tag))).toBe(false);
    expect(stepDetails[0][3]).toContain(`>${copy.stepProgress(2, 2)}</span>`);
    expect(stepDetails[1][3]).toContain(`>${copy.stepProgress(1, 1)}</span>`);
    expect(chapters[2].html).toContain("Instructions for 3.3");
    const header = html.slice(0, html.indexOf(chapters[0].html));
    expect(header).toContain("Lesson 3.3.1");
    expect(header).toMatch(new RegExp(`<a href="/learn/c3-s3-l1"[^>]*>${copy.continue}`));

    const expectedLessons = view.chapters.flatMap(({ steps }) => steps.flatMap(({ lessons }) => lessons));
    expect(expectedLessons).toHaveLength(300);
    const renderedLinks = [...html.matchAll(/href="\/learn\/([^"]+)"/g)].map(([, id]) => id);
    expect(renderedLinks).toEqual([
      "c3-s3-l1",
      ...expectedLessons.filter(({ status }) => status !== "locked").map(({ id }) => id),
    ]);
    const lockedRows = [...html.matchAll(/<div[^>]*aria-disabled="true"[^>]*>(.*?)<\/div>/g)].map(([, row]) => row);
    expect(lockedRows.map((row) => row.match(/<span[^>]*>([^<]+)<\/span>/)?.[1])).toEqual(
      expectedLessons.filter(({ status }) => status === "locked").map(({ title }) => title),
    );
    expect(lockedRows.every((row) => row.includes(copy.locked) && row.includes("lucide-lock"))).toBe(true);

    const gate = coachCopy[lang].interview;
    const messages = [gate.ready, gate.passed, gate.stepsLeft(19), gate.cooldown(12),
      ...Array<string>(7).fill(gate.stepsLeft(20)), gate.active];
    chapters.forEach((chapter, i) => {
      expect(chapter.html.split(messages[i])).toHaveLength(2);
      expect(chapter.html.indexOf(messages[i])).toBeGreaterThan(chapter.html.indexOf(`Lesson ${i + 1}.20.1`));
    });
    expect(html).toContain('href="/interview/c1"');
    expect(html).toContain('href="/interview/c2"');
    expect(html).toContain('href="/interview/c12"');
  });

  it("opens the last chapter when there is no lesson to continue", () => {
    const view = makePath(3, 2, true);
    const html = renderToStaticMarkup(createElement(PathChapters, {
      dream: "Web developer", view, compat: null, lang: "en", copy: learnPathEn, interviewStates: new Map(),
    }));
    expect(view.nextLesson).toBeNull();
    expect(chapterMarkup(html).filter(({ open }) => open).map(({ id }) => id)).toEqual(["c3"]);
    expect(html).not.toContain(">Continue");
  });

  it("keeps a single chapter open, including its unfinished steps, before interviews are deployed", async () => {
    const view = makePath(1, 20);
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(
      { code: "PGRST205", message: "Schema unavailable" }, { status: 404 },
    ));
    const supabase = createClient("https://supabase.example.test", "test-key", { global: { fetch } });
    const html = renderToStaticMarkup(await PathChaptersWithInterviews({
      dream: "Web developer", view, compat: null, lang: "bg", copy: learnPathBg, supabase, userId: "learner", pathId: "path",
    }));
    expect(chapterMarkup(html).map(({ id, open }) => [id, open])).toEqual([["c1", true]]);
    expect(html.match(/<details\b/g)).toHaveLength(1);
    expect(html).toContain("Build project 1");
    expect(html).toContain("Instructions for 1.20");
    expect(html).toContain('href="/learn/c1-s1-l1"');
    expect(html).toContain(learnPathBg.lessonProgress(0, 25));
    expect(html).toContain(coachCopy.bg.interview.soon);
  });
});

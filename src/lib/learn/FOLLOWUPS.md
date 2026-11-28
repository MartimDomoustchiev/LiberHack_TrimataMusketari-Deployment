# Learning lane: follow-ups (Aleksandar)

ALE-1 and the core of ALE-2 were started **before Martin's Day 0 contracts (MAR-0) existed**, against stand-in
types. MAR-0 (PR #6) was merged while ALE-2 was in progress, so the code now uses the real contracts. This file
records what was fixed, what is still open, and the live-run findings. Code that depends on an open item points
here with `FOLLOWUPS.md #<n>`.

Last updated 2026-11-28 (follow-ups pass after ALE-3 to ALE-6 were merged).

## Done

1. ~~**Stand-in types.**~~ **Done.** `src/lib/learn/types.ts` now imports `JobLevel`, `Requirement`, `JobProfile`, `Concept`
   and `SkillKey` from `@/lib/contracts`. `PathTarget` is `Pick<JobProfile, "title" | "level" | "requirements">`.
2. ~~**Normalize skills.**~~ **Done.** Lesson skills go through `normalizeSkill()`, and every concept carries its `skill`
   (the contract's `Concept` requires it). A concept takes its own skill if the lesson declares it, otherwise the lesson's
   first skill, otherwise a key made from its tag. `markTestOut()` matches on `SkillKey`s from `skillLevels()`.
3. **Test-out bar: decided.** The contracts have no level thresholds, only the interview pass rule (`passesInterview`),
   so `LEVEL_BAR` (intern 40, junior 55, mid 70, senior 85) stays in `types.ts`. If Martin later adds level thresholds,
   use those.
4. ~~**Strings.**~~ **Done.** The fallback path's BG/EN text moved into `src/lib/i18n/learn.ts` (created empty by MAR-0)
   and is read through `DICTS[lang].learn.fallback`. The temporary `src/lib/learn/fallback-text.ts` is deleted.
8. ~~**Merge conflicts.**~~ **Happened as predicted, resolved by Martin** in `c2810b2`: MAR-0 had added `@ai-sdk/anthropic`
   and a second env block; Martin dropped both and kept ALE-1's `@anthropic-ai/sdk` and env names. ALE-2 (PR #8)
   rebased onto main without conflicts.

5. ~~**Where lesson source ids are stored.**~~ **Done (ALE-2b).** Migration `20261129000050_v3_path_save.sql`
   (my range) adds `path_lessons.source_ids text[]`; `skeletonToRows()` writes it on each lesson row. A lesson's skills
   live in its `concepts`, so no `skills` column is needed.
6. ~~**Save the path and add the server action.**~~ **Done (ALE-2b)**, waiting for SQL. `save_v3_path()` (same migration)
   replaces the user's path, chapters, steps and lessons in one transaction, skips rows that point outside the new path,
   and can only be run by the service role. `createLearningPath` (`src/app/actions/learn.ts`) checks `isV3Enabled()`,
   the account type, the job id or dream (with moderation), takes the `path_v3` AI quota, reads `skill_evidence`, and
   keeps the current path when the AI is busy. Tested against every migration in PGlite (`tests/learn-save.test.ts`).
   **Martin still has to run `20261129000050_v3_path_save.sql` on the hosted DB**; until then the action answers
   "not ready yet". Optional: add the file to the list in `scripts/rls-test.mjs`.

13. ~~**Time limit for the page that runs `createLearningPath`.**~~ **Done (ALE-3).** `/path` sets `maxDuration = 180`,
    `/learn/[lessonId]` 120 (the first open writes the lesson), and `/api/learn/tutor` 60. Still check item 19.
10. ~~**OpenAlex search terms.**~~ **Done.** `searchTerms()` (`sources.ts`) searches with the English title and the
    heaviest requirements; ranking uses the same terms. Still re-check quality once real requirements exist (item 7).
11. ~~**Bulgarian titles find nothing in OpenAlex.**~~ **Done.** Cyrillic requirement labels are searched by their
    normalized `skill` key, and a Cyrillic job title gets one small Gemini call (`englishSearchTitle`, `english.ts`;
    Latin titles skip it). Live check: "Медицинска сестра" now finds *Nursing education and management* and
    *Nursing Roles and Practices*, where it found nothing before.
14. ~~**AI quota spent when only half the SQL is in.**~~ **Gone:** Martin ran migrations 050 and 051 (checked on the
    hosted DB on 2026-11-28: `save_v3_path`, `append_v3_chapter` and `path_lessons.source_ids` exist).
15. **The tutor's "checked" flag: closed, nothing new to fix alone.** The player already receives every question's
    correct answer (Check shows feedback instantly in the browser), exactly like Martin's quiz game, so the tutor flag
    reveals nothing the page doesn't. The real fix, checking answers on the server and sending them only after Check,
    would change both games; that's a team decision.
16. ~~**"Educate me" replaces an old v2 path.**~~ **Done.** With a v2 path that has steps, `educateMeForJob(id)` now
    answers `{ ok: false, error, confirmReplace: true }`; after the user confirms, Denislav's button calls
    `educateMeForJob(id, { replace: true })`. Tested in `tests/learn-educate.test.ts`.
17. ~~**Finishing an exercise is several writes.**~~ **Done, waiting for SQL.** Migration `20261129000052_v3_finish_exercise.sql`
    adds `finish_v3_exercise()`: attempt, progress, evidence and step `done` in one transaction, with a per-user lock so
    the replay check and the daily XP cap hold under parallel requests (the XP rule stays in `lessonXp`). Until Martin
    runs it, `finishExercise` uses the old step-by-step save. Tested in PGlite (`tests/learn-finish.test.ts`).
18. ~~**SQL for Martin (050, 051).**~~ **Done:** both are on the hosted DB. New: item 21.
19. ~~**Vercel time limits.**~~ **Fine:** the Hobby plan allows up to 300 s with Fluid compute (on by default), so
    180 s / 120 s / 60 s fit (Vercel docs, "Configuring maximum duration", checked 2026-11-28).
9. ~~**Claude live.**~~ **Done (2026-11-28).** Haiku 5.5 at high effort wrote the three test paths in 24-33 s each
   (frontend developer: 2 chapters, 9 steps, 34 lessons; graphic designer: 8 steps, 24 lessons; "Медицинска сестра":
   6 steps, 18 lessons, with nursing topics thanks to item 11) for about $0.003-0.004 per path. Sonnet 5.5 at medium
   effort wrote a lesson (4 sections, 6 mixed questions, good Bulgarian) in 18 s for about $0.02. Every answer ended
   normally (`end_turn`), well inside the 16,000-token cap. The frontend path is saved as
   `tests/fixtures/v3/path-skeleton.json` and tested. Rough cost per learner: one path plus 20 lessons ≈ $0.40.
12. ~~**Gemini fallback quality.**~~ **Answered:** Claude writes 3-3.8 lessons per step against Gemini's 1-2, so Claude
    stays the main writer and Gemini only steps in when Claude is unavailable. No change needed.
22. ~~**The lesson cleaner deleted what HTML/CSS lessons teach.**~~ **Fixed.** The live lesson "Семантични HTML елементи"
    came out as "Например е абзац, а е навигация" because every `<tag>` and all inline code were removed. Now tag pairs
    around text are unwrapped ("<b>Grid</b>" -> "Grid"), but a tag named on its own ("<nav>") and inline code stay.
    Regression test in `tests/learn-lesson-content.test.ts`.
21. ~~**SQL for Martin (052).**~~ **Done:** `finish_v3_exercise()` exists on the hosted DB (checked 2026-11-28), so finishing
    an exercise is atomic in production.

## Still open

7. **Real targets and levels (needs Denislav's DEN-3).** `generatePathSkeleton()` takes a `PathTarget` and a `SkillLevels`
   map. Today the only source is `targetFromDream()` (no requirements, so OpenAlex is searched by the job title only) and
   an empty map. Pass Denislav's `JobProfile` and `skillLevels()` of the user's `skill_evidence` instead.
20. **Not yet checked by hand:** signed-in browser QA at 390 px and 1280 px in BG and EN (path, player, tutor, voice in
    Chrome/Safari, no mic in Firefox), and a live run with Claude (item 9) against the hosted DB (its SQL is in).
23. **Get a free OpenAlex key.** In the live run OpenAlex answered 429 (too many requests) to four paper searches: without
    a key the limit is low. The client now waits and retries once (`retryDelayMs`), but a free key from openalex.org
    (register with a team address) raises the limits a lot. Put it in `.env` and on Vercel as `OPENALEX_API_KEY`.


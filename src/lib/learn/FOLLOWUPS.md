# Learning lane: follow-ups (Aleksandar)

ALE-1 and the core of ALE-2 were started **before Martin's Day 0 contracts (MAR-0) existed**, against stand-in
types. MAR-0 (PR #6) was merged while ALE-2 was in progress, so the code now uses the real contracts. This file
records what was fixed, what is still open, and the live-run findings. Code that depends on an open item points
here with `FOLLOWUPS.md #<n>`.

Last updated 2026-11-28 (second follow-ups pass: confirm-replace, pasted jobs, Apify caps).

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
7. ~~**Real targets and levels.**~~ **Done (checked 2026-11-28 after PR #17).** Denislav's picker passes a real `job_profiles`
   row with its requirements to `educateMeForJob` → `createPathForTarget`, which reads the user's real `skill_evidence`.
   Only a typed dream still uses `targetFromDream()` (no requirements).

## Still open

20. **Not yet checked by hand:** signed-in browser QA at 390 px and 1280 px in BG and EN (path, player, tutor, voice in
    Chrome/Safari, no mic in Firefox), and a live run with Claude (item 9) against the hosted DB (its SQL is in).
23. **Get a free OpenAlex key.** In the live run OpenAlex answered 429 (too many requests) to four paper searches: without
    a key the limit is low. The client now waits and retries once (`retryDelayMs`), but a free key from openalex.org
    (register with a team address) raises the limits a lot. Put it in `.env` and on Vercel as `OPENALEX_API_KEY`.

24. ~~**"Choose this career" and "Educate me" were a dead end for users with a v2 path.**~~ **Fixed.** Both turned every failure of
    `educateMeForJob` into "not ready", which hid its confirm-before-replacing answer (#16) and real messages such as "AI busy".
    They now ask "Replace my path?" and resubmit with `replace=1`, and show the learning action's own error. The career is
    marked chosen only after the path exists, and a failed marker write no longer turns a created path into an error.
25. ~~**Pasting the same job text twice spent AI twice.**~~ **Fixed.** The saved profile is looked up by `pastedJobKey` first;
    one with requirements is reused with no moderation, quota or AI call. (Two simultaneous first pastes can still both extract.)
26. ~~**Salary periods were English-only (`/wk`, `/yr`).**~~ **Fixed** for periods that appear in the saved salary text.
    Small open piece (Denislav): the mapper in `src/lib/jobs/map-helpers.ts` omits the period for structured monthly salaries,
    so those still show no "/месец".
27. ~~**Apify caps were best effort, and LinkedIn had no global cap.**~~ **Fixed, waiting for SQL.** Migration
    `20261129000070_v3_apify_caps.sql` adds `apify_run_log` and `take_apify_run()`: one transaction under an advisory lock checks
    the per-user and global rolling 24 h caps and reserves the runs. Job searches, link imports and the LinkedIn import use it
    and fall back to the old check while the SQL is missing; a failed or malformed reply never permits a paid run.
28. ~~**Scraped ads were only deleted during a search or link import.**~~ **Route built, waiting for Martin.** `GET /api/jobs/cleanup`
    deletes ads older than 30 days; it fails closed without `CRON_SECRET`.

### For Martin (from this pass)
- Run `supabase/migrations/20261129000070_v3_apify_caps.sql` (after 052 and 020) and add it, with its permission checks, to
  `scripts/rls-test.mjs`.
- Set `CRON_SECRET` on Vercel and add `{ "crons": [{ "path": "/api/jobs/cleanup", "schedule": "0 3 * * *" }] }` to `vercel.json`
  (Hobby allows one run per day).
- Optional: dedicated BG/EN text in `src/lib/i18n/career/linkedin.ts` for "the shared Apify capacity is used up" (today the
  LinkedIn import reuses its "temporarily unavailable" message).

## Left on purpose (2026-11-28, second follow-ups pass)
Looked at and not done, so nobody has to rediscover why:
- **League XP for v3 exercises.** Done (migration 053, merged). Decided 2026-11-28: experienced learners are in the league too
  (migration 054, `alex/league-learners`); employers never; who sees whom is unchanged (`can_view_user`). Both migrations
  must be applied by hand on the hosted database (see problems.md: the `db:push` ledger stops at migration 14). Open: separate
  quiz and v3 daily caps allow up to twice the old weekly maximum (no decision), and experienced learners are in the league
  but cannot see it (the phone app is youth-only, there is no web league page).
- **Phone app parity (Q5: yes).** The phone now has the path, lessons, exercise, mentor note, review test, chapter interview,
  the Ask-AI tutor (streamed through the tutor route, which now also accepts the phone's login), lessons read aloud with
  the position remembered, path creation and v3 points in the XP bar (PRs of 2026-11-28, in review). Still not on the
  phone: voice commands (speech recognition) and a section id for the tutor. None of it has been looked at on a device.
- **One shared background job search per chosen career (Denislav, DEN-4 phase 3).** The team capped Apify at
  `APIFY_MAX_RUNS_PER_DAY=8`; one career pick across the four enabled sources would use half of it. Build it only if it
  reuses runs that are already cached.
- **Certificate sign-off.** All 19 entries in `src/data/certificates.json` have `verifiedAt`/`verifiedBy` null. That is a
  person's check of each issuer's page; nobody (and no AI) should fill it in for them.
- **Actor mappers and the link check in `runs.ts`.** No `APIFY_TOKEN` on a developer laptop, so nothing can be checked
  against real actor output. One small real run per actor, with a consenting teammate's profile for LinkedIn, comes first.
- **New columns in `v3_core` tables** (certificate credential URL, a `job_interests` flag): schema decisions for Martin.
- **Percentages on cards from sites other than dev.bg.** By design: only dev.bg gives a tech stack, and there is no model
  call per ad. The job page still extracts requirements once per job.
- **Interviewer voice (website).** Done (PR `alex/web-interview-voice`): read the questions aloud and dictate answers, both off
  until turned on. Open: the interview session does not carry its stored `lang` to the browser, so a mid-interview language
  switch would use the wrong voice language (`interviewSessionView` in `src/lib/coach/interview-server.ts`, Martin's file).


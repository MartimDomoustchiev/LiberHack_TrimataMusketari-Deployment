# Learning lane: follow-ups (Aleksandar)

ALE-1 and the core of ALE-2 were started **before Martin's Day 0 contracts (MAR-0) existed**, against stand-in
types. MAR-0 (PR #6) was merged while ALE-2 was in progress, so the code now uses the real contracts. This file
records what was fixed, what is still open, and the live-run findings. Code that depends on an open item points
here with `FOLLOWUPS.md #<n>`.

Last updated 2026-11-28 (ALE-2b).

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

## Still open

7. **Real targets and levels (needs Denislav's DEN-3).** `generatePathSkeleton()` takes a `PathTarget` and a `SkillLevels`
   map. Today the only source is `targetFromDream()` (no requirements, so OpenAlex is searched by the job title only) and
   an empty map. Pass Denislav's `JobProfile` and `skillLevels()` of the user's `skill_evidence` instead.
9. **Claude live.** No `ANTHROPIC_API_KEY` on Aleksandar's laptop yet, so Claude has only been tested with a fake client.
   Once the key is in `.env`: run frontend developer, graphic designer and nurse through `generatePathSkeleton()`, save one
   result as `tests/fixtures/v3/path-skeleton.json`, and check quality, time and cost. Opus 5.5's thinking counts toward
   `max_tokens` (16,000 now); if answers get cut off (`max_tokens` stop reason, logged as a fallback), raise it and switch
   the path call to streaming.
10. **OpenAlex search terms.** Topic search by job title is weak ("graphic designer" finds 1 topic, "web development"
    ranks *Semantic Web* first). Re-check once real requirements exist (item 7): searching by skill names should be better.
11. **Bulgarian titles find nothing in OpenAlex** (it's English-only): "Медицинска сестра" gets no matching topics, so the
    path is written without sources. Fix: search with the requirements' `skill` keys (now normalized, mostly English)
    instead of their labels, and an English version of the job title (Denislav's `JobProfile` could carry one, or one
    cheap AI call translates it).
12. **Gemini fallback quality** (live run on 2026-11-28, `gemini-3.5-flash-lite`, "Frontend developer", 4.6 s): the
    structure was right, but it wrote 1–2 lessons per step instead of the 3–4 asked, cited a mobile-apps paper for a CSS
    lesson, and had one typo in Bulgarian. Compare with Claude (item 9); if Claude is much better, consider asking Gemini
    for fewer, better lessons, or top up thin steps from the fallback lessons.
13. **Time limit for the page that runs `createLearningPath`.** A Claude path call can take up to about 150 s (the
    budget in `src/lib/ai/claude.ts`). Server Actions use the time limit of the page that calls them, so the page that
    shows the form (ALE-3, `src/app/path/`) needs `export const maxDuration = …` above that. Check the Vercel plan's
    maximum first; if it is lower, lower the `path` budget in `claude.ts` to fit.
14. **AI quota spent when only half the SQL is in.** The action checks that the v3 tables exist before generating, so
    nothing is spent before `v3_core`. But if `v3_core` is applied and `20261129000050` is not, the path is generated
    (and the quota taken) and then the save answers "not ready yet". Goes away once Martin runs migration 050.

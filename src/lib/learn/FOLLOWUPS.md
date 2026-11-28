# Learning lane: follow-ups (Aleksandar)

ALE-1 and the core of ALE-2 were started **before Martin's Day 0 contracts (MAR-0) existed**, against stand-in
types. MAR-0 (PR #6) was merged while ALE-2 was in progress, so the code now uses the real contracts. This file
records what was fixed, what is still open, and the live-run findings. Code that depends on an open item points
here with `FOLLOWUPS.md #<n>`.

Last updated 2026-11-28 (ALE-2 core, PR #8).

## Fixed once the contracts landed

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

## Still open

5. **Where lesson source ids are stored.** `skeletonToRows()` now writes exactly the `v3_core` columns
   (`path_chapters.sort_order/job_level/user_id`, `path_steps.chapter_id`, `path_lessons.sort_order/user_id/lesson_content`),
   and a lesson's skills live in its `concepts`, so **no `skills` column is needed** (the request in the first version of
   PR #8 is withdrawn). But `path_lessons` has **no column for the OpenAlex ids** the AI picked per lesson, so
   `skeletonToRows()` returns them separately as `lessonSourceIds`. In ALE-2b, either add
   `path_lessons.source_ids text[] not null default '{}'` in my migration range (`…000050`–`…000059`, Martin runs it),
   or store the pack with the path and let lesson generation (ALE-3) pick sources again. Recommended: the column.
6. **Save the path and add the server action (ALE-2b).** Insert `paths` (with `target_job_id`), then the row sets from
   `skeletonToRows()` with the service role, in one transaction (a database function) so a half-saved path can't happen.
   Handle `PGRST205` / `42P01` as "not ready yet" so the code can deploy before the SQL runs, check `isV3Enabled()`,
   and use `takeAiQuota(…, "path_v3")`. `regeneratePath` and the v2 path keep working for old paths.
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

# Learning lane: follow-ups (Aleksandar)

ALE-1 and the parts of ALE-2 that don't need the database were built **before Martin's Day 0 contracts PR
(MAR-0) existed**. This file lists what has to change once that PR (and Denislav's career picker) lands, plus
the merge conflicts to expect. Every item is also marked in the code with `TODO(contracts)` and its number
here, so `grep -rn "TODO(contracts)" src/lib/learn` finds them all.

Status on 2026-11-28: Martin hasn't pushed a contracts branch; PR #5 (ALE-1) is open.

## When Martin's contracts PR (MAR-0) is merged

1. **Swap the local stand-in types for the shared ones.** `src/lib/learn/types.ts` defines `JobLevel`, `Requirement`,
   `PathTarget` (a subset of `JobProfile`) and `Concept` with the field names from the sketch in `PARALLEL_PLAN.md` §2.
   Delete them and import from `@/lib/contracts`. If Martin's field names differ from the sketch, fix the uses
   (`npm run typecheck` will list them). `PathTarget` can become `Pick<JobProfile, "title" | "level" | "requirements">`.
2. **Normalize skills.** Skill names are currently kept as the AI wrote them and matched by lowercase label in
   `sanitizeSkeleton()` (`skeleton.ts`) and `markTestOut()`. Run them through `normalizeSkill()`, store `SkillKey`s,
   and add `skill` to each `Concept` (the contract's `Concept` has it).
3. **Test-out bar.** `LEVEL_BAR` in `types.ts` (intern 40, junior 55, mid 70, senior 85) decides when a chapter is
   test-out. If Martin puts level thresholds or the interview pass rule in contracts, use those instead.
4. **Strings.** The fallback path's BG/EN text lives in `src/lib/learn/fallback-text.ts`, because adding
   `src/lib/i18n/learn.ts` and its line in `dictionaries.ts` now would conflict with the Day 0 PR (which creates both).
   Move the strings into `src/lib/i18n/learn.ts` and read them through `getT()`.
5. **Check the row mapping against the real migration.** `skeletonToRows()` (`generate.ts`) writes the columns from
   `PARALLEL_PLAN.md` §3: `path_chapters (id, path_id, position, level, title, goal, test_out)`,
   `path_steps.chapter_id`, and `path_lessons (id, step_id, position, title, concepts, lang, content)`.
   It also writes **`path_lessons.skills text[]` and `path_lessons.source_ids text[]`, which are not in the plan's table**.
   Either Martin adds them to the core migration (asked in the ALE-2 PR), or I add them in my range
   (`2026113000005x_lesson_sources.sql`). Without `skills`, lessons can't record skill evidence per lesson.

## When the tables exist (ALE-2b)

6. **Save the path and add the server action.** Insert `paths` (with `target_job_id`), then the three row sets from
   `skeletonToRows()` with the service role, inside one transaction (a database function) so a half-saved path
   can't happen. Handle `PGRST205` / `42P01` as "not ready yet" so the code can deploy before the SQL runs.
   Use `takeAiQuota(…, "path_v3")`. `regeneratePath` and the v2 path keep working for old paths.

## When Denislav's career picker (DEN-3) and skill levels exist

7. **Real targets and levels.** `generatePathSkeleton()` takes a `PathTarget` and a `SkillLevels` map. Today the only
   source is `targetFromDream()` (no requirements, so OpenAlex is searched by the job title only) and an empty map.
   Pass Denislav's `JobProfile` (with requirements) and `skillLevels()` from `skill_evidence` instead.

## Merge conflicts to expect

8. **`package.json` / `package-lock.json`:** PR #5 adds `@anthropic-ai/sdk`; Martin's Day 0 PR adds `docx`. If Martin
   branches before PR #5 is merged, the lock file conflicts. Fix: merge PR #5 first, or rebase and run `npm install`
   (never hand-edit the lock file). **`PARALLEL_PLAN.md`:** PR #5 changed the lines about `@ai-sdk/anthropic`
   (§2 item 5, ALE-1, §7); if Martin edits the same lines, keep the `@anthropic-ai/sdk` wording.

## Still to verify

9. **Claude live.** No `ANTHROPIC_API_KEY` on Aleksandar's laptop yet, so Claude has only been tested with a fake
   client. Once the key is in `.env`: run the three careers (frontend developer, graphic designer, nurse) through
   `generatePathSkeleton()`, save one result as `tests/fixtures/v3/path-skeleton.json`, and check quality, time and
   cost. Opus 5.5's thinking counts toward `max_tokens` (16,000 now). If answers get cut off (`max_tokens` stop
   reason, logged as a fallback), raise it and switch the path call to streaming.
10. **OpenAlex search terms.** Topic search by job title is weak ("graphic designer" finds 1 topic, "web development"
    ranks *Semantic Web* first). Re-check once real requirements exist (item 7): searching by skill names should be better.
11. **Bulgarian titles find nothing in OpenAlex** (it's English-only). "Медицинска сестра" gets no matching topics,
    so the path is written without sources. Fix: search with English terms, e.g. the requirement's `skill` key instead of
    its Bulgarian `label` (once keys are normalized, item 2), and an English version of the job title (Denislav's
    `JobProfile` could carry one, or one cheap AI call translates it).
12. **Gemini fallback quality** (live run on 2026-11-28, `gemini-3.5-flash-lite`, "Frontend developer", 4.6 s): the
    structure was right, but it wrote 1–2 lessons per step instead of the 3–4 asked, cited a mobile-apps paper for a CSS
    lesson, and had one typo in Bulgarian. Compare with Claude in item 9; if Claude is much better, consider asking Gemini
    for fewer, better lessons, or top up thin steps from the fallback lessons.

# Execution plan: getting OneForAll pitch-ready (two teams in parallel)

This file is for **Aleksandar Zaharinov and his Claude Code**. Martin's side (Martin, his Claude and Codex/GPT) works on the same repo at the same time. Read this whole file before you change anything. Only Martin's side edits this file. Put your questions and status in your pull request descriptions.

## 1. The product in one paragraph
OneForAll helps young people in Bulgaria reach their dream job. It has an AI career path, an achievement log, endorsements, an internship board (apply with an AI cover letter), an AI CV, a network and messages, and employer listings with Stripe plans.
- **Website:** Next.js 16 App Router in `src/`, live at https://www.tiketko.top (also https://liber-hack-trimata-musketari.vercel.app).
- **Phone app:** Expo SDK 58 / React Native in `mobile/`. It is a gamified companion (Map / Quests / League / Profile, a fox mascot dressed for the career). It has a **career quiz game**: short AI lessons for each path step, with hearts, XP and a weekly league.
- **Backend:** hosted Supabase (Postgres + RLS + Auth), Gemini through the AI SDK, Resend email, Stripe **test** keys. The UI is Bulgarian by default with an English switch.

Background reading: `docs/IDEA.md`, `docs/PLAN.md`, `AGENTS.md`. **This Next.js has breaking changes. Read `node_modules/next/dist/docs/` before writing Next.js code.**

## 2. Who owns what
To avoid merge conflicts, only edit files in your column. If you need a change in Martin's area, describe it in your PR and Martin's side makes it.

| Aleksandar's side | Martin's side (don't edit) |
|---|---|
| Website pages and components: `src/app/**` and `src/components/**`, **except** the entries on the right | `mobile/**` (the whole phone app) |
| A new web lesson player (task A1): new files only, e.g. `src/app/learn/**`, `src/components/learn/**`, `src/lib/i18n/learn.ts` | Quiz server: `src/app/actions/quiz.ts`, `src/lib/quiz.ts`, `src/lib/ai/quiz.ts`, `src/lib/i18n/quiz.ts` |
| Moderation: `src/lib/moderation.ts`, `src/lib/moderation-terms.ts` (task A3) | App bridge: `src/app/api/mobile/**`, `src/lib/mobile-context.ts`, and the mobile branches in `src/lib/supabase/server.ts` and `src/lib/i18n/server.ts` |
| Pitch docs: `docs/PITCH_DEMO.md` (task A4) | `vercel.json`, `.vercelignore`, `src/proxy.ts`, Vercel env vars, Stripe config |
| Your tests in `tests/` (new files preferred) | Supabase migrations numbered `…000017` to `…000049` |
| Supabase migrations numbered `20261129000050` and up, only if really needed | Running SQL on the hosted database (Martin does this for both sides) |

Shared files you may touch with care, because both sides edit them: `src/lib/i18n/dictionaries.ts` (add one import/line for your own strings file and put the strings in your own file) and `package.json` (avoid new dependencies; ask in the PR first).

## 3. Git workflow (important: Vercel blocks your direct pushes)
The Vercel project is on the **Hobby plan**. A production deploy whose head commit is authored by anyone other than Martin is **"Blocked"**. `vercel.json` builds only `main`.
1. Work on your own branch: `git switch -c alex/<topic>` from an up-to-date `main` (`git fetch && git switch main && git pull --ff-only`). **Never push to `main`** and never force-push a shared branch.
2. Use a valid git email that's linked to your GitHub account (`git config user.email`).
3. Rebase often: `git fetch && git rebase origin/main`. Martin's side pushes to `main` several times a day.
4. Push the branch and open a PR to `main` with `gh pr create`. The PR description says what changed, how you tested it, screenshots for UI changes, and anything Martin must do (SQL to run, env vars).
5. Martin's side reviews and merges with **"Create a merge commit"**, so the merge commit is Martin's and the deploy isn't blocked. Don't squash-merge your own PRs.
6. Small, focused PRs (one task each) are merged fastest.

## 4. Hard rules (both sides)
- **Hosted Supabase only. Never start Docker or a local Supabase.** RLS tests run in memory: `npm run test:rls` (PGlite).
- **Migrations:**
  - New SQL goes in a new file in `supabase/migrations/` in your number range. Never edit an applied migration.
  - Martin runs it on the hosted DB from the SQL editor.
  - Deploy code that works **both before and after** the migration (e.g. treat PostgREST `PGRST205`/`42P01` "missing table" as "feature not ready yet"). The deploy lands first; the SQL comes later.
  - Every new table needs RLS, and every write that matters goes through a server action.
- **Secrets:** never print, log or commit secrets. `.env.local` stays local. Don't read env files beyond the variable you need. Stripe stays on **test** keys.
- **Links in emails/pages:** never build absolute links from the request's origin or Host header. Use the configured production URL helper the code already uses.
- **Server actions are the only write path** for anything that needs validation, the bad-word filter, limits or AI quota. The phone app calls the same actions through the bridge, so changing an action's form field names or return shape breaks the app. Keep them stable or tell Martin in the PR.
- **Job sites only through the Apify actors in `src/lib/jobs/sources/`** (team decision 2026-11-28, PARALLEL_PLAN.md Q0). Their terms still matter: LinkedIn forbids automated access, and zaplata.bg's terms (section "Авторско право") forbid reproducing its content without written consent, so we show short cards that link to the original ad, and every search or link import deletes stored ads older than 30 days. **Never bypass bot protection:** the jobs.bg source stays off (`ENABLE_JOBS_BG` unset), because its actor gets past jobs.bg's bot check. Never store recruiter or poster personal data from an actor. Apify runs on the free plan ($5 a month) with `APIFY_MAX_RUNS_PER_DAY` as the daily cap; adding a site or an actor needs the team's agreement first.
- **Text:** Bulgarian first, with an English equivalent for every string. Use informal "ти" and gender-neutral wording. **No emoji in UI text.** The look stays calm and professional, not childish.
- **AI calls** use the existing helpers (`withModelFallback`, `takeAiQuota`, `generateText` + `Output.object(zod)`). There's no new AI provider and no new keys.
- **Machine quirk (Martin's Mac only):** the folder is iCloud-synced; `node_modules` is a symlink to `node_modules.nosync`. If you see "… 2" duplicate files, they're iCloud conflict copies. Delete them; never commit them.

## 5. Checks before every PR (all must pass)
```
npm run lint
npm run typecheck
npm test            # vitest, website
npm run build
npm run test:rls    # only if you touched SQL or RLS-related code
```
For UI changes: check in a browser at 390px and 1280px wide, in Bulgarian and English, logged in as a demo user. Attach screenshots to the PR. Demo users are `teodora@demo.oneforall.test` (youth, graphic design), `georgi@…` (youth, web dev), `elena@…`, `viktor@…`, `ivana@…` (experienced), and the employers `pixel@…`, `impuls@…`; the password is `SEED_PASSWORD` in `.env.local`. **Leave demo data as you found it**: delete anything you create. **Don't reseed production.**

## 6. Aleksandar's tasks for the pitch (in priority order)

### A1. The quiz game on the website (web lesson player)
The phone app has a "Duolingo for your career" game. The website should offer it too, using the **existing** server actions. Don't change them.
- Read first:
  - `src/app/actions/quiz.ts`: `startLesson(stepId, lessonNo)` and `finishLesson(lessonId, answersJson)`.
  - `src/lib/quiz.ts`: rules, constants and pure helpers. Import these and don't duplicate them.
  - The tables in `supabase/migrations/20261129000016_quizzes.sql`: `quiz_lessons`, `quiz_attempts`, `quiz_hearts`, with SELECT of own rows only.
- On the career path page (`src/app/path/`), each step gets a "Уроци / Lessons" row with lessons 1-3:
  - Lesson N is locked until lesson N-1 has an attempt (any language).
  - Steps after the first not-done step are locked.
  - Done shows a check; perfect (correct = total) shows a gold star.
  - The hearts count follows the refill rule (`currentHearts`).
- Lesson page (e.g. `src/app/learn/[stepId]/[lessonNo]/page.tsx` + client component):
  - Calls `startLesson`. Show a calm loading state; the first time, the AI writes the lesson in 3-15 s. Show server errors (no hearts / locked / AI busy) with a way back.
  - One question per screen, in three kinds:
    - `choice` (3-4 options)
    - `truefalse` (2 options)
    - `fill` (the prompt contains `___`; render it as a highlighted blank that fills with the chosen option)
  - "Провери / Check", then a feedback panel: "Правилно!" or "Не съвсем" with the correct answer and the `explain` text, then "Продължи / Continue".
  - A wrong answer takes a heart locally. At 0 hearts, end early, sending the remaining answers as `-1`.
  - Then `finishLesson` sends a JSON array of chosen indexes, one per question.
  - The results show **the server's** XP, correct/total, a "Перфектно!" badge, hearts left, and "Следващ урок" / "Към пътя".
  - Submit once only: guard double clicks. If the finish call fails, don't resubmit blindly, because the server may already have awarded XP. Send the user back to the path instead.
- Match the phone app's wording and behaviour. To see it, run the app with `cd mobile && npx expo start --web` (sign in as a demo youth), or ask Martin for screenshots. The code is in `mobile/src/features/quiz/`; read it, don't edit it.
- Tests: unit-test any new pure logic in `tests/learn-*.test.ts`.
- Live test as `georgi`. Don't lose more than 2 hearts. Afterwards ask Martin to clean georgi's quiz rows; only the service role can delete them.

### A2. Website first impression for judges
- Landing page `src/app/page.tsx`, `pricing`, `opengraph-image.tsx`, `manifest.ts`:
  - The value proposition is clear in 5 seconds.
  - Mention the phone app and the quiz game.
  - No layout jumps, no overflow at 390px, correct Bulgarian everywhere, English complete.
- The slogan is "От първия стаж до мечтаната работа" / "From your first internship to your dream job" (`appTagline`). Keep it.
- Run Lighthouse on the landing page (mobile). Aim for ≥ 90 on Performance, Accessibility, Best Practices and SEO. Fix what's cheap (image sizes, fonts, contrast, labels).
- Click through every main flow as each demo role (youth / experienced / employer / admin) in both languages and fix visual bugs you find. Report anything risky in the PR instead of rewriting it.

### A3. Moderation false positive on real names
Saving the name "Елена Мария Димитрова" was refused by the bad-word filter. It's probably a substring match inside a normal word.
- Find out why (`src/lib/moderation.ts`, `src/lib/moderation-terms.ts`).
- Fix it with word-boundary-aware matching for Cyrillic (JS `\b` doesn't work for Cyrillic; use the `u` flag with `\p{L}` lookarounds).
- Add tests that common Bulgarian names and words pass and that the real bad words are still caught.

### A4. Pitch demo script: `docs/PITCH_DEMO.md`
- A 3-minute and a 5-minute click path for the presenters:
  - **Website:** sign up → onboarding → AI career path → internships → apply with an AI cover letter → employer view of the application.
  - **Phone app:** map with the mascot → a quiz lesson → results → league.
- Which demo account to use for each part (no passwords in the file).
- What to say at each step (the problem, the solution, why AI, the business model; see `docs/ECONOMICS.md`).
- Fallbacks if the Wi-Fi or the AI is slow.
- A list of anything in the demo data that looks stale or wrong. Don't fix the data yourself; tell Martin.

### A5. "Also search other sites" links on the website's internships page
The app's internships tab now has three buttons that open LinkedIn, jobs.bg and zaplata.bg with the user's search filled in (typed text, else their dream job, plus "internship"/"стажант" on the internships tab). Do the same on `src/app/internships/page.tsx`: a slim row under the search box, same Bulgarian/English wording.
- Reuse the link logic from `mobile/src/features/internships/web-search.ts` (read it; copy the small pure functions into your own file, don't import from `mobile/`). Keep the tests: Cyrillic encoding, an empty query opens the site's home page, and every link stays on the site's own https host.
- Links open in a new tab with `rel="noopener noreferrer"`. Nothing is fetched from those sites and nothing is copied from them.
- The jobs.bg link format could not be tested from here (its pages sit behind a bot check). If you can, click it once in your browser: it should open jobs.bg with the search filled in. If not, tell Martin and he'll fix the one line.

## 7. Martin's side (so you know what's moving)
- **Phone app, pitch polish:**
  - A real app icon and splash screen (still the Expo defaults).
  - The League tab refreshes on focus.
  - A visual check of every screen in BG/EN.
  - Running it in the iOS simulator for the demo.
- **Quiz server fixes:**
  - A perfect lesson must not postpone the heart refill.
  - Keep the mix of question kinds (choice / true-false / fill) when the AI returns more than 6.
  - Ideally, make `finishLesson` atomic.
  - The web lesson player (A1) only calls these actions, so it isn't affected.
- Reviewing and merging your PRs, running SQL on the hosted DB, Vercel and Stripe settings (the production Stripe webhook secret is still missing; Martin sets it up).

## 8. Definition of done for the pitch
- `main` is green: lint, typecheck, tests and build pass. The production deploy is Ready, not Blocked.
- Every main flow works on production in BG and EN, for each role, on phone width and desktop.
- The quiz game works in the app and on the website. Demo accounts are in a clean, impressive state.
- `docs/PITCH_DEMO.md` exists and has been rehearsed once end to end.

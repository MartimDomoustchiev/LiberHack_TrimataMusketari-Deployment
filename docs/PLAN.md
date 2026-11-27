# Build plan — OneForAll

Companion to [IDEA.md](IDEA.md). Task breakdown for coding. Status: **v2 plan, code written for T1–T11 (T12 jobs board not built), not yet run against a real Supabase project, AI key or email.**

| Verified here | Not verified yet (needs your accounts) |
|---|---|
| Type-check, lint, production build, 6 unit tests (AI "no invented facts" checks), 22 RLS checks in in-memory Postgres (`npm run test:rls`), public pages and login redirects | Sign-up and verification email, every database write from the app, all AI calls (model id `anthropic/claude-sonnet-5.5` checked against the live gateway list, but never called), Resend, deployment |

## Before T0 can start (needs the team, not Claude)

1. Install the Vercel CLI (`npm i -g vercel`) and run `vercel login`.
2. Finish any account steps in the browser: Supabase and Resend (the CLI can't do the sign-in handshake).
3. Decide who holds the AI Gateway key.
4. Use **Node 22 or newer** (AI SDK 7 requires it).

## Stack (chosen by the team)

| Need | Choice | Notes |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript + Tailwind | Deployed on Vercel |
| Database | **Supabase** (Postgres + Row Level Security) | Provisioned through the Vercel Marketplace so env vars land in the Vercel project |
| Auth + email verification | **Supabase Auth** with **Resend** as the email sender (custom SMTP) | Default flow: confirm the email, then sign in. See Risk R1 |
| AI (path, CV, match explanations) | AI SDK through the **Vercel AI Gateway**, plain `"provider/model"` strings | Structured output validated with zod |
| Deployment | **Vercel** (preview per branch, production from `main`) | |

Rule from the Vercel marketplace guidance: **provision first, then build.** T0 provisions Supabase and Resend and pulls env vars before any app code is written. The service-role key is **server and seed scripts only** and never reaches the browser.

## Data model (first cut)

- `profiles` — id (= auth user id), role (`youth` | `experienced` | `employer`), full_name, headline, bio, city, skills text[], open_to text[], company_name (employers), is_discoverable bool (default false)
- `paths` — id, user_id, dream, created_at
- `path_steps` — id, path_id, position, title, description, done bool
- `achievements` — id, user_id, step_id (nullable), title, description, skills text[], achieved_on, proof_url
- `endorsements` — id, achievement_id, endorser_id, comment, created_at
- `messages` — id, sender_id, recipient_id, body, created_at
- `cvs` — id, user_id, summary, bullets jsonb (each bullet cites an `achievement_id`), updated_at
- `ai_usage` — user_id, route, called_at (used for rate limiting)
- `jobs` — id, employer_id, title, description, city, skills text[] (stretch)

RLS: users edit only their own rows. Employers read only `is_discoverable = true` profiles and their achievements. Messages are readable only by sender and recipient.

## Tasks

Each task has a **done when** check.

### T0 — Provision and scaffold (blocker for everything; needs the steps above)
- Check Node ≥ 22. Run `vercel integration discover` to confirm Supabase and Resend are on the Marketplace (don't assume Resend is). Provision them, set the AI Gateway key, pull env vars.
- Create the Next.js app in the repo root, link to Vercel, deploy from `main`.
- Read the version-matched docs in `node_modules/next/dist/docs/` and `node_modules/ai/docs/` before writing framework code.
- Check Resend's sending limits for unverified domains in its docs (Risk R1).
- README with setup steps and env var names only.
- **Done when:** `npm run dev` shows a page, a Vercel preview is live, and the app reads one row from Supabase.

### T1 — Schema, RLS and seed (needs T0)
- SQL migrations for the tables above, with RLS policies.
- Seed script (server only, service-role key) that creates **real, already-confirmed auth users** through the Supabase admin API, then profiles, paths and achievements: about 10 youth, 4–5 experienced, 3–4 employers. This gives demo logins for the employer and the senior.
- **Done when:** seed runs on a clean database and a test confirms user A cannot edit user B's rows.

### T2 — Auth and email verification (needs T0)
- Sign up, sign in, sign out, role chosen at sign-up. Use Supabase's default flow: the user confirms the email, then signs in. Verification mail goes out through Resend SMTP.
- **Done when:** a sign-up receives the email, the link confirms the account, and sign-in works after that.

### T3 — App shell and landing page (needs T0)
- Layout, navigation, responsive design system, landing page with three calls to action.
- **Done when:** the landing page works at phone width and in light and dark mode.

### T4 — Onboarding (needs T1, T2)
- Role-specific onboarding: youth picks a dream, experienced people add skills and "open to", employers add company details.
- **Done when:** each role lands on its own home screen.

### T5 — AI career path (needs T1, T4) — **hero flow**
- Server route: dream in, 5–8 structured steps out (zod), saved to the DB, shown on `/path`. Steps can be edited, reordered and ticked off.
- Rate limit through the `ai_usage` table (calls per user per hour), input length cap, a fallback path if the AI call fails.
- **Done when:** "graphic designer" produces a saved, editable path, and a failed AI call shows a retry instead of a blank page.

### T6 — Achievement log (needs T1, T5) — **hero flow**
- Add and list achievements, attach one to a path step, optional proof link. Attaching moves progress.
- **Also updates `profiles.skills`** from the skills on logged achievements, so the person becomes searchable by what they actually did.
- **Done when:** logging an achievement updates the step, the progress bar, and the profile's skills without a page reload.

### T7 — Living profile and discoverability (needs T6)
- Profile page built from the log: dream, progress, achievements, skills, endorsements.
- Explicit **"Make me discoverable to employers"** toggle (off by default, see R4).
- **Done when:** the profile of a seeded user and a freshly created user both render, and the toggle controls whether employers can see them.

### T8 — AI CV builder (needs T6, T7) — **hero flow**
- Generate a CV from the profile and achievements. AI writes the summary and rewrites achievements into bullets. Each bullet must **cite an `achievement_id`**; the server drops any bullet whose id is not in that user's own set, so facts cannot be invented.
- Empty case: a user with no achievements gets a short guided questionnaire whose answers are saved as achievements, instead of an empty CV.
- User edits before saving. Printable `/cv/[id]` page that exports to PDF via the browser print dialog.
- **Done when:** a seeded user's CV generates, can be edited, and prints on one page, and a test proves a bullet with an unknown achievement id is rejected.

### T9 — Employer discovery (needs T1, T7) — **hero flow**
- Filters: role, skills, city, experience level, "open to". Free-text input: SQL filters narrow to about 20 candidates, then AI ranks the top 5–10 and writes a one-line reason for each. Each reason must cite an `achievement_id` or profile field from that candidate, checked by the server.
- Only `is_discoverable = true` profiles are searchable.
- **Done when:** a **freshly created** user who picks a dream, logs one achievement and opts in appears in the results for a matching query, with a correct reason, and the "experienced" filter shows a seeded senior.

### T10 — Messaging (needs T2, T9)
- Employer messages a candidate, candidate sees and replies. Simple threads, no realtime (refresh or short polling).
- **Done when:** the employer's message appears in the candidate's inbox and the reply comes back.

### T11 — Endorsements (needs T6, T7)
- Experienced users endorse a specific achievement with a short comment, shown on the profile.
- **Done when:** the endorsement appears on the achievement and the profile.

### T12 — Jobs board (stretch, needs T9)
- Employers post roles, candidates see matches.

### T13 — Demo polish and deploy (last)
- Seed production. The demo uses **two sessions**: a normal browser window for Maria (a fresh account) and an incognito window for the seeded employer login (and one seeded senior login).
- Rehearse the script in IDEA.md, fix what it exposes, test on a phone, set production env vars, confirm the production deploy.
- **Done when:** the full script runs on the production URL with no errors, twice in a row.

## Order and parallel lanes

Critical path: **T0 → (T1 + T2) → T4 → T5 → T6 → T7 → T9 → T13.** T8 runs in parallel after T7.

| Lane | Tasks |
|---|---|
| Backend / data | T0, T1, T2, T10 |
| AI | T5, T8, T9 (ranking) |
| Frontend | T3, T4, T6 (UI), T7, T9 (UI) |

**Demo story (all of these appear in the script):** path (T5) → log (T6) → AI CV (T8) → employer finds Maria (T9) → message (T10) → endorsement and senior (T11).

**Cut order if time runs short:** T12 → T11 → T10, and the demo script drops the matching beats. T5, T6, T7, T8 (AI CV, explicitly requested) and T9 are never cut.

## Risks

- **R1 — Resend sending limits.** I believe Resend only lets you send to arbitrary recipients after you verify a domain you own; before that only to your own account email. Checked in T0. If true, live sign-up in the demo is limited, so seeded users are pre-confirmed and we show one live sign-up to a team email.
- **R2 — AI cost and abuse.** Per-user hourly limit via `ai_usage`, input length caps, schema-validated outputs.
- **R3 — AI invents facts.** CV bullets and match reasons must cite an id from that user's own data. The server drops anything else, and a test covers it.
- **R4 — Minors.** Many users will be under 18. Profiles are private by default and discoverable only after the user opts in. To confirm: the legal position for under-16s in Bulgaria and the EU, and whether the demo needs parental consent.
- **R5 — Scope.** Hero flow first; nothing else starts until it works end to end.

## Open questions

- Hackathon deadline, team size, who owns which lane.
- UI language: Bulgarian, English, or both.
- Which AI model through the gateway, and who holds the key.
- Do we own a domain for Resend?

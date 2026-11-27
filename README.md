# OneForAll

Build a career path, log what you do, get found by employers. See [docs/IDEA.md](docs/IDEA.md) and [docs/PLAN.md](docs/PLAN.md).

**Stack:** Next.js (App Router) · TypeScript · Tailwind · Supabase (Postgres + Auth + RLS) · Resend (verification email) · Vercel AI Gateway · Vercel.

## Setup (hosted Supabase, no Docker)

1. **Node 22+** (`node -v`), then `npm install`.
2. **Supabase project:** create one at supabase.com (or via the Vercel Marketplace). Then run the SQL in
   [20261125000001_init.sql](supabase/migrations/20261125000001_init.sql) and then
   [20261125000002_grants.sql](supabase/migrations/20261125000002_grants.sql) (table privileges for the API roles), then
   [20261125000003_hardening.sql](supabase/migrations/20261125000003_hardening.sql) (security fixes), then
   [20261125000004_verification.sql](supabase/migrations/20261125000004_verification.sql) (employer and mentor verification), then
   [20261125000005_premium.sql](supabase/migrations/20261125000005_premium.sql) (premium plan and free-plan limits), then
   [20261125000006_connections.sql](supabase/migrations/20261125000006_connections.sql) (network: connection requests), then
   [20261125000007_bugfixes.sql](supabase/migrations/20261125000007_bugfixes.sql) (limits that can't be bypassed, private profile fields, AI cache, email rate limit), then
   [20261126000008_internships.sql](supabase/migrations/20261126000008_internships.sql) (internship board: listings, applications, saved listings), then
   [20261127000009_account.sql](supabase/migrations/20261127000009_account.sql) (profile photos) in the
   Supabase **SQL editor**, in that order (or `supabase link` + `supabase db push`). Check the rules with `npm run test:rls`.
   **Shortcut:** after the first two files, paste [supabase/run-all-pending.sql](supabase/run-all-pending.sql) once. It contains files 3 to 6 and is safe to run again; then run file 7.
   **Easier:** put a Supabase personal access token in `.env` as `SUPABASE_ACCESS_TOKEN` (supabase.com/dashboard/account/tokens), then run `npm run db:push`. It applies only the migrations the project has not run yet and records each one, so you never run SQL by hand again.
   **Upgrading a live site to file 7:** deploy the new app code first, check the site works, and only then run file 7. It hides private profile columns, and older app versions read every column.
3. **Auth settings** (Supabase dashboard → Authentication):
   - Providers → Email: **Confirm email = on**.
   - URL Configuration: Site URL = your site URL; add `http://localhost:3000/**` and `https://<your-vercel-domain>/**` to Redirect URLs (the `/**` lets the password-reset link carry `?next=/reset-password`).
   - SMTP Settings: enable custom SMTP with **Resend** (host `smtp.resend.com`, port 465, user `resend`, password = your Resend API key, sender = a verified address). Resend may only deliver to arbitrary recipients once you verify a domain you own; check their docs.
   - Email Templates → **Confirm signup**: change the link to
     `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Confirm your email</a>`
     so verification also works when the email is opened on another device. (`/auth/callback` remains as a fallback.)
   - Email Templates → **Reset password** (optional, same reason):
     `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Reset password</a>`
4. Copy `.env.example` to `.env.local` and fill it in (Supabase URL + anon key from Project Settings → API, the service-role key, `AI_GATEWAY_API_KEY`).
5. `npm run dev` → http://localhost:3000

The service-role key is for server code and the seed script only. Never prefix it with `NEXT_PUBLIC_`.

## Language

The site is in **Bulgarian by default** with a БГ / EN switch in the header (saved in a `lang` cookie). All text lives in
[src/lib/i18n/dictionaries.ts](src/lib/i18n/dictionaries.ts). The AI writes paths, CVs and match reasons in the chosen language.
Supabase's own emails (verification, password reset) are edited in Supabase → Authentication → Email Templates.

## Internships

A public board at `/internships` (also for signed-out visitors): search by keywords, field and city, quick filters
(remote, paid, summer, part-time, full-time), internships and entry-level jobs. Each listing shows a skills match for the
signed-in person, and the skills they're missing can be added to their career path as new steps.

- **Young people** apply with their profile and a snapshot of their CV, plus a cover letter they can draft with AI
  (`/internships/<id>/apply`). `/applications` tracks every application (applied → viewed → interview → offer) and saved listings.
- **Verified employers** post listings at `/listings` (free plan: 2 open at a time; Premium: unlimited), see each
  applicant's path and achievements, move them through the pipeline and message them. Messaging an applicant doesn't
  use up the free plan's 3 new conversations a month.
- Listings close automatically after their closing date; a listing people applied to can be closed but not deleted.

## Network

Young people and mentors find each other at `/network` (search by name, skill, city or dream, plus "people like you"
suggestions), send a connection request with an optional note, and can message each other once it is accepted.
Employers are not part of the network. Max 30 requests a day.

## Premium plan (demo billing, or Stripe)

**With no `STRIPE_SECRET_KEY` the app runs in demo billing:** the Premium buttons open a pretend checkout page (`/billing/demo-checkout`)
that asks for no card and charges nothing; one tap starts Premium, `/billing` shows renewal and cancellation, and a cancelled plan lapses
to free when its period ends. Nothing calls Stripe. `BILLING_MODE=demo` forces this even when a key is set. To go real, set the keys below and
remove `BILLING_MODE`.


Young people are always free. Employers: free plan (3 AI searches a day, 3 new conversations a month) or
**Premium €29/month or €290/year** (excl. VAT) via Stripe Checkout. Business case: [docs/ECONOMICS.md](docs/ECONOMICS.md).

- `STRIPE_SECRET_KEY`: use an `sk_test_` key until launch. The Premium product and prices are created automatically on first checkout.
- Test card: `4242 4242 4242 4242`, any future date, any CVC. Before re-running a demo: `npm run stripe:reset-test` (cancels test subscriptions), then `npm run seed -- --yes`.
- After paying, `/billing` confirms the payment with Stripe directly, so it works without webhooks.
- For renewals and cancellations, add a webhook in Stripe → Developers → Webhooks: endpoint `https://<your-domain>/api/stripe/webhook`,
  events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`,
  and put its signing secret in `STRIPE_WEBHOOK_SECRET`.
- Optional: turn on the customer portal (Stripe → Settings → Billing → Customer portal) for the "Invoices and payment method" button.

## Verification (admins)

Employers and experienced members must be **verified** before they can message young people or endorse their work.
Admins verify accounts at `/admin`. To make yourself an admin, run once in the SQL editor:
`update public.profiles set is_admin = true, is_verified = true where id = (select id from auth.users where email = 'you@example.com');`

## Demo data

```bash
SEED_PASSWORD='pick-a-password' npm run seed -- --yes
```

Creates already-confirmed demo users, with Bulgarian demo content (admin `admin@demo.oneforall.test`, unverified employer `technova@demo.oneforall.test` to show verification, employer `pixel@demo.oneforall.test`, senior `petar@demo.oneforall.test`, endorser `ivana@demo.oneforall.test`, youth `teodora@demo.oneforall.test`, and a fresh youth account `maria@demo.oneforall.test` that starts at onboarding) with paths, achievements and an endorsement. For the demo, sign in as `maria@…` in one window (starts at onboarding, no email needed) and as the employer in an incognito window. A live sign-up is optional and needs Resend working.

## Scripts

`npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck` · `npm test`

## Deploy (Vercel)

1. Push the repo to GitHub, then in Vercel choose **Add New → Project**, import it (framework: Next.js, Node 22+).
2. Add these **Environment Variables** (Production and Preview). Copy the values from your local `.env.local`:

   | Name | Notes |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publishable key (`sb_publishable_…`) |
   | `SUPABASE_SERVICE_ROLE_KEY` | secret key. **Needed on Vercel** for Premium (saving the plan after payment) |
   | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe (test key until launch) |
   | `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini key (used when set) |
   | `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | `gemini-3.5-flash-lite`, `gemini-3.5-flash,gemini-3.6-flash` (backups, comma-separated) |
   | `AI_GATEWAY_API_KEY`, `AI_MODEL` | only if you use the AI Gateway instead of Gemini |

   | `RESEND_API_KEY`, `EMAIL_FROM` | **Needed**: the app sends its own branded emails (verification, sign-in, password reset) through Resend |
   | `SITE_URL` | optional: the public address (e.g. a custom domain). Without it the app uses Vercel's production domain, never a deployment URL |

   Email links always point to the website's public address (`src/lib/site-url.ts`), never to the address a request came from.
3. Deploy. Then in Supabase **Authentication → URL Configuration** set **Site URL** to the Vercel URL and add `https://<your-domain>/auth/callback` to Redirect URLs. Without this, verification links point to localhost.
4. Seed demo data against production only if you want the demo accounts there: `SEED_PASSWORD=… npm run seed -- --yes` (uses the keys in `.env.local`).
5. Before going public, rotate any key that was ever pasted into chat or a shared file.

**Team workflow:** Vercel builds only `main` (`git.deploymentEnabled` in `vercel.json`). The project is on the Hobby plan, and Hobby only builds a private repo's commits when the author is the team owner, so builds of teammates' branches would be "Blocked". Teammates push a branch and open a pull request. The owner merges it, and the merge deploys to production. Start new branches from an up-to-date `main`, because Vercel reads `vercel.json` from the branch itself. Each teammate also sets `git config --global user.email` to an email that is on their GitHub account.

If the AI is unavailable the app falls back to a generic path, a plain CV and keyword matching, so a model outage never breaks the demo.

**AI limits:** a free-tier Gemini key allows only about 20 requests per model per day. For the demo, turn on billing for the key's
Google AI Studio project (flash-lite costs fractions of a cent per call), or also set `AI_GATEWAY_API_KEY`, which the app tries
after Gemini. Models that report "quota exceeded" are skipped for 10 minutes.

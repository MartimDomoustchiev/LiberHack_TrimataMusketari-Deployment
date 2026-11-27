# OneForAll (tiketko.top) QA report

**Date:** 2026-11-27 · **Site:** https://www.tiketko.top · **Build tested:** commit `a3ad24b`

**How it was tested:** real Chromium (Playwright), every route at **desktop 1440px (light mode)** and **phone 390px (dark mode, touch)**, signed out and signed in as a young-person account. Every page was checked for HTTP errors, console errors, failed requests, headings, missing labels and accessible names, horizontal overflow, tap-target size and colour contrast. Forms, buttons, filters, AI features, the language switch, keyboard navigation and the mobile menu were then used by hand-written scripts. Findings are tied to source files where the cause was found in the code.

**Test data was cleaned up:** the test achievement, test path step, the 4 skill steps added from a listing and the saved listing were all removed. The account's path is back to its original 7 steps in the original order.

Severity: **High** = breaks money, trust or safety, or affects every user. **Medium** = a visible bug or a real usability or accessibility failure. **Low** = polish.

---

## 1. Summary

| # | Severity | Issue |
|---|---|---|
| B1 | High | Stripe webhook is not configured in production (returns 501) |
| B2 | High | AI cover letter invents experience the applicant doesn't have |
| B3 | High | Profile text is shown to employers with no moderation (users are minors) |
| B4 | High | Server functions run in the US (iad1), not Europe, so every page is slow |
| B5 | Medium | "Save", "mark done" and "move step" have no loading state; double-click undoes the save |
| B6 | Medium | Listing count line contradicts itself ("0 open positions · 2 new since yesterday") |
| B7 | Medium | Search only matches title/company; "DESIGN", skills and English words find nothing |
| B8 | Medium | 404 pages show the wrong browser-tab title |
| B9 | Medium | Signed-in users can still open /login and /signup |
| B10 | Medium | /cv/print with no CV is a blank page |
| B11 | Medium | /reset-password without a valid link silently sends you to /login |
| B12 | Medium | "Create my CV" button is clickable with no data and only errors afterwards |
| B13 | Medium | AI career path stays in the language it was generated in (English path on a Bulgarian UI) |
| B14 | Medium | Skip link doesn't move keyboard focus |
| B15 | Medium | Bright orange headline words fail contrast (2.93:1, needs 3:1) |
| B16 | Medium | No robots.txt or sitemap.xml (public listings aren't helped into search engines) |
| B17 | Medium | "Add them to my path" gives no confirmation |
| B33 | Medium | Settings: after saving you stay on the page, and it has no Back, Cancel or "view profile" link |
| B18 | Low | No Content-Security-Policy header; HSTS without includeSubDomains |
| B19 | Low | apple-touch-icon.png is 404 |
| B20 | Low | http → https → www is two redirect hops |
| B21 | Low | Phone: the "Област" (field) dropdown is only 22px tall |
| B22 | Low | No show/hide password toggle |
| B23 | Low | Inline editors (path step, achievement) have no Cancel and don't close on Esc |
| B24 | Low | Whitespace-only path step is silently ignored |
| B25 | Low | Cover letter over 3000 chars is cut silently |
| B26 | Low | Listing cards: only the title text is clickable |
| B27 | Low | Pay text isn't translated in English mode |
| B28 | Low | "Premium" vs "Премиум" used inconsistently |
| B29 | Low | Homepage says 15 open positions, /internships says 10 |
| B30 | Low | Youth users sent from /billing, /listings and /listings/new to other pages with no explanation |
| B31 | Low | Every visible link is prefetched, twice |
| B32 | Low | Profile page loads its data in a waterfall |

---

## 2. Bugs, with fixes

### B1 · High · Stripe webhook is not configured in production
- **Where:** `POST /api/stripe/webhook` → **501 `{"error":"webhook not configured"}`** ([route.ts:14](../src/app/api/stripe/webhook/route.ts#L14)).
- **Why it matters:** `/billing` confirms the *first* payment directly with Stripe, so checkout looks fine. Renewals, failed card payments and cancellations arrive **only** via the webhook. Today an employer who cancels keeps Premium forever, and one whose renewal fails is never downgraded. Your Stripe records and the site's database will drift apart.
- **Fix:** in Stripe → Developers → Webhooks, add `https://www.tiketko.top/api/stripe/webhook` with the four events listed in the README. Put the signing secret in Vercel as `STRIPE_WEBHOOK_SECRET` and redeploy. Then send a test event from the Stripe dashboard and check for a 200.
- **Why this fix:** the code is already written and correct. Only the secret is missing, so this is a configuration change with no code risk.

### B2 · High · AI cover letter invents experience
- **Repro:** the test account has 0 achievements and 0 skills. Open *Стажант уеб програмиране → Кандидатствай → Напиши чернова с AI*.
- **Actual:** "*Макар че нямам професионален опит, **вече съм направил поне един сайт***…" (Although I have no professional experience, I have already made at least one website). That sentence is the listing's own "who can apply" requirement, rewritten as a fact about the applicant. The letter also assumes a male writer ("готов съм", "направил").
- **Why it matters:** the CV page promises "**Нищо не е измислено**" (Nothing is made up). A 16-year-old sending a false claim to a verified employer is a trust and reputation problem for the platform.
- **Cause:** [cover.ts:41-62](../src/lib/ai/cover.ts#L41-L62). `role.who_can_apply` sits in the same JSON as the applicant data, and the prompt doesn't say that requirements are *not* facts about the applicant.
- **Fix:**
  1. Rename the field to `role.requirements_employer_wants` and add to the system prompt: *"Everything under `role` describes what the employer wants. Never state that the applicant has done, knows or meets any of it unless the same thing appears under `applicant`."*
  2. When `achievements` and `skills` are empty, switch to a separate instruction: *"The applicant has no recorded experience yet. Write only about motivation and willingness to learn. Make no claims of past work."*
  3. Add a gender rule for Bulgarian: write gender-neutral sentences, or use a gender field if the profile ever gets one.
  4. Optional guard: reject the draft if it contains a phrase copied from `who_can_apply`.
- **Why this fix:** the model is following the prompt too literally. Separating requirements from facts and handling the "no data" case removes the ambiguity, which is cheaper and more reliable than post-filtering alone.

### B3 · High · Public profile text has no moderation
- **Repro:** the test profile's headline "Meth dealer" and bio "Im 16 and I'm happy." show on `/profile/<id>` and in the "what the employer will see" box on the apply page.
- **Why it matters:** the users are teenagers and the audience is verified employers. Offensive or unsafe text in a headline, bio, achievement or connection note is published without any check, and there's no way to report it.
- **Fix:** run a moderation check when settings, achievements and connection notes are saved. The AI gateway or Gemini can return a simple allow/flag answer, and you can add a small blocklist as a fallback. Flagged text goes to `/admin` and stays hidden from employers until it's reviewed. Add a "Report" link on profiles and messages.
- **Why this fix:** checking on save (not on view) costs one call per edit, and `/admin` already exists for verification, so the review queue fits the current design.

### B4 · High · Pages are rendered in the US, not Europe
- **Evidence:** every response carries `x-vercel-id: fra1::iad1::…`. The edge is Frankfurt, but the function runs in **iad1 (Washington, D.C.)**. Measured: homepage takes **~0.9 s** before the first byte arrives on every request, and signed-in pages take 1.2–3.4 s to load. Mark-done, save and settings each take **2.3–3.5 s**.
- **Why it matters:** your users are in Bulgaria. Each request crosses the Atlantic, and again for every Supabase query if your Supabase project is in the EU. This is the main reason the site feels slow, and it compounds B5.
- **Fix:** Vercel → Project → Settings → Functions → Region = **Frankfurt (fra1)**, or add `vercel.json` with `{ "regions": ["fra1"] }`. Check that the Supabase project region is also EU (eu-central-1). If it isn't, move both to the same place.
- **Why this fix:** it's one setting with no code change, and it cuts roughly 100–200 ms per database round-trip. Pages run several queries in a row, so the gain multiplies.

### B5 · Medium · Toggles give no feedback while saving; double-click cancels itself
- **Repro (listing page "Запази"):** clicking it leaves the label unchanged for about **2.3 s**, then it flips to "Запазено". The two clicks of a double-click both go through, so the listing ends up **not saved**. Path "mark done" and "move up/down" behave the same way, taking about 3 s with no visual change.
- **Why it matters:** this breaks the Doherty threshold (response within 400 ms) and "visibility of system status". During testing it looked like the button was broken, and users will click again and undo their own action.
- **Fix:** use React 19 `useOptimistic` for the saved/done/order state so the UI changes instantly. Disable the button while `useFormStatus().pending` is true. Add `aria-pressed` to the save toggle. The internship page's save button is in [internships/[id]/page.tsx](../src/app/internships/[id]/page.tsx).
- **Why this fix:** optimistic state makes the click feel instant even before B4 is solved, and disabling while pending makes double-submits impossible.

### B6 · Medium · The listing count line contradicts itself
- **Repro:** `/internships?q=zzqqxx` shows "**0 отворени позиции · 2 нови от вчера**" (0 open positions · 2 new since yesterday). Unfiltered, three cards carry the "Ново" (New) badge while the line says "2 нови".
- **Cause:** [internships/page.tsx:87](../src/app/internships/page.tsx#L87) passes the *filtered* `total` together with an *unfiltered* `fresh.count`. The "Ново" badge also uses a different time window from "since yesterday".
- **Fix:** apply the same filters to the `fresh` query, or hide the "new" part whenever any filter is active. Use one shared constant, such as `NEW_HOURS = 24`, for both the badge and the count.
- **Why this fix:** the two numbers sit side by side, so they must describe the same set of listings.

### B7 · Medium · Search misses obvious matches
- **Repro:** `?q=дизайн` finds 1 listing, but `?q=DESIGN` finds **0**. Searching a skill such as "Figma" or "JavaScript" only matches when the word happens to be in the title.
- **Cause:** [internships/page.tsx:51](../src/app/internships/page.tsx#L51) only does `title.ilike` and `company.ilike`.
- **Fix:** also search `skills`, `category` and `description`. Better still, add a Postgres full-text `tsvector` column (`simple` config plus `unaccent`) with a GIN index, and map English category words such as design, marketing and data to the category keys.
- **Why this fix:** young users search by skill and often in English or transliterated words. Full-text search also ranks results instead of only filtering them.

### B8 · Medium · 404 pages have wrong titles
- **Actual:** `/admin` opened by a non-admin shows a 404 page titled "**Потвърждаване**" (Verification). An invalid internship ID shows the **homepage** title. Missing profiles show "Профил" (Profile) and missing conversations "Разговор" (Conversation).
- **Cause:** `generateMetadata` returns the page title before checking access or whether the item exists ([admin/page.tsx:11](../src/app/admin/page.tsx#L11), [profile/[id]/page.tsx:17](../src/app/profile/[id]/page.tsx#L17), [messages/[id]/page.tsx:14](../src/app/messages/[id]/page.tsx#L14), [internships/[id]/page.tsx:27](../src/app/internships/[id]/page.tsx#L27) returns `{}`).
- **Fix:** run the same lookup or access check inside `generateMetadata` and return `{ title: t.titles.notFound }` when it fails. Alternatively, call `notFound()` there too.
- **Why this fix:** the tab title is what screen readers announce first, and the admin page's title currently confirms to anyone that a hidden admin area exists.

### B9 · Medium · Signed-in users can open /login and /signup
- **Actual:** while signed in, both pages show the full form.
- **Fix:** in [proxy.ts](../src/proxy.ts) (around line 52), add `if (user && ["/login", "/signup", "/forgot-password"].includes(path)) redirect("/dashboard")`.
- **Why this fix:** it prevents accidentally creating a second account and follows the pattern users expect from other sites (Jakob's law).

### B10 · Medium · /cv/print is blank when there is no CV
- **Actual:** only the header and footer are shown, with no message.
- **Fix:** in `src/app/cv/print/page.tsx`, when no CV exists, `redirect("/cv")` or show an empty state with a "Create your CV" button.
- **Why this fix:** a blank page looks like a crash (Nielsen #9).

### B11 · Medium · /reset-password silently goes to /login
- **Actual:** opening the reset page without a recovery session, for example from an expired link, lands on the login page with no explanation.
- **Fix:** redirect to `/forgot-password?error=expired` and show "Линкът е изтекъл. Изпрати нов." (The link has expired. Send a new one.)
- **Why this fix:** the person was trying to reset a password. Dropping them on a login form they can't use leaves them stuck.

### B12 · Medium · "Създай моето CV" (Create my CV) can be clicked with no data
- **Actual:** with 0 achievements, the button is active, and only after clicking does it say "Първо запиши поне едно постижение…" (First record at least one achievement…). The message itself is good: it appears in about 0.9 s with `role=alert`.
- **Fix:** when there are no achievements and no answers, disable the button and show the same sentence under it in advance.
- **Why this fix:** this is error prevention (Nielsen #5). Don't offer an action you already know will fail.

### B13 · Medium · AI path stays in the language it was created in
- **Actual:** with the UI in Bulgarian, all 7 path steps are in English. Switching to EN and back doesn't change them, because the language is fixed at generation time ([path.ts:45](../src/lib/ai/path.ts#L45)). Steps added later from listings ("Научи HTML" — Learn HTML) are in Bulgarian, so the same list mixes both languages.
- **Fix:** save `lang` on the path. When it differs from the current UI language, show a small banner: "Пътят ти е на английски. Преведи го?" (Your path is in English. Translate it?) One AI call can translate the titles and descriptions while keeping the step IDs.
- **Why this fix:** translating keeps progress and achievement links intact. Regenerating the path would break them.

### B14 · Medium · Skip link doesn't move focus
- **Actual:** Tab, then Enter on "Към съдържанието" (Skip to content) changes the URL to `#main`, but `document.activeElement` stays on `<body>`. The next Tab goes back into the header.
- **Fix:** [layout.tsx:43](../src/app/layout.tsx#L43): `<main id="main" tabIndex={-1} className="… focus:outline-none">`.
- **Why this fix:** without `tabIndex`, a `<main>` element can't receive focus, so the link only scrolls the page. This is WCAG 2.4.1.

### B15 · Medium · Bright orange headline words fail contrast
- **Measured:** `--accent #ec7000` on `#fafafc` = **2.93:1** for the headline words "стаж", "стажове" and "на нас" at 48–68px. Large text needs **3:1** (WCAG 1.4.3).
- **Fix:** in [globals.css:26](../src/app/globals.css#L26), set `--accent` in light mode to `#c95800` (about **4.1:1**, already used in `--grad-text`), or to anything darker than about `#e06900`. Dark mode is fine.
- **Why this fix:** it's a one-token change, and the brand still reads as orange.

### B16 · Medium · No robots.txt or sitemap.xml
- **Actual:** both return 404. The public internship pages are the product's best way to be found on Google.
- **Fix:** add `src/app/robots.ts` (allow everything, disallow `/admin`, `/messages`, `/settings` and the other private pages, and link the sitemap). Add `src/app/sitemap.ts` listing `/`, `/internships`, `/employers`, `/pricing` and every open `/internships/<id>` with its `lastModified`.
- **Why this fix:** Next.js generates both from these files at no cost, and a sitemap gets new listings indexed in days instead of weeks.

### B17 · Medium · "Добави ги към пътя ми" (Add them to my path) gives no confirmation
- **Actual:** after about 3 s the page looks exactly the same, and the button is still there. Behind the scenes 4 steps were added to the path. Clicking it again correctly adds nothing more.
- **Fix:** after success, replace the button with "✓ Добавени 4 стъпки · Виж пътя →" (✓ 4 steps added · See your path →) linking to `/path`.
- **Why this fix:** users can't tell the action worked, and the button's whole value is the link to the next step.

### B33 · Medium · Settings is a dead end
- **Repro (desktop and phone):** open `/settings` from the dashboard, then press "Запази" (Save).
- **Actual:** the URL stays `/settings`, and the only feedback is a small "Запазено." (Saved.) notice. The page's **only control is the Save button**: no "← Назад" (Back), no "Отказ" (Cancel), no "Виж профила си" (View your profile). To leave you must use the browser's back button (which goes to /dashboard) or the top navigation. There's also no way to drop your edits apart from leaving, and no warning if you leave with unsaved changes.
- **Why it matters:** the person came to Settings to change how employers see them. The natural next step, checking the result on their public profile, isn't offered. This breaks user control and freedom (Nielsen #3) and visibility of system status (#1). It also breaks Jakob's law, because most sites give settings forms a Cancel/Back and a clear confirmation.
- **Fix** (in [settings/page.tsx](../src/app/settings/page.tsx)):
  1. Add a "← Назад" link above the heading, pointing to `/dashboard`, or to the page in a safe `?next=` parameter (the project already has [safe-next.ts](../src/lib/safe-next.ts)).
  2. Put an "Отказ" (Cancel) link next to "Запази" that discards changes and goes back.
  3. Make the success message a clear banner with next steps: "✓ Профилът е обновен. **Виж как те виждат работодателите →**" (Profile updated. See how employers see you →), linking to `/profile/<own id>`.
  4. Optional: disable "Запази" until something has changed, and warn before leaving with unsaved edits (a `beforeunload` handler).
- **Why this fix:** staying on the page after saving is fine, because people often fix several fields. What's missing are the exits and the obvious next step. Adding links costs nothing, and keeping the user on the page (rather than auto-redirecting) still lets them keep editing.

### B18 · Low · Security headers
- **Actual:** there's no `Content-Security-Policy`, and HSTS is `max-age=63072000` without `includeSubDomains; preload`. X-Frame-Options, nosniff, Referrer-Policy and Permissions-Policy are all present.
- **Fix:** add a CSP in [next.config.ts](../next.config.ts), starting as `Content-Security-Policy-Report-Only` with `default-src 'self'; img-src 'self' data: https:; connect-src 'self' https://*.supabase.co; frame-ancestors 'none'`. Tighten it once the reports are clean.
- **Why this fix:** CSP is the main extra protection against XSS on a site that shows user-written text (see B3).

### B19 · Low · apple-touch-icon.png is 404
- **Fix:** add `src/app/apple-icon.png` (180×180).
- **Why this fix:** iOS "Add to Home Screen" otherwise uses a screenshot of the page as the icon.

### B20 · Low · Two redirect hops
- **Actual:** `http://tiketko.top` → `https://tiketko.top` → `https://www.tiketko.top`.
- **Fix:** in Vercel → Domains, set the bare domain `tiketko.top` to redirect straight to `https://www.tiketko.top`.
- **Why this fix:** it saves one round trip on every first visit from a typed URL.

### B21 · Low · Phone: the field dropdown is a 22px target
- **Where:** `/internships` on a phone. The `<select name=category>` is 316×22px inside a taller box, and tapping the box's label doesn't open a select on mobile.
- **Fix:** make the select fill the box (`h-11 w-full`, padding on the select itself, not the wrapper).
- **Why this fix:** Fitts's law, and WCAG 2.5.8 (24px minimum, 44px recommended).

### B22 · Low · No show/hide password toggle
- **Where:** login, signup and reset-password.
- **Fix:** add an eye button with `aria-label="Покажи паролата"` (Show password) that switches between `type="password"` and `type="text"`.
- **Why this fix:** the user base is mostly on phones, and this cuts down failed logins.

### B23 · Low · Inline editors have no Cancel and ignore Esc
- **Where:** path step "Редактирай" (Edit) and achievement "Редактирай". Both are `<details>` with only a "Save" button.
- **Fix:** add a "Отказ" (Cancel) button that closes the `<details>`, plus an Esc key handler.
- **Why this fix:** user control and freedom (Nielsen #3).

### B24 · Low · Whitespace-only step is silently ignored
- **Fix:** show "Напиши име на стъпката" (Enter a step name) under the field, or use `required` with a pattern of at least one non-space character.

### B25 · Low · Cover letter is cut at 3000 characters without warning
- **Actual:** pasting 3,100 characters leaves 3,000, and the counter just reads (3000/3000).
- **Fix:** turn the counter red at 95%, and say "Текстът беше съкратен до 3000 знака" (The text was cut to 3000 characters) when a paste gets truncated.

### B26 · Low · Listing cards: only the title is clickable
- **Where:** on a phone the title link is about 200×21px, and the rest of the card does nothing.
- **Fix:** make the whole card the target with a stretched link (`relative` on the card, `after:absolute after:inset-0` on the title link).
- **Why this fix:** Fitts's law. People tap anywhere on a card.

### B27 · Low · Pay text isn't translated in English mode
- **Actual:** "€5 на час" and "€900 на месец + квартира" stay Bulgarian in EN mode, because the employer types pay as free text.
- **Fix:** store pay as structured fields `{amount_min, amount_max, unit: hour|month|total, extra}` and render them through i18n. Keep the free-text field only for extras.

### B28 · Low · "Premium" vs "Премиум"
- **Where:** `/employers` says "мини на **Premium**" (switch to Premium); `/pricing` says "**Премиум**".
- **Fix:** pick one spelling (Премиум) across the Bulgarian dictionary.

### B29 · Low · Homepage says 15 open positions, /internships says 10
- **Cause:** the homepage counts internships plus entry-level jobs; the board header counts the active tab only.
- **Fix:** label the homepage number "стажове и работа за начинаещи" (internships and entry-level jobs) or show "10 стажа · 5 работни места" (10 internships · 5 jobs).

### B30 · Low · Youth users get silent redirects
- **Actual:** a youth account opening `/billing` lands on `/pricing`, `/listings` lands on `/applications`, and `/listings/new` lands on `/internships`, with no message.
- **Fix:** add a one-line notice, for example "Обявите са за работодатели" (Listings are for employers).

### B31 · Low · Every visible link is prefetched, twice
- **Actual:** loading the homepage prefetches about 20 routes, and each is requested twice with different `_rsc` keys.
- **Fix:** set `prefetch={false}` on footer and list links, and keep prefetching only for the main navigation.
- **Why this fix:** it saves data on mobile, and every prefetch is a server render running in iad1 (B4).

### B32 · Low · Profile page loads its data in a waterfall
- **Where:** [profile/[id]/page.tsx:27-90](../src/app/profile/[id]/page.tsx#L27): profile → path → steps → endorsements → endorsers, one query after another.
- **Fix:** start every independent query in a single `Promise.all`, or replace them with one Postgres view or RPC.

---

## 3. What was tested and works

| Area | Checked | Result |
|---|---|---|
| All 26 routes, signed out | Status, redirects to `/login?next=…`, titles, meta descriptions, one `<h1>` | ✅ (except B8, B11) |
| All routes, signed in, plus detail, apply, profile, invalid-ID pages | Same checks | ✅ (except B8, B10) |
| Phone 390px, dark mode | No horizontal page scroll on any page; layouts hold | ✅ |
| Login | Empty → native validation; wrong password → "Грешен имейл или парола." in `role=alert` in 1.5 s; correct → /dashboard in 3.4 s | ✅ |
| Signup | Role radios, `minLength=8`, required fields; `?role=employer`, `experienced` and `youth` preselect; unknown role → none | ✅ |
| Forgot password | Email validation | ✅ (sending not triggered) |
| Language switch БГ/EN | Cookie persists; every UI string translated | ✅ (except B13, B27) |
| Keyboard | Logical tab order; visible 2px focus outline on every stop | ✅ (except B14) |
| Mobile menu | Opens, Esc closes, closes after navigating, contains all links and the language switch | ✅ |
| Internship search and filters | Keyword, field, city (case-insensitive), quick filters, `<script>` input safely escaped, unknown category ignored | ✅ (except B6, B7) |
| Listing detail | Copy link (clipboard and "Линкът е копиран" live region), save, match percentage, skills to learn | ✅ (except B5, B17) |
| Apply page | Shows what the employer sees; 3000-char limit; AI draft in 2.8 s with "Пише…" busy state | ✅ (except B2, B25) |
| Achievements log | Required title, URL validation, date can't be in the future, save → "Записано.", form resets, edit, delete with "Да, изтрий" confirmation | ✅ |
| Career path | Mark done/undo updates % and dashboard; move disabled at the ends; add, delete with confirmation; adding skills twice doesn't duplicate | ✅ (except B5, B23, B24) |
| Network | Search by name, skill and city, mentor filter, empty state "Никой не е намерен…", invite note max 300 | ✅ |
| Settings | Saves with "Запазено."; empty name blocked | ✅ (except B33) |
| CV | Three starter questions; empty-data error in `role=alert` | ✅ (except B10, B12) |
| 404 page | Friendly copy, link home, real 404 status | ✅ (except B8) |
| Motion | All transitions 150 ms; a `prefers-reduced-motion` rule exists | ✅ |
| Security headers | nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, HSTS | ✅ (except B18) |
| Open Graph / Twitter cards, manifest, favicon | Present and valid | ✅ |

### Not tested, and why
- **Employer, mentor and admin features:** posting and editing listings, the applicant pipeline, `/discover` AI talent search, Stripe checkout, the billing portal and `/admin` verification. The test account is a young person, so these pages correctly redirect it away. They need an employer test account and an admin test account.
- **Actions that reach other people or send email:** submitting an application, sending a connection request, signup confirmation email, password-reset email, messaging. These were left alone on purpose so no real or demo user was contacted. Messaging was also impossible to reach: a young person can only reply, and the account has no conversations.
- **Logout:** not clicked. Supabase's default sign-out ends the account's sessions everywhere, which would have signed you out on your own devices.

---

## 4. UI/UX principles review

Sources: your list, Nielsen's 10 usability heuristics, Laws of UX (Jon Yablonski) and WCAG 2.2 AA. ✅ = followed, ⚠️ = partly, ❌ = missing.

### 4.1 Motion and feedback (your list)

| Principle | Verdict | On the site now | Suggestion |
|---|---|---|---|
| Doherty threshold (response under 400 ms) | ❌ | Save 2.3 s, mark done 3.4 s, settings 3.4 s, all with no instant feedback (B4, B5) | Optimistic UI plus the fra1 region |
| Timing (UI animation under 300 ms) | ✅ | Every transition is 150 ms | Keep it |
| Frequency of use (less animation on frequent actions) | ✅ | Navigation, save and filters are instant swaps | Keep these plain; save motion for rare moments |
| Peak-end rule | ❌ | Finishing a path step, submitting an application or creating a CV has no "moment". The step just changes colour | A short (under 600 ms) check-mark plus progress-ring fill on step done; a success screen after applying ("Кандидатурата е изпратена 🎉" — application sent) with next steps |
| Interruptible motion | ✅ | Nothing blocks input | — |
| Origin awareness | ⚠️ | The mobile menu popover appears from nowhere | Scale the popover in from the top-right, where the menu button is (`transform-origin: top right`, 150 ms) |
| Staggering | ⚠️ | Listing cards and dashboard tiles appear all at once | 30–40 ms stagger on first paint only, never on filter changes |
| Squash and stretch / follow-through | ⚠️ | Not used | Optional: a slight scale-down on button press (`active:scale-[.97]`). Most of the site doesn't need this |
| Anticipation | ⚠️ | AI buttons switch to "Пише…" (Writing…), which is good; Save has no pressed state | Give every submit button a pressed state |
| Secondary action | ⚠️ | "Линкът е копиран" (Link copied) is a nice small touch | Add a heart-fill or bookmark-fill animation to Save |
| Slow in, slow out / arcs | ✅ | Default easing; nothing moves far enough to need an arc | — |
| Rubber banding | ✅ | Native scrolling; the horizontal chip rows scroll natively on iOS | — |
| Exaggeration | ⚠️ | The match % ("0% съвпадение" — 0% match) is plain text | Animate the match ring filling up when it first appears; it's the most motivating number on the page |
| Solid drawing (depth) | ✅ | Cards have borders, soft shadows and gradient avatars; dark mode keeps depth | — |
| Fitts's law | ⚠️ | Buttons are 40–44px (good), but card titles are the only target (B26), the mobile select is 22px (B21) and the settings checkbox is 13px | Make whole cards clickable; use a toggle switch for "visible to employers" |
| Hick's law | ⚠️ | Path page: 7 steps × 5 controls (log, up, down, delete, edit) = 35 controls. The search page shows 12 fields + 5 filters + 2 tabs | Show step controls only on the expanded or active step; collapse quick filters behind a "Филтри" (Filters) button on phones |
| Von Restorff effect | ✅ | The next step is outlined in orange with a "Следва" (Next) badge; the primary CTA is the only filled orange button | — |

### 4.2 Nielsen's 10 heuristics

| # | Heuristic | Verdict | Notes |
|---|---|---|---|
| 1 | Visibility of system status | ⚠️ | Good: AI "Пише…" (Writing…), "Записано." (Saved.), progress %. Missing: save/mark/move pending states (B5), add-skills confirmation (B17) |
| 2 | Match with the real world | ✅ | Plain, warm Bulgarian ("И малките неща се броят" — even small things count); familiar terms |
| 3 | User control and freedom | ⚠️ | Deletes have a confirmation (good); editors have no Cancel or Esc (B23); a double-click undoes Save (B5) |
| 4 | Consistency and standards | ⚠️ | Premium/Премиум (B28), mixed-language path (B13), different "new" rules (B6), 15 vs 10 (B29) |
| 5 | Error prevention | ⚠️ | Date `max` = today and URL validation are good; the CV button is active with no data (B12); signed-in users can reach signup (B9) |
| 6 | Recognition rather than recall | ✅ | Path steps in the achievement form's dropdown; skills to learn listed on each listing |
| 7 | Flexibility and efficiency | ⚠️ | Quick filter chips are good. No shortcuts, no saved searches, and search is narrow (B7) |
| 8 | Aesthetic and minimalist design | ✅ | Clean, generous whitespace, clear type scale. The path page is busy (see Hick's law) |
| 9 | Recognize, diagnose, recover from errors | ⚠️ | Login error is good; blank /cv/print (B10) and silent reset redirect (B11) are not |
| 10 | Help and documentation | ⚠️ | "Как работи" (How it works) exists. No FAQ or contact link in the footer's "Помощ" (Help) column, which only has Settings and My applications |

### 4.3 Laws of UX

| Law | Verdict | Notes |
|---|---|---|
| Jakob's law (work like other sites) | ⚠️ | The job board layout matches what users know. Signed-in users being able to log in again doesn't (B9) |
| Miller's law (chunking) | ✅ | The dashboard is split into small labelled groups; listing detail uses "Накратко" (In short) plus "Подробности" (Details) |
| Tesler's law (someone must absorb complexity) | ✅ | AI absorbs the hard parts: path, CV and letter. Make sure it doesn't absorb them falsely (B2) |
| Goal-gradient effect | ⚠️ | A progress % exists; a 0% start feels flat. Count the profile and onboarding as a free first step so nobody starts at 0% |
| Zeigarnik effect | ✅ | "Следваща стъпка" (Next step) on the dashboard keeps unfinished work visible |
| Serial position effect | ✅ | Primary nav order: Home, Internships, Path; settings and logout last |
| Aesthetic-usability effect | ✅ | Polished visuals earn trust; it also hides the slowness until people click (B4, B5) |
| Law of proximity / common region (Gestalt) | ✅ | Cards group related info; filters sit in one panel |
| Postel's law (accept liberal input) | ⚠️ | City search is case-insensitive (good); keyword search isn't tolerant of language or skill words (B7) |
| Parkinson's law / labour illusion | ✅ | AI shows "Пише…" instead of a frozen button |

### 4.4 Accessibility (WCAG 2.2 AA)

| Criterion | Verdict | Notes |
|---|---|---|
| 1.4.3 Contrast | ⚠️ | Body text and buttons pass in both themes; accent headline words are 2.93:1 (B15) |
| 2.4.1 Bypass blocks | ⚠️ | A skip link exists but doesn't move focus (B14) |
| 2.4.2 Page titled | ⚠️ | Wrong titles on 404 pages (B8) |
| 2.4.7 Focus visible | ✅ | 2px outline on every tab stop |
| 2.5.8 Target size (24px) | ⚠️ | Mobile select 22px (B21); checkbox 13px; inline text links are allowed under the inline exception |
| 3.3.1 / 3.3.3 Error identification and suggestion | ✅ | Native messages plus `role=alert` server errors |
| 4.1.2 Name, role, value | ✅ | Icon-only buttons have `aria-label`s ("Премести … нагоре" — Move … up, "Изтрий …" — Delete …); language buttons use `aria-pressed` |
| 2.3.3 Motion / prefers-reduced-motion | ✅ | A reduced-motion rule is present |
| 3.1.1 / 3.1.2 Language of page and parts | ✅ | `<html lang>` follows the БГ/EN switch; the language buttons carry their own `lang` |

### 4.5 Structure and information architecture
- ✅ **Clear hierarchy:** one `<h1>` per page (except `/log`, which has two: "Запиши постижение" and "Твоят дневник"; make the second an `<h2>`). Breadcrumbs on listing pages.
- ✅ **Empty states teach the next action:** applications, messages, log and network all say what to do and link to it.
- ⚠️ **Footer "Помощ" (Help)** has only two links. Add FAQ, contact, privacy policy and terms; a site for minors that handles personal data needs privacy and terms pages linked from every page and from signup.
- ⚠️ **Signed-in homepage:** the logged-in nav shows "Начало" (Home) linking to /dashboard, while the logo leads to the marketing homepage. Point the logo at /dashboard when signed in so "home" means one place.
- ⚠️ **The path page is long on phones** (about 4,000px for 7 steps). Collapse finished and future steps to their title line and expand only the current one (progressive disclosure).

---

## 5. Suggested order of work
1. **B1** (webhook secret) and **B4** (fra1 region): configuration only, biggest impact.
2. **B2** (honest AI letters) and **B3** (moderation): trust and safety for minors.
3. **B5, B17, B33, B6, B9, B10, B11, B12**: visible behaviour bugs.
4. **B7, B13, B14, B15, B16, B8**: search, language, accessibility, SEO.
5. Everything marked Low, then the motion polish from §4.1 (peak-end moments first).

---

**References:** [Nielsen Norman Group: 10 Usability Heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) · [Laws of UX](https://lawsofux.com/) · [W3C: What's New in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/) · [WebAIM: WCAG 2.2 overview](https://webaim.org/standards/wcag/wcag22)

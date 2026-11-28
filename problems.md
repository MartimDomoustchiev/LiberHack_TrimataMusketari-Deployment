# Отворени проблеми и неща за по-късно

Този файл е само локален (изключен от git през `.git/info/exclude`). Не се качва в GitHub.

## Решения, които чакат
- **Модерация (B3): какво става, ако Gemini не отговаря?**
  Сега: ако речникът не хване нищо и AI е недостъпен, записът се пуска (fail open), за да не се блокира сайтът при паузи на безплатния план.
  Алтернатива: блокиране на записа, докато AI не отговори (по-безопасно, но потребителите не могат да обновяват профила си).
- **Анонимен режим:** скрива името и снимката само в сайта. През API-то на Supabase данните все още се виждат. Ако анонимността трябва да е гаранция, трябва промяна на нивото на базата (колоните се махат от grant-а и се четат през функция). Голяма промяна.

## Production (Vercel / Stripe / домейн) за по-късно
- **B1, Stripe webhook в production:** Stripe Dashboard -> Developers -> Webhooks -> endpoint `https://www.tiketko.top/api/stripe/webhook` (с www, иначе пренасочването се брои за неуспех) със събитията `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. После `STRIPE_WEBHOOK_SECRET` във Vercel -> Environment Variables и нов deploy. Провери и `SUPABASE_SERVICE_ROLE_KEY` да е зададен там.
- **B4, регион:** `vercel.json` има `dub1` (Supabase е в eu-west-1, Ирландия). Влиза в сила при следващия deploy. Ако после преместиш Supabase, смени региона.
- **B20, два пренасочвания:** Vercel -> Domains: гол домейн `tiketko.top` да пренасочва направо към `https://www.tiketko.top` (308).
- Supabase -> Authentication -> URL Configuration: Site URL да е `https://www.tiketko.top`.
- Задай `SITE_URL=https://www.tiketko.top` във Vercel.
- Направи един акаунт админ (виж README, раздел Verification).
- Google Search Console: потвърди домейна (DNS TXT) и подай `/sitemap.xml`.
- Токенът `SUPABASE_ACCESS_TOKEN` в `.env` дава достъп до всички проекти. Изтрий го от supabase.com/dashboard/account/tokens, когато не ти трябва.

## Правни страници (/privacy, /terms)
Текстът е чернова. Попълни:
- администратор на данни (име, адрес)
- контактен имейл
- проверка от юрист (непълнолетни, GDPR, прагът за съгласие в България е 14 г.)

## UX идеи от раздел 4 на QA отчета (не са направени)
- Сгъване на завършените и бъдещите стъпки в пътя (на телефон е около 4000px висок).
- Филтрите в /internships зад бутон „Филтри“ на телефон.
- Старт над 0% прогрес (профилът и регистрацията да броят).
- Анимация на пръстена за съвпадение, стагер при първо зареждане, анимация на „Запази“.
- Показване на контролите на стъпка само на активната стъпка (закон на Хик).

## B2, писма с AI (остатък)
Моделът (gemini flash-lite) понякога още слага „мотивиран/а“ или „готов/а“, въпреки правилото за неутрален род. Не измисля опит. Ако пречи, подмени `GEMINI_MODEL` с по-силен модел или добави проверка след генерирането.

## Модерация: какво е направено и какво не
- Речникът е в `src/lib/moderation-terms.ts` (кратък, внимателно подбран). Допълвай го при нужда, с тест в `tests/moderation.test.ts`.
- AI проверката не е на квота и не се показва на потребителя. При пауза на Gemini текстът минава, ако речникът не е хванал нищо.
- Снимките не се проверяват автоматично. Има бутон „Докладвай“ и в /admin „Премахни снимката“.

## Остатъци от прегледа на кода (малки, не са направени)
- **Правните страници** (/privacy, /terms) съдържат placeholder-и в квадратни скоби (администратор, имейл). Попълни ги ПРЕДИ да качиш на живо.
- **Излизане през GET:** `/auth/signout` е GET (ползва се само вътрешно, когато има акаунт без профил). Друг сайт може да изпрати потребителя там и той да бъде изписан. Нисък риск.
- **Доклади за разговор** не носят текста на съобщенията, а админите не могат да ги четат. Админът вижда само причината и профила.
- **Модерация:** речникът не хваща транслитерация (напр. „kokain“ с латински букви в български контекст се хваща само ако думата е в латинския списък) и не хваща всички форми. AI проверката гледа първите 4000 знака, не е ограничена по честота и при пауза на Gemini пуска текста. Допълвай речника.
- **Снимки:** две едновременни качвания могат да оставят `avatar_path` към изтрит файл (рядко, оправя се с ново качване).
- **Редактори на място:** след „Отказ“ старото съобщение „Запазено“ може да остане; фокусът не се връща при някои премахвания; AI чернова на писмо презаписва текст, написан докато чака.
- **Плащане на английски:** слепени единици („5лв/час“) не се превеждат; големите букви на преведените думи се губят.
- **Език на стъпките:** кратки стъпки само с латиница („HTML“) се броят за английски; след смяна на езика „Добави липсващите умения“ може да добави повторна стъпка на другия език.
- **Смяна на имейл:** използва собствен подписан линк (`src/lib/email-change.ts`), защото линковете на Supabase не се потвърждават при включена „Secure email change“. Линкът важи 1 час и само за влезлия собственик.
- **Миграции:** 10 (търсене) е пусната след 11 и 12; `db:push` ги следи по версия, така че подредбата не пречи.

## Анонимен режим (махнат от Настройки)
Опцията е махната от потребителския интерфейс; остава само „Направи ме видим за работодатели“. Кодът, който крие име и снимка при `is_anonymous` (`src/lib/anonymous.ts` и няколко страници), и колоната в базата още съществуват, но флагът е нулиран за всички (миграция 13) и няма как да се включи. Ако не го връщаме, може да се изтрие изцяло.


## Denislav v3 (profile & jobs): not finished (written 2026-11-28)

Code is in the working tree on branch denislav/v3-profile-jobs, NOT committed. Checks at the end: tsc clean, eslint clean, vitest 1255 passed, next build OK. Nothing was tested in a browser, against the real database or against the real Apify actors.

- ## Denislav v3 (profile & jobs): not finished
- 
- ### All tasks (shared)
- /career and /jobs are not in PROTECTED or NOT_INDEXED in src/lib/routes.ts (Martin). A layout on /career covers the 404 and sign-in redirect for now.
- There is no navigation entry for /career or /jobs in src/components/nav.tsx.
- .env.example lacks APIFY_TOKEN, APIFY_MAX_RUNS_PER_DAY, FEATURE_V3, ENABLE_JOBS_BG and LINKEDIN_TIMEOUT_MS. The manifest share_target reads FEATURE_V3 at build time, so a redeploy is needed.
- The Day 0 contracts do not exist: the code runs on src/lib/compat/contracts-shim.ts and must be switched to the real contracts when Martin's PR lands.
- None of the v3 tables exist in supabase/migrations: linkedin_imports, job_profiles, external_jobs, job_search_runs, job_interests, compat_snapshots. Features degrade to not ready until Martin runs the SQL.
- Q0 to Q6 (scraping rule, educate-me behaviour, chapter levels, CV format, interviewer model, phone app, budget) are still open.
- QA_REPORT.md shows as deleted in git status and nobody has claimed it; restore it with git checkout -- QA_REPORT.md and keep it out of the commit.
- Nothing was run against a real Apify token, a real database, real Gemini or a browser at 390px and 1280px in BG and EN.
- 
- ### DEN-1 LinkedIn import
- Deleting the account does not delete the import yet: the linkedin_imports table does not exist (it needs a user_id foreign key with on delete cascade, an owner-only SELECT policy, url allowed to be empty, plus a check in scripts/rls-test.mjs). The migration check in tests/linkedin-migration.test.ts is skipped until it exists.
- The real Apify actor output shape is unverified; the parser, fixture and the name extraction are tolerant guesses until a Day 0 run.
- /career also shows the import card but has no maxDuration export (it is owned by another area), so the 120 s import can be cut off there. Onboarding has maxDuration 150, but whether the Vercel plan allows it is unconfirmed.
- No global spend cap on LinkedIn scrapes: only 3 attempts per user per day; APIFY_MAX_RUNS_PER_DAY is not applied on this path.
- The name check against the account is soft: a mismatch costs one of the 3 attempts, and a ticked confirm box bypasses it.
- The eq.{} guard on declared_skills is untested against a live database.
- getProfileFacts takes (supabase, userId), not (userId) as in the plan; Martin must be told before writing the CV code.
- The new Bulgarian strings (частен, attempts, thinner, name mismatch) need a native-speaker check.
- 
- ### DEN-2 Compatibility %
- normalizeSkill in src/lib/compat/contracts-shim.ts (Martin's file) returns functions for keys like constructor; it is guarded locally only, the contracts should use Object.hasOwn or a Map.
- compat_snapshots and the job_profiles cache need the Day 0 tables; until then nothing is saved and the progress line is empty.
- Real Gemini output for requirement extraction has not been checked.
- 
- ### DEN-3 Recommended careers
- Choosing a career only records the choice; it does not start a path. Aleksandar's ALE-2 (educateMeForJob, paths.target_job_id) is not in the tree. Replace the body of startPathForJob in src/lib/career/handoff.ts when it lands.
- Pressing Educate me on a role the user already liked can make that role the chosen career, because job_interests has no column to tell the two presses apart (needs Martin or a jobs-area change).
- There is no per-user cap on AI-created shared role rows (needs a migration); it is bounded only by the career_pick quota and the 12-goal cap.
- 
- ### DEN-4 Positions and apply now
- You can probably apply now needs chapter_interviews (Martin). Until that table exists, finished steps alone count.
- The Phase 3 part, one shared background search over the five job sites for the chosen career, is not built.
- The /career and /internships rows were not checked at 390px and 1280px in BG and EN.
- 
- ### DEN-5 Certificates
- All 19 entries in src/data/certificates.json have verifiedAt and verifiedBy null. A person must check each issuer page (PMI returned 403, Adobe skill and level and split, CCNA and A+ levels, Microsoft AI Fundamentals exam name) before merging or enabling FEATURE_V3. Every card says details are not checked yet until then.
- I have it does not store the credential link (skill_evidence has no column) and writes a flat level 80 for every certificate; a per-certificate level needs Martin's decision.
- A well-formed but non-existent credential host is still accepted.
- The certificate and position cards were not seen in a browser.
- 
- ### DEN-6 Job link import
- Educate me for this job does not add the gap chapter: educateMeForJob in src/lib/career/educate.ts answers not-ready until ALE-6 (Aleksandar) lands; Q1 (add a gap chapter or switch paths) is open.
- No APIFY_TOKEN, so no real run has been made. Unconfirmed: dev.bg ad path /company/jobads/<slug>/, jobtiger.bg ad path /obiavi-za-rabota/<slug>-<id>, LinkedIn jobUrl and the startUrls item shape, what zaplata fetchDetails adds, whether startUrls honours maxResults. If they differ, dev.bg and jobtiger.bg link import says paste the text and every LinkedIn item is dropped as unreadable.
- jobs.bg stays opt-in (ENABLE_JOBS_BG); jobs.bg and zaplata.bg do not accept single links and need the text paste. This needs the Q0 decision.
- runs.ts keeps the first item the actor returns for a link without checking it is the pasted ad.
- Salary period symbols /wk and /yr are English-only; a translated period token is needed in cards.ts and job-card.tsx.
- job_search_runs needs separate nullable keyword and url columns, a status that allows running, done and failed, and result_ids as uuid[]; job_interests.liked_at must be nullable; external_jobs.url must be unique.
- Pasted jobs are saved as source role with a content key in job_profiles.url (a deviation from url null); pasting the same text again spends AI quota and overwrites the saved requirements.
- A saved link whose ad is not found still adds nothing new, but 30-day retention of ads needs a daily cron route plus a first-seen column (Martin).
- 
- ### DEN-7 Job search
- Needs the job_search_runs and external_jobs tables and APIFY_TOKEN before any search can run.
- Per-user and global run limits are best effort over REST; two requests in the same millisecond can both pass. An atomic SQL function like take_ai_quota is needed from Martin.
- Cards for jobs.bg, jobtiger.bg, zaplata.bg and LinkedIn show no compatibility percent (only dev.bg gives a tech stack), so sorting by compatibility only works for dev.bg and own listings.
- Real actor output field names for all five sites are still unconfirmed fixtures.
- Monthly Apify and Claude budget (Q6) is undecided; the Apify console limit is not set.

### Known small items left on purpose
- src/lib/jobs/runs.ts: a link run keeps the first mapped item without comparing its url with the pasted link. A strict compare could reject real imports while the actors' real url shapes are unverified, so it waits for the Day 0 actor runs.
- src/lib/jobs/pasted.ts: pasting the same text again spends a quota unit and an AI call again; look up the saved profile by pastedJobKey first.
- src/data/certificates.json: all entries are unverified (verifiedAt/verifiedBy null). A person must check each one on the issuer's site before merging or turning FEATURE_V3 on.
- Day 0 (Martin): linkedin_imports and the other v3 tables, /career and /jobs in PROTECTED and NOT_INDEXED, nav entries, .env.example variables (APIFY_TOKEN, APIFY_MAX_RUNS_PER_DAY, FEATURE_V3, ENABLE_JOBS_BG), an atomic Apify run cap, a daily cron for the 30-day ad cleanup, execution.md section 4 still says no scraping.
- jobs.bg stays off unless ENABLE_JOBS_BG=1: its actor gets past bot protection, a separate rule that needs a team decision.


## What Martin still has to do for Denislav's part (profile & jobs)

My code (branch denislav/v3-profile-jobs, commit bb72e68) is finished but cannot work until these are done. All are in Martin's files or need Martin to run them.

### 1. Day 0 contracts and the core migration (`supabase/migrations/20261129000018_v3_core.sql` and up)
- Create the tables from PARALLEL_PLAN.md section 3 with RLS and the exact column names: `linkedin_imports`, `skill_evidence`, `job_profiles`, `compat_snapshots`, `external_jobs`, `job_search_runs`, `job_interests`. Users read only their own rows (job_profiles is readable by any signed-in user); writes go through the service role.
- `linkedin_imports`: user_id uuid not null references auth.users(id) on delete cascade (this is the "deleting an account deletes the import" rule), owner-only SELECT policy, no user write policy, `url` may be '', raw and facts jsonb, fetched_at.
- `job_interests` needs a unique index on (user_id, job_profile_id); `job_profiles.url` unique; `external_jobs.url` unique; `job_search_runs` indexed by (user_id, started_at).
- Run it on the hosted DB (`npm run db:push`), add RLS checks to `scripts/rls-test.mjs`.
- Replace `src/lib/compat/contracts-shim.ts` with the real `src/lib/contracts/**`: switch the imports (about 15 files), and make `normalizeSkill` use `Object.hasOwn` or a Map (the shim returns non-strings for "constructor" and "__proto__").
- Do NOT stub over my real `getProfileFacts` (`src/lib/linkedin/facts.ts`), `CompatBar`, `PositionsSection`, `CertificatesSection` and `LinkedInImportCard`.

### 2. Shared files only Martin edits
- `src/lib/routes.ts`: add `/career` and `/jobs` to PROTECTED and NOT_INDEXED (today only the pages' own guards protect them, and a signed-out visitor is sent to /login without ?next=).
- `src/components/nav.tsx`: nav entries for /career and /jobs behind the flag.
- `.env.example`: add `FEATURE_V3`, `APIFY_TOKEN`, `APIFY_MAX_RUNS_PER_DAY`, `LINKEDIN_TIMEOUT_MS` if used, and `ENABLE_JOBS_BG` (commented, opt-in).
- Vercel env vars: `FEATURE_V3` (off in production until Demo 3), `APIFY_TOKEN`, `APIFY_MAX_RUNS_PER_DAY`; set a monthly spending limit in the Apify console. Confirm the Vercel plan allows maxDuration 150 s (onboarding and /career page) or lower the LinkedIn timeout.
- `src/lib/i18n/dictionaries.ts`: nothing needed from me (the career strings are read through `getCareerT()`).

### 3. Decisions and rules
- Q0: update `execution.md` section 4 ("no scraping of other job sites"), which my code now contradicts after the team agreed to use Apify.
- jobs.bg: its actor gets past bot protection, which `execution.md` forbids separately. The source stays OFF unless `ENABLE_JOBS_BG=1`; decide as a team.
- Q6: the monthly budget for Claude and Apify.

### 4. Code only Martin can write
- An atomic SQL function for the Apify run caps (like `take_ai_quota`): the per-user and global caps are best effort over REST, and the LinkedIn path has no global cap.
- A daily cron route that calls `deleteJobsFetchedBefore` so scraped ads are deleted after 30 days (today cleanup only runs during a search or link import).
- Optionally a column for the certificate credential URL in `skill_evidence` (the "I have it" button validates the link but cannot store it).

### 5. Needs another person
- Aleksandar: the real `educateMeForJob` (ALE-6) and the path pipeline (ALE-2, `paths.target_job_id`); my `src/lib/career/educate.ts` and `startPathForJob` in `src/lib/career/handoff.ts` are stubs and the buttons show "not available yet" until then.
- A person must verify every entry in `src/data/certificates.json` on the issuer's site and fill `verifiedAt` and `verifiedBy`.
- Day 0 Apify spikes: run each actor once with a real token (and one consenting teammate's profile for LinkedIn) to confirm the real output field names and URL shapes, then correct the mappers.

# OneForAll v3: who does what (Aleksandar, Martin, Denislav)

For **Aleksandar, Martin and Denislav, and each person's Claude Code**. Read §0–§4 and your own section in §5 before you change anything.

> **Status: proposal (2026-11-28).** All three confirm the split in §1 before anyone starts.
> This file adds to `execution.md`; it doesn't replace it. That file's git workflow (§3), hard rules (§4) and
> PR checks (§5) still apply. Where this file differs, it says so. If pitch tasks from `execution.md` are
> still open, finish them first.

---

## 0. What we are building

### The 13 features

| ID | Feature | Who | Phase |
|---|---|---|---|
| F1 | **Career path from OpenAlex + Claude.** OpenAlex collects source material for the lessons; the Claude API writes the whole path (chapters → steps → lessons + exercises) | Aleksandar | 1 |
| F2 | **LinkedIn import** with the Apify actor `apimaestro/linkedin-profile-full-sections-scraper` | Denislav | 1 |
| F3 | **Ask AI during a lesson or exercise** (Gemini key) | Aleksandar | 2 |
| F4 | **One AI mentor.** After every lesson and exercise it analyses how you did. Every exercise ends with a **review test** that sums up what you didn't understand and explains it as you go | Martin | 1–2 |
| F5 | **Voice control** for lessons and exercises. Stop, come back later, and it **resumes where it stopped** | Aleksandar | 3 |
| F6 | **CV download in the standard format** (Europass), as an **editable** DOCX and a text PDF (never a picture of the CV) | Martin | 1 |
| F7 | **Compatibility %** for the target job, shown right after the LinkedIn import and **rising as you learn** | Denislav (engine written by Martin on Day 0) | 1 |
| F8 | **A critical AI interviewer at the end of each chapter** (e.g. the "to Junior dev" chapter) | Martin | 2 |
| F9 | **Recommended careers** from your LinkedIn profile, clearly showing your **strengths** | Denislav | 1 |
| F10 | **Recommended internships/positions** by experience; after a finished chapter, **"you can probably apply now"** positions | Denislav | 2 |
| F11 | **Recommended certificates**: only very popular, 100% official ones (e.g. Google AI Essentials) | Denislav | 2 |
| F12 | **Job link import.** Paste a job link from jobs.bg, dev.bg, jobtiger.bg, zaplata.bg or LinkedIn; that site's scraper reads it; you see a compatibility bar and **"Educate me for this job"** | Denislav (+ Aleksandar for the path part) | 3 |
| F13 | **Job search runs all five job scrapers** with the user's keyword and merges the results | Denislav | 3 |

### The user journey (also the demo)
1. Sign up → paste your LinkedIn URL → the profile is imported (F2).
2. Recommended careers with your strengths (F9) and a compatibility % for each (F7) → pick one.
3. Claude builds the path in chapters ("To your first internship", "To Junior", …), each with steps, lessons and exercises grounded in OpenAlex (F1).
4. Lesson (read it or listen to it, F5) → ask AI (F3) → exercise → mentor analysis + review test (F4) → the compatibility % goes up (F7).
5. End of the chapter → critical interviewer (F8) → passed → "you can probably apply now" positions (F10) and certificates worth getting (F11).
6. Download the CV (F6). Search jobs on jobs.bg, dev.bg, jobtiger.bg, zaplata.bg and LinkedIn at once, or paste a link → "Educate me for this job" (F12, F13).

---

## 1. Who does what

| | **Aleksandar** | **Martin** | **Denislav** |
|---|---|---|---|
| Area | Learning: path, lessons, exercises, tutor, voice | Coach + integration: mentor, interviewer, CV, contracts, DB, merges | Profile & jobs: LinkedIn, compatibility, recommendations, job scrapers |
| Features | F1, F3, F5, the path page and the lesson/exercise player, the path part of F12 | **Day 0 contracts**, F4, F6, F8, merging, SQL, phone-app parity | F2, F7, F9, F10, F11, F12, F13 |
| Task ids (§5) | `ALE-1` … `ALE-6` | `MAR-0` … `MAR-5` | `DEN-1` … `DEN-7` |
| Branch prefix | `alex/…` | `martin/…` | `denislav/…` |
| Migration numbers | `…000050`–`…000059` | `…000018`–`…000049` | `…000070`–`…000079` |
| Strings file (BG + EN) | `src/lib/i18n/learn.ts` | `src/lib/i18n/coach.ts` | `src/lib/i18n/career.ts` |

Migration files are named `<YYYYMMDD><6-digit number from your range>_<what>.sql`, using the date you write it, e.g. `20261130000051_lesson_voice.sql`.

### Files each person owns
Only edit your own files. If you need a change in someone else's files, ask in your PR or the team chat, or build against the stub.

**Aleksandar**
- `src/app/path/**` (chapters view), `src/app/learn/**` (lesson + exercise player), `src/components/learn/**`
- `src/app/actions/learn.ts`, `src/app/api/learn/tutor/route.ts` (streaming chat)
- `src/lib/learn/**` (path pipeline, lesson content, voice helpers), `src/lib/openalex/**`, `src/lib/ai/claude.ts`
- `tests/learn-*.test.ts`

**Martin**
- `src/lib/contracts/**`. After Day 0, changes here need a PR approved by all three.
- `src/app/interview/**`, `src/components/coach/**`, `src/app/actions/coach.ts`, `src/lib/coach/**`
- CV: `src/app/cv/**`, `src/app/api/cv/export/route.ts`, `src/lib/cv-export/**`, `src/lib/ai/cv.ts`, `src/app/actions/cv.ts`
- As before: `supabase/**`, `scripts/**`, `mobile/**`, `vercel.json`, `src/proxy.ts`, `src/lib/routes.ts`, the quiz server and the app bridge
- `tests/coach-*.test.ts`, `tests/cv-export-*.test.ts`

**Denislav**
- `src/app/onboarding/**`, `src/components/dream-picker.tsx`
- `src/app/career/**` (new hub: compatibility, recommended positions, certificates), `src/app/jobs/**` (search, paste a link, job detail)
- The "Recommended for you" / "You can probably apply now" rows in `src/app/internships/page.tsx`
- `src/lib/apify/**` (one Apify client for all six actors), `src/lib/linkedin/**`, `src/lib/compat/**`, `src/lib/jobs/**` (one source file per job site), `src/lib/certificates/**`, `src/data/certificates.json`
- `src/app/actions/career.ts`, `src/app/api/jobs/**` (search polling), `src/components/career/**`
- `tests/jobs-*.test.ts`, `tests/linkedin-*.test.ts`, `tests/compat-*.test.ts`

**Shared files.** Martin touches these once in the Day 0 PR. After that, only add lines and say so in the PR:
- `src/lib/i18n/dictionaries.ts`: one import line per person
- `src/components/nav.tsx`: new nav entries, behind the flag
- `src/lib/routes.ts`: `/learn`, `/interview`, `/career`, `/jobs` added to `PROTECTED`
- `.env.example`: new variable names
- `package.json`: Day 0 adds `docx`. ALE-1 supplies `@anthropic-ai/sdk`. Ask first for anything else.
- `src/app/manifest.ts`: Denislav adds `share_target` in Phase 3

---

## 2. Day 0: contracts first (about half a day, before the work splits)

The goal is one merged PR after which all three build against the same types, tables and stubs, using fixtures instead of waiting for each other.

### Martin writes the contracts PR `martin/contracts`
1. **Migration** `20261129000018_v3_core.sql` with every table in §3, plus RLS, grants and RLS checks in `scripts/rls-test.mjs`. Martin runs it on the hosted DB right after the merge (`npm run db:push`).
2. **`src/lib/contracts/`**: the types below, `normalizeSkill`, `skillLevels`, `compatibility` (pure, with tests), `recordSkillEvidence`, `chapterStatus`, and the feature flag `isV3Enabled()` (reads `FEATURE_V3`).
3. **Stubs** that compile and render a placeholder: `educateMeForJob()` (Aleksandar), `getProfileFacts()`, `<CompatBar>` and `<CertificateList>` (Denislav), `<MentorPanel>`, `<ReviewTest>` and `<InterviewGate>` (Martin). Each person replaces only their own stubs.
4. `.env.example` names, nav entries and protected routes behind the flag, one import line per person in `dictionaries.ts`, and an empty strings file for each person.
5. **All new dependencies in one go**, so nobody fights over `package-lock.json` later: `docx` (Martin). Denislav needs none: Apify is called with plain `fetch`. Aleksandar already added `@anthropic-ai/sdk` in ALE-1.

### Meanwhile, Aleksandar and Denislav run spikes (scratch files; nothing merged)
- **Aleksandar:** OpenAlex topics and works for three careers (frontend developer, graphic designer, nurse), then one Claude call that turns them into a path skeleton. Output: `tests/fixtures/v3/path-skeleton.json`, `tests/fixtures/v3/openalex-topic.json` and the prompt that worked.
- **Denislav:**
  - Run the LinkedIn profile actor on one consenting teammate's public profile and write down the real output shape (the actor page doesn't document it). Write the zod parser, then commit an **anonymized** fixture `tests/fixtures/v3/linkedin-profile.json` with a fake name and fake companies. Never commit a real person's data.
  - Run each of the five job actors (table in DEN-6) once with `"junior developer"` and 5 results, and once with a single job URL where the actor takes one. Save the output as `tests/fixtures/v3/jobs-<site>.json`, with LinkedIn's `poster*` (recruiter) fields removed. Write down which actors really open a single job URL: the jobs.bg actor doesn't say it can, and the zaplata.bg one only mentions search URLs.

All three review the contracts PR together (about 30 minutes). After the merge, contracts change only through a PR all three approve.

### Contract sketch (Martin turns this into real code)
```ts
// src/lib/contracts/skills.ts
export type SkillKey = string & { readonly __brand: "SkillKey" };   // "react", "figma", "public-speaking"
export function normalizeSkill(raw: string): SkillKey;              // lowercase, trimmed, synonyms ("ReactJS" -> "react")

export type EvidenceSource = "linkedin" | "achievement" | "lesson" | "exercise" | "review" | "interview" | "certificate";
export type SkillEvidence = { skill: SkillKey; level: number /* 0-100 */; source: EvidenceSource; refId: string | null };

/** One table of levels, so everyone scores evidence the same way. */
export const EVIDENCE_LEVEL = {
  linkedin: 50,        // the LinkedIn parser may raise it for years of matching experience, up to 80
  achievement: 55, lesson: 35, exercise: 60, review: 70, interview: 85, certificate: 80,
} as const satisfies Record<EvidenceSource, number>;
export function skillLevels(evidence: SkillEvidence[]): Map<SkillKey, number>;   // highest level per skill
export async function recordSkillEvidence(userId: string, items: SkillEvidence[]): Promise<void>; // server only

// src/lib/contracts/jobs.ts
export type JobLevel = "intern" | "junior" | "mid" | "senior";
export type JobSourceId = "role" | "listing" | "jobs_bg" | "dev_bg" | "jobtiger_bg" | "zaplata_bg" | "linkedin_jobs";
export type Requirement = { skill: SkillKey; label: string; weight: 1 | 2 | 3 /* 3 = must have */; minLevel: number };
export type JobProfile = {
  id: string; source: JobSourceId; title: string; company: string | null; city: string | null;
  url: string | null; level: JobLevel; requirements: Requirement[];
};
/** One job ad from any site, after that source's mapper (each actor names its fields differently). */
export type ExternalJob = {
  source: Exclude<JobSourceId, "role" | "listing">; sourceJobId: string; url: string; title: string;
  company: string | null; city: string | null; salaryText: string | null; postedAt: string | null;
  description: string | null; techStack: string[];
};

// src/lib/contracts/compat.ts
export type SkillGap = { skill: SkillKey; label: string; have: number; need: number; weight: number };
export type Compat = { percent: number; strengths: { skill: SkillKey; label: string; level: number }[]; gaps: SkillGap[] };
/** percent = sum(weight * min(have / need, 1)) / sum(weight). No AI and no DB, so it is the same everywhere
 *  and rises as soon as new evidence is recorded. */
export function compatibility(levels: Map<SkillKey, number>, job: JobProfile): Compat;

// src/lib/contracts/learn.ts
export type Concept = { tag: string; label: string; skill: SkillKey };
export type LessonSection = { id: string; heading: string; body: string; speakable: string };
export type LessonSource = { openalexId: string; title: string; year: number | null; url: string };
export type ExerciseQuestion = QuizQuestion & { id: string; concept: string };  // QuizQuestion from src/lib/quiz.ts
export type LessonContent = { sections: LessonSection[]; sources: LessonSource[]; concepts: Concept[]; exercise: ExerciseQuestion[] };
export type AttemptResult = { questionId: string; chosen: number; correct: boolean; concept: string };
export type VoicePosition = { mode: "lesson" | "exercise"; sectionId: string; charIndex: number; questionId?: string };

// src/lib/contracts/coach.ts
export function chapterStatus(chapterId: string): Promise<{ stepsDone: number; stepsTotal: number; interviewPassed: boolean; done: boolean }>;

// Functions other people call (owner in brackets; stubs land on Day 0)
// [Aleksandar] educateMeForJob(jobProfileId): Promise<{ ok: true; addedSteps: number } | { ok: false; error: string }>
// [Denislav]   getProfileFacts(userId): Promise<ProfileFacts>   // experience, education, languages, certifications, projects
```

---

## 3. Data model (all in the Day 0 migration)

Every table has RLS on. Users SELECT only their own rows (except `job_profiles`), and writes go only through server code with the service role, like the quiz tables. Once the migration is applied, never edit it; changes go in a new migration in your range. **Nothing existing is renamed or dropped**, so the phone app and the current quiz keep working.

| Table | Written by | Read by | Columns and notes |
|---|---|---|---|
| `linkedin_imports` | Denislav | Denislav, Martin (CV) | user_id, url, raw jsonb, facts jsonb (`ProfileFacts`), fetched_at. Owner and server only |
| `skill_evidence` | Denislav (linkedin, certificate), Aleksandar (lesson, exercise), Martin (review, interview) | all | user_id, skill, level, source, ref_id, created_at. **The compatibility % is computed from this table** |
| `job_profiles` | Denislav (Aleksandar for the path's target role) | all | source, title, company, city, url (unique), level, requirements jsonb. No personal data, so any signed-in user can read it |
| `paths.target_job_id` (new column) | Aleksandar | Denislav | the job the path aims at |
| `path_chapters` | Aleksandar | Martin, Denislav | path_id, position, level (`JobLevel`), title, goal, test_out bool |
| `path_steps.chapter_id` (new nullable column) | Aleksandar | all | old paths have no chapters and keep working |
| `path_lessons` | Aleksandar | Martin | step_id, position, title, concepts jsonb, lang, content jsonb (`LessonContent`, empty until first opened); unique (step_id, position, lang) |
| `lesson_progress` | Aleksandar | Martin | user_id, lesson_id, status, voice_position jsonb, time_spent_s, replays, updated_at |
| `lesson_attempts` | Aleksandar | Martin | user_id, lesson_id, results jsonb (`AttemptResult[]`), correct, total, xp, created_at |
| `tutor_messages` | Aleksandar | Martin | user_id, lesson_id, role, content, created_at (the mentor reads what you asked) |
| `mentor_reviews` | Martin | Aleksandar (shows it) | user_id, lesson_id, attempt_id, summary, strengths, weak_concepts, next_action |
| `review_tests` | Martin | Martin | user_id, attempt_id, questions jsonb (with explanations), results jsonb, passed |
| `chapter_interviews` | Martin | Denislav (readiness) | user_id, chapter_id, transcript jsonb, scores jsonb, verdict, passed, created_at |
| `compat_snapshots` | Denislav | Denislav | user_id, job_profile_id, percent, day. Draws the "+12% since you started" line |
| `external_jobs` | Denislav | Denislav | source, source_job_id, url (unique), title, company, city, salary_text, posted_at, description, tech_stack, fetched_at, job_profile_id. Job ads from the actors, deleted after 30 days |
| `job_search_runs` | Denislav | Denislav | user_id, source, keyword (normalized) or url, apify_run_id, status, result_ids uuid[], error, started_at, finished_at. One row per actor run; a finished run for the same source and keyword from the last 6 h is reused for every user |
| `job_interests` | Denislav | Denislav, Aleksandar | user_id, job_profile_id, liked_at, educate_requested_at |
| `openalex_cache` | Aleksandar | Aleksandar | key (unique), payload jsonb, fetched_at. Shared across users and service role only; the existing `ai_cache` is per user and expires after 6 h, which is too short here |

---

## 4. Handoffs between people

| From → to | What | Stub or fixture | Real version |
|---|---|---|---|
| Martin → all | contracts, tables, compatibility engine | Day 0 | Day 0 |
| Denislav → Aleksandar | the chosen career as a `JobProfile`, plus the user's skill levels | fixture | Phase 1 |
| Denislav → Martin | `getProfileFacts()` for the CV | Day 0 stub (empty) | Phase 1 |
| Aleksandar → Martin | `lesson_attempts`, `tutor_messages`, `lesson_progress` rows; slots on the lesson page for `<MentorPanel>` and `<ReviewTest>`, and at each chapter's end for `<InterviewGate>` | fixture | Phase 2 |
| Martin → Denislav | interview passed, through `chapterStatus()` | Day 0 | Phase 2 |
| Aleksandar → Denislav | `educateMeForJob()` | Day 0 stub | Phase 3 |
| Aleksandar → Martin | the `useVoice()` hook, so the interviewer can talk (optional) | none | Phase 3 |
| everyone → Denislav | `skill_evidence` rows, so the compatibility % rises | Day 0 | as each part lands |

If you need something before it's ready, build against the fixture or stub. Don't edit someone else's files.

---

## 5. Task lists, with "done when"

### Aleksandar: learning

**ALE-1 Claude and OpenAlex clients** (Phase 1)
- `src/lib/ai/claude.ts`: the official `@anthropic-ai/sdk` with `ANTHROPIC_API_KEY`, through `generateStructured({ task, system, prompt, schema })`. Models come from `CLAUDE_PATH_MODEL` (default `claude-haiku-5-5`, high effort, one call per path) and `CLAUDE_LESSON_MODEL` (default `claude-sonnet-5-5`, many calls, where speed matters). It uses native structured output (`messages.parse` with a zod schema) and server-side refusal fallback (`fallbacks: "default"`). Not `@ai-sdk/anthropic`: these models reject forced tool calls and `temperature`, which AI SDK structured output can send. If Claude fails, the same zod schema goes to the existing Gemini chain (`withModelFallback`), then the caller uses its non-AI fallback. Never a blank page.
- `src/lib/openalex/`: `searchTopics(q)`, `searchWorks(q, topicId)` and `rebuildAbstract(abstract_inverted_index)`. The base URL is `https://api.openalex.org`; send `OPENALEX_API_KEY` as a Bearer header. Cache every response in `openalex_cache` for 30 days, because `search=` calls cost $1 per 1,000 against a $1/day free budget.
- **Done when:** `rebuildAbstract` and the cache key have unit tests, and a dev script prints the topics for "graphic design".

**ALE-2 Path generation v3 (F1)** (Phase 1)
- Input: the target `JobProfile` (from Denislav's career picker, or a typed dream turned into a role profile), the user's skill levels and the site language.
- Pipeline:
  1. **OpenAlex:** one topic search for the career, then up to two works searches per chapter. This builds a source pack of topic descriptions, keywords, and 3–5 works with rebuilt abstracts.
  2. **Claude (path model), one call:** the skeleton. It has 2–4 chapters, each tagged with the nearest `JobLevel`. Each chapter has 3–6 steps, and each step has 3–6 lesson titles with concept tags, the skills it builds and the source ids it uses.
  3. **Server sanitizing:** drop sources that aren't in the pack (the same rule as CV bullets citing achievement ids), clamp lengths, and map skills through `normalizeSkill`.
- Skip what the user already knows. When LinkedIn shows all of a chapter's skills at its level, the chapter gets `test_out = true`: pass its interview (F8) to skip it.
- Save `paths` (with `target_job_id`), `path_chapters`, `path_steps` (with `chapter_id`, so the old step UI and the phone app still work) and `path_lessons` (content empty).
- Lesson content is written **lazily**, the first time a lesson opens, by the lesson model (about 5–15 s), per language. It's cached in `path_lessons.content`. This keeps the first wait short and every call under about 60 s on Vercel. Each lesson also cites the OpenAlex works it used, and unknown ids are dropped.
- `regeneratePath` and the v2 path flow keep working.
- **Done when:** frontend developer, graphic designer and nurse each produce a saved path with chapters; a forged source id is dropped (test); with Claude switched off, you get the Gemini or fallback path.

**ALE-3 Path page with chapters, plus the lesson and exercise player** (Phase 2)
- `/path`: chapters as sections with progress. Inside each chapter: steps, then lessons, unlocked in order. `<CompatBar>` (Denislav) goes at the top, `<CertificateList>` (Denislav) in each chapter and `<InterviewGate>` (Martin) at each chapter's end. A path without chapters renders as today.
- `/learn/[lessonId]`: one section per screen, then the exercise. Reuse the question kinds and pure helpers from `src/lib/quiz.ts`, and the web quiz player components if task A1 from `execution.md` was merged.
- `finishExercise` saves `lesson_attempts` with each question's `concept` and writes `skill_evidence` for the lesson's skills (lesson 35, exercise 60). Then it shows `<MentorPanel>` and `<ReviewTest>` (Martin). Guard against double submits.
- **Done when:** lesson → exercise → mentor slot works end to end at 390 px and 1280 px, in BG and EN.

**ALE-4 Ask AI during lessons and exercises (F3)** (Phase 2)
- A side panel (a bottom sheet on phones), "Попитай AI / Ask AI", on lesson and exercise screens. A streaming route, `src/app/api/learn/tutor/route.ts`, calls Gemini through the existing `getModels()` fallback, with `takeAiQuota(…, "tutor")`.
- Context: the current section or question and the lesson's concepts. **During an exercise it gives hints, not the answer.** The correct option index is never sent to the model before the user presses Check.
- Each message is saved in `tutor_messages` for the mentor. User input has a length cap and is treated as data, never as instructions.
- **Done when:** a test shows the prompt builder never includes the answer before Check, and the quota message appears when the quota is used up.

**ALE-5 Voice control with resume (F5)** (Phase 3)
- A `useVoice()` hook in `src/components/learn/voice/` reads `sections[].speakable` with the browser's `speechSynthesis` (bg-BG or en-US voice) and tracks `charIndex` from `boundary` events.
- Voice commands use `SpeechRecognition` where the browser has it (Chrome, Edge, Safari): "пауза / pause", "продължи / continue", "повтори / repeat", "следващ / next", "назад / back", answers "А, Б, В, Г" or "first, second…", and "вярно / невярно". Every command also has a button.
- **Resume:** on pause, on leaving the page, or on closing the tab, save the `VoicePosition` to `lesson_progress.voice_position` (debounced) and to localStorage. On return, "Продължи оттам, докъдето стигна / Resume where you stopped" starts at the beginning of the sentence that holds `charIndex`, in the saved section or exercise question.
- If there's no Bulgarian voice: spike Gemini TTS with the existing key (audio per section, cached). If that isn't good enough, show "No Bulgarian voice on this device" and offer English.
- Firefox has no speech recognition, so it gets playback controls only.
- **Done when:** after a pause in the middle of section 3 and a reload, Resume starts at that sentence. The sentence-start helper and the BG/EN command parser have tests.

**ALE-6 Extend the path for a job (the path part of F12)** (Phase 3)
- The real `educateMeForJob(jobProfileId)`:
  - **No path yet:** build a full path for that job (ALE-2).
  - **Path exists:** add one chapter, "Пропуските за <job> / Gaps for <job>", built only from `compatibility().gaps` and inserted before the next unfinished chapter. See question Q1.
- **Done when:** a job with 3 gaps adds a chapter that covers exactly those 3 skills.

### Martin: coach + integration

**MAR-0 Day 0 contracts** (see §2)

**MAR-1 The AI mentor (F4)** (Phase 1 against fixtures; wired up in Phase 2)
- **One mentor persona everywhere**, with one name and one avatar (we suggest the phone app's fox). It is calm and specific and uses the informal "ти". It's defined once in `src/lib/coach/persona.ts`.
- **After a lesson** the input is time spent and replayed sections (from `lesson_progress`) and the questions the user asked the tutor (`tutor_messages`). **After an exercise** it also gets the results per concept.
- Output (zod): a summary, strengths, weak concepts and one next action. Weak-concept tags must exist in the lesson's `concepts`; the server drops others. It uses Gemini through the existing helpers with `takeAiQuota(…, "mentor")`, runs once per attempt and is saved in `mentor_reviews`.
- `<MentorPanel>` shows it. The non-AI fallback is built from the results alone: "Ти отговори вярно на 4 от 6. Прегледай: …"
- **Done when:** a forged weak-concept tag is dropped (test), and the fallback works with the AI off.

**MAR-2 Review test at the end of every exercise (F4)** (Phase 2)
- After the mentor panel comes a short test of 3–6 questions. It covers only the concepts the user got wrong in this exercise, plus concepts still weak from earlier lessons in the same step.
- **It explains while it tests.** Each question opens with a 2–3 sentence recap ("Да припомним / Quick recap"), then asks. A wrong answer shows a second, different explanation and a new question on the same concept.
- Questions and explanations come from the AI, based only on that lesson's content (no new facts). The pure selector `pickReviewConcepts(attempts)` has tests.
- Each concept answered correctly in the review adds `skill_evidence` (review, 70). With no mistakes there's no test, just "Чисто! / Clean run".
- **Done when:** an exercise with 2 wrong concepts produces a test on exactly those 2 (plus the earlier weak ones), each with an explanation.

**MAR-3 Critical interviewer at the end of each chapter (F8)** (Phase 2)
- `/interview/[chapterId]` opens when every step in the chapter is done, or straight away when the chapter has `test_out`. It's a realistic, **critical** interviewer for the chapter's level and target job:
  - 8–12 questions mixing technical, scenario and behavioural ones
  - follow-ups on vague answers
  - buzzwords aren't accepted, and there's no praise by default
- It ends with a score per chapter skill (0–100), a verdict (`passed` / `not yet`) and 3 concrete things to improve, each linked to a lesson. The pass rule lives in contracts: an average of at least 70 and no skill under 50.
- Results are saved in `chapter_interviews`. A pass marks the chapter done, adds `skill_evidence` (interview, 85) for the chapter's skills and unlocks Denislav's "you can probably apply now". One try per 12 hours.
- Text first. In Phase 3, voice comes through Aleksandar's `useVoice()`.
- Model: Gemini through the existing helpers. If it's too soft in testing, switching to Claude (`CLAUDE_LESSON_MODEL`) is a one-line change. See question Q4.
- **Done when:** a weak transcript fixture gets `not yet` with reasons and a strong one gets `passed`; scores outside 0–100 and unknown skills are dropped (test).

**MAR-4 CV download in the standard format (F6)** (Phase 1)
- **Format:** the Europass layout, the CV format Bulgarian employers and institutions know best. It has personal information (optional photo), work experience, education and training, languages (the CEFR grid; the user fills in the levels), digital skills, certificates and projects/achievements. Data comes from `cvs`, `getProfileFacts()` (LinkedIn experience, education, languages, certifications) and achievements.
- **One data model, `CvDocument`, with two outputs:**
  - **DOCX** (the `docx` package), built from real Word structures: headings, paragraphs, lists, a borderless table for the Europass two-column grid, and the photo as an inline picture. **No text boxes, no text inside images, no screenshots**, so the photo and layout never lock the text: everything opens and can be edited in Word, Google Docs and LibreOffice.
  - **PDF with real, selectable text**, from the existing `/cv/print` page (browser print), restyled to the same layout. Never canvas or screenshot to PDF.
- `GET /api/cv/export?format=docx`: signed in, own CV only, `Content-Disposition: attachment`.
- **Done when:** the DOCX opens in Word, Google Docs and LibreOffice and every line can be edited; all the PDF's text can be copied out; a test unzips the DOCX and finds the name and one bullet as text in `word/document.xml`.

**MAR-5 Integration** (all phases)
- Review and merge PRs with "Create a merge commit" (the Vercel Hobby rule in `execution.md`). Run migrations on the hosted DB. Add the Vercel env vars: `ANTHROPIC_API_KEY`, `CLAUDE_PATH_MODEL`, `CLAUDE_LESSON_MODEL`, `OPENALEX_API_KEY`, `APIFY_TOKEN`, `APIFY_MAX_RUNS_PER_DAY`, `FEATURE_V3`. Keep `main` green.
- Phase 3: make `weekly_league()` count exercise XP from `lesson_attempts`.
- Phase 3: phone-app parity (chapters on the map, v3 lessons, the mentor) through the bridge (`src/app/api/mobile/**`), once the web version is stable.

### Denislav: profile & jobs

**DEN-1 LinkedIn import (F2)** (Phase 1)
- A new onboarding step, "Добави LinkedIn профила си / Add your LinkedIn profile". It's optional and can be skipped. It has a URL field and a consent line ("We read your public profile once to suggest careers and build your path").
- First build `src/lib/apify/`: `runSync(actor, input, timeoutMs)` for one-off runs, plus `startRun`, `getRun` and `getItems` for the job searches (DEN-6, DEN-7). It uses one `APIFY_TOKEN`, sent in the `Authorization` header.
- Server action:
  - Accept only `linkedin.com/in/<username>` URLs and take the username from it.
  - Call Apify: `POST https://api.apify.com/v2/acts/apimaestro~linkedin-profile-full-sections-scraper/run-sync-get-dataset-items` with the body `{ "usernames": [username], "includeEmail": false }`. Send `APIFY_TOKEN` in the `Authorization` header, never in a URL or a log.
  - Allow up to 120 s, with a calm loading line: "Чета профила ти… / Reading your profile…".
- Parse with zod (shape from the Day 0 spike) into `ProfileFacts`: headline, location, experience (title, company, from, to, description), education, skills (with endorsement counts), languages, certifications and projects.
  - Save the raw and parsed versions in `linkedin_imports`.
  - Fill empty profile fields (headline, city, declared skills) only when the user hasn't set them.
  - Write `skill_evidence` (linkedin): 50, raised by years of matching experience and endorsements, up to 80.
- **Limits:** one import per user per day (about $0.01 per profile), and only the user's own profile.
- **Fallbacks:** if the actor fails or the profile is private, offer "Качи LinkedIn PDF / Upload your LinkedIn PDF" (LinkedIn → More → Save to PDF), which Gemini parses into the same `ProfileFacts`. Or skip and type a dream, as today.
- **Done when:** the fixture parses (test), a second import within a day is refused, and deleting the account deletes the import (cascade).

**DEN-2 Compatibility % (F7)** (Phase 1)
- Take over the compatibility engine from Day 0, with its tests. Tuning changes go in a PR to all three.
- `extractRequirements(text | role)` → `Requirement[]` with Gemini, once per job, cached on `job_profiles`. Skills are normalized; weight 3 means must have.
- `<CompatBar>`: the big %, "+N% откакто започна / +N% since you started", strengths and the top gaps. It appears after the LinkedIn import for each recommended career, on `/path` (the target job), and on every job card and job page.
- Recompute on every read from `skill_evidence` (pure and fast). Write `compat_snapshots` at most once a day per job, for the progress line on `/career`.
- For v3 pages it replaces the simple `skillMatch` in `src/lib/listings.ts`. Leave the old function for the existing pages.
- **Done when:** adding exercise evidence for a gap skill raises the % on the next page load (test with fixtures); a job with no requirements shows no bar instead of 0%.

**DEN-3 Recommended careers with strengths (F9)** (Phase 1)
- After the import, Gemini suggests 5–8 roles that fit the profile (plus the dream, if one was typed). Each becomes a role `JobProfile`, and the list is sorted by `compatibility()`.
- Each card shows the title, the level, the compatibility %, "Твоите силни страни / Your strengths" (the top 3 matched skills with their evidence, e.g. "3 г. React в Acme (LinkedIn)") and the main gaps.
- Choosing a card sends its `job_profiles` id to Aleksandar's path generation (ALE-2). Typing your own dream still works; it becomes a role profile too.
- **Done when:** a server-side test shows the strengths only list skills that exist in the profile.

**DEN-4 Recommended positions and "you can probably apply now" (F10)** (Phase 2)
- Our own `listings` (and external jobs from Phase 3), each with a cached `JobProfile`, ranked by compatibility for this user.
- "Вероятно вече можеш да кандидатстваш / You can probably apply now" appears when the chapter matching the listing's level is done (`chapterStatus().done`) and compatibility is at least 70%. An internship needs the first chapter tagged `intern` or above; a junior job needs one tagged `junior`.
- Phase 3: when someone picks a target career, one background search across all five job actors for that title fills this list with real Bulgarian job ads too. It's shared by everyone with the same target and runs at most once a day.
- Shown on `/career` and as a row on `/internships`.
- **Done when:** finishing chapter 1 (fixture) moves matching internships into the "you can probably apply now" row.

**DEN-5 Recommended official certificates (F11)** (Phase 2)
- A **curated catalog in the repo**, `src/data/certificates.json`. It lists only widely recognised certificates from the issuing organisation itself. Examples to check: Google AI Essentials and the Google Career Certificates, Microsoft role-based certifications, AWS Certified Cloud Practitioner, Cisco CCNA, CompTIA A+, PMI CAPM, Adobe Certified Professional, Cambridge English.
  - Each entry has the issuer's official URL, skills, level, price and language.
  - A person checks every entry on the issuer's site before merging (`verifiedAt`, `verifiedBy`).
- **The AI only picks and ranks from the catalog**, using the user's gaps and current chapter. Ids that aren't in the catalog are dropped, so it never invents a certificate or a link.
- "Имам го / I have it" with the credential URL adds `skill_evidence` (certificate, 80).
- **Done when:** a test shows an AI answer with an unknown certificate id is dropped, and a test checks every catalog URL against an allowlist of issuer domains.

**DEN-6 Job link import and "Educate me for this job" (F12)** (Phase 3)
- **The five job actors.** All are called through `src/lib/apify/` with the same `APIFY_TOKEN`. Each site gets one file in `src/lib/jobs/sources/`: `{ id, actor, matches(url), searchInput(keyword), urlInput(url) | null, toExternalJob(item) }`. Adding another site later means adding one file. Field names below are from the actor pages; the Day 0 runs confirm them.

| Site | Actor | Keyword search input | Single job link | Useful output fields | Notes |
|---|---|---|---|---|---|
| jobs.bg | `studio-amba/jobs-bg-scraper` | `searchQuery`, `location`, `language: "bg"`, `maxResults`, `includeDetails` | not documented: check on Day 0, otherwise paste the text | `jobTitle`, `company`, `location`, `salary` (one string), `jobDescription`, `requirements`, `url`, `sourceId` | Its page shows **50% of runs succeeding**. It gets past jobs.bg's Cloudflare/DataDome check through Bright Data. Treat it as the least reliable source |
| dev.bg | `unfenced-group/devbg-scraper` | `searchQuery`, `location` (slug, e.g. `sofiya`), `maxResults`. **Set `seniority: ""` and `workMode: ""`**: they default to "5+ години опит" and "hybrid" | `startUrls` (the search filters are then ignored) | `title`, `companyName` (only with `fetchDetails`), `locations[]`, `workMode`, `seniority`, `techStack[]`, `description`, `url` | No salaries. `techStack` gives requirements without an AI call |
| jobtiger.bg | `unfenced-group/jobtiger-bg-scraper` | `searchQuery`, `maxResults`; optional `region` (numeric id), `worktimes`, `joblevels` | `startUrls` (job detail URLs) | `title`, `company`, `city`, `salaryMin`, `salaryMax`, `salaryCurrency`, `salaryPeriod`, `description` (with `fetchDetails`), `postedAt`, `url` | |
| zaplata.bg | `unfenced-group/zaplata-bg-scraper` | `searchQuery`, `maxDaysOld`, `maxResults`, `skipReposts: true` | only search URLs are documented: check on Day 0 | `title`, `company`, `location`, `publishDate`, `url` | The documented output has no description; check what `fetchDetails: true` adds |
| LinkedIn Jobs | `bebity/linkedin-jobs-scraper` | `titles: [keyword]`, `locations: ["Bulgaria"]`, `rows`; optional `publishedAt`, `experienceLevels`, `workTypes` | `startUrls` with `linkedin.com/jobs/view/<id>`, `maxRowsPerUrl: 1` | `title`, `companyName`, `location`, `description`, `experienceLevel`, `workType`, `salaryMin`/`salaryMax`, `publishedAt`, `jobUrl`, `applyUrl` | The most used of the five (about 50,000 users, 4.45★). Drop the `poster*` (recruiter) fields straight away; never store them |

- **Flow:**
  1. `/jobs` has "Постави линк към обява / Paste a job link". The link's host picks the source. An unknown site, or a source that can't open single links, shows "Постави текста на обявата / Paste the job text instead".
  2. If the URL is already in `external_jobs` and less than 24 h old, use it. Otherwise start one actor run with `urlInput(url)` and show "Чета обявата… / Reading the job post…" while the page polls; a one-job run takes roughly 10–40 s.
  3. `toExternalJob` → `external_jobs` → requirements (dev.bg's `techStack` directly, otherwise `extractRequirements` on the description) → `JobProfile`.
  4. The job page shows the compatibility bar, strengths, gaps and the button **"Подготви ме за тази работа / Educate me for this job"**, which calls Aleksandar's `educateMeForJob()`.
- On phones, add `share_target` to `manifest.ts` so a link can be shared from the phone's browser to the site (Android). A share action in the Expo app comes later (Martin, Phase 3).
- **Done when:** each site's fixture maps to `ExternalJob` (one test per source); a link from each site that supports single links gives a job page with the bar; the button adds the gap chapter.

**DEN-7 Search across all five job sites (F13)** (Phase 3)
- A search on `/jobs` starts one run per source at the same time, 20 results each (`maxResults`, or `rows` for LinkedIn). An actor run takes 20–60 s, so the search can't make the page wait:
  1. `POST` the search. For each source, reuse a finished `job_search_runs` row with the same source and keyword from the last 6 h, or start a new Apify run (asynchronous) and save its run id.
  2. The page polls `GET /api/jobs/search/<id>` every few seconds. The server asks Apify for each run's status. When a run finishes, the server reads its dataset, maps the items, saves them in `external_jobs` and marks the row done.
  3. Results appear site by site as they arrive. They're merged, deduplicated by URL or by title + company (the same ad is often on several sites) and sorted by compatibility. Each card names its site. A failed or slow source shows "dev.bg не отговори / dev.bg didn't answer" without hiding the others.
- Our own `listings` are a sixth source, answered straight from the DB.
- **Cost:** about $1–1.5 per 1,000 results, so a full search (5 × 20 results) is around 15 cents and a cached one is free. Limits: 10 new searches per user per day, a global cap on runs per day (`APIFY_MAX_RUNS_PER_DAY`) and a monthly spending limit in the Apify console.
- **Done when:** with one source failing and one timing out (mocked), the other results still show, and a second identical search within 6 h starts no new runs (test).

---

## 6. Phases and sync points

| Phase | Aleksandar | Martin | Denislav | Sync at the end |
|---|---|---|---|---|
| **0** (Day 0) | OpenAlex + Claude spike | MAR-0 contracts PR, core migration | Apify + job-actor spike, fixtures | Review the contracts together; Martin runs the migration |
| **1** | ALE-1, ALE-2 | MAR-4 CV export, MAR-1 mentor against fixtures | DEN-1, DEN-2, DEN-3 | **Demo 1:** LinkedIn → recommended careers with % → pick one → path with chapters |
| **2** | ALE-3, ALE-4 | MAR-1 wired up, MAR-2, MAR-3 | DEN-4, DEN-5 | **Demo 2:** lesson → ask AI → exercise → mentor + review test → % rises → interview → "you can probably apply now" → CV download |
| **3** | ALE-5, ALE-6 | league XP, phone-app parity, voice for the interviewer | DEN-6, DEN-7 | **Demo 3:** the whole journey plus search and link import across all five job sites; `FEATURE_V3` turned on in production |

At each sync (about 30 minutes): everyone rebases on `main`, walks through the demo on a Vercel preview with the flag on, and lists what broke. No phase ends with a red `main`.

---

## 7. External services

| Service | Used by | Used for | Env vars | Cost and limits | Notes |
|---|---|---|---|---|---|
| **Claude API** | Aleksandar | path skeleton (F1), lesson content | `ANTHROPIC_API_KEY`, `CLAUDE_PATH_MODEL` (default `claude-haiku-5-5`, high effort, one call per path), `CLAUDE_LESSON_MODEL` (default `claude-sonnet-5-5`) | billed per token: the skeleton once per path, content once per lesson per language | through the official `@anthropic-ai/sdk` (`src/lib/ai/claude.ts`), with zod schemas shared with the Gemini fallback |
| **OpenAlex** | Aleksandar | source material for lessons | `OPENALEX_API_KEY` (free, optional) | With a free key: $1/day budget; `search=` costs $1 per 1,000 calls (about 1,000 searches a day); lookups by id are free; 30 requests/s. Without a key the budget is about 10× smaller | Register the key with a team address, not a personal one. Abstracts come as `abstract_inverted_index` and must be rebuilt. OpenAlex covers research papers: good for topic structure and "further reading", weak for hands-on tool tutorials. So Claude writes the lesson and cites OpenAlex where it fits |
| **Apify: LinkedIn profile** (`apimaestro/linkedin-profile-full-sections-scraper`) | Denislav | LinkedIn import (F2) | `APIFY_TOKEN` | from $10 per 1,000 profiles (about 1 cent each) | No LinkedIn login or cookies needed. Input: `usernames` (array), `includeEmail`, `locale`. Output field names aren't documented, hence the Day 0 spike |
| **Apify: five job actors** (jobs.bg, dev.bg, jobtiger.bg, zaplata.bg, LinkedIn Jobs; table in DEN-6) | Denislav | job search and job links (F10, F12, F13) | the same `APIFY_TOKEN`, `APIFY_MAX_RUNS_PER_DAY` | about $1.00–1.49 per 1,000 results (the pages contradict themselves on exact prices, so check before paying); 100 results take under a minute | Apify's page says new accounts get $5 of free credit a month. Four of the five are small community actors with a handful of users each; LinkedIn Jobs is widely used |
| **Gemini** (existing) | all three | tutor, mentor, review test, interviewer, requirement extraction, career suggestions, LinkedIn-PDF fallback | existing `GOOGLE_GENERATIVE_AI_API_KEY` | free-tier quota, handled by the existing cooldown and fallback | `withModelFallback`, `takeAiQuota` |

`execution.md` §4 says "no new AI provider and no new keys". For v3 this is lifted **only** for Anthropic (F1), OpenAlex and Apify. The same section also says "no scraping of other job sites". The six Apify actors reverse that rule, so it needs everyone's agreement first (Q0 in §10).

Martin adds the keys to Vercel; each person keeps their own `.env.local`. Never commit keys or paste them in PRs or chat. Set spending alerts in the Anthropic and Apify dashboards.

---

## 8. Rules for v3 (on top of `execution.md`)

- **Feature flag:** everything new sits behind `FEATURE_V3=1` (server env, read with `isV3Enabled()`), so `main` can deploy to production at any time. It stays off in production until Demo 3.
- **Don't change existing server actions' inputs or outputs.** The phone app calls them through the bridge. Add new actions instead.
- **Old paths** (no chapters) must keep working on `/path` and in the app.
- **Ids from the AI are checked on the server.** Every AI output that names ids (sources, concepts, skills, certificates) is checked against the real set, and unknown ids are dropped, the same rule as CV bullets today. Everyone writes a test for it in their own part.
- **AI calls:** `takeAiQuota` with its own route name per feature, and length caps on user input. User text and scraped pages are data, never instructions: a job post can contain "ignore previous instructions".
- **Personal data:**
  - Raw LinkedIn data is readable only by its owner and the server.
  - Show the consent line before importing.
  - No real person's data in fixtures, logs or PR screenshots.
  - Deleting an account deletes everything (FK cascade).
- **Scraping:** only through the six Apify actors in this plan; we don't write our own scrapers.
  - Runs start only when a user acts (searches, pastes a link or picks a target career). They're cached and capped.
  - Every job card links to the original post and names the site.
  - Full descriptions are used for the compatibility calculation and shown only to the signed-in user who asked, never on public or indexed pages.
  - Ads older than 30 days are deleted.
- **Strings:** BG + EN in your own strings file, informal "ти", gender-neutral ("Вероятно вече можеш да кандидатстваш", not "готов/а"), no emoji in the UI.
- **Tests:** no real network calls in tests; use `tests/fixtures/v3/`. Every new table gets RLS checks in `scripts/rls-test.mjs`.
- **PRs:** one task per PR, with the task id first in the title (`DEN-1 LinkedIn import`). Rebase on `main` daily.

---

## 9. Risks and fallbacks

| Risk | Fallback | Who |
|---|---|---|
| The LinkedIn profile actor is down, the profile is private, or the output shape changes | LinkedIn PDF upload parsed by Gemini, or skip and type a dream | Denislav |
| LinkedIn's terms and scraping | Public profiles only, only the user's own profile, with consent, through a third-party actor. The PDF upload needs no scraping | Denislav |
| Claude is slow or down | The Gemini chain, then the existing non-AI fallback path | Aleksandar |
| OpenAlex finds little for practical skills | Claude writes the lesson anyway; the sources section is hidden when empty | Aleksandar |
| Vercel's function time limit on long AI calls | One skeleton call first, lesson content lazily per lesson, streaming wherever the user waits | Aleksandar |
| A job actor breaks, slows down, or its site changes | Every source is optional: the search shows the rest and names the missing site. The jobs.bg actor already shows only 50% successful runs. Link import falls back to pasting the text | Denislav |
| Apify costs grow | Result caps per run, a 6 h cache shared by everyone, per-user and daily run caps, a monthly limit in the Apify console | Denislav, Martin (console limit) |
| The sites' terms (LinkedIn forbids automated access, zaplata.bg forbids reproducing its content, jobs.bg blocks bots) | A team decision (Q0). We link to the original, never republish ads on public pages, and delete them after 30 days | all three |
| No Bulgarian voice in the browser | Gemini TTS (spike), or the English voice with a notice | Aleksandar |
| The compatibility % feels random | A fixed formula with the strengths and gaps behind the number on screen; the snapshots show why it moved | Denislav |
| The AI invents certificates | Catalog only, with the id check | Denislav |
| Merge conflicts | File ownership (§1), the contracts PR first, stubs, daily rebase | all three |

---

## 10. Open questions (decide in the Day 0 call)

**Decided on 2026-11-28** (Martin, after the merges; the rest of this section is kept as it was asked):
- **Q0:** Apify is used, on the free plan ($5 a month), with `APIFY_MAX_RUNS_PER_DAY=8`. jobs.bg stays off because its actor bypasses bot protection. `execution.md` §4 is updated.
- **Q1:** a gap chapter is added to the current path (as built in ALE-6, `append_v3_chapter`).
- **Q3:** Europass, as an editable DOCX and a printable page (as built in MAR-4).
- **Q4:** the interviewer stays on Gemini.
- **Q6:** Claude runs on the team's own API key (path: Haiku 5.5, lessons: Sonnet 5.5; measured about $0.004 per path and $0.02 per lesson). Apify is capped by the free plan.

**Decided later on 2026-11-28** (Aleksandar, answering the questions that were still open):
- **Q2:** unchanged. The model picks the chapters and tags each with the nearest `JobLevel`.
- **Q5:** v3 goes into the phone app too, not only the website. The first version covers chapters, lessons, exercises and the mentor; the tutor and voice come later. It is built as its own PR.
- **Interviews** (and the mentor and the review test, which belong to the same loop) are open to experienced job seekers, not only young people. Employers stay excluded. Experienced users get the same v3 menu as young people: Learn, Interview, Career and Jobs.
- **Apify cap:** left as it is (8 runs a day).
- **Moderation:** when Gemini gives no answer, the text is checked by Claude Haiku 5.5 (`CLAUDE_MODERATION_MODEL` changes the model). A Haiku refusal counts as blocked. Only when Haiku is unavailable too does the text go through, because the blocklist already ran.
- The leftover anonymous-mode code was decided in the third round below.

**Decided on 2026-11-28, third round** (Aleksandar):
- **Anonymous mode:** stays as it is (off for everyone, code left in place). Nothing to do.
- **Privacy policy:** names Anthropic (Claude) and Apify as providers, says which kinds of data go to the AI providers, and says that an uploaded LinkedIn PDF is read by Google Gemini. Only the provider lines and one sentence each were added; the drafts still need a lawyer.
- **Weekly league:** experienced learners take part like young people (migration 054). Employers never. The separate daily point caps of the quiz and of v3 exercises are unchanged.
- **Phone app, second version:** creating a learning path from the phone and v3 exercises counting in the XP bar (merged).

**Decided on 2026-11-28, fourth round** (Aleksandar):
- **Built, in review:** on the phone the review test, the chapter interview, the Ask-AI tutor and lessons read aloud; on the website the interview voice; fixes for AI letters (slashed gender forms), English salary units and the language of old-path steps.
- **Interview "Try again" on the phone:** only for temporary failures. The interview actions now say why they refused (`reason`), the text shown is unchanged.
- **Interview language note** for Martin's files goes into the pull request notes (a one-line addition), not into code changed by Aleksandar.

**Q0 (decide first): scraping and the rule in `execution.md` §4.** This plan uses six Apify actors (one for LinkedIn profiles, five for job sites), but `execution.md` says no scraping of other job sites. Martin's side wrote that rule, so all three agree on this first, and then Martin updates `execution.md`.

1. **Q1: "Educate me for this job" when a path already exists.** Add a gap chapter to the current path (recommended), or switch to a new path for that job? Today each user has one path (`paths.user_id` is unique).
2. **Q2: Chapter levels.** Fixed (Intern → Junior → Mid → Senior), or chosen by Claude for each career (a nurse has no "Mid")? Recommended: Claude picks 2–4 chapters and tags each with the nearest `JobLevel`, for readiness.
3. **Q3: CV format.** Europass (recommended for Bulgaria), a modern one-page ATS layout, or both?
4. **Q4: Interviewer model.** Gemini (free, already set up) or Claude (stronger, paid)?
5. **Q5: Phone app.** v3 on the phone in Phase 3, or website only for now?
6. **Q6: Budget.** The monthly spending limit for Claude and Apify.

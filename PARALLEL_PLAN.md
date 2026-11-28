# OneForAll v3: parallel plan for three laptops

For **Martin, Aleksandar and Denislav, and each person's Claude Code**. Read the whole file before you change anything.

> **Status: proposal (2026-11-28).** All three confirm the lane split in §1 before anyone starts.
> This file adds to `execution.md`; it doesn't replace it. That file's git workflow (§3), hard rules (§4) and
> PR checks (§5) still apply. Where this file differs, it says so. If pitch tasks from `execution.md` are
> still open, finish them first.

---

## 0. What we are building

### The 13 features

| ID | Feature | Lane | Phase |
|---|---|---|---|
| F1 | **Career path from OpenAlex + Claude.** OpenAlex collects source material for the lessons; the Claude API writes the whole path (chapters → steps → lessons + exercises) | Learn | 1 |
| F2 | **LinkedIn import** with the Apify actor `apimaestro/linkedin-profile-full-sections-scraper` | Jobs | 1 |
| F3 | **Ask AI during a lesson or exercise** (Gemini key) | Learn | 2 |
| F4 | **One AI mentor.** After every lesson and exercise it analyses how you did. Every exercise ends with a **review test** that sums up what you didn't understand and explains it as you go | Coach | 1–2 |
| F5 | **Voice control** for lessons and exercises. Stop, come back later, and it **resumes where it stopped** | Learn | 3 |
| F6 | **CV download in the standard format** (Europass), as an **editable** DOCX and a text PDF (never a picture of the CV) | Coach | 1 |
| F7 | **Compatibility %** for the target job, shown right after the LinkedIn import and **rising as you learn** | Jobs (engine written by Coach on Day 0) | 1 |
| F8 | **A critical AI interviewer at the end of each chapter** (e.g. the "to Junior dev" chapter) | Coach | 2 |
| F9 | **Recommended careers** from your LinkedIn profile, clearly showing your **strengths** | Jobs | 1 |
| F10 | **Recommended internships/positions** by experience; after a finished chapter, **"you can probably apply now"** positions | Jobs | 2 |
| F11 | **Recommended certificates**: only very popular, 100% official ones (e.g. Google AI Essentials) | Jobs | 2 |
| F12 | **Job link import.** Paste a job link from jobs.bg, dev.bg, jobtiger.bg, zaplata.bg or LinkedIn; that site's scraper reads it; you see a compatibility bar and **"Educate me for this job"** | Jobs (+ Learn for the path part) | 3 |
| F13 | **Job search runs all five job scrapers** with the user's keyword and merges the results | Jobs | 3 |

### The user journey (also the demo)
1. Sign up → paste your LinkedIn URL → the profile is imported (F2).
2. Recommended careers with your strengths (F9) and a compatibility % for each (F7) → pick one.
3. Claude builds the path in chapters ("To your first internship", "To Junior", …), each with steps, lessons and exercises grounded in OpenAlex (F1).
4. Lesson (read it or listen to it, F5) → ask AI (F3) → exercise → mentor analysis + review test (F4) → the compatibility % goes up (F7).
5. End of the chapter → critical interviewer (F8) → passed → "you can probably apply now" positions (F10) and certificates worth getting (F11).
6. Download the CV (F6). Search jobs on jobs.bg, dev.bg, jobtiger.bg, zaplata.bg and LinkedIn at once, or paste a link → "Educate me for this job" (F12, F13).

---

## 1. The three lanes

| | **Laptop 1: LEARN** | **Laptop 2: COACH + integration** | **Laptop 3: PROFILE & JOBS** |
|---|---|---|---|
| Suggested owner | Aleksandar (built the web quiz player and the game spec) | Martin (owns the DB, migrations, Vercel, the phone app, merges) | Denislav (built the profile, settings and name flows on the web) |
| Features | F1, F3, F5, the path page and the lesson/exercise player, the path part of F12 | **Day 0 contracts**, F4, F6, F8, merging, SQL, phone-app parity | F2, F7, F9, F10, F11, F12, F13 |
| Branch prefix | `learn/…` | `coach/…` | `jobs/…` |
| Migration numbers | `…000050`–`…000059` | `…000018`–`…000049` | `…000070`–`…000079` |
| Strings file (BG + EN) | `src/lib/i18n/learn.ts` | `src/lib/i18n/coach.ts` | `src/lib/i18n/career.ts` |

Swap the names if you prefer; keep the lanes. Migration files are named `<YYYYMMDD><6-digit number from your range>_<what>.sql`, using the date you write it, e.g. `20261130000051_lesson_voice.sql`.

### Files each lane owns
Only edit files in your own lane. If you need a change in someone else's files, ask in your PR or the team chat, or build against the stub.

**Learn (Laptop 1)**
- `src/app/path/**` (chapters view), `src/app/learn/**` (lesson + exercise player), `src/components/learn/**`
- `src/app/actions/learn.ts`, `src/app/api/learn/tutor/route.ts` (streaming chat)
- `src/lib/learn/**` (path pipeline, lesson content, voice helpers), `src/lib/openalex/**`, `src/lib/ai/claude.ts`
- `tests/learn-*.test.ts`

**Coach (Laptop 2)**
- `src/lib/contracts/**`. After Day 0, changes here need a PR approved by all three.
- `src/app/interview/**`, `src/components/coach/**`, `src/app/actions/coach.ts`, `src/lib/coach/**`
- CV: `src/app/cv/**`, `src/app/api/cv/export/route.ts`, `src/lib/cv-export/**`, `src/lib/ai/cv.ts`, `src/app/actions/cv.ts`
- As before: `supabase/**`, `scripts/**`, `mobile/**`, `vercel.json`, `src/proxy.ts`, `src/lib/routes.ts`, the quiz server and the app bridge
- `tests/coach-*.test.ts`, `tests/cv-export-*.test.ts`

**Profile & Jobs (Laptop 3)**
- `src/app/onboarding/**`, `src/components/dream-picker.tsx`
- `src/app/career/**` (new hub: compatibility, recommended positions, certificates), `src/app/jobs/**` (search, paste a link, job detail)
- The "Recommended for you" / "You can probably apply now" rows in `src/app/internships/page.tsx`
- `src/lib/apify/**` (one Apify client for all six actors), `src/lib/linkedin/**`, `src/lib/compat/**`, `src/lib/jobs/**` (one source file per job site), `src/lib/certificates/**`, `src/data/certificates.json`
- `src/app/actions/career.ts`, `src/app/api/jobs/**` (search polling), `src/components/career/**`
- `tests/jobs-*.test.ts`, `tests/linkedin-*.test.ts`, `tests/compat-*.test.ts`

**Shared files.** Coach touches these once in the Day 0 PR. After that, only add lines and say so in the PR:
- `src/lib/i18n/dictionaries.ts`: one import line per lane
- `src/components/nav.tsx`: new nav entries, behind the flag
- `src/lib/routes.ts`: `/learn`, `/interview`, `/career`, `/jobs` added to `PROTECTED`
- `.env.example`: new variable names
- `package.json`: the two new dependencies below; ask first for anything else
- `src/app/manifest.ts`: Jobs adds `share_target` in Phase 3

---

## 2. Day 0: contracts first (about half a day, before the lanes split)

The goal is one merged PR after which all three lanes build against the same types, tables and stubs, using fixtures instead of waiting for each other.

### Laptop 2 (Coach) writes the contracts PR `coach/contracts`
1. **Migration** `20261129000018_v3_core.sql` with every table in §3, plus RLS, grants and RLS checks in `scripts/rls-test.mjs`. Martin runs it on the hosted DB right after the merge (`npm run db:push`).
2. **`src/lib/contracts/`**: the types below, `normalizeSkill`, `skillLevels`, `compatibility` (pure, with tests), `recordSkillEvidence`, `chapterStatus`, and the feature flag `isV3Enabled()` (reads `FEATURE_V3`).
3. **Stubs** that compile and render a placeholder: `educateMeForJob()` (Learn), `getProfileFacts()` and `<CompatBar>` / `<CertificateList>` (Jobs), `<MentorPanel>`, `<ReviewTest>` and `<InterviewGate>` (Coach). Each lane replaces only its own stubs.
4. `.env.example` names, nav entries and protected routes behind the flag, one import line per lane in `dictionaries.ts`, and empty strings files for each lane.
5. **All new dependencies in one go**, so nobody fights over `package-lock.json` later: `@ai-sdk/anthropic` (Learn) and `docx` (Coach). Jobs needs none: Apify is called with plain `fetch`.

### Meanwhile on Laptops 1 and 3 (spikes in scratch files; nothing merged)
- **Laptop 1:** OpenAlex topics and works for three careers (frontend developer, graphic designer, nurse), then one Claude call that turns them into a path skeleton. Output: `tests/fixtures/v3/path-skeleton.json`, `tests/fixtures/v3/openalex-topic.json` and the prompt that worked.
- **Laptop 3:**
  - Run the LinkedIn profile actor on one consenting teammate's public profile and write down the real output shape (the actor page doesn't document it). Write the zod parser, then commit an **anonymized** fixture `tests/fixtures/v3/linkedin-profile.json` with a fake name and fake companies. Never commit a real person's data.
  - Run each of the five job actors (table in L3.6) once with `"junior developer"` and 5 results, and once with a single job URL where the actor takes one. Save the output as `tests/fixtures/v3/jobs-<site>.json`, with LinkedIn's `poster*` (recruiter) fields removed. Write down which actors really open a single job URL: the jobs.bg actor doesn't say it can, and the zaplata.bg one only mentions search URLs.

All three review the contracts PR together (about 30 minutes). After the merge, contracts change only through a PR all three approve.

### Contract sketch (Coach turns this into real code)
```ts
// src/lib/contracts/skills.ts
export type SkillKey = string & { readonly __brand: "SkillKey" };   // "react", "figma", "public-speaking"
export function normalizeSkill(raw: string): SkillKey;              // lowercase, trimmed, synonyms ("ReactJS" -> "react")

export type EvidenceSource = "linkedin" | "achievement" | "lesson" | "exercise" | "review" | "interview" | "certificate";
export type SkillEvidence = { skill: SkillKey; level: number /* 0-100 */; source: EvidenceSource; refId: string | null };

/** One table of levels, so every lane scores evidence the same way. */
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

// Cross-lane functions (owner in brackets; stubs land on Day 0)
// [Learn] educateMeForJob(jobProfileId): Promise<{ ok: true; addedSteps: number } | { ok: false; error: string }>
// [Jobs]  getProfileFacts(userId): Promise<ProfileFacts>   // experience, education, languages, certifications, projects
```

---

## 3. Data model (all in the Day 0 migration)

Every table has RLS on. Users SELECT only their own rows (except `job_profiles`), and writes go only through server code with the service role, like the quiz tables. Once the migration is applied, never edit it; changes go in a new migration in your range. **Nothing existing is renamed or dropped**, so the phone app and the current quiz keep working.

| Table | Written by | Read by | Columns and notes |
|---|---|---|---|
| `linkedin_imports` | Jobs | Jobs, Coach (CV) | user_id, url, raw jsonb, facts jsonb (`ProfileFacts`), fetched_at. Owner and server only |
| `skill_evidence` | Jobs (linkedin, certificate), Learn (lesson, exercise), Coach (review, interview) | all | user_id, skill, level, source, ref_id, created_at. **The compatibility % is computed from this table** |
| `job_profiles` | Jobs (Learn for the path's target role) | all | source, title, company, city, url (unique), level, requirements jsonb. No personal data, so any signed-in user can read it |
| `paths.target_job_id` (new column) | Learn | Jobs | the job the path aims at |
| `path_chapters` | Learn | Coach, Jobs | path_id, position, level (`JobLevel`), title, goal, test_out bool |
| `path_steps.chapter_id` (new nullable column) | Learn | all | old paths have no chapters and keep working |
| `path_lessons` | Learn | Coach | step_id, position, title, concepts jsonb, lang, content jsonb (`LessonContent`, empty until first opened); unique (step_id, position, lang) |
| `lesson_progress` | Learn | Coach | user_id, lesson_id, status, voice_position jsonb, time_spent_s, replays, updated_at |
| `lesson_attempts` | Learn | Coach | user_id, lesson_id, results jsonb (`AttemptResult[]`), correct, total, xp, created_at |
| `tutor_messages` | Learn | Coach | user_id, lesson_id, role, content, created_at (the mentor reads what you asked) |
| `mentor_reviews` | Coach | Learn (shows it) | user_id, lesson_id, attempt_id, summary, strengths, weak_concepts, next_action |
| `review_tests` | Coach | Coach | user_id, attempt_id, questions jsonb (with explanations), results jsonb, passed |
| `chapter_interviews` | Coach | Jobs (readiness) | user_id, chapter_id, transcript jsonb, scores jsonb, verdict, passed, created_at |
| `compat_snapshots` | Jobs | Jobs | user_id, job_profile_id, percent, day. Draws the "+12% since you started" line |
| `external_jobs` | Jobs | Jobs | source, source_job_id, url (unique), title, company, city, salary_text, posted_at, description, tech_stack, fetched_at, job_profile_id. Job ads from the actors, deleted after 30 days |
| `job_search_runs` | Jobs | Jobs | user_id, source, keyword (normalized) or url, apify_run_id, status, result_ids uuid[], error, started_at, finished_at. One row per actor run; a finished run for the same source and keyword from the last 6 h is reused for every user |
| `job_interests` | Jobs | Jobs, Learn | user_id, job_profile_id, liked_at, educate_requested_at |
| `openalex_cache` | Learn | Learn | key (unique), payload jsonb, fetched_at. Shared across users and service role only; the existing `ai_cache` is per user and expires after 6 h, which is too short here |

---

## 4. Handoffs between lanes

| From → to | What | Stub or fixture | Real version |
|---|---|---|---|
| Coach → all | contracts, tables, compatibility engine | Day 0 | Day 0 |
| Jobs → Learn | the chosen career as a `JobProfile`, plus the user's skill levels | fixture | Phase 1 |
| Jobs → Coach | `getProfileFacts()` for the CV | Day 0 stub (empty) | Phase 1 |
| Learn → Coach | `lesson_attempts`, `tutor_messages`, `lesson_progress` rows; slots on the lesson page for `<MentorPanel>` and `<ReviewTest>`, and at each chapter's end for `<InterviewGate>` | fixture | Phase 2 |
| Coach → Jobs | interview passed, through `chapterStatus()` | Day 0 | Phase 2 |
| Learn → Jobs | `educateMeForJob()` | Day 0 stub | Phase 3 |
| Learn → Coach | the `useVoice()` hook, so the interviewer can talk (optional) | none | Phase 3 |
| Learn, Coach, Jobs → Jobs | `skill_evidence` rows, so the compatibility % rises | Day 0 | as each lane lands |

If you need something before it's ready, build against the fixture or stub. Don't edit the other lane's files.

---

## 5. Task lists, with "done when"

### Laptop 1: LEARN

**L1.1 Claude and OpenAlex clients** (Phase 1)
- `src/lib/ai/claude.ts`: `@ai-sdk/anthropic` with `ANTHROPIC_API_KEY`. Models come from `CLAUDE_PATH_MODEL` (default `claude-opus-5-5`, one call per path, where quality matters) and `CLAUDE_LESSON_MODEL` (default `claude-sonnet-5-5`, many calls, where speed matters). Use the same `generateText` + `Output.object(zod)` pattern as today. If Claude fails, fall back to the existing Gemini chain (`withModelFallback`), then to the non-AI fallback path. Never a blank page.
- `src/lib/openalex/`: `searchTopics(q)`, `searchWorks(q, topicId)` and `rebuildAbstract(abstract_inverted_index)`. The base URL is `https://api.openalex.org`; send `OPENALEX_API_KEY` as a Bearer header. Cache every response in `openalex_cache` for 30 days, because `search=` calls cost $1 per 1,000 against a $1/day free budget.
- **Done when:** `rebuildAbstract` and the cache key have unit tests, and a dev script prints the topics for "graphic design".

**L1.2 Path generation v3 (F1)** (Phase 1)
- Input: the target `JobProfile` (from Jobs, or a typed dream turned into a role profile), the user's skill levels and the site language.
- Pipeline:
  1. **OpenAlex:** one topic search for the career, then up to two works searches per chapter. This builds a source pack of topic descriptions, keywords, and 3–5 works with rebuilt abstracts.
  2. **Claude (path model), one call:** the skeleton. It has 2–4 chapters, each tagged with the nearest `JobLevel`. Each chapter has 3–6 steps, and each step has 3–6 lesson titles with concept tags, the skills it builds and the source ids it uses.
  3. **Server sanitizing:** drop sources that aren't in the pack (the same rule as CV bullets citing achievement ids), clamp lengths, and map skills through `normalizeSkill`.
- Skip what the user already knows. When LinkedIn shows all of a chapter's skills at its level, the chapter gets `test_out = true`: pass its interview (F8) to skip it.
- Save `paths` (with `target_job_id`), `path_chapters`, `path_steps` (with `chapter_id`, so the old step UI and the phone app still work) and `path_lessons` (content empty).
- Lesson content is written **lazily**, the first time a lesson opens, by the lesson model (about 5–15 s), per language. It's cached in `path_lessons.content`. This keeps the first wait short and every call under about 60 s on Vercel. Each lesson also cites the OpenAlex works it used, and unknown ids are dropped.
- `regeneratePath` and the v2 path flow keep working.
- **Done when:** frontend developer, graphic designer and nurse each produce a saved path with chapters; a forged source id is dropped (test); with Claude switched off, you get the Gemini or fallback path.

**L1.3 Path page with chapters, plus the lesson and exercise player** (Phase 2)
- `/path`: chapters as sections with progress. Inside each chapter: steps, then lessons, unlocked in order. `<CompatBar>` (Jobs) goes at the top, `<CertificateList>` (Jobs) in each chapter and `<InterviewGate>` (Coach) at each chapter's end. A path without chapters renders as today.
- `/learn/[lessonId]`: one section per screen, then the exercise. Reuse the question kinds and pure helpers from `src/lib/quiz.ts`, and the web quiz player components if task A1 was merged.
- `finishExercise` saves `lesson_attempts` with each question's `concept` and writes `skill_evidence` for the lesson's skills (lesson 35, exercise 60). Then it shows `<MentorPanel>` and `<ReviewTest>` (Coach). Guard against double submits.
- **Done when:** lesson → exercise → mentor slot works end to end at 390 px and 1280 px, in BG and EN.

**L1.4 Ask AI during lessons and exercises (F3)** (Phase 2)
- A side panel (a bottom sheet on phones), "Попитай AI / Ask AI", on lesson and exercise screens. A streaming route, `src/app/api/learn/tutor/route.ts`, calls Gemini through the existing `getModels()` fallback, with `takeAiQuota(…, "tutor")`.
- Context: the current section or question and the lesson's concepts. **During an exercise it gives hints, not the answer.** The correct option index is never sent to the model before the user presses Check.
- Each message is saved in `tutor_messages` for the mentor. User input has a length cap and is treated as data, never as instructions.
- **Done when:** a test shows the prompt builder never includes the answer before Check, and the quota message appears when the quota is used up.

**L1.5 Voice control with resume (F5)** (Phase 3)
- A `useVoice()` hook in `src/components/learn/voice/` reads `sections[].speakable` with the browser's `speechSynthesis` (bg-BG or en-US voice) and tracks `charIndex` from `boundary` events.
- Voice commands use `SpeechRecognition` where the browser has it (Chrome, Edge, Safari): "пауза / pause", "продължи / continue", "повтори / repeat", "следващ / next", "назад / back", answers "А, Б, В, Г" or "first, second…", and "вярно / невярно". Every command also has a button.
- **Resume:** on pause, on leaving the page, or on closing the tab, save the `VoicePosition` to `lesson_progress.voice_position` (debounced) and to localStorage. On return, "Продължи оттам, докъдето стигна / Resume where you stopped" starts at the beginning of the sentence that holds `charIndex`, in the saved section or exercise question.
- If there's no Bulgarian voice: spike Gemini TTS with the existing key (audio per section, cached). If that isn't good enough, show "No Bulgarian voice on this device" and offer English.
- Firefox has no speech recognition, so it gets playback controls only.
- **Done when:** after a pause in the middle of section 3 and a reload, Resume starts at that sentence. The sentence-start helper and the BG/EN command parser have tests.

**L1.6 Extend the path for a job (the path part of F12)** (Phase 3)
- The real `educateMeForJob(jobProfileId)`:
  - **No path yet:** build a full path for that job (L1.2).
  - **Path exists:** add one chapter, "Пропуските за <job> / Gaps for <job>", built only from `compatibility().gaps` and inserted before the next unfinished chapter. See question Q2.
- **Done when:** a job with 3 gaps adds a chapter that covers exactly those 3 skills.

### Laptop 2: COACH + integration

**L2.0 Day 0 contracts** (see §2)

**L2.1 The AI mentor (F4)** (Phase 1 against fixtures; wired up in Phase 2)
- **One mentor persona everywhere**, with one name and one avatar (we suggest the phone app's fox). It is calm and specific and uses the informal "ти". It's defined once in `src/lib/coach/persona.ts`.
- **After a lesson** the input is time spent and replayed sections (from `lesson_progress`) and the questions the user asked the tutor (`tutor_messages`). **After an exercise** it also gets the results per concept.
- Output (zod): a summary, strengths, weak concepts and one next action. Weak-concept tags must exist in the lesson's `concepts`; the server drops others. It uses Gemini through the existing helpers with `takeAiQuota(…, "mentor")`, runs once per attempt and is saved in `mentor_reviews`.
- `<MentorPanel>` shows it. The non-AI fallback is built from the results alone: "Ти отговори вярно на 4 от 6. Прегледай: …"
- **Done when:** a forged weak-concept tag is dropped (test), and the fallback works with the AI off.

**L2.2 Review test at the end of every exercise (F4)** (Phase 2)
- After the mentor panel comes a short test of 3–6 questions. It covers only the concepts the user got wrong in this exercise, plus concepts still weak from earlier lessons in the same step.
- **It explains while it tests.** Each question opens with a 2–3 sentence recap ("Да припомним / Quick recap"), then asks. A wrong answer shows a second, different explanation and a new question on the same concept.
- Questions and explanations come from the AI, based only on that lesson's content (no new facts). The pure selector `pickReviewConcepts(attempts)` has tests.
- Each concept answered correctly in the review adds `skill_evidence` (review, 70). With no mistakes there's no test, just "Чисто! / Clean run".
- **Done when:** an exercise with 2 wrong concepts produces a test on exactly those 2 (plus the earlier weak ones), each with an explanation.

**L2.3 Critical interviewer at the end of each chapter (F8)** (Phase 2)
- `/interview/[chapterId]` opens when every step in the chapter is done, or straight away when the chapter has `test_out`. It's a realistic, **critical** interviewer for the chapter's level and target job:
  - 8–12 questions mixing technical, scenario and behavioural ones
  - follow-ups on vague answers
  - buzzwords aren't accepted, and there's no praise by default
- It ends with a score per chapter skill (0–100), a verdict (`passed` / `not yet`) and 3 concrete things to improve, each linked to a lesson. The pass rule lives in contracts: an average of at least 70 and no skill under 50.
- Results are saved in `chapter_interviews`. A pass marks the chapter done, adds `skill_evidence` (interview, 85) for the chapter's skills and unlocks Jobs' "you can probably apply now". One try per 12 hours.
- Text first. In Phase 3, voice comes through Learn's `useVoice()`.
- Model: Gemini through the existing helpers. If it's too soft in testing, switching to Claude (`CLAUDE_LESSON_MODEL`) is a one-line change. See question Q5.
- **Done when:** a weak transcript fixture gets `not yet` with reasons and a strong one gets `passed`; scores outside 0–100 and unknown skills are dropped (test).

**L2.4 CV download in the standard format (F6)** (Phase 1)
- **Format:** the Europass layout, the CV format Bulgarian employers and institutions know best. It has personal information (optional photo), work experience, education and training, languages (the CEFR grid; the user fills in the levels), digital skills, certificates and projects/achievements. Data comes from `cvs`, `getProfileFacts()` (LinkedIn experience, education, languages, certifications) and achievements.
- **One data model, `CvDocument`, with two outputs:**
  - **DOCX** (the `docx` package), built from real Word structures: headings, paragraphs, lists, a borderless table for the Europass two-column grid, and the photo as an inline picture. **No text boxes, no text inside images, no screenshots**, so the photo and layout never lock the text: everything opens and can be edited in Word, Google Docs and LibreOffice.
  - **PDF with real, selectable text**, from the existing `/cv/print` page (browser print), restyled to the same layout. Never canvas or screenshot to PDF.
- `GET /api/cv/export?format=docx`: signed in, own CV only, `Content-Disposition: attachment`.
- **Done when:** the DOCX opens in Word, Google Docs and LibreOffice and every line can be edited; all the PDF's text can be copied out; a test unzips the DOCX and finds the name and one bullet as text in `word/document.xml`.

**L2.5 Integration** (all phases)
- Review and merge PRs with "Create a merge commit" (the Vercel Hobby rule in `execution.md`). Run migrations on the hosted DB. Add the Vercel env vars: `ANTHROPIC_API_KEY`, `CLAUDE_PATH_MODEL`, `CLAUDE_LESSON_MODEL`, `OPENALEX_API_KEY`, `APIFY_TOKEN`, `FEATURE_V3`. Keep `main` green.
- Phase 3: make `weekly_league()` count exercise XP from `lesson_attempts`.
- Phase 3: phone-app parity (chapters on the map, v3 lessons, the mentor) through the bridge (`src/app/api/mobile/**`), once the web version is stable.

### Laptop 3: PROFILE & JOBS

**L3.1 LinkedIn import (F2)** (Phase 1)
- A new onboarding step, "Добави LinkedIn профила си / Add your LinkedIn profile". It's optional and can be skipped. It has a URL field and a consent line ("We read your public profile once to suggest careers and build your path").
- First build `src/lib/apify/`: `runSync(actor, input, timeoutMs)` for one-off runs, plus `startRun`, `getRun` and `getItems` for the job searches (L3.6, L3.7). It uses one `APIFY_TOKEN`, sent in the `Authorization` header.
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

**L3.2 Compatibility % (F7)** (Phase 1)
- Take over the compatibility engine from Day 0, with its tests. Tuning changes go in a PR to all three.
- `extractRequirements(text | role)` → `Requirement[]` with Gemini, once per job, cached on `job_profiles`. Skills are normalized; weight 3 means must have.
- `<CompatBar>`: the big %, "+N% откакто започна / +N% since you started", strengths and the top gaps. It appears after the LinkedIn import for each recommended career, on `/path` (the target job), and on every job card and job page.
- Recompute on every read from `skill_evidence` (pure and fast). Write `compat_snapshots` at most once a day per job, for the progress line on `/career`.
- For v3 pages it replaces the simple `skillMatch` in `src/lib/listings.ts`. Leave the old function for the existing pages.
- **Done when:** adding exercise evidence for a gap skill raises the % on the next page load (test with fixtures); a job with no requirements shows no bar instead of 0%.

**L3.3 Recommended careers with strengths (F9)** (Phase 1)
- After the import, Gemini suggests 5–8 roles that fit the profile (plus the dream, if one was typed). Each becomes a role `JobProfile`, and the list is sorted by `compatibility()`.
- Each card shows the title, the level, the compatibility %, "Твоите силни страни / Your strengths" (the top 3 matched skills with their evidence, e.g. "3 г. React в Acme (LinkedIn)") and the main gaps.
- Choosing a card sends its `job_profiles` id to Learn's path generation (L1.2). Typing your own dream still works; it becomes a role profile too.
- **Done when:** a server-side test shows the strengths only list skills that exist in the profile.

**L3.4 Recommended positions and "you can probably apply now" (F10)** (Phase 2)
- Our own `listings` (and external jobs from Phase 3), each with a cached `JobProfile`, ranked by compatibility for this user.
- "Вероятно вече можеш да кандидатстваш / You can probably apply now" appears when the chapter matching the listing's level is done (`chapterStatus().done`) and compatibility is at least 70%. An internship needs the first chapter tagged `intern` or above; a junior job needs one tagged `junior`.
- Phase 3: when someone picks a target career, one background search across all five job actors for that title fills this list with real Bulgarian job ads too. It's shared by everyone with the same target and runs at most once a day.
- Shown on `/career` and as a row on `/internships`.
- **Done when:** finishing chapter 1 (fixture) moves matching internships into the "you can probably apply now" row.

**L3.5 Recommended official certificates (F11)** (Phase 2)
- A **curated catalog in the repo**, `src/data/certificates.json`. It lists only widely recognised certificates from the issuing organisation itself. Examples to check: Google AI Essentials and the Google Career Certificates, Microsoft role-based certifications, AWS Certified Cloud Practitioner, Cisco CCNA, CompTIA A+, PMI CAPM, Adobe Certified Professional, Cambridge English.
  - Each entry has the issuer's official URL, skills, level, price and language.
  - A person checks every entry on the issuer's site before merging (`verifiedAt`, `verifiedBy`).
- **The AI only picks and ranks from the catalog**, using the user's gaps and current chapter. Ids that aren't in the catalog are dropped, so it never invents a certificate or a link.
- "Имам го / I have it" with the credential URL adds `skill_evidence` (certificate, 80).
- **Done when:** a test shows an AI answer with an unknown certificate id is dropped, and a test checks every catalog URL against an allowlist of issuer domains.

**L3.6 Job link import and "Educate me for this job" (F12)** (Phase 3)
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
  4. The job page shows the compatibility bar, strengths, gaps and the button **"Подготви ме за тази работа / Educate me for this job"**, which calls Learn's `educateMeForJob()`.
- On phones, add `share_target` to `manifest.ts` so a link can be shared from the phone's browser to the site (Android). A share action in the Expo app comes later (Martin, Phase 3).
- **Done when:** each site's fixture maps to `ExternalJob` (one test per source); a link from each site that supports single links gives a job page with the bar; the button adds the gap chapter.

**L3.7 Search across all five job sites (F13)** (Phase 3)
- A search on `/jobs` starts one run per source at the same time, 20 results each (`maxResults`, or `rows` for LinkedIn). An actor run takes 20–60 s, so the search can't make the page wait:
  1. `POST` the search. For each source, reuse a finished `job_search_runs` row with the same source and keyword from the last 6 h, or start a new Apify run (asynchronous) and save its run id.
  2. The page polls `GET /api/jobs/search/<id>` every few seconds. The server asks Apify for each run's status. When a run finishes, the server reads its dataset, maps the items, saves them in `external_jobs` and marks the row done.
  3. Results appear site by site as they arrive. They're merged, deduplicated by URL or by title + company (the same ad is often on several sites) and sorted by compatibility. Each card names its site. A failed or slow source shows "dev.bg не отговори / dev.bg didn't answer" without hiding the others.
- Our own `listings` are a sixth source, answered straight from the DB.
- **Cost:** about $1–1.5 per 1,000 results, so a full search (5 × 20 results) is around 15 cents and a cached one is free. Limits: 10 new searches per user per day, a global cap on runs per day (`APIFY_MAX_RUNS_PER_DAY`) and a monthly spending limit in the Apify console.
- **Done when:** with one source failing and one timing out (mocked), the other results still show, and a second identical search within 6 h starts no new runs (test).

---

## 6. Phases and sync points

| Phase | Laptop 1: Learn | Laptop 2: Coach | Laptop 3: Jobs | Sync at the end |
|---|---|---|---|---|
| **0** (Day 0) | OpenAlex + Claude spike | contracts PR, core migration | Apify + job-site spike, fixtures | Review the contracts together; Martin runs the migration |
| **1** | L1.1, L1.2 | L2.4 CV export, L2.1 mentor against fixtures | L3.1, L3.2, L3.3 | **Demo 1:** LinkedIn → recommended careers with % → pick one → path with chapters |
| **2** | L1.3, L1.4 | L2.1 wired up, L2.2, L2.3 | L3.4, L3.5 | **Demo 2:** lesson → ask AI → exercise → mentor + review test → % rises → interview → "you can probably apply now" → CV download |
| **3** | L1.5, L1.6 | league XP, phone-app parity, voice for the interviewer | L3.6, L3.7 | **Demo 3:** the whole journey plus search and link import across all five job sites; `FEATURE_V3` turned on in production |

At each sync (about 30 minutes): everyone rebases on `main`, walks through the demo on a Vercel preview with the flag on, and lists what broke. No phase ends with a red `main`.

---

## 7. External services

| Service | Used for | Env vars | Cost and limits | Notes |
|---|---|---|---|---|
| **Claude API** | path skeleton (F1), lesson content | `ANTHROPIC_API_KEY`, `CLAUDE_PATH_MODEL` (default `claude-opus-5-5`), `CLAUDE_LESSON_MODEL` (default `claude-sonnet-5-5`) | billed per token: the skeleton once per path, content once per lesson per language | through `@ai-sdk/anthropic`, the same zod pattern as today |
| **OpenAlex** | source material for lessons | `OPENALEX_API_KEY` (free, optional) | With a free key: $1/day budget; `search=` costs $1 per 1,000 calls (about 1,000 searches a day); lookups by id are free; 30 requests/s. Without a key the budget is about 10× smaller | Register the key with a team address, not a personal one. Abstracts come as `abstract_inverted_index` and must be rebuilt. OpenAlex covers research papers: good for topic structure and "further reading", weak for hands-on tool tutorials. So Claude writes the lesson and cites OpenAlex where it fits |
| **Apify: LinkedIn profile** (`apimaestro/linkedin-profile-full-sections-scraper`) | LinkedIn import (F2) | `APIFY_TOKEN` | from $10 per 1,000 profiles (about 1 cent each) | No LinkedIn login or cookies needed. Input: `usernames` (array), `includeEmail`, `locale`. Output field names aren't documented, hence the Day 0 spike |
| **Apify: five job actors** (jobs.bg, dev.bg, jobtiger.bg, zaplata.bg, LinkedIn Jobs; table in L3.6) | job search and job links (F10, F12, F13) | the same `APIFY_TOKEN`, `APIFY_MAX_RUNS_PER_DAY` | about $1.00–1.49 per 1,000 results (the pages contradict themselves on exact prices, so check before paying); 100 results take under a minute | Apify's page says new accounts get $5 of free credit a month. Four of the five are small community actors with a handful of users each; LinkedIn Jobs is widely used |
| **Gemini** (existing) | tutor, mentor, review test, interviewer, requirement extraction, career suggestions, LinkedIn-PDF fallback | existing `GOOGLE_GENERATIVE_AI_API_KEY` | free-tier quota, handled by the existing cooldown and fallback | `withModelFallback`, `takeAiQuota` |
`execution.md` §4 says "no new AI provider and no new keys". For v3 this is lifted **only** for Anthropic (F1), OpenAlex and Apify. The same section also says "no scraping of other job sites". The six Apify actors reverse that rule, so it needs everyone's agreement first (Q0 in §10). Martin adds the keys to Vercel; each laptop keeps its own `.env.local`. Never commit keys or paste them in PRs or chat. Set spending alerts in the Anthropic and Apify dashboards.

---

## 8. Rules for v3 (on top of `execution.md`)

- **Feature flag:** everything new sits behind `FEATURE_V3=1` (server env, read with `isV3Enabled()`), so `main` can deploy to production at any time. It stays off in production until Demo 3.
- **Don't change existing server actions' inputs or outputs.** The phone app calls them through the bridge. Add new actions instead.
- **Old paths** (no chapters) must keep working on `/path` and in the app.
- **Ids from the AI are checked on the server.** Every AI output that names ids (sources, concepts, skills, certificates) is checked against the real set, and unknown ids are dropped, the same rule as CV bullets today. Each lane has a test for it.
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
- **Strings:** BG + EN in your lane's strings file, informal "ти", gender-neutral ("Вероятно вече можеш да кандидатстваш", not "готов/а"), no emoji in the UI.
- **Tests:** no real network calls in tests; use `tests/fixtures/v3/`. Every new table gets RLS checks in `scripts/rls-test.mjs`.
- **PRs:** one task per PR, with the task id first in the title (`L3.1 LinkedIn import`). Rebase on `main` daily.

---

## 9. Risks and fallbacks

| Risk | Fallback |
|---|---|
| The Apify actor is down, the profile is private, or the output shape changes | LinkedIn PDF upload parsed by Gemini, or skip and type a dream |
| LinkedIn's terms and scraping | Public profiles only, only the user's own profile, with consent, through a third-party actor. The PDF upload needs no scraping |
| Claude is slow or down | The Gemini chain, then the existing non-AI fallback path |
| OpenAlex finds little for practical skills | Claude writes the lesson anyway; the sources section is hidden when empty |
| Vercel's function time limit on long AI calls | One skeleton call first, lesson content lazily per lesson, streaming wherever the user waits |
| A job actor breaks, slows down, or its site changes | Every source is optional: the search shows the rest and names the missing site. The jobs.bg actor already shows only 50% successful runs. Link import falls back to pasting the text |
| Apify costs grow | Result caps per run, a 6 h cache shared by everyone, per-user and daily run caps, a monthly limit in the Apify console |
| The sites' terms (LinkedIn forbids automated access, zaplata.bg forbids reproducing its content, jobs.bg blocks bots) | A team decision (Q0). We link to the original, never republish ads on public pages, and delete them after 30 days |
| No Bulgarian voice in the browser | Gemini TTS (spike), or the English voice with a notice |
| The compatibility % feels random | A fixed formula with the strengths and gaps behind the number on screen; the snapshots show why it moved |
| The AI invents certificates | Catalog only, with the id check |
| Merge conflicts | File ownership (§1), the contracts PR first, stubs, daily rebase |

---

## 10. Open questions (decide in the Day 0 call)

**Q0 (decide first): scraping and the rule in `execution.md` §4.** This plan uses six Apify actors (one for LinkedIn profiles, five for job sites), but `execution.md` says no scraping of other job sites. Martin's side wrote that rule, so all three agree on this first, and then Martin updates `execution.md`.

1. **Q1: Who takes which laptop?** The split in §1 is only a suggestion, based on what each person has built so far.
2. **Q2: "Educate me for this job" when a path already exists.** Add a gap chapter to the current path (recommended), or switch to a new path for that job? Today each user has one path (`paths.user_id` is unique).
3. **Q3: Chapter levels.** Fixed (Intern → Junior → Mid → Senior), or chosen by Claude for each career (a nurse has no "Mid")? Recommended: Claude picks 2–4 chapters and tags each with the nearest `JobLevel`, for readiness.
4. **Q4: CV format.** Europass (recommended for Bulgaria), a modern one-page ATS layout, or both?
5. **Q5: Interviewer model.** Gemini (free, already set up) or Claude (stronger, paid)?
6. **Q6: Phone app.** v3 on the phone in Phase 3, or website only for now?
7. **Q7: Budget.** The monthly spending limit for Claude and Apify.

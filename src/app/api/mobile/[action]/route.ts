import type { NextRequest } from "next/server";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { getURLFromRedirectError } from "next/dist/client/components/redirect";
import { isHTTPAccessFallbackError } from "next/dist/client/components/http-access-fallback/http-access-fallback";
import { createClient as createTokenClient } from "@supabase/supabase-js";
import { questionKindsFromHeaders, runAsMobile } from "@/lib/mobile-context";
import { MAX_ANSWERS_JSON } from "@/lib/learn/questions";
import { str } from "@/lib/form";
import { addAchievement, deleteAchievement, updateAchievement } from "@/app/actions/achievements";
import {
  addSkillsToPath,
  applyToListing,
  deleteListing,
  draftCoverLetterAction,
  saveListing,
  setListingStatus,
  toggleSaved,
  withdrawApplication,
} from "@/app/actions/listings";
import { addStep, deleteStep, moveStep, regeneratePath, translatePathAction, updateStep } from "@/app/actions/path";
import { generateCvAction, guidedAnswersAction, saveCvAction } from "@/app/actions/cv";
import { removeConnection, respondToRequest, sendConnectionRequest } from "@/app/actions/network";
import { sendMessage } from "@/app/actions/social";
import { jobRun, jobsFeed, startJobSearch } from "@/app/actions/jobs-feed";
import { submitReport } from "@/app/actions/reports";
import { changeCompany, changeName, completeOnboarding, updateDiscoverable, updateSettings } from "@/app/actions/profile";
import { addCompanyOwner, createCompany, leaveCompany, removeCompanyOwner, updateCompany } from "@/app/actions/companies";
import { removeAvatar, uploadAvatar } from "@/app/actions/account";
import { finishLesson, startLesson } from "@/app/actions/quiz";
import { reviewAttempt } from "@/app/actions/coach";
import { answerInterview, finishInterview, startInterview } from "@/app/actions/interview";
import { createLearningPath } from "@/app/actions/learn";
import { finishExercise, markLessonRead } from "@/app/actions/learn-exercise";
import { gradeTask } from "@/app/actions/learn-task";
import { openLesson } from "@/app/actions/learn-lesson";
import { loadVoicePosition, saveVoicePosition } from "@/app/actions/learn-progress";
import { answerReviewQuestion, startReviewTest } from "@/app/actions/review";

/**
 * Bridge for the phone app: runs the website's own server actions (same validation, moderation, limits,
 * AI quota and emails) for the user of the Supabase access token in `Authorization: Bearer …`.
 * Only the actions listed here can be called. Anything that needs a browser session (sign-in, password,
 * email change, account deletion, billing) and anything for admins is deliberately absent: the app opens the
 * website for those. A person who added a company (Settings) manages listings from the app too: changeCompany,
 * saveListing, setListingStatus and deleteListing. The last two answer with a redirect to /companies/<id>?notice=… or
 * /company?error=…, which the app reads.
 */
type Adapter = (form: FormData) => Promise<unknown>;

const id = (form: FormData, key = "id") => str(form, key, 60);
/** A text exactly as typed (no trimming or cutting): the action itself checks its length and refuses a too long one. */
const raw = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

const ACTIONS: Record<string, Adapter> = {
  addAchievement: (form) => addAchievement(undefined, form),
  updateAchievement: (form) => updateAchievement(undefined, form),
  deleteAchievement: (form) => deleteAchievement(id(form)),

  applyToListing: (form) => applyToListing(undefined, form),
  draftCoverLetter: (form) => draftCoverLetterAction(id(form, "listing_id")),
  withdrawApplication: (form) => withdrawApplication(id(form)),
  toggleSaved: (form) => toggleSaved(id(form, "listing_id"), str(form, "save", 1) === "1"),
  addSkillsToPath: (form) => addSkillsToPath(id(form, "listing_id"), undefined, form),

  // posts from other job sites (LinkedIn, dev.bg, …): stored ones for the dream job, a new search, and its progress
  jobsFeed: () => jobsFeed(),
  startJobSearch: (form) => startJobSearch(str(form, "keyword", 80)),
  jobRun: (form) => jobRun(id(form)),

  // "My company": listings of the person's own company
  saveListing: (form) => saveListing(undefined, form),
  setListingStatus: (form) => setListingStatus(id(form), str(form, "status", 6) === "open" ? "open" : "closed"),
  deleteListing: (form) => deleteListing(id(form)),

  createLearningPath: (form) => createLearningPath(undefined, form),
  regeneratePath: (form) => regeneratePath(undefined, form),
  translatePath: (form) => translatePathAction(undefined, form),
  updateStep: (form) => updateStep(undefined, form),
  addStep: (form) => addStep(undefined, form),
  deleteStep: (form) => deleteStep(id(form)),
  moveStep: (form) => moveStep(id(form), str(form, "direction", 4) === "up" ? "up" : "down"),

  generateCv: (form) => generateCvAction(undefined, form),
  saveCv: (form) => saveCvAction(undefined, form),
  guidedAnswers: (form) => guidedAnswersAction(undefined, form),

  sendConnectionRequest: () => sendConnectionRequest(),
  respondToRequest: () => respondToRequest(),
  removeConnection: () => removeConnection(),
  sendMessage: (form) => sendMessage(undefined, form),
  submitReport: (form) => submitReport(undefined, form),

  completeOnboarding: (form) => completeOnboarding(undefined, form),
  changeName: (form) => changeName(undefined, form),
  changeCompany: (form) => changeCompany(undefined, form),

  // several companies per person (migration 75): the company, its owners
  createCompany: (form) => createCompany(undefined, form),
  updateCompany: (form) => updateCompany(undefined, form),
  addCompanyOwner: (form) => addCompanyOwner(undefined, form),
  removeCompanyOwner: (form) => removeCompanyOwner(id(form), id(form, "user_id")),
  leaveCompany: (form) => leaveCompany(id(form)),
  updateSettings: (form) => updateSettings(undefined, form),
  updateDiscoverable: (form) => updateDiscoverable(undefined, form),
  uploadAvatar: (form) => uploadAvatar(undefined, form),
  removeAvatar: () => removeAvatar(),

  // quiz game: the server writes the lesson (AI) and scores it; the app only sends choices
  startLesson: (form) => startLesson(id(form, "step_id"), Number(str(form, "lesson_no", 2))),
  finishLesson: (form) => finishLesson(id(form, "lesson_id"), str(form, "answers", 200)),

  // v3 learning loop: chapters, lessons, exercises and the mentor. The server writes the lesson (AI) the first time it is
  // opened, scores the exercise and reviews it.
  openLesson: (form) => openLesson(id(form, "lesson_id")),
  finishExercise: (form) => {
    const answers = raw(form, "answers");
    const seals = raw(form, "seals") || undefined;
    return finishExercise(id(form, "lesson_id"), answers.length <= MAX_EXERCISE_ANSWERS ? answers : "", seals);
  },
  gradeTask: (form) => gradeTask(id(form, "lesson_id"), raw(form, "question_id"), raw(form, "answer")),
  markLessonRead: (form) => markLessonRead(id(form, "lesson_id"), Number(str(form, "time_spent_s", 8)), Number(str(form, "replays", 5))),
  reviewAttempt: (form) => reviewAttempt(id(form, "attempt_id")),
  saveVoicePosition: (form) => {
    let position: unknown = null;
    try {
      position = JSON.parse(raw(form, "position"));
    } catch {
      // The action validates the position, including missing or malformed input.
    }
    return saveVoicePosition(id(form, "lesson_id"), position as Parameters<typeof saveVoicePosition>[1]);
  },
  loadVoicePosition: (form) => loadVoicePosition(id(form, "lesson_id")),

  // the review test after an exercise: the server writes the questions (AI), grades each answer and records the evidence
  startReviewTest: (form) => startReviewTest(id(form, "attempt_id")),
  answerReviewQuestion: (form) => answerReviewQuestion(id(form, "review_test_id"), str(form, "question_id", 20), Number(str(form, "chosen", 2))),

  // the chapter interview: 8 to 12 questions in a chat. The server asks (AI), keeps the transcript and scores it at the end.
  startInterview: (form) => startInterview(id(form, "chapter_id")),
  answerInterview: (form) => answerInterview(id(form, "session_id"), raw(form, "answer"), Number(str(form, "question_number", 3))),
  finishInterview: (form) => finishInterview(id(form, "session_id")),
};

const MAX_EXERCISE_ANSWERS = MAX_ANSWERS_JSON;

/**
 * Opening a v3 lesson for the first time needs up to 120 seconds. Creating a learning path needs up to 180 seconds.
 */
export const maxDuration = 180;

/** Below Vercel's 4.5 MB request limit; the photo action itself allows 2 MB. */
const MAX_BODY = 4_000_000;

// Bearer tokens are never sent automatically by browsers, so any origin may call this (the Expo web build in dev).
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, x-lang, x-question-kinds",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store" } });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function POST(request: NextRequest, ctx: RouteContext<"/api/mobile/[action]">) {
  const { action } = await ctx.params;
  const run = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : undefined;
  if (!run) return json({ error: "unknown_action" }, 404);

  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return json({ error: "unauthorized" }, 401);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return json({ error: "too_large" }, 413);

  // Supabase Auth checks the token (signature, expiry, revoked sessions) before anything runs
  const auth = createTokenClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user) return json({ error: "unauthorized" }, 401);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const lang = request.headers.get("x-lang") === "en" ? "en" : "bg";

  try {
    const result = await runAsMobile({ token, lang, kinds: questionKindsFromHeaders(request.headers) }, () => run(form));
    return json({ ok: true, result: result ?? null });
  } catch (err) {
    // actions finish with redirect() on the website (e.g. to /path after creating one): hand the target to the app
    if (isRedirectError(err)) return json({ ok: true, redirect: getURLFromRedirectError(err) });
    if (isHTTPAccessFallbackError(err)) return json({ error: "not_found" }, 404);
    console.error("mobile action failed", action, err);
    return json({ error: "server_error" }, 500);
  }
}

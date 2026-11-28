import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { QuestionKinds } from "@/lib/learn/questions";
import type { Lang } from "@/lib/i18n/dictionaries";

/**
 * Set only while /api/mobile runs a server action for the phone app. The app has no browser cookies,
 * so it sends its Supabase access token instead; createClient() and getLang() read it from here.
 * Every other request (all website pages and the website's own server actions) never sees a value,
 * so it keeps using cookies exactly as before.
 */
export type MobileContext = { token: string; lang: Lang; kinds: QuestionKinds };

const storage = new AsyncLocalStorage<MobileContext>();

export function runAsMobile<T>(context: MobileContext, fn: () => Promise<T>): Promise<T> {
  return storage.run(context, fn);
}

export function mobileContext(): MobileContext | undefined {
  return storage.getStore();
}

/** Both mobile entry points negotiate the same exercise version. */
export function questionKindsFromHeaders(headers: Headers): QuestionKinds {
  return headers.get("x-question-kinds") === "2" ? "all" : "closed";
}

export function clientQuestionKinds(): QuestionKinds {
  return mobileContext()?.kinds ?? "all";
}

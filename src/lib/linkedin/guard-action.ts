import type { ActionState } from "@/lib/form";

/**
 * A server action that is killed by the platform (the import waits for Apify for up to two minutes), loses the
 * network, or throws is REJECTED on the client. In React 19 a rejection inside `useActionState` goes to the nearest
 * error boundary and would replace the whole onboarding page. `guardAction` wraps the action so the card shows a
 * calm message in place instead. Pure: no Next.js import, so it is unit-tested.
 */

/**
 * Next.js signals redirect() and notFound() by throwing an error whose `digest` starts with NEXT_REDIRECT,
 * NEXT_NOT_FOUND or NEXT_HTTP_ERROR_FALLBACK. Those must reach Next.js, so they are never swallowed.
 */
export function isNextControlFlow(error: unknown): boolean {
  const digest = typeof error === "object" && error !== null ? (error as { digest?: unknown }).digest : undefined;
  return typeof digest === "string" && /^NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR_FALLBACK)/.test(digest);
}

export function guardAction(
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>,
  fallbackError: string,
): (prev: ActionState, formData: FormData) => Promise<ActionState> {
  return async (prev, formData) => {
    try {
      return await action(prev, formData);
    } catch (error) {
      if (isNextControlFlow(error)) throw error;
      return { error: fallbackError }; // nothing from the error is shown or logged: it can echo the input
    }
  };
}

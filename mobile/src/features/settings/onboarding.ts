import { formFields, nameErrorKey, nameKeys, nameProblem, profileKeys, type Draft } from './profile';

type OnboardingStatus = { role?: string | null; onboarded?: boolean | null };

/**
 * True for a young person who has not finished the website's onboarding (`profiles.onboarded = false`).
 * Use it after sign-in to send them to /onboarding, as the website's requireOnboarded() does.
 */
export function needsOnboarding(profile: OnboardingStatus | null | undefined): boolean {
  return profile?.role === 'youth' && profile.onboarded === false;
}

/** The fields completeOnboarding reads for a young person: the dream, the name and the profile. */
export const onboardingKeys = ['dream', ...nameKeys, ...profileKeys] as const;

export function onboardingFields(draft: Draft): Record<string, string> {
  return formFields(draft, onboardingKeys);
}

export type OnboardingError = (typeof nameErrorKey)[keyof typeof nameErrorKey] | 'errDream';

/** The first thing the website would refuse, checked in the same order as completeOnboarding. */
export function onboardingProblem(draft: Draft): OnboardingError | null {
  const part = nameProblem(draft);
  if (part) return nameErrorKey[part];
  if (draft.dream.trim().length < 3) return 'errDream';
  return null;
}

/**
 * completeOnboarding ends with a redirect to /path, or to /path?notice=fallback when the AI was busy
 * and a starter path was made instead.
 */
export function onboardingOutcome(path: string): 'created' | 'fallback' {
  const query = path.includes('?') ? path.slice(path.indexOf('?') + 1) : '';
  return query.split('&').includes('notice=fallback') ? 'fallback' : 'created';
}

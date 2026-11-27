import { describe, expect, it } from 'vitest';
import {
  needsOnboarding, onboardingFields, onboardingOutcome, onboardingProblem,
} from '../src/features/settings/onboarding';
import type { Draft } from '../src/features/settings/profile';

const draft: Draft = {
  dream: 'Графичен дизайнер',
  first_name: 'Мария',
  middle_name: '',
  last_name: 'Петрова',
  headline: '',
  city: 'София',
  bio: '',
  skills: 'Figma, Canva',
};

describe('needsOnboarding', () => {
  it('is true only for a young person who has not finished onboarding', () => {
    expect(needsOnboarding({ role: 'youth', onboarded: false })).toBe(true);
    expect(needsOnboarding({ role: 'youth', onboarded: true })).toBe(false);
    expect(needsOnboarding({ role: 'employer', onboarded: false })).toBe(false);
    expect(needsOnboarding({ role: 'youth' })).toBe(false);
    expect(needsOnboarding(null)).toBe(false);
  });
});

describe('onboardingFields', () => {
  it('sends the dream, the name and the profile fields completeOnboarding reads, and nothing else', () => {
    expect(onboardingFields(draft)).toEqual({
      dream: 'Графичен дизайнер',
      first_name: 'Мария',
      middle_name: '',
      last_name: 'Петрова',
      headline: '',
      city: 'София',
      bio: '',
      skills: 'Figma, Canva',
    });
  });
});

describe('onboardingProblem', () => {
  it('passes a complete form', () => {
    expect(onboardingProblem(draft)).toBeNull();
  });
  it('checks the name before the dream, like the website', () => {
    expect(onboardingProblem({ ...draft, first_name: 'М', dream: '' })).toBe('errNameFirst');
    expect(onboardingProblem({ ...draft, middle_name: '1' })).toBe('errNameMiddle');
    expect(onboardingProblem({ ...draft, last_name: '' })).toBe('errNameLast');
  });
  it('needs a dream of at least three characters', () => {
    expect(onboardingProblem({ ...draft, dream: ' ab ' })).toBe('errDream');
    expect(onboardingProblem({ ...draft, dream: 'Готвач' })).toBeNull();
  });
});

describe('onboardingOutcome', () => {
  it('reads the fallback notice from the website redirect', () => {
    expect(onboardingOutcome('/path')).toBe('created');
    expect(onboardingOutcome('/path?notice=fallback')).toBe('fallback');
    expect(onboardingOutcome('/path?x=1&notice=fallback')).toBe('fallback');
  });
});

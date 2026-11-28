/**
 * Who may use the v3 learning loop that Martin's coach part adds (mentor, review test, chapter interview):
 * young people and experienced job seekers. Employers never learn on the platform. One rule, used by every
 * gate, so the pages, actions and menu cannot drift apart (decided 2026-11-28: interviews are open to experienced users).
 */
export const LEARNER_ROLES = ["youth", "experienced"] as const;
export type LearnerRole = (typeof LEARNER_ROLES)[number];

export function isLearnerRole(role: unknown): role is LearnerRole {
  return role === "youth" || role === "experienced";
}

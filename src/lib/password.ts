/**
 * Password strength, shared by the browser (the meter while typing) and the server (the rule that is enforced).
 * A password is accepted when it is at least 8 characters, uses at least 3 of the 4 kinds of characters
 * (lowercase, uppercase, digits, symbols) and is not a well-known one. Letters of any alphabet count.
 */
export type StrengthLevel = "weak" | "fair" | "good" | "strong";
export type Strength = { score: 0 | 1 | 2 | 3 | 4; level: StrengthLevel; ok: boolean; common: boolean };
export type PasswordProblem = "weak" | "common";

export const MIN_PASSWORD_LENGTH = 8;

/** Passwords everyone tries first, and the words most "clever" variants are built from. */
const COMMON_WORDS = new Set([
  "password", "passw0rd", "parola", "парола", "qwerty", "qwertyuiop", "asdfgh", "asdfghjkl", "zxcvbn", "zxcvbnm", "admin", "administrator",
  "welcome", "letmein", "iloveyou", "monkey", "dragon", "football", "baseball", "master", "sunshine", "princess", "login", "abc123", "abcdef",
  "azerty", "trustno1", "oneforall", "internship", "student", "bulgaria", "българия", "софия", "любов", "обичамте", "квартира", "пролет", "лято",
]);

const SEQUENCES = ["0123456789", "1234567890", "abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm", "абвгдежзийклмнопрстуфхцчшщъьюя"];

function classesOf(pw: string): number {
  return [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\p{N}]/u].filter((re) => re.test(pw)).length;
}

export function isCommonPassword(pw: string): boolean {
  const lower = pw.toLowerCase();
  if (/^(.)\1+$/u.test(lower)) return true; // aaaaaaaa
  // a run from the keyboard, the alphabet or the digits (12345678, abcdefgh, qwertyui)
  if (lower.length >= 6 && SEQUENCES.some((s) => s.includes(lower) || [...s].reverse().join("").includes(lower))) return true;
  if (COMMON_WORDS.has(lower)) return true;
  // "Password123!", "Parola2026": a known word with digits and symbols around it
  const core = lower.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
  return core.length >= 5 && COMMON_WORDS.has(core);
}

export function passwordStrength(pw: string): Strength {
  const length = [...pw].length;
  const common = isCommonPassword(pw);
  if (length === 0) return { score: 0, level: "weak", ok: false, common: false };
  if (length < MIN_PASSWORD_LENGTH || common) return { score: 0, level: "weak", ok: false, common };
  const classes = classesOf(pw);
  let score: Strength["score"];
  if (classes <= 2) score = 1;
  else if (classes === 3) score = length >= 12 ? 3 : 2;
  else score = length >= 12 ? 4 : 3;
  const level: StrengthLevel = score <= 1 ? "weak" : score === 2 ? "fair" : score === 3 ? "good" : "strong";
  return { score, level, ok: score >= 2, common };
}

/** What is wrong with a password the server is about to accept, or null if it is fine. */
export function passwordProblem(pw: string): PasswordProblem | null {
  const s = passwordStrength(pw);
  if (s.ok) return null;
  return s.common ? "common" : "weak";
}

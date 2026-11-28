import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const MAX_SEAL_LENGTH = 1024;
const base64url = /^[a-zA-Z0-9_-]+$/;

type Audience = { userId: string; lessonId: string; questionId: string };
type TaskResponse = Audience & { answer: string };

function key(secret: string, label: string) {
  if (!secret) throw new Error("Task key unavailable");
  return createHmac("sha256", secret).update(label).digest();
}

function binding({ userId, lessonId, questionId }: Audience) {
  return { userId, lessonId: lessonId.toLowerCase(), questionId };
}

function answerHash(answer: string) {
  return createHash("sha256").update(answer, "utf8").digest("base64url");
}

function signature(payload: string, secret: string) {
  return createHmac("sha256", key(secret, "oneforall-task-grade-v1")).update(payload).digest();
}

function validScore(score: unknown): score is number {
  return typeof score === "number" && Number.isFinite(score) && score >= 0 && score <= 1;
}

export function sealTaskGrade(response: TaskResponse, score: number, secret: string, now = Date.now()): string {
  if (!validScore(score)) throw new Error("Invalid task grade");
  const payload = Buffer.from(JSON.stringify({
    ...binding(response), answerHash: answerHash(response.answer), score, expiresAt: now + TWO_HOURS_MS,
  })).toString("base64url");
  return `${payload}.${signature(payload, secret).toString("base64url")}`;
}

export function verifyTaskGrade(seal: unknown, response: TaskResponse, secret: string, now = Date.now()): number | undefined {
  if (!secret || typeof seal !== "string" || seal.length > MAX_SEAL_LENGTH) return;
  const [payload, mac, extra] = seal.split(".");
  if (extra !== undefined || !base64url.test(payload) || mac?.length !== 43 || !base64url.test(mac)) return;
  const supplied = Buffer.from(mac, "base64url");
  const expected = signature(payload, secret);
  if (!timingSafeEqual(expected, supplied) || supplied.toString("base64url") !== mac) return;

  try {
    const { userId, lessonId, questionId, answerHash: hash, score, expiresAt } = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    if (userId !== response.userId || lessonId !== response.lessonId.toLowerCase() || questionId !== response.questionId
      || hash !== answerHash(response.answer) || !validScore(score) || !Number.isSafeInteger(expiresAt) || expiresAt <= now) return;
    return score;
  } catch {
    return;
  }
}

/** Lesson owners can read the JSONB directly. Only the grading action decrypts the example. */
export function sealModelAnswer(answer: string, audience: Audience, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret, "oneforall-task-model-answer-v1"), iv);
  cipher.setAAD(Buffer.from(JSON.stringify(binding(audience))));
  const encrypted = Buffer.concat([cipher.update(answer, "utf8"), cipher.final()]);
  return ["v1", ...[iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url"))].join(".");
}

export function openModelAnswer(sealed: string, audience: Audience, secret: string): string {
  const [version, iv, tag, encrypted] = sealed.split(".");
  if (version !== "v1") throw new Error("Unsupported model answer");
  const decipher = createDecipheriv("aes-256-gcm", key(secret, "oneforall-task-model-answer-v1"), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(JSON.stringify(binding(audience))));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, "base64url")), decipher.final()]).toString("utf8");
}

import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import type { ReviewPlan } from "./review";

type Audience = { userId: string; attemptId: string };

function storageKey(secret: string) {
  if (!secret) throw new Error("Review storage key unavailable");
  return createHmac("sha256", secret).update("oneforall-review-storage-v1").digest();
}

function associatedData({ userId, attemptId }: Audience) {
  return Buffer.from(`${userId}:${attemptId}`);
}

/** Seal the complete question set before writing it to a row that its owner can read. */
export function sealReviewPlan(plan: ReviewPlan, audience: Audience, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", storageKey(secret), iv);
  cipher.setAAD(associatedData(audience));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(plan), "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), encrypted]
    .map((part) => typeof part === "string" ? part : part.toString("base64url"))
    .join(".");
}

/** Verify and open the question set for the attempt that originally stored it. */
export function openReviewPlan(value: string, audience: Audience, secret: string): ReviewPlan {
  const [version, iv, tag, encrypted, extra] = value.split(".");
  if (version !== "v1" || !iv || !tag || !encrypted || extra !== undefined) {
    throw new Error("Invalid review question set");
  }
  const decipher = createDecipheriv("aes-256-gcm", storageKey(secret), Buffer.from(iv, "base64url"));
  decipher.setAAD(associatedData(audience));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  const plan = Buffer.concat([decipher.update(Buffer.from(encrypted, "base64url")), decipher.final()]);
  return JSON.parse(plan.toString("utf8")) as ReviewPlan;
}

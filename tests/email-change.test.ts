import { describe, expect, it } from "vitest";
import { signEmailChange, verifyEmailChange } from "@/lib/email-change";

const claims = { uid: "11111111-1111-1111-1111-111111111111", from: "old@example.com", to: "new@example.com" };
const secret = "test-secret";

describe("email change token", () => {
  it("round-trips the claims", () => {
    expect(verifyEmailChange(signEmailChange(claims, secret), secret)).toEqual(claims);
  });
  it("rejects a token signed with another secret", () => {
    expect(verifyEmailChange(signEmailChange(claims, "other"), secret)).toBeNull();
  });
  it("rejects a changed payload", () => {
    const [, sig] = signEmailChange(claims, secret).split(".");
    const forged = Buffer.from(JSON.stringify({ u: claims.uid, f: claims.from, t: "attacker@example.com", x: Date.now() + 1e6 })).toString("base64url");
    expect(verifyEmailChange(`${forged}.${sig}`, secret)).toBeNull();
  });
  it("expires after an hour", () => {
    const t0 = Date.parse("2026-11-27T10:00:00Z");
    const token = signEmailChange(claims, secret, t0);
    expect(verifyEmailChange(token, secret, t0 + 59 * 60_000)).toEqual(claims);
    expect(verifyEmailChange(token, secret, t0 + 61 * 60_000)).toBeNull();
  });
  it("rejects garbage", () => {
    for (const bad of ["", "abc", "a.b.c", "....", "x.y"]) expect(verifyEmailChange(bad, secret)).toBeNull();
  });
});

import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { linkedinBg, linkedinEn } from "@/lib/i18n/linkedin";
import { linkedinConfirmMail } from "@/lib/linkedin/mail";
import { CHECKS_PER_DAY, checksLeft, hasProfileItem, isEmail, profileUsernameFromLookup, sameProfile } from "@/lib/linkedin/verify";
import { hashConfirmToken, newConfirmToken } from "@/lib/linkedin/verify-server";

describe("the daily cap of paid checks", () => {
  it("allows a check until the cap is reached", () => {
    expect(checksLeft(0)).toBe(true);
    expect(checksLeft(CHECKS_PER_DAY - 1)).toBe(true);
    expect(checksLeft(CHECKS_PER_DAY)).toBe(false);
  });
});

describe("email and profile matching", () => {
  it("takes plausible emails only", () => {
    expect(isEmail("ana@example.com")).toBe(true);
    expect(isEmail("ana@example")).toBe(false);
    expect(isEmail("ana example@x.com")).toBe(false);
    expect(isEmail(`${"a".repeat(250)}@x.com`)).toBe(false);
  });

  it("compares usernames without case or spaces", () => {
    expect(sameProfile("Ana-Petrova", " ana-petrova ")).toBe(true);
    expect(sameProfile("ana-petrova", "ivan-ivanov")).toBe(false);
  });

  it("reads the LinkedIn username from a lookup answer for this email", () => {
    const items = [{ email: "ana@example.com", linkedinUrl: "https://www.linkedin.com/in/ana-petrova/" }];
    expect(profileUsernameFromLookup(items, "ANA@example.com")).toBe("ana-petrova");
  });

  it("ignores an answer that names another email, and accepts an answer without one", () => {
    expect(profileUsernameFromLookup([{ email: "other@example.com", profileUrl: "https://linkedin.com/in/x" }], "ana@example.com")).toBeNull();
    expect(profileUsernameFromLookup([{ profile_url: "https://www.linkedin.com/in/ivan" }], "ana@example.com")).toBe("ivan");
  });

  it("finds nothing when the answer has no profile", () => {
    expect(profileUsernameFromLookup([], "ana@example.com")).toBeNull();
    expect(profileUsernameFromLookup([{ email: "ana@example.com" }], "ana@example.com")).toBeNull();
  });

  it("counts a profile check only when an item is not an error", () => {
    expect(hasProfileItem([{ name: "Ana" }])).toBe(true);
    expect(hasProfileItem([{ error: "not found" }])).toBe(false);
    expect(hasProfileItem([])).toBe(false);
  });
});

describe("confirmation tokens", () => {
  it("makes long random tokens and keeps only their hash", () => {
    const token = newConfirmToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(newConfirmToken()).not.toBe(token);
    expect(hashConfirmToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashConfirmToken(token)).not.toContain(token);
    expect(hashConfirmToken(token)).toBe(hashConfirmToken(token));
  });
});

describe("texts", () => {
  it("has the same keys in both languages and no emoji", () => {
    expect(Object.keys(linkedinBg).sort()).toEqual(Object.keys(linkedinEn).sort());
    expect(JSON.stringify([linkedinBg, linkedinEn])).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("puts the confirmation link in the email, in the language of the page", () => {
    const mail = linkedinConfirmMail("bg", "https://example.test/linkedin/confirm?token=abc");
    expect(mail.subject).toBe(linkedinBg.mailSubject);
    expect(mail.html).toContain("https://example.test/linkedin/confirm?token=abc");
    expect(mail.text).toContain("https://example.test/linkedin/confirm?token=abc");
    expect(linkedinConfirmMail("en", "x").subject).toBe(linkedinEn.mailSubject);
  });
});

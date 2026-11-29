import { describe, expect, it } from "vitest";
import { isGamePage } from "@/lib/focus";

describe("the game pages", () => {
  it("are the path, the lessons and the boss interviews, and nothing else", () => {
    expect(isGamePage("/path")).toBe(true);
    expect(isGamePage("/learn/abc")).toBe(true);
    expect(isGamePage("/interview/ch1")).toBe(true);
    expect(isGamePage("/career/career")).toBe(false);
    expect(isGamePage("/pathology")).toBe(false);
    expect(isGamePage("/dashboard")).toBe(false);
  });
});

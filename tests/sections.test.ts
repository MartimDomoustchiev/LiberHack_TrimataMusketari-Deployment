import { describe, expect, it } from "vitest";
import { hidesBottomTabs, sectionForPath } from "@/lib/sections";

describe("sectionForPath", () => {
  const id = "my-id";

  it.each([
    ["/dashboard", "home"], ["/learn/lesson", "learn"], ["/path", "learn"], ["/interview/chapter", "learn"],
    ["/internships/id/apply", "work"], ["/jobs/pasted/id", "work"], ["/career", "work"], ["/applications", "work"],
    ["/network", "people"], ["/messages/id", "people"], ["/discover", "people"], ["/profile/other-id", "people"],
    ["/me", "profile"], ["/log", "profile"], ["/cv/print", "profile"], ["/settings", "profile"],
    ["/billing/demo-checkout", "profile"], ["/admin", "profile"], ["/profile/my-id", "profile"],
  ])("maps %s to %s for learners", (pathname, section) => {
    expect(sectionForPath(pathname, "youth", id)).toBe(section);
    expect(sectionForPath(pathname, "experienced", id)).toBe(section);
  });

  it.each([
    ["/dashboard", "home"], ["/listings/id/edit", "listings"], ["/discover", "talent"], ["/profile/other-id", "talent"],
    ["/messages/id", "messages"], ["/me", "profile"], ["/settings", "profile"], ["/billing/demo-checkout", "profile"],
    ["/admin", "profile"], ["/profile/my-id/", "profile"],
  ])("maps %s to %s for employers", (pathname, section) => {
    expect(sectionForPath(pathname, "employer", id)).toBe(section);
  });

  it("leaves unassigned routes unselected and matches whole segments", () => {
    expect(sectionForPath("/employers", "employer", id)).toBeUndefined();
    expect(sectionForPath("/learning", "youth", id)).toBeUndefined();
    expect(sectionForPath("/listings", "experienced", id)).toBeUndefined();
  });
});

describe("hidesBottomTabs", () => {
  it.each(["/learn/id", "/interview/id/", "/messages/id", "/onboarding", "/internships/id/apply", "/cv/print"])(
    "hides tabs at %s", (pathname) => expect(hidesBottomTabs(pathname)).toBe(true),
  );

  it.each(["/learn", "/interview", "/messages/", "/internships/id", "/cv", "/me"])(
    "shows tabs at %s", (pathname) => expect(hidesBottomTabs(pathname)).toBe(false),
  );
});

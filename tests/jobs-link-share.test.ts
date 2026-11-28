import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";
import { readSharedParams } from "@/lib/jobs/share";

/**
 * The phone's share sheet (PARALLEL_PLAN.md DEN-6): the manifest's `share_target` sends a shared link to /jobs with GET
 * (params url -> "link", text -> "text", title -> "title"), and /jobs only PREFILLS its boxes from them. The manifest
 * must not change in any other way, and the share target stays behind the v3 flag like the page itself.
 */

vi.mock("server-only", () => ({}));

afterEach(() => vi.unstubAllEnvs());

describe("manifest share_target", () => {
  it("sends a shared link to /jobs with GET: url -> link, text -> text, title -> title", () => {
    vi.stubEnv("FEATURE_V3", "1");
    expect(manifest().share_target).toEqual({ action: "/jobs", method: "GET", params: { url: "link", text: "text", title: "title" } });
  });

  it("is not there while the v3 flag is off", () => {
    vi.stubEnv("FEATURE_V3", "");
    expect(manifest()).not.toHaveProperty("share_target");
  });

  it("changes nothing else in the manifest", () => {
    vi.stubEnv("FEATURE_V3", "1");
    const { share_target: shareTarget, ...withFlag } = manifest();
    expect(shareTarget).toBeDefined();
    vi.stubEnv("FEATURE_V3", "");
    expect(withFlag).toEqual(manifest());
    expect(withFlag).toMatchObject({ name: "OneForAll", start_url: "/dashboard", display: "standalone" });
  });

  it("the share target's own parameter names are exactly the ones /jobs reads", () => {
    vi.stubEnv("FEATURE_V3", "1");
    const params = manifest().share_target!.params as { url?: string; text?: string; title?: string };
    const query = { [params.url!]: "https://dev.bg/company/x/jobads/y", [params.title!]: "Job", [params.text!]: "see this" };
    expect(readSharedParams(query)).toEqual({ link: "https://dev.bg/company/x/jobads/y", text: null });
  });
});

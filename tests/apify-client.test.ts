import { describe, expect, it, vi } from "vitest";
import { ApifyError, actorSlug, getItems, getRun, isTerminalStatus, runSync, startRun } from "@/lib/apify/client";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("actorSlug", () => {
  it("turns user/name into user~name and refuses anything else", () => {
    expect(actorSlug("apimaestro/linkedin-profile-full-sections-scraper")).toBe("apimaestro~linkedin-profile-full-sections-scraper");
    expect(actorSlug("a~b")).toBe("a~b");
    expect(() => actorSlug("../../etc")).toThrow(ApifyError);
    expect(() => actorSlug("justaname")).toThrow(ApifyError);
  });
});

describe("runSync", () => {
  it("sends the token only in the Authorization header, never in the URL", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json([{ a: 1 }]));
    const items = await runSync("u/n", { usernames: ["x"] }, { token: "SECRET-TOKEN", fetchImpl, timeoutMs: 60_000 });
    expect(items).toEqual([{ a: 1 }]);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).not.toContain("SECRET-TOKEN");
    expect(String(url)).toContain("/acts/u~n/run-sync-get-dataset-items");
    expect(String(url)).toContain("timeout=60");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer SECRET-TOKEN");
    expect(init.method).toBe("POST");
  });

  it("refuses to run without a token", async () => {
    const fetchImpl = vi.fn();
    await expect(runSync("u/n", {}, { token: "  ", fetchImpl })).rejects.toMatchObject({ kind: "not-configured" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("never puts the token or the response body in an error", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ error: { message: "bad input SECRET-TOKEN my-private-profile" } }, 400));
    const err = await runSync("u/n", {}, { token: "SECRET-TOKEN", fetchImpl }).catch((e) => e);
    expect(err).toBeInstanceOf(ApifyError);
    expect(err.kind).toBe("http");
    expect(err.status).toBe(400);
    expect(err.message).not.toContain("SECRET-TOKEN");
    expect(err.message).not.toContain("private");
  });

  it("maps a network failure and a timeout to their own kinds", async () => {
    const down = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(runSync("u/n", {}, { token: "t", fetchImpl: down })).rejects.toMatchObject({ kind: "network" });
    const slow = vi.fn().mockRejectedValue(Object.assign(new Error("timeout"), { name: "TimeoutError" }));
    await expect(runSync("u/n", {}, { token: "t", fetchImpl: slow })).rejects.toMatchObject({ kind: "timeout" });
  });

  it("rejects a body that is not a list", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ not: "a list" }));
    await expect(runSync("u/n", {}, { token: "t", fetchImpl })).rejects.toMatchObject({ kind: "bad-response" });
  });
});

describe("startRun / getRun / getItems", () => {
  it("starts a run and reads the run id and dataset id", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ data: { id: "run1", status: "READY", defaultDatasetId: "ds1" } }));
    const run = await startRun("u/n", { q: 1 }, { token: "t", fetchImpl, maxItems: 20 });
    expect(run).toMatchObject({ id: "run1", status: "READY", datasetId: "ds1" });
    expect(String(fetchImpl.mock.calls[0][0])).toContain("maxItems=20");
  });

  it("reads a run's status and refuses ids that could change the path", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ data: { id: "run1", status: "SUCCEEDED", defaultDatasetId: "ds1", finishedAt: "2026-11-28T10:00:00Z" } }));
    expect(await getRun("run1", { token: "t", fetchImpl })).toMatchObject({ status: "SUCCEEDED", finishedAt: "2026-11-28T10:00:00Z" });
    await expect(getRun("../x", { token: "t", fetchImpl })).rejects.toBeInstanceOf(ApifyError);
    await expect(getItems("a/b", { token: "t", fetchImpl })).rejects.toBeInstanceOf(ApifyError);
  });

  it("caps the number of items asked for", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json([]));
    await getItems("ds1", { token: "t", fetchImpl, limit: 99999 });
    expect(String(fetchImpl.mock.calls[0][0])).toContain("limit=500");
  });
});

describe("isTerminalStatus", () => {
  it("knows when a run is over", () => {
    expect(["SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"].every(isTerminalStatus)).toBe(true);
    expect(["READY", "RUNNING", "TIMING-OUT", "ABORTING"].some(isTerminalStatus)).toBe(false);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/jobs/cleanup/route";
import { NotReadyError } from "@/lib/jobs/store";

const { makeStore, deleteJobsFetchedBefore } = vi.hoisted(() => ({ makeStore: vi.fn(), deleteJobsFetchedBefore: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/jobs/store-supabase", () => ({ supabaseJobsStore: makeStore }));

const request = (authorization?: string) => new Request("https://example.test/api/jobs/cleanup", {
  headers: authorization === undefined ? undefined : { authorization },
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-28T12:30:00.000Z"));
  vi.stubEnv("CRON_SECRET", "test-secret");
  vi.stubEnv("FEATURE_V3", "1");
  makeStore.mockReturnValue({ deleteJobsFetchedBefore });
  deleteJobsFetchedBefore.mockResolvedValue(12);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("GET /api/jobs/cleanup", () => {
  it.each([undefined, ""])("fails closed with CRON_SECRET %s", async (secret) => {
    vi.stubEnv("CRON_SECRET", secret);
    const response = await GET(request("Bearer test-secret"));
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(makeStore).not.toHaveBeenCalled();
  });

  it.each([undefined, "Bearer test-secrex", "Bearer wrong", "Basic test-secret"])("rejects auth %s before checking the flag", async (value) => {
    vi.stubEnv("FEATURE_V3", "0");
    expect((await GET(request(value))).status).toBe(401);
    expect(makeStore).not.toHaveBeenCalled();
  });

  it("returns 404 with valid auth when v3 is off", async () => {
    vi.stubEnv("FEATURE_V3", "0");
    const response = await GET(request("Bearer test-secret"));
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(makeStore).not.toHaveBeenCalled();
  });

  it("deletes ads older than 30 days and returns only the count", async () => {
    const response = await GET(request("Bearer test-secret"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ deleted: 12 });
    expect(deleteJobsFetchedBefore).toHaveBeenCalledExactlyOnceWith("2026-10-29T12:30:00.000Z");
  });

  it("returns zero when the jobs schema is unavailable and 500 for other failures", async () => {
    deleteJobsFetchedBefore.mockRejectedValueOnce(new NotReadyError()).mockRejectedValueOnce(new Error("private details"));
    const missing = await GET(request("Bearer test-secret"));
    expect(await missing.json()).toEqual({ deleted: 0 });
    const failed = await GET(request("Bearer test-secret"));
    expect(failed.status).toBe(500);
    expect(failed.headers.get("cache-control")).toBe("no-store");
    expect(await failed.text()).toBe("");
  });
});

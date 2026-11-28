import { describe, expect, it, vi } from "vitest";
import { pollRun, type RunResponse } from "@/lib/jobs/poll";

const FAST = { firstMs: 1, everyMs: 1, giveUpMs: 60 };

const reply = (status: "running" | "done" | "failed", jobs: unknown[] = []) =>
  new Response(JSON.stringify({ run: { id: "r1", source: "dev.bg", name: "dev.bg", status, error: null }, jobs }), { status: 200 });

async function run(fetchImpl: typeof fetch, signal = new AbortController().signal) {
  const data: RunResponse[] = [];
  const giveUp = vi.fn();
  await pollRun("r1", signal, (d) => data.push(d), giveUp, { ...FAST, fetchImpl });
  return { data, giveUp };
}

describe("pollRun", () => {
  it("asks again while the run is running and stops as soon as it is done", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(reply("running")).mockResolvedValueOnce(reply("running")).mockResolvedValueOnce(reply("done", [{ id: "j" }]));
    const { data, giveUp } = await run(fetchImpl as unknown as typeof fetch);
    expect(data.map((d) => d.run.status)).toEqual(["running", "running", "done"]);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(giveUp).not.toHaveBeenCalled();
  });

  it("stops on a failed run without asking again", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply("failed"));
    const { data } = await run(fetchImpl as unknown as typeof fetch);
    expect(data).toHaveLength(1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("asks for the run by its id, encoded, and never from a cache", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply("done"));
    await pollRun("a/b c", new AbortController().signal, () => undefined, () => undefined, { ...FAST, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/jobs/search/a%2Fb%20c");
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
  });

  it("retries after a server error or a lost connection", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 503 }))
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(reply("done"));
    const { data, giveUp } = await run(fetchImpl as unknown as typeof fetch);
    expect(data.map((d) => d.run.status)).toEqual(["done"]);
    expect(giveUp).not.toHaveBeenCalled();
  });

  it("stops immediately and reports a jobs schema outage", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(Response.json({ error: "not-ready" }, { status: 503 }));
    const { data, giveUp } = await run(fetchImpl);
    expect(data).toEqual([]);
    expect(giveUp).toHaveBeenCalledExactlyOnceWith("not-ready");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("gives up at once on 'not signed in' or 'not found'", async () => {
    for (const status of [401, 403, 404]) {
      const fetchImpl = vi.fn().mockResolvedValue(new Response("{}", { status }));
      const { data, giveUp } = await run(fetchImpl as unknown as typeof fetch);
      expect(data).toEqual([]);
      expect(giveUp).toHaveBeenCalledTimes(1);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  });

  it("gives up after the time limit when the run never finishes", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => reply("running"));
    const { giveUp } = await run(fetchImpl as unknown as typeof fetch);
    expect(giveUp).toHaveBeenCalledTimes(1);
  });

  it("ignores an answer that is not a run", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ hello: "world" }), { status: 200 }));
    const { data, giveUp } = await run(fetchImpl as unknown as typeof fetch);
    expect(data).toEqual([]);
    expect(giveUp).toHaveBeenCalledTimes(1);
  });

  it("calls nothing after it is aborted (a new search, or leaving the page)", async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn().mockImplementation(async () => {
      controller.abort();
      return reply("done");
    });
    const { data, giveUp } = await run(fetchImpl as unknown as typeof fetch, controller.signal);
    expect(data).toEqual([]);
    expect(giveUp).not.toHaveBeenCalled();

    const already = new AbortController();
    already.abort();
    const never = vi.fn();
    await pollRun("r1", already.signal, never, never, { ...FAST, fetchImpl: never as unknown as typeof fetch });
    expect(never).not.toHaveBeenCalled();
  });
});

import type { JobCardData } from "@/lib/jobs/cards";
import type { RunView } from "@/lib/jobs/types";

/**
 * Browser-side polling of one run (`GET /api/jobs/search/[id]`), shared by the search box and the link box.
 * Every run is polled on its own, so a site that is slow or fails never holds the others back. No hooks and no
 * "server-only", so tests can run it with a fake `fetch`.
 */

export type RunResponse = { run: RunView; jobs: JobCardData[] };

export const POLL_FIRST_MS = 2000;
export const POLL_EVERY_MS = 2500;
/** After this long we stop asking and show "didn't answer" (the server gives up on its own at about 3 minutes). */
export const POLL_GIVE_UP_MS = 240_000;

export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

function isRunResponse(data: unknown): data is RunResponse {
  const d = data as { run?: { status?: unknown }; jobs?: unknown } | null;
  return Boolean(d && d.run && typeof d.run.status === "string" && Array.isArray(d.jobs));
}

/**
 * Asks for the run until it is done or failed. A server error or a lost connection is retried; "not signed in" and
 * "not found" stop at once (`onGiveUp`), as does an explicit "not-ready" from the jobs API.
 */
export async function pollRun(
  runId: string,
  signal: AbortSignal,
  onData: (data: RunResponse) => void,
  onGiveUp: (reason?: "not-ready") => void,
  opts: { fetchImpl?: typeof fetch; firstMs?: number; everyMs?: number; giveUpMs?: number } = {},
): Promise<void> {
  const doFetch = opts.fetchImpl ?? fetch;
  const started = Date.now();
  await sleep(opts.firstMs ?? POLL_FIRST_MS, signal);
  while (!signal.aborted) {
    try {
      const res = await doFetch(`/api/jobs/search/${encodeURIComponent(runId)}`, { signal, cache: "no-store" });
      if (res.ok) {
        const data: unknown = await res.json();
        if (signal.aborted) return;
        if (isRunResponse(data)) {
          onData(data);
          if (data.run.status !== "running") return;
        }
      } else if (res.status < 500) {
        if (!signal.aborted) onGiveUp();
        return;
      } else if (res.status === 503) {
        const data = await res.json().catch(() => null) as { error?: unknown } | null;
        if (signal.aborted) return;
        if (data?.error === "not-ready") {
          onGiveUp("not-ready");
          return;
        }
      }
    } catch {
      if (signal.aborted) return;
    }
    if (Date.now() - started > (opts.giveUpMs ?? POLL_GIVE_UP_MS)) {
      if (!signal.aborted) onGiveUp();
      return;
    }
    await sleep(opts.everyMs ?? POLL_EVERY_MS, signal);
  }
}

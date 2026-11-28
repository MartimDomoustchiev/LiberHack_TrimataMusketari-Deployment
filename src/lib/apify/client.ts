/**
 * One small Apify client for all six actors (the LinkedIn profile actor and the five job-site actors).
 * Plain `fetch`; no dependency. The token comes from APIFY_TOKEN and goes only in the Authorization
 * header: never in a URL, a log line or an error message.
 *
 * Pure of Next.js and of "server-only" so it can be unit-tested with an injected `fetch`. Only import it
 * from server code: the token must never reach the browser.
 */

const BASE = "https://api.apify.com/v2";

export class ApifyError extends Error {
  constructor(
    message: string,
    readonly kind: "not-configured" | "http" | "timeout" | "network" | "bad-response",
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApifyError";
  }
}

export type ApifyRunStatus = "READY" | "RUNNING" | "SUCCEEDED" | "FAILED" | "TIMING-OUT" | "TIMED-OUT" | "ABORTING" | "ABORTED";
export type ApifyRun = { id: string; status: ApifyRunStatus | string; datasetId: string | null; startedAt: string | null; finishedAt: string | null };

type Options = { fetchImpl?: typeof fetch; token?: string };

export function apifyConfigured(token = process.env.APIFY_TOKEN): boolean {
  return Boolean(token && token.trim());
}

/** Apify addresses an actor as "user~name" in URLs; the docs and this repo write "user/name". */
export function actorSlug(actor: string): string {
  if (!/^[A-Za-z0-9_.-]+[/~][A-Za-z0-9_.-]+$/.test(actor)) throw new ApifyError("Invalid actor name.", "bad-response");
  return actor.replace("/", "~");
}

/** A finished run that produced no items still counts as success; these statuses mean "give up". */
export function isTerminalStatus(status: string): boolean {
  return ["SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"].includes(status);
}

async function call(path: string, init: RequestInit, timeoutMs: number, opts: Options): Promise<unknown> {
  const token = (opts.token ?? process.env.APIFY_TOKEN ?? "").trim();
  if (!token) throw new ApifyError("APIFY_TOKEN is not set.", "not-configured");
  const doFetch = opts.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await doFetch(`${BASE}${path}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    throw new ApifyError(timedOut ? "Apify did not answer in time." : "Could not reach Apify.", timedOut ? "timeout" : "network");
  }
  if (!res.ok) {
    // never echo the response body: it can contain the input we sent
    throw new ApifyError(`Apify answered ${res.status}.`, "http", res.status);
  }
  try {
    return await res.json();
  } catch {
    throw new ApifyError("Apify returned something that is not JSON.", "bad-response", res.status);
  }
}

function asItems(body: unknown): unknown[] {
  if (!Array.isArray(body)) throw new ApifyError("Apify returned an unexpected shape.", "bad-response");
  return body;
}

function asRun(body: unknown): ApifyRun {
  const data = (body as { data?: Record<string, unknown> } | null)?.data;
  if (!data || typeof data.id !== "string") throw new ApifyError("Apify returned an unexpected run.", "bad-response");
  return {
    id: data.id,
    status: typeof data.status === "string" ? data.status : "READY",
    datasetId: typeof data.defaultDatasetId === "string" ? data.defaultDatasetId : null,
    startedAt: typeof data.startedAt === "string" ? data.startedAt : null,
    finishedAt: typeof data.finishedAt === "string" ? data.finishedAt : null,
  };
}

/**
 * One-off run that waits for the result (used for a single LinkedIn profile, or one job link).
 * Apify itself stops the run after `timeoutMs`; our own request gets a little longer than that.
 */
export async function runSync(actor: string, input: unknown, opts: Options & { timeoutMs?: number; maxItems?: number } = {}): Promise<unknown[]> {
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const params = new URLSearchParams({ timeout: String(Math.max(1, Math.round(timeoutMs / 1000))), format: "json", clean: "true" });
  if (opts.maxItems) params.set("maxItems", String(opts.maxItems));
  const body = await call(
    `/acts/${actorSlug(actor)}/run-sync-get-dataset-items?${params}`,
    { method: "POST", body: JSON.stringify(input) },
    timeoutMs + 10_000,
    opts,
  );
  return asItems(body);
}

/** Starts a run without waiting (the job searches poll it later). */
export async function startRun(actor: string, input: unknown, opts: Options & { maxItems?: number; timeoutSecs?: number } = {}): Promise<ApifyRun> {
  const params = new URLSearchParams();
  if (opts.maxItems) params.set("maxItems", String(opts.maxItems));
  if (opts.timeoutSecs) params.set("timeout", String(opts.timeoutSecs));
  const query = params.toString();
  const body = await call(`/acts/${actorSlug(actor)}/runs${query ? `?${query}` : ""}`, { method: "POST", body: JSON.stringify(input) }, 30_000, opts);
  return asRun(body);
}

export async function getRun(runId: string, opts: Options = {}): Promise<ApifyRun> {
  if (!/^[A-Za-z0-9]+$/.test(runId)) throw new ApifyError("Invalid run id.", "bad-response");
  return asRun(await call(`/actor-runs/${runId}`, { method: "GET" }, 20_000, opts));
}

export async function getItems(datasetId: string, opts: Options & { limit?: number } = {}): Promise<unknown[]> {
  if (!/^[A-Za-z0-9]+$/.test(datasetId)) throw new ApifyError("Invalid dataset id.", "bad-response");
  const params = new URLSearchParams({ format: "json", clean: "true", limit: String(Math.max(1, Math.min(opts.limit ?? 100, 500))) });
  return asItems(await call(`/datasets/${datasetId}/items?${params}`, { method: "GET" }, 30_000, opts));
}

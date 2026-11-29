import type { ExternalJob } from "@/lib/contracts";
import type { Commitment } from "@/lib/jobs/limits";
import { NotReadyError, type JobsStore } from "@/lib/jobs/store";
import { isExternalSourceId, type ExternalJobRow, type NewRun, type RunPatch } from "@/lib/jobs/types";
import type { ExternalSourceId, RunRow } from "@/lib/jobs/types";

/**
 * An in-memory `JobsStore` with the same rules as the database one. Used by the tests (the search, the link flow and
 * the API handlers all run against it, so no test needs a database or a network). It is not used in production.
 * `notReady = true` makes every call fail like a missing table would.
 */
export class MemoryJobsStore implements JobsStore {
  runs: RunRow[] = [];
  jobs: ExternalJobRow[] = [];
  notReady = false;
  deletedBefore: string[] = [];
  private counter = 0;

  /** A valid UUID, so the id checks in the handlers accept it. */
  private nextId(): string {
    this.counter += 1;
    return `00000000-0000-4000-8000-${String(this.counter).padStart(12, "0")}`;
  }

  private guard(): void {
    if (this.notReady) throw new NotReadyError();
  }

  async searchStartTimes(userId: string, sinceIso: string): Promise<string[]> {
    this.guard();
    return this.runs.filter((r) => r.userId === userId && r.keyword !== null && r.startedAt >= sinceIso).map((r) => r.startedAt);
  }

  async countLinkRuns(userId: string, sinceIso: string): Promise<number> {
    this.guard();
    return this.runs.filter((r) => r.userId === userId && r.url !== null && r.apifyRunId !== null && r.startedAt >= sinceIso).length;
  }

  async apifyRunIdsSince(sinceIso: string): Promise<string[]> {
    this.guard();
    return this.runs.filter((r) => r.startedAt >= sinceIso && r.apifyRunId !== null).map((r) => r.apifyRunId as string);
  }

  async findDoneRun(source: ExternalSourceId, keyword: string, sinceIso: string): Promise<RunRow | null> {
    this.guard();
    const matches = this.runs
      .filter((r) => r.source === source && r.keyword === keyword && r.status === "done" && r.finishedAt !== null && r.finishedAt >= sinceIso)
      .sort((a, b) => (b.finishedAt as string).localeCompare(a.finishedAt as string));
    return matches[0] ? { ...matches[0], resultIds: [...matches[0].resultIds] } : null;
  }

  async findDoneLinkRun(url: string, sinceIso: string): Promise<RunRow | null> {
    this.guard();
    const matches = this.runs
      .filter((r) => r.url === url && r.status === "done" && r.finishedAt !== null && r.finishedAt >= sinceIso)
      .sort((a, b) => (b.finishedAt as string).localeCompare(a.finishedAt as string));
    return matches[0] ? { ...matches[0], resultIds: [...matches[0].resultIds] } : null;
  }

  async findRunningRun(source: ExternalSourceId, keyword: string, sinceIso: string): Promise<RunRow | null> {
    this.guard();
    const match = this.runs
      .filter((r) => r.source === source && r.keyword === keyword && r.status === "running" && r.apifyRunId !== null && r.startedAt >= sinceIso)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
    return match ? { ...match, resultIds: [...match.resultIds] } : null;
  }

  async runCommitments(sinceIso: string): Promise<Commitment[]> {
    this.guard();
    return this.runs
      .filter((r) => r.startedAt >= sinceIso && (r.apifyRunId !== null || r.status === "running"))
      .map((r) => ({ id: r.id, apifyRunId: r.apifyRunId, startedAt: r.startedAt, status: r.status }));
  }

  async listLinkRunStarts(userId: string, sinceIso: string): Promise<{ id: string; startedAt: string }[]> {
    this.guard();
    return this.runs
      .filter((r) => r.userId === userId && r.url !== null && r.startedAt >= sinceIso && (r.apifyRunId !== null || r.status === "running"))
      .map((r) => ({ id: r.id, startedAt: r.startedAt }));
  }

  async deleteRuns(userId: string, ids: string[]): Promise<void> {
    this.guard();
    this.runs = this.runs.filter((r) => !(r.userId === userId && ids.includes(r.id)));
  }

  async insertRun(run: NewRun): Promise<RunRow> {
    this.guard();
    const row: RunRow = { ...run, resultIds: [...run.resultIds], id: this.nextId() };
    this.runs.push(row);
    return { ...row, resultIds: [...row.resultIds] };
  }

  async getRun(id: string): Promise<RunRow | null> {
    this.guard();
    const row = this.runs.find((r) => r.id === id);
    return row ? { ...row, resultIds: [...row.resultIds] } : null;
  }

  async updateRun(id: string, patch: RunPatch, onlyIfRunning: boolean): Promise<void> {
    this.guard();
    const row = this.runs.find((r) => r.id === id);
    if (!row) return;
    if (onlyIfRunning && row.status !== "running") return;
    Object.assign(row, patch);
  }

  async findScrapeRun(apifyRunId: string): Promise<RunRow | null> {
    this.guard();
    const first = this.runs.filter(row => row.apifyRunId === apifyRunId)
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id))[0];
    return first ? this.getRun(first.id) : null;
  }

  async transitionRun(observed: RunRow, patch: RunPatch): Promise<RunRow | null> {
    this.guard();
    const row = this.runs.find(run => run.id === observed.id);
    if (!row || row.status !== "running" || row.finishedAt !== observed.finishedAt) return null;
    Object.assign(row, patch);
    return this.getRun(row.id);
  }

  async upsertJobs(jobs: ExternalJob[], fetchedAtIso: string): Promise<{ id: string; url: string }[]> {
    this.guard();
    const out: { id: string; url: string }[] = [];
    for (const job of jobs) {
      if (!isExternalSourceId(job.source)) continue;
      const existing = this.jobs.find((j) => j.url === job.url);
      if (existing) {
        // like the database: every column of the payload is updated, `jobProfileId` is not part of it
        if (existing.fetchedAt <= fetchedAtIso) {
          Object.assign(existing, { closed: undefined, validThrough: undefined, remote: undefined }, job, { fetchedAt: fetchedAtIso });
        }
        out.push({ id: existing.id, url: existing.url });
      } else {
        const row: ExternalJobRow = {
          ...job,
          source: job.source,
          id: this.nextId(),
          fetchedAt: fetchedAtIso,
          jobProfileId: null,
        };
        this.jobs.push(row);
        out.push({ id: row.id, url: row.url });
      }
    }
    return out;
  }

  async getJobsByIds(ids: string[]): Promise<ExternalJobRow[]> {
    this.guard();
    const out: ExternalJobRow[] = [];
    for (const id of ids) {
      const job = this.jobs.find((j) => j.id === id);
      if (job) out.push({ ...job });
    }
    return out;
  }

  async getJobByUrl(url: string): Promise<ExternalJobRow | null> {
    this.guard();
    const job = this.jobs.find((j) => j.url === url);
    return job ? { ...job } : null;
  }

  async userCanSeeJob(userId: string, jobId: string): Promise<boolean> {
    this.guard();
    return this.runs.some((r) => r.userId === userId && r.resultIds.includes(jobId));
  }

  async setJobProfileId(jobId: string, profileId: string): Promise<void> {
    this.guard();
    const job = this.jobs.find((j) => j.id === jobId);
    if (job) job.jobProfileId = profileId;
  }

  async deleteJobsFetchedBefore(iso: string): Promise<number> {
    this.guard();
    this.deletedBefore.push(iso);
    const before = this.jobs.length;
    this.jobs = this.jobs.filter((j) => j.fetchedAt >= iso);
    return before - this.jobs.length;
  }
}

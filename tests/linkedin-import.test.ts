import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { ApifyError } from "@/lib/apify/client";
import { emptyProfileFacts } from "@/lib/compat/contracts-shim";
import { runPdfImport, runUrlImport, type ImportDeps, type ImportResult, type PdfRead } from "@/lib/linkedin/import-flow";
import { factsFromActorItems } from "@/lib/linkedin/parse";
import type { ProfileFill } from "@/lib/linkedin/profile-fill";

const fixtureItems = JSON.parse(readFileSync(new URL("./fixtures/v3/linkedin-profile.json", import.meta.url), "utf8")) as unknown[];
const fixtureFacts = factsFromActorItems(fixtureItems);
const NOW = new Date("2026-11-28T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const URL_OK = "https://www.linkedin.com/in/ivan-test-example";

type Spies = { [K in keyof ImportDeps]: Mock<ImportDeps[K]> };

/** A mocked data layer: every dependency is a spy, so each test can say what must (not) have been called. */
function makeDeps(overrides: Partial<ImportDeps> = {}): Spies {
  const deps = {
    now: vi.fn(() => NOW),
    lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: null })),
    takeScrapeAttempt: vi.fn(async () => ({ ok: true as const })),
    fetchProfile: vi.fn(async () => fixtureItems),
    readPdf: vi.fn(async () => ({ facts: fixtureFacts, name: "Ivan Test" })),
    takeQuota: vi.fn(async () => ({ ok: true as const })),
    save: vi.fn(async () => "ok" as const),
    readProfileFields: vi.fn(async () => ({ headline: "", city: "", declared_skills: [] as string[] })),
    isBlocked: vi.fn(async () => false),
    writeProfileFields: vi.fn(async (_id: string, fill: ProfileFill) => [
      ...(fill.headline ? (["headline"] as const) : []),
      ...(fill.city ? (["city"] as const) : []),
      ...(fill.declared_skills ? (["skills"] as const) : []),
    ]),
    replaceEvidence: vi.fn(async () => "ok" as const),
    ...overrides,
  };
  return deps as unknown as Spies;
}

const reason = (r: ImportResult) => (r.ok ? "ok" : r.reason);

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  errorSpy.mockRestore();
});

describe("runUrlImport: the happy path", () => {
  it("asks the actor for the username, saves raw and facts, fills the empty fields and writes linkedin evidence", async () => {
    const deps = makeDeps();
    const result = await runUrlImport(deps, "user-1", `${URL_OK}/?utm_source=share#x`);

    expect(result).toMatchObject({ ok: true, filled: ["headline", "city", "skills"], skippedPublic: false });
    expect(deps.fetchProfile).toHaveBeenCalledExactlyOnceWith("ivan-test-example");

    const [userId, record] = deps.save.mock.calls[0];
    expect(userId).toBe("user-1");
    expect(record.url).toBe(URL_OK); // the canonical address, not what was pasted
    expect(record.facts).toEqual(fixtureFacts);
    expect(record.fetchedAt).toBe(NOW.toISOString());
    const raw = JSON.stringify(record.raw);
    expect(raw).toContain("Frontend Developer");
    expect(raw).not.toContain("ivan.test@example.com"); // contact details are not kept
    expect(raw).not.toContain("Maria Sample"); // nor other people's recommendations

    const [evidenceUser, evidence] = deps.replaceEvidence.mock.calls[0];
    expect(evidenceUser).toBe("user-1");
    expect(evidence.length).toBeGreaterThan(0);
    expect(evidence.every((e) => e.source === "linkedin" && e.level >= 50 && e.level <= 80)).toBe(true);
    expect(result).toMatchObject({ evidenceCount: evidence.length });
  });

  it("uses the id of the signed-in user for every write", async () => {
    const deps = makeDeps();
    await runUrlImport(deps, "user-42", URL_OK);
    for (const spy of [deps.lastImport, deps.takeScrapeAttempt, deps.save, deps.readProfileFields, deps.writeProfileFields, deps.replaceEvidence]) {
      expect(spy.mock.calls.every((call) => call[0] === "user-42")).toBe(true);
    }
  });
});

describe("runUrlImport: one import per user per day", () => {
  it("refuses a second import within 24 hours and never calls the actor", async () => {
    const deps = makeDeps({ lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: hoursAgo(2) })) });
    const result = await runUrlImport(deps, "user-1", URL_OK);
    expect(result).toEqual({ ok: false, reason: "cooldown", hoursLeft: 22 });
    expect(deps.fetchProfile).not.toHaveBeenCalled();
    expect(deps.save).not.toHaveBeenCalled();
    expect(deps.replaceEvidence).not.toHaveBeenCalled();
  });

  it("refuses right up to the 24 hour mark and allows the import after it", async () => {
    const almost = makeDeps({ lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: hoursAgo(23.9) })) });
    expect(reason(await runUrlImport(almost, "u", URL_OK))).toBe("cooldown");
    expect(almost.fetchProfile).not.toHaveBeenCalled();

    const exactly = makeDeps({ lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: hoursAgo(24) })) });
    expect(reason(await runUrlImport(exactly, "u", URL_OK))).toBe("ok");

    const old = makeDeps({ lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: hoursAgo(80) })) });
    expect(reason(await runUrlImport(old, "u", URL_OK))).toBe("ok");
    expect(old.fetchProfile).toHaveBeenCalledOnce();
  });

  it("a second call right after a first one is refused (the row just saved is the newest)", async () => {
    let saved: string | null = null;
    const deps = makeDeps({
      lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: saved })),
      save: vi.fn(async (_id, record) => {
        saved = record.fetchedAt;
        return "ok" as const;
      }),
    });
    expect(reason(await runUrlImport(deps, "u", URL_OK))).toBe("ok");
    expect(reason(await runUrlImport(deps, "u", URL_OK))).toBe("cooldown");
    expect(deps.fetchProfile).toHaveBeenCalledOnce();
  });

  it("stops a double click: a second call while the first is still running is refused", async () => {
    let release: (items: unknown[]) => void = () => {};
    const deps = makeDeps({ fetchProfile: vi.fn(() => new Promise<unknown[]>((resolve) => (release = resolve))) });
    const first = runUrlImport(deps, "user-1", URL_OK);
    await vi.waitFor(() => expect(deps.fetchProfile).toHaveBeenCalled());
    expect(reason(await runUrlImport(deps, "user-1", URL_OK))).toBe("busy");
    expect(await runUrlImport(makeDeps(), "another-user", URL_OK)).toMatchObject({ ok: true }); // other people are not blocked
    release(fixtureItems);
    expect(reason(await first)).toBe("ok");
    expect(deps.fetchProfile).toHaveBeenCalledOnce();
    expect(reason(await runUrlImport(makeDeps(), "user-1", URL_OK))).toBe("ok"); // and the lock is released afterwards
  });

  it("releases the lock even when the actor fails", async () => {
    const failing = makeDeps({ fetchProfile: vi.fn(async () => Promise.reject(new ApifyError("x", "http", 500))) });
    expect(reason(await runUrlImport(failing, "user-1", URL_OK))).toBe("fetch-failed");
    expect(reason(await runUrlImport(makeDeps(), "user-1", URL_OK))).toBe("ok");
  });
});

describe("runUrlImport: nothing is spent when the import cannot be saved", () => {
  it("refuses BEFORE calling Apify when the table is missing", async () => {
    const deps = makeDeps({ lastImport: vi.fn(async () => ({ state: "not-ready" as const })) });
    expect(reason(await runUrlImport(deps, "user-1", URL_OK))).toBe("not-ready");
    expect(deps.fetchProfile).not.toHaveBeenCalled();
    expect(deps.save).not.toHaveBeenCalled();
  });

  it("refuses BEFORE calling Apify when the limit cannot be checked", async () => {
    const deps = makeDeps({ lastImport: vi.fn(async () => ({ state: "error" as const })) });
    expect(reason(await runUrlImport(deps, "user-1", URL_OK))).toBe("check-failed");
    expect(deps.fetchProfile).not.toHaveBeenCalled();
  });

  it("refuses a bad address before touching anything", async () => {
    const deps = makeDeps();
    for (const bad of ["http://www.linkedin.com/in/x-y-z", "https://evil.com/in/ivan", "", null, "https://www.linkedin.com/company/x"]) {
      expect(reason(await runUrlImport(deps, "user-1", bad))).toBe("bad-url");
    }
    expect(deps.lastImport).not.toHaveBeenCalled();
    expect(deps.fetchProfile).not.toHaveBeenCalled();
  });
});

describe("runUrlImport: when the actor does not help", () => {
  it("answers 'not configured' when there is no token, and 'failed' for any other problem", async () => {
    const noToken = makeDeps({ fetchProfile: vi.fn(async () => Promise.reject(new ApifyError("APIFY_TOKEN is not set.", "not-configured"))) });
    expect(reason(await runUrlImport(noToken, "u", URL_OK))).toBe("not-configured");
    for (const err of [new ApifyError("x", "timeout"), new ApifyError("x", "http", 403), new ApifyError("x", "network"), new Error("boom")]) {
      const deps = makeDeps({ fetchProfile: vi.fn(async () => Promise.reject(err)) });
      expect(reason(await runUrlImport(deps, "u", URL_OK))).toBe("fetch-failed");
      expect(deps.save).not.toHaveBeenCalled();
    }
  });

  it("never lets the error text, the token or the profile into the result or the log", async () => {
    const deps = makeDeps({ fetchProfile: vi.fn(async () => Promise.reject(new Error("bad input SECRET-TOKEN ivan-test-example private text"))) });
    const result = await runUrlImport(deps, "u", URL_OK);
    expect(JSON.stringify(result)).not.toMatch(/SECRET-TOKEN|ivan-test-example|private text/);
    expect(JSON.stringify(errorSpy.mock.calls)).not.toMatch(/SECRET-TOKEN|ivan-test-example|private text/);
  });

  it("treats a private or empty profile as 'empty': nothing is saved and old evidence is not wiped", async () => {
    for (const items of [
      [],
      [{}],
      [{ basic_info: { fullname: "Ivan Test", location: "Sofia" } }],
      [{ basic_info: { fullname: "Ivan Test", headline: "Dev", about: "Hi", location: "Sofia, Bulgaria" }, experience: "none" }], // a private-profile stub
      ["text"],
      [null],
    ]) {
      const deps = makeDeps({ fetchProfile: vi.fn(async () => items as unknown[]) });
      expect(reason(await runUrlImport(deps, "u", URL_OK))).toBe("empty");
      expect(deps.save).not.toHaveBeenCalled();
      expect(deps.replaceEvidence).not.toHaveBeenCalled();
      expect(deps.writeProfileFields).not.toHaveBeenCalled();
    }
  });

  it("does not touch the profile or the evidence when the import cannot be saved", async () => {
    for (const [outcome, expected] of [["error", "save-failed"], ["not-ready", "not-ready"]] as const) {
      const deps = makeDeps({ save: vi.fn(async () => outcome) });
      expect(reason(await runUrlImport(deps, "u", URL_OK))).toBe(expected);
      expect(deps.writeProfileFields).not.toHaveBeenCalled();
      expect(deps.replaceEvidence).not.toHaveBeenCalled();
    }
  });
});

describe("runUrlImport: every paid attempt is counted, also one that finds nothing", () => {
  /** An attempt counter like the real one: 3 per user per day, and a refused call does not use one up. */
  function counter(limit = 3) {
    let used = 0;
    return vi.fn(async () => {
      if (used >= limit) return { ok: false as const, reason: "limit" as const };
      used += 1;
      return { ok: true as const };
    });
  }

  it("three 'empty' scrapes in a row, then the fourth attempt is refused and the actor is not called again", async () => {
    const deps = makeDeps({ takeScrapeAttempt: counter(), fetchProfile: vi.fn(async () => [{ basic_info: { headline: "Stub only" } }]) });
    for (let i = 0; i < 3; i++) expect(reason(await runUrlImport(deps, "u", URL_OK))).toBe("empty");
    expect(await runUrlImport(deps, "u", URL_OK)).toEqual({ ok: false, reason: "attempts" });
    expect(deps.fetchProfile).toHaveBeenCalledTimes(3);
    expect(deps.save).not.toHaveBeenCalled(); // nothing was ever saved: the saved row alone could not have stopped this
  });

  it("counts a failing actor and a failed save as attempts too", async () => {
    const failing = makeDeps({ takeScrapeAttempt: counter(), fetchProfile: vi.fn(async () => Promise.reject(new ApifyError("x", "timeout"))) });
    for (let i = 0; i < 3; i++) expect(reason(await runUrlImport(failing, "u", URL_OK))).toBe("fetch-failed");
    expect(reason(await runUrlImport(failing, "u", URL_OK))).toBe("attempts");
    expect(failing.fetchProfile).toHaveBeenCalledTimes(3);

    const unsaved = makeDeps({ takeScrapeAttempt: counter(), save: vi.fn(async () => "error" as const) });
    for (let i = 0; i < 3; i++) expect(reason(await runUrlImport(unsaved, "u", URL_OK))).toBe("save-failed");
    expect(reason(await runUrlImport(unsaved, "u", URL_OK))).toBe("attempts");
    expect(unsaved.fetchProfile).toHaveBeenCalledTimes(3);
  });

  it("takes the attempt AFTER the table and cooldown checks and BEFORE the actor, so a refusal there costs none", async () => {
    const order: string[] = [];
    const deps = makeDeps({
      lastImport: vi.fn(async () => (order.push("last"), { state: "ok" as const, fetchedAt: null })),
      takeScrapeAttempt: vi.fn(async () => (order.push("attempt"), { ok: true as const })),
      fetchProfile: vi.fn(async () => (order.push("fetch"), fixtureItems)),
    });
    await runUrlImport(deps, "u", URL_OK);
    expect(order).toEqual(["last", "attempt", "fetch"]);

    const cooling = makeDeps({ lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: hoursAgo(1) })) });
    await runUrlImport(cooling, "u", URL_OK);
    const missing = makeDeps({ lastImport: vi.fn(async () => ({ state: "not-ready" as const })) });
    await runUrlImport(missing, "u", URL_OK);
    await runUrlImport(makeDeps(), "u", "https://evil.com/in/x-y");
    expect(cooling.takeScrapeAttempt).not.toHaveBeenCalled();
    expect(missing.takeScrapeAttempt).not.toHaveBeenCalled();
  });

  it("refuses before the actor for every way the attempt cannot be recorded (fail closed)", async () => {
    const cases = [
      ["limit", "attempts"],
      ["not-ready", "not-ready"],
      ["not-configured", "not-configured"],
      ["error", "check-failed"],
    ] as const;
    for (const [attemptReason, expected] of cases) {
      const deps = makeDeps({ takeScrapeAttempt: vi.fn(async () => ({ ok: false as const, reason: attemptReason })) });
      expect(reason(await runUrlImport(deps, "u", URL_OK)), attemptReason).toBe(expected);
      expect(deps.fetchProfile).not.toHaveBeenCalled();
      expect(deps.save).not.toHaveBeenCalled();
    }
    const throwing = makeDeps({ takeScrapeAttempt: vi.fn(async () => Promise.reject(new Error("db down"))) });
    expect(reason(await runUrlImport(throwing, "u", URL_OK))).toBe("check-failed");
    expect(throwing.fetchProfile).not.toHaveBeenCalled();
    expect(reason(await runUrlImport(makeDeps(), "u", URL_OK))).toBe("ok"); // and the lock is released
  });

  it("does not use the attempts for the PDF: it costs no scraping money", async () => {
    const deps = makeDeps();
    await runPdfImport(deps, "u", new TextEncoder().encode("%PDF-1.4"));
    expect(deps.takeScrapeAttempt).not.toHaveBeenCalled();
  });
});

describe("runUrlImport: a thin or much smaller result never replaces a good import", () => {
  it("refuses a result with far fewer entries than the stored import, and saves, fills and wipes nothing", async () => {
    const thin = [{ basic_info: { fullname: "Ivan Test", headline: "Dev" }, skills: [{ name: "React" }, { name: "CSS" }] }];
    const deps = makeDeps({
      lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: hoursAgo(48), entries: 13 })),
      fetchProfile: vi.fn(async () => thin),
    });
    expect(reason(await runUrlImport(deps, "u", URL_OK))).toBe("thinner");
    expect(deps.save).not.toHaveBeenCalled();
    expect(deps.replaceEvidence).not.toHaveBeenCalled();
    expect(deps.writeProfileFields).not.toHaveBeenCalled();
  });

  it("accepts a result that holds at least half of the stored import, or any result when nothing was stored", async () => {
    const half = [{ skills: [{ name: "React" }, { name: "CSS" }, { name: "Jest" }] }]; // 3 entries vs 6 stored
    const deps = makeDeps({ lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: hoursAgo(48), entries: 6 })), fetchProfile: vi.fn(async () => half) });
    expect(reason(await runUrlImport(deps, "u", URL_OK))).toBe("ok");
    const first = makeDeps({ lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: null, entries: 0 })), fetchProfile: vi.fn(async () => half) });
    expect(reason(await runUrlImport(first, "u", URL_OK))).toBe("ok");
    const unknown = makeDeps({ fetchProfile: vi.fn(async () => half) }); // a row of an older shape: no entries field
    expect(reason(await runUrlImport(unknown, "u", URL_OK))).toBe("ok");
  });

  it("still counts the refused attempt (the scrape was paid), and the PDF is the way out", async () => {
    const deps = makeDeps({
      lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: hoursAgo(48), entries: 40 })),
      fetchProfile: vi.fn(async () => [{ skills: ["SQL"] }]),
    });
    expect(reason(await runUrlImport(deps, "u", URL_OK))).toBe("thinner");
    expect(deps.takeScrapeAttempt).toHaveBeenCalledOnce();
    // the same user can still replace the import from their own PDF
    expect(reason(await runPdfImport(deps, "u", new TextEncoder().encode("%PDF-1.4")))).toBe("ok");
  });

  it("keeps the old skill evidence when the new import yields none (only education, say)", async () => {
    const deps = makeDeps({ fetchProfile: vi.fn(async () => [{ education: [{ school: "Example University", degree_name: "BSc" }] }]) });
    expect(await runUrlImport(deps, "u", URL_OK)).toMatchObject({ ok: true, evidenceCount: 0 });
    expect(deps.save).toHaveBeenCalledOnce();
    expect(deps.replaceEvidence).not.toHaveBeenCalled(); // replace deletes first: nothing to write, nothing to wipe
  });
});

describe("the own-profile check: the name on the profile must look like the account's, or the person confirms", () => {
  const maria = { account: { first: "Мария", last: "Петрова", full: "Мария Петрова" } };

  it("accepts the same person written in Cyrillic or Latin", async () => {
    for (const account of [{ first: "Иван", last: "Тест" }, { first: "Ivan", last: "Test" }, { full: "Ivan Test" }, { first: "Ivan" }]) {
      expect(reason(await runUrlImport(makeDeps(), "u", URL_OK, { account })), JSON.stringify(account)).toBe("ok");
    }
  });

  it("refuses another person's profile before anything is saved, filled or written as evidence", async () => {
    const deps = makeDeps();
    expect(await runUrlImport(deps, "u", URL_OK, maria)).toEqual({ ok: false, reason: "name-mismatch" });
    expect(deps.fetchProfile).toHaveBeenCalledOnce(); // the name is only known after the scrape
    expect(deps.takeScrapeAttempt).toHaveBeenCalledOnce(); // so the attempt is spent: a guess costs one of the 3
    expect(deps.save).not.toHaveBeenCalled();
    expect(deps.writeProfileFields).not.toHaveBeenCalled();
    expect(deps.replaceEvidence).not.toHaveBeenCalled();
  });

  it("lets the person confirm that the profile is theirs under a different name", async () => {
    const deps = makeDeps();
    expect(reason(await runUrlImport(deps, "u", URL_OK, { ...maria, confirmName: true }))).toBe("ok");
    expect(deps.save).toHaveBeenCalledOnce();
  });

  it("does not block when the account or the profile shows no name (nothing to compare)", async () => {
    expect(reason(await runUrlImport(makeDeps(), "u", URL_OK))).toBe("ok");
    expect(reason(await runUrlImport(makeDeps(), "u", URL_OK, { account: {} }))).toBe("ok");
    const noName = makeDeps({ fetchProfile: vi.fn(async () => [{ skills: ["SQL"] }]) });
    expect(reason(await runUrlImport(noName, "u", URL_OK, maria))).toBe("ok");
  });

  it("applies to the PDF as well, with the same way out", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.4");
    const deps = makeDeps();
    expect(await runPdfImport(deps, "u", bytes, maria)).toEqual({ ok: false, reason: "name-mismatch" });
    expect(deps.save).not.toHaveBeenCalled();
    expect(reason(await runPdfImport(deps, "u", bytes, { ...maria, confirmName: true }))).toBe("ok");
    expect(reason(await runPdfImport(makeDeps(), "u", bytes, { account: { first: "Ivan", last: "Test" } }))).toBe("ok");
  });

  it("never lets the other person's name into the result or the log", async () => {
    const result = await runUrlImport(makeDeps(), "u", URL_OK, maria);
    expect(JSON.stringify(result)).not.toMatch(/Ivan|Test/);
    expect(JSON.stringify(errorSpy.mock.calls)).not.toMatch(/Ivan|Test/);
  });
});

describe("unexpected data-layer failures", () => {
  it("answer with a friendly failure instead of throwing, and release the lock", async () => {
    const reading = makeDeps({ lastImport: vi.fn(async () => Promise.reject(new Error("db down"))) });
    expect(reason(await runUrlImport(reading, "u", URL_OK))).toBe("check-failed");
    expect(reading.fetchProfile).not.toHaveBeenCalled();

    const saving = makeDeps({ save: vi.fn(async () => Promise.reject(new Error("db down"))) });
    expect(reason(await runUrlImport(saving, "u", URL_OK))).toBe("check-failed");
    expect(saving.writeProfileFields).not.toHaveBeenCalled();
    expect(saving.replaceEvidence).not.toHaveBeenCalled();

    const quota = makeDeps({ takeQuota: vi.fn(async () => Promise.reject(new Error("db down"))) });
    expect(reason(await runPdfImport(quota, "u", new TextEncoder().encode("%PDF-1.4")))).toBe("check-failed");
    expect(quota.readPdf).not.toHaveBeenCalled();

    expect(reason(await runUrlImport(makeDeps(), "u", URL_OK))).toBe("ok"); // not stuck as "busy"
  });
});

describe("filling the profile", () => {
  it("fills only EMPTY fields and never overwrites what the user typed", async () => {
    const deps = makeDeps({ readProfileFields: vi.fn(async () => ({ headline: "My own headline", city: "", declared_skills: ["Cooking"] })) });
    const result = await runUrlImport(deps, "u", URL_OK);
    expect(result).toMatchObject({ ok: true, filled: ["city"] });
    const fill = deps.writeProfileFields.mock.calls[0][1];
    expect(fill).toEqual({ city: "Sofia" });
    expect(fill).not.toHaveProperty("headline");
    expect(fill).not.toHaveProperty("declared_skills");
  });

  it("writes nothing when every field is already filled", async () => {
    const deps = makeDeps({ readProfileFields: vi.fn(async () => ({ headline: "H", city: "C", declared_skills: ["S"] })) });
    const result = await runUrlImport(deps, "u", URL_OK);
    expect(result).toMatchObject({ ok: true, filled: [] });
    expect(deps.isBlocked).not.toHaveBeenCalled(); // no AI call when there is nothing to fill
    expect(deps.writeProfileFields).not.toHaveBeenCalled();
  });

  it("treats a field of spaces as empty", async () => {
    const deps = makeDeps({ readProfileFields: vi.fn(async () => ({ headline: "   ", city: " ", declared_skills: [] })) });
    expect(await runUrlImport(deps, "u", URL_OK)).toMatchObject({ filled: ["headline", "city", "skills"] });
  });

  it("checks what would be public with moderation, and fills none of it when it is blocked", async () => {
    const deps = makeDeps({ isBlocked: vi.fn(async () => true) });
    const result = await runUrlImport(deps, "u", URL_OK);
    expect(deps.isBlocked).toHaveBeenCalledOnce();
    const texts = deps.isBlocked.mock.calls[0][0];
    expect(texts).toEqual(expect.arrayContaining(["Junior web developer | React, TypeScript", "Sofia"]));
    expect(deps.writeProfileFields).not.toHaveBeenCalled();
    // the private import itself is still saved and the evidence still written
    expect(result).toMatchObject({ ok: true, filled: [], skippedPublic: true });
    expect(deps.save).toHaveBeenCalledOnce();
    expect(deps.replaceEvidence).toHaveBeenCalledOnce();
  });

  it("reads the profile again after the actor, so what was typed meanwhile counts", async () => {
    const order: string[] = [];
    const deps = makeDeps({
      fetchProfile: vi.fn(async () => {
        order.push("fetch");
        return fixtureItems;
      }),
      readProfileFields: vi.fn(async () => {
        order.push("read");
        return { headline: "", city: "", declared_skills: [] };
      }),
    });
    await runUrlImport(deps, "u", URL_OK);
    expect(order).toEqual(["fetch", "read"]);
  });

  it("keeps the import when the profile fill or the evidence fails", async () => {
    const deps = makeDeps({
      readProfileFields: vi.fn(async () => Promise.reject(new Error("db down"))),
      replaceEvidence: vi.fn(async () => Promise.reject(new Error("db down"))),
    });
    expect(await runUrlImport(deps, "u", URL_OK)).toMatchObject({ ok: true, filled: [], evidenceCount: 0 });
    expect(deps.save).toHaveBeenCalledOnce();
  });

  it("is not an error when the evidence table does not exist yet", async () => {
    const deps = makeDeps({ replaceEvidence: vi.fn(async () => "not-ready" as const) });
    expect(await runUrlImport(deps, "u", URL_OK)).toMatchObject({ ok: true, evidenceCount: 0 });
  });
});

describe("runPdfImport", () => {
  const bytes = new TextEncoder().encode("%PDF-1.4 synthetic");

  it("reads the PDF, then continues exactly like the import: save, fill, evidence", async () => {
    const deps = makeDeps();
    const result = await runPdfImport(deps, "user-1", bytes);
    expect(result).toMatchObject({ ok: true, filled: ["headline", "city", "skills"] });
    expect(deps.readPdf).toHaveBeenCalledExactlyOnceWith(bytes);
    const record = deps.save.mock.calls[0][1];
    expect(record.facts).toEqual(fixtureFacts);
    expect(record.url).toBe(""); // there is no address for a file
    expect((record.raw as { source: string }).source).toBe("pdf-upload");
    expect(deps.replaceEvidence.mock.calls[0][1].every((e) => e.source === "linkedin")).toBe(true);
  });

  it("takes the AI quota first, and reads nothing when it is used up", async () => {
    const deps = makeDeps({ takeQuota: vi.fn(async () => ({ ok: false as const, message: "Too many AI requests." })) });
    expect(await runPdfImport(deps, "u", bytes)).toEqual({ ok: false, reason: "quota", message: "Too many AI requests." });
    expect(deps.readPdf).not.toHaveBeenCalled();
    expect(deps.save).not.toHaveBeenCalled();
  });

  it("takes no quota and reads nothing when the table is missing", async () => {
    const deps = makeDeps({ lastImport: vi.fn(async () => ({ state: "not-ready" as const })) });
    expect(reason(await runPdfImport(deps, "u", bytes))).toBe("not-ready");
    expect(deps.takeQuota).not.toHaveBeenCalled();
    expect(deps.readPdf).not.toHaveBeenCalled();
  });

  it("is limited by the AI quota, not by the daily scrape limit, so it still works right after a scrape", async () => {
    const deps = makeDeps({ lastImport: vi.fn(async () => ({ state: "ok" as const, fetchedAt: hoursAgo(1) })) });
    expect(reason(await runPdfImport(deps, "u", bytes))).toBe("ok");
  });

  it("answers 'unreadable' when the model fails or finds nothing, and saves nothing", async () => {
    const nothing = async (): Promise<PdfRead> => ({ facts: emptyProfileFacts(), name: "" });
    const stub = async (): Promise<PdfRead> => ({ facts: { ...emptyProfileFacts(), headline: "Only a headline" }, name: "" });
    for (const readPdf of [vi.fn(async () => Promise.reject(new Error("model down"))), vi.fn(nothing), vi.fn(stub)]) {
      const deps = makeDeps({ readPdf });
      expect(reason(await runPdfImport(deps, "u", bytes))).toBe("pdf-unreadable");
      expect(deps.save).not.toHaveBeenCalled();
      expect(deps.replaceEvidence).not.toHaveBeenCalled();
    }
  });

  it("applies the same fill rules: moderation first, empty fields only", async () => {
    const deps = makeDeps({ isBlocked: vi.fn(async () => true) });
    expect(await runPdfImport(deps, "u", bytes)).toMatchObject({ ok: true, skippedPublic: true, filled: [] });
    expect(deps.writeProfileFields).not.toHaveBeenCalled();
  });
});

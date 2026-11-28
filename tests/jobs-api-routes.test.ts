import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The two route files themselves (the pure handlers are tested elsewhere): the flag, the sign-in check before anything
 * is read, the Origin passthrough, the content-length refusal and the no-store header.
 */

const calls = { guard: 0, body: 0, handlerInput: null as unknown };
let guardResult: unknown;

vi.mock("@/lib/career/guard", () => ({
  requireV3Api: async () => {
    calls.guard += 1;
    return guardResult;
  },
}));
vi.mock("@/lib/career/t", () => ({ getCareerT: async () => ({ c: { jobs: { ownSite: "OneForAll" } } }) }));
vi.mock("@/lib/jobs/server", () => ({ apiDeps: () => ({ marker: "deps" }) }));
vi.mock("@/lib/jobs/api", async () => {
  const real = await vi.importActual<typeof import("@/lib/jobs/api")>("@/lib/jobs/api");
  return {
    ...real,
    handleSearchPost: async (input: unknown) => {
      calls.handlerInput = input;
      return { status: 200, body: { runs: [], own: [] } };
    },
    handleRunGet: async (input: unknown) => {
      calls.handlerInput = input;
      return { status: 200, body: { run: null, jobs: [] } };
    },
  };
});

const signedIn = { supabase: {}, user: { id: "user-1" } };
const refusal = (status: number) => ({ response: Response.json({ error: "x" }, { status }) });

function post(headers: Record<string, string>, body = '{"keyword":"react"}') {
  const request = new Request("https://preview.example.app/api/jobs/search", { method: "POST", headers, body });
  const spy = vi.spyOn(request, "text").mockImplementation(async () => {
    calls.body += 1;
    return body;
  });
  void spy;
  return request as never;
}

beforeEach(() => {
  calls.guard = 0;
  calls.body = 0;
  calls.handlerInput = null;
  guardResult = signedIn;
});

describe("POST /api/jobs/search (route)", () => {
  it("flag off answers 404 and signed out 401, before the body is read or any handler runs", async () => {
    const { POST } = await import("@/app/api/jobs/search/route");
    guardResult = refusal(404);
    expect(((await POST(post({ origin: "https://preview.example.app" })) as Response).status)).toBe(404);
    guardResult = refusal(401);
    expect(((await POST(post({ origin: "https://preview.example.app" })) as Response).status)).toBe(401);
    expect(calls.body).toBe(0);
    expect(calls.handlerInput).toBeNull();
  });

  it("passes the Origin header and the origin the request arrived on to the handler, with the signed-in user id", async () => {
    const { POST } = await import("@/app/api/jobs/search/route");
    const res = (await POST(post({ origin: "https://preview.example.app", host: "preview.example.app", "x-forwarded-proto": "https" }))) as Response;
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(calls.handlerInput).toMatchObject({ origin: "https://preview.example.app", requestOrigin: "https://preview.example.app", userId: "user-1" });
  });

  it("refuses a body that announces more than the limit with 413, without reading it", async () => {
    const { POST } = await import("@/app/api/jobs/search/route");
    const res = (await POST(post({ "content-length": "999999", origin: "https://preview.example.app" }))) as Response;
    expect(res.status).toBe(413);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(calls.body).toBe(0);
  });
});

describe("GET /api/jobs/search/[id] (route)", () => {
  const ctx = { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000001" }) };
  const get = () => new Request("https://preview.example.app/api/jobs/search/x") as never;

  it("flag off and signed out are refused before the handler runs", async () => {
    const { GET } = await import("@/app/api/jobs/search/[id]/route");
    guardResult = refusal(404);
    expect(((await GET(get(), ctx) as Response).status)).toBe(404);
    guardResult = refusal(401);
    expect(((await GET(get(), ctx) as Response).status)).toBe(401);
    expect(calls.handlerInput).toBeNull();
  });

  it("asks only for the signed-in user's run and is never cached", async () => {
    const { GET } = await import("@/app/api/jobs/search/[id]/route");
    const res = (await GET(get(), ctx)) as Response;
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(calls.handlerInput).toEqual({ id: "00000000-0000-4000-8000-000000000001", userId: "user-1" });
  });
});

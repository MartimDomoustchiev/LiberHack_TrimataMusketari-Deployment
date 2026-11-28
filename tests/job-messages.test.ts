import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertJobMessage } from "@/lib/messages";
import type { Profile } from "@/lib/types";

const admin = vi.hoisted(() => ({ rpc: vi.fn(), insert: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: admin.rpc, from: () => ({ insert: admin.insert }) }),
}));

const seeker = "11111111-1111-1111-1111-111111111111";
const employer = "22222222-2222-2222-2222-222222222222";
const listing = "33333333-3333-3333-3333-333333333333";
const profile = { role: "youth" } as Profile;
const message = { sender_id: seeker, recipient_id: employer, body: "When does it start?", listing_id: listing };
const missingColumn = { code: "PGRST204", message: "Could not find the 'listing_id' column" };
const denied = { code: "42501", message: "new row violates row-level security policy for table messages" };

function session({ migrated = false, live = true, owner = employer, role = "employer" } = {}) {
  const insert = vi.fn()
    .mockResolvedValueOnce({ error: migrated ? null : missingColumn })
    .mockResolvedValueOnce({ error: denied });
  const select = {
    select: () => select,
    eq: () => select,
    or: () => select,
    order: () => select,
    limit: () => select,
    maybeSingle: () => ({ data: null }),
  };
  const lookup = {
    ...select,
    select: () => lookup,
    eq: () => lookup,
    maybeSingle: () => ({ data: { id: listing, employer_id: owner } }),
  };
  const rpc = vi.fn((name: string) => ({ data: name === "current_role_of" ? role : live }));
  const client = {
    rpc,
    from: (table: string) => table === "listings" ? lookup : { ...select, insert },
  } as unknown as SupabaseClient;
  return { client, insert, rpc };
}

describe("insertJobMessage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-placeholder");
    admin.rpc.mockImplementation((name: string) => ({ data: name === "take_email_quota" ? true : 0 }));
    admin.insert.mockResolvedValue({ error: null });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("writes through the signed-in session once migration 71 is available", async () => {
    const { client, insert } = session({ migrated: true });
    await expect(insertJobMessage(client, profile, message)).resolves.toBe(true);
    expect(insert).toHaveBeenCalledExactlyOnceWith(message);
    expect(admin.insert).not.toHaveBeenCalled();
  });

  it("allows a seeker to start a live-listing conversation under the pre-migration policy", async () => {
    const { client, insert } = session();
    await expect(insertJobMessage(client, profile, message)).resolves.toBe(true);
    const oldRow = { sender_id: seeker, recipient_id: employer, body: message.body };
    expect(insert).toHaveBeenNthCalledWith(2, oldRow);
    expect(admin.insert).toHaveBeenCalledExactlyOnceWith(oldRow);
  });

  it("preserves the restriction for listings owned by someone else", async () => {
    const { client, insert } = session({ owner: "44444444-4444-4444-4444-444444444444" });
    await expect(insertJobMessage(client, profile, message)).resolves.toBe(false);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(admin.insert).not.toHaveBeenCalled();
  });

  it("denies recipients with no job connection or employer role", async () => {
    for (const options of [{ live: false }, { role: "youth" }]) {
      const { client } = session(options);
      await expect(insertJobMessage(client, profile, message)).resolves.toBe(false);
    }
    expect(admin.insert).not.toHaveBeenCalled();
  });

  it("preserves the daily message limit in the compatibility path", async () => {
    admin.rpc.mockImplementation((name: string) => ({ data: name === "take_email_quota" ? true : 100 }));
    const { client } = session();
    await expect(insertJobMessage(client, profile, message)).resolves.toBe(false);
    expect(admin.insert).not.toHaveBeenCalled();
  });
});

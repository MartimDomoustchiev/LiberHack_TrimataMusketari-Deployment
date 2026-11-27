import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  upload: vi.fn(), remove: vi.fn(), update: vi.fn(), eq: vi.fn(), revalidate: vi.fn(),
}));
vi.mock("@/lib/session", () => ({
  requireUser: async () => ({
    user: { id: "user" }, profile: { avatar_path: "user/old.jpg" },
    supabase: {
      storage: { from: () => ({ upload: mocks.upload, remove: mocks.remove }) },
      from: () => ({ update: mocks.update }),
    },
  }),
}));
vi.mock("@/lib/i18n/server", () => ({ getT: async () => ({ t: { settings: { errPhotoFailed: "failed", photoSaved: "saved" } } }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/stripe", () => ({ getStripe: vi.fn() }));

import { removeAvatar, uploadAvatar } from "@/app/actions/account";

describe("avatar actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.upload.mockResolvedValue({ error: null });
    mocks.remove.mockResolvedValue({ error: null });
    mocks.update.mockReturnValue({ eq: mocks.eq });
    mocks.eq.mockResolvedValue({ error: null });
  });

  it("only removes the previous photo after an upload", async () => {
    const form = new FormData();
    form.set("avatar", new File([new Uint8Array([0xff, 0xd8, 0xff])], "photo.jpg"));
    expect(await uploadAvatar(undefined, form)).toMatchObject({ ok: true });
    expect(mocks.remove).toHaveBeenCalledExactlyOnceWith(["user/old.jpg"]);
  });

  it("keeps the photo and reports an error when clearing the profile fails", async () => {
    mocks.eq.mockResolvedValue({ error: { message: "failed" } });
    expect(await removeAvatar()).toEqual({ error: "failed" });
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});

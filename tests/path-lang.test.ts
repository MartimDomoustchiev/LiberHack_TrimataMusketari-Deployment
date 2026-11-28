import { describe, expect, it, vi } from "vitest";
import { addSkillsToPath } from "@/app/actions/listings";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";
import { getT } from "@/lib/i18n/server";
import { requireOnboarded } from "@/lib/session";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireOnboarded: vi.fn() }));
vi.mock("@/lib/i18n/server", () => ({ getT: vi.fn() }));

const listingId = "11111111-1111-4111-8111-111111111111";
const listingTitle = "Junior developer";

function mockPath(lang: Lang, skills: string[], titles: string[]) {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const tables = {
    listings: { maybeSingle: async () => ({ data: { title: listingTitle, skills } }) },
    paths: { maybeSingle: async () => ({ data: { id: "path-1" } }) },
    path_steps: { order: async () => ({ data: titles.map((title, index) => ({ title, position: 8 - index })) }), insert },
  };
  const supabase = {
    from(table: keyof typeof tables) {
      return {
        ...tables[table],
        select() { return this; },
        eq() { return this; },
      };
    },
  };
  vi.mocked(requireOnboarded).mockResolvedValue({
    supabase, user: { id: "user-1" }, profile: { role: "youth", skills: [] },
  } as unknown as Awaited<ReturnType<typeof requireOnboarded>>);
  vi.mocked(getT).mockResolvedValue({ lang, t: DICTS[lang] });
  return insert;
}

describe("addSkillsToPath", () => {
  it.each([
    ["bg", "Learn Python", "Python", "Научи SQL"],
    ["en", "Научи Python", "pYtHoN", "Learn SQL"],
    ["bg", "Python", "Питон", "Научи SQL"],
    ["bg", "Python", "Python програмиране", "Научи SQL"],
  ] as const)("in %s, skips a skill covered by %j when listed as %j", async (lang, existing, skill, sqlTitle) => {
    const insert = mockPath(lang, [skill, "SQL"], [existing]);
    await expect(addSkillsToPath(listingId, undefined, new FormData())).resolves.toEqual({ ok: true, added: 1 });
    expect(insert).toHaveBeenCalledExactlyOnceWith([{
      path_id: "path-1",
      position: 9,
      title: sqlTitle,
      description: DICTS[lang].jobs.learnStepBody(listingTitle),
    }]);
  });

  it("inserts nothing when every skill is already covered", async () => {
    const insert = mockPath("en", ["Python", "SQL"], ["Научи Python", "Упражнения с SQL"]);
    await expect(addSkillsToPath(listingId, undefined, new FormData())).resolves.toEqual({ ok: true, added: 0 });
    expect(insert).not.toHaveBeenCalled();
  });

  it("keeps the first five candidates and adds Java even when JavaScript is covered", async () => {
    const insert = mockPath("en", ["Python", "Java", "CSS", "Git", "Figma", "SQL"], ["Learn JavaScript", "Python"]);
    await expect(addSkillsToPath(listingId, undefined, new FormData())).resolves.toEqual({ ok: true, added: 4 });
    expect(insert.mock.calls[0][0]).toMatchObject([
      { title: "Learn Java", position: 9 },
      { title: "Learn CSS", position: 10 },
      { title: "Learn Git", position: 11 },
      { title: "Learn Figma", position: 12 },
    ]);
  });
});

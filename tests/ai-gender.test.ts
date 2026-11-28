import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCoverPrompt, draftCoverLetter } from "@/lib/ai/cover";
import { findSlashedGender, hasSlashedGender, neutralRetryInstruction } from "@/lib/ai/gender";
import { DICTS } from "@/lib/i18n/dictionaries";

const { generateText, withModelFallback } = vi.hoisted(() => ({
  generateText: vi.fn(),
  withModelFallback: vi.fn(),
}));
vi.mock("ai", () => ({ generateText }));
vi.mock("@/lib/ai/model", () => ({ withModelFallback }));

describe("Bulgarian slashed gender forms", () => {
  it.each([
    "мотивиран/а", "готов/а", "убеден/а", "работил/а", "доволен/на", "бил/а",
    "ГОТОВ/А", "учител/ка", "ученик/чка", "колега/жка", "певец/ица", "принц/еса",
    "добър/ра", "спокоен/йна", "дошъл/ла", "такъв/ва", "син/я", "наличен/о",
    "зает/та", "зает/то", "учител/ят", "кандидат/ът",
  ])("finds %s", (word) => {
    const text = `„(${word})!“`;
    expect(findSlashedGender(text)).toEqual([word]);
    expect(hasSlashedGender(text)).toBe(true);
  });

  it.each([
    "",
    "С удоволствие ще се присъединя към екипа.",
    "12/05/2026, 3/4 и 2/3",
    "и/или, час/ден, ден/нощ, мъж/жена",
    "от/на, към/на, навън/на двора, кг/м, км/ч",
    "готов /а и готов/ а",
    "готов/работа, мотивиран/мотивирана",
    "ready/a, ready/а, готов/a, preготов/а, готов/аX",
    "готов2/а, 2готов/а, готов/а1, под_готов/а, готов/а_б",
    "https://пример.бг/готов/а?търси=работил/а",
    "FTP://example.test/?q=доволен/на",
    "//example.test/готов/а and www.example.test?q=готов/а",
    "пример.бг:443/готов/а and /docs/работил/а",
  ])("ignores %j", (text) => {
    expect(findSlashedGender(text)).toEqual([]);
    expect(hasSlashedGender(text)).toBe(false);
  });

  it("preserves spelling, order and repetitions outside URLs", () => {
    expect(findSlashedGender("Готов/А (https://example.test/готов/а), бил/а и пак бил/а."))
      .toEqual(["Готов/А", "бил/а", "бил/а"]);
  });

  it("names the forms and requests a rewrite with verbs and nouns in both languages", () => {
    const words = ["доволен/на", "готов/а"];
    const bg = neutralRetryInstruction(words, "bg");
    const en = neutralRetryInstruction(words, "en");
    for (const instruction of [bg, en]) {
      for (const word of words) expect(instruction).toContain(word);
    }
    expect(bg).toMatch(/глаголи и съществителни.*прилагателни и минали причастия/);
    expect(en).toMatch(/verbs and nouns.*gendered adjectives or past participles/);
  });
});

const profile = {
  id: "test-user",
  role: "youth",
  full_name: "Алекс",
  headline: "",
  bio: "",
  city: "",
  company_name: "",
  declared_skills: [],
  skills: [],
  open_to: [],
  is_discoverable: false,
  onboarded: true,
} satisfies Parameters<typeof draftCoverLetter>[0];

const listing = {
  title: "Уеб стаж",
  company: "Пример",
  description: "",
  skills: [],
  who_can_apply: "",
};
const draft = (lang: "bg" | "en" = "bg") => draftCoverLetter(profile, listing, [], null, DICTS[lang]);

const clean = "Благодаря за възможността. С удоволствие ще уча и ще допринасям за работата на екипа.";
const first = "Благодаря за възможността. Аз съм готов/а да уча и мотивиран/а да допринасям.";
const fewer = "Аз съм готов/а да уча и ще се радвам да допринасям за работата на екипа.";

describe("draftCoverLetter gender correction", () => {
  beforeEach(() => {
    generateText.mockReset();
    withModelFallback.mockReset();
    withModelFallback.mockImplementation((run) => run("fake-model", new AbortController().signal));
  });

  afterEach(() => vi.useRealTimers());

  it("keeps a clean draft without a second call, checking after cleanup", async () => {
    generateText.mockResolvedValueOnce({ text: `# ${clean} [готов/а]` });

    await expect(draft()).resolves.toBe(clean);
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("reuses the original instructions and data and corrects a Bulgarian draft once", async () => {
    generateText.mockResolvedValueOnce({ text: first.replace("готов/а", "**готов**/а") })
      .mockResolvedValueOnce({ text: `# ${clean}` });
    const { system, prompt } = buildCoverPrompt(profile, listing, [], null, DICTS.bg);

    await expect(draft()).resolves.toBe(clean);
    expect(withModelFallback).toHaveBeenCalledTimes(1);
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(generateText).toHaveBeenNthCalledWith(1, expect.objectContaining({ system, prompt }));
    expect(generateText).toHaveBeenNthCalledWith(2, expect.objectContaining({
      model: "fake-model",
      system,
      maxRetries: 0,
      prompt: [
        prompt,
        `Предишна чернова (JSON данни):\n${JSON.stringify(first)}`,
        neutralRetryInstruction(["готов/а", "мотивиран/а"], "bg"),
      ].join("\n\n"),
    }));
  });

  it("keeps an improved draft even when it still has a slash form and stops there", async () => {
    generateText.mockResolvedValueOnce({ text: first }).mockResolvedValueOnce({ text: fewer });

    await expect(draft()).resolves.toBe(fewer);
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("can recover a short first response that contains a slash form", async () => {
    generateText.mockResolvedValueOnce({ text: "Аз съм готов/а." }).mockResolvedValueOnce({ text: clean });

    await expect(draft()).resolves.toBe(clean);
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["tie", first.replace("готов/а", "убеден/а")],
    ["regression", `${first} Работил/а съм по подобен проект.`],
    ["too short", "Благодаря."],
  ])("keeps the original on a %s", async (_reason, text) => {
    generateText.mockResolvedValueOnce({ text: first }).mockResolvedValueOnce({ text });

    await expect(draft()).resolves.toBe(first);
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("counts repeated offending words when comparing drafts", async () => {
    generateText.mockResolvedValueOnce({ text: `${first} Наистина съм готов/а да уча.` })
      .mockResolvedValueOnce({ text: first });

    await expect(draft()).resolves.toBe(first);
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("keeps the original if the correction fails", async () => {
    generateText.mockResolvedValueOnce({ text: first }).mockRejectedValueOnce(new Error("offline"));

    await expect(draft()).resolves.toBe(first);
    expect(withModelFallback).toHaveBeenCalledTimes(1);
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("keeps the original when the model's time limit aborts the correction", async () => {
    const model = new AbortController();
    withModelFallback.mockImplementationOnce((run) => run("fake-model", model.signal));
    generateText.mockResolvedValueOnce({ text: first }).mockImplementationOnce(({ abortSignal }) => {
      model.abort(new DOMException("Model budget spent", "TimeoutError"));
      abortSignal.throwIfAborted();
      return { text: clean };
    });

    await expect(draft()).resolves.toBe(first);
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("skips the correction near the end of the current model's budget", async () => {
    vi.useFakeTimers();
    generateText.mockImplementationOnce(async () => {
      vi.setSystemTime(Date.now() + 13_001);
      return { text: first };
    });

    await expect(draft()).resolves.toBe(first);
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("preserves time for the bridge response when the first success is late in the fallback chain", async () => {
    vi.useFakeTimers();
    withModelFallback.mockImplementationOnce((run) => {
      vi.setSystemTime(Date.now() + 24_000);
      return run("late-model", new AbortController().signal);
    });
    generateText.mockResolvedValueOnce({ text: first });

    await expect(draft()).resolves.toBe(first);
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("discards a correction that arrives after the shared deadline", async () => {
    vi.useFakeTimers();
    withModelFallback.mockImplementationOnce((run) => {
      vi.setSystemTime(Date.now() + 16_000);
      return run("late-model", new AbortController().signal);
    });
    generateText.mockResolvedValueOnce({ text: first }).mockImplementationOnce(async () => {
      vi.setSystemTime(Date.now() + 9_001);
      return { text: clean };
    });

    await expect(draft()).resolves.toBe(first);
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("never retries an English draft even when it quotes a Bulgarian slash form", async () => {
    const text = "Thank you for considering my application. My portfolio includes a note titled готов/а.";
    generateText.mockResolvedValueOnce({ text });

    await expect(draft("en")).resolves.toBe(text);
    expect(generateText).toHaveBeenCalledTimes(1);
  });
});

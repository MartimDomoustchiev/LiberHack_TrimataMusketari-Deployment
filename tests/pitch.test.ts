import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PITCH, PITCH_SCREENSHOTS } from "@/lib/pitch";

describe("/pitch slides", () => {
  it("has nine distinct layouts with presentation titles and subtitles", () => {
    expect(PITCH).toHaveLength(9);
    expect(new Set(PITCH.map(({ kind }) => kind)).size).toBe(PITCH.length);
    expect(new Set(PITCH.map(({ title }) => title)).size).toBe(PITCH.length);
    expect(PITCH[0].title).toBe("OneForAll");
    expect(PITCH[1].title).toBe("Проблемът");
    // no business-model or closing slide: after the last one the deck hands over to the live site
    expect(PITCH.at(-1)?.title).toBe("Как работи");
    expect(PITCH.map(({ kind }) => kind)).not.toContain("model");
    for (const { title, subtitle } of PITCH) {
      expect(title.trim()).not.toBe("");
      expect(subtitle.trim()).not.toBe("");
    }
  });

  it("uses existing local screenshots on every slide except the problem", () => {
    expect(PITCH.filter((slide) => !("shots" in slide)).map(({ kind }) => kind)).toEqual(["problem"]);

    for (const slide of PITCH) {
      if (!("shots" in slide)) continue;
      expect(slide.shots.length, slide.title).toBeGreaterThan(0);

      for (const shot of slide.shots) {
        const image = typeof shot === "string" ? shot : shot.image;
        expect(PITCH_SCREENSHOTS[image].alt.trim(), image).not.toBe("");
        const file = new URL(`../public/pitch/${image}.jpg`, import.meta.url);
        expect(existsSync(file), file.pathname).toBe(true);
      }
    }
  });
});

import { describe, expect, it } from "vitest";
import { blocklistHit, normalize } from "@/lib/moderation";

describe("normalize", () => {
  it("lowercases, turns digits and symbols into letters and squeezes repeats", () => {
    expect(normalize("F4CK")).toBe("fack");
    expect(normalize("C0CA1NE")).toBe("cocaine");
    expect(normalize("fuuuuck")).toBe("fuck");
  });
});

describe("blocklistHit", () => {
  it("catches the QA example", () => {
    expect(blocklistHit("Meth dealer")).toBe("drugs");
  });

  it("catches Bulgarian words and their inflections", () => {
    expect(blocklistHit("продавам кокаина си")).toBe("drugs");
    expect(blocklistHit("ти си курва")).toBe("abuse");
    expect(blocklistHit("искам да умра")).toBe("self_harm");
  });

  it("catches look-alike Latin letters inside Cyrillic words", () => {
    // Latin k, o, c, a, i, n mixed into "кокаин"
    expect(blocklistHit("kокаин")).toBe("drugs");
    expect(blocklistHit("кoкаин")).toBe("drugs");
  });

  it("catches digits, symbols and spaced-out letters", () => {
    expect(blocklistHit("c0ca1ne")).toBe("drugs");
    expect(blocklistHit("m e t h")).toBe("drugs");
    expect(blocklistHit("p.o.r.n.o")).toBe("sexual");
  });

  it("sees through invisible characters, accents and the Bulgarian й", () => {
    expect(blocklistHit("c\u200bocaine")).toBe("drugs");
    expect(blocklistHit("cócaine")).toBe("drugs");
    expect(blocklistHit("ху\u200bй")).toBe("abuse");
    expect(blocklistHit("хуй")).toBe("abuse");
    expect(blocklistHit("Ха̀уй")).toBeNull(); // not a listed word, accents or not
  });

  it("does not block ordinary profile text", () => {
    for (const ok of [
      "Ученик в 11 клас, обичам програмиране и футбол.",
      "I met a mentor at the school fair and we talked about design.",
      "Dick is my little brother's name and I love my Coke zero.",
      "Искам стаж в дрогерия или аптека, защото ме интересува химия.",
      "A killer project idea for the school science fair.",
      "Работя с педали и велосипеди в семейния магазин.",
      "Scunthorpe has a great school club.",
      "Assistant to the manager, class of 2026.",
    ]) {
      expect(blocklistHit(ok), ok).toBeNull();
    }
  });
});

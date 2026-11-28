import { describe, expect, it } from "vitest";
import { compareNames, nameKeys, sameWord, toLatinKey } from "@/lib/linkedin/name-match";

describe("transliteration and name words", () => {
  it("writes Bulgarian Cyrillic in Latin letters (the official Streamlined System)", () => {
    expect(toLatinKey("Иван")).toBe("ivan");
    expect(toLatinKey("Денислав")).toBe("denislav");
    expect(toLatinKey("Максимов")).toBe("maksimov");
    expect(toLatinKey("Жельо")).toBe("zhelyo");
    expect(toLatinKey("Щерев")).toBe("shterev");
    expect(toLatinKey("Йорданов")).toBe("yordanov");
  });

  it("merges look-alike Latin spellings, accents and case", () => {
    expect(toLatinKey("Alexander")).toBe(toLatinKey("Aleksander"));
    expect(toLatinKey("Maximov")).toBe(toLatinKey("Максимов"));
    expect(toLatinKey("Julian")).toBe("yulian");
    expect(toLatinKey("Zoë")).toBe("zoe");
    expect(toLatinKey("ИВАН")).toBe("ivan");
    // the same letters written as decomposed sequences (й = и + a combining breve)
    expect(toLatinKey("Йордан".normalize("NFD"))).toBe("yordan");
  });

  it("drops initials, titles' punctuation and duplicates", () => {
    expect(nameKeys("Ivan P.")).toEqual(["ivan"]);
    expect(nameKeys("Ivan-Petar O'Neil")).toEqual(["ivan", "petar", "oneil"]);
    expect(nameKeys("Иван Иван")).toEqual(["ivan"]);
    expect(nameKeys("")).toEqual([]);
    expect(nameKeys(null)).toEqual([]);
    expect(nameKeys("1234 !!!")).toEqual([]);
  });

  it("treats spelling variants as the same word, but not different names", () => {
    expect(sameWord("yuliyan", "yulian")).toBe(true);
    expect(sameWord("dimitar", "dimitur")).toBe(true);
    expect(sameWord("aleksandar", "aleksander")).toBe(true);
    expect(sameWord("ivan", "ivan")).toBe(true);
    expect(sameWord("ivan", "iva")).toBe(false); // short words must be exact (one slip is too much)
    expect(sameWord("maria", "marta")).toBe(true); // 5 letters: one slip allowed
    expect(sameWord("petrov", "ivanov")).toBe(false);
    expect(sameWord("georgi", "dimitar")).toBe(false);
  });
});

describe("compareNames: is this the signed-in person's own profile?", () => {
  it("matches a Cyrillic account name with a Latin LinkedIn name", () => {
    expect(compareNames({ first: "Иван", last: "Тест" }, "Ivan Test")).toBe("match");
    expect(compareNames({ first: "Денислав", last: "Максимов" }, "Denislav Maksimov")).toBe("match");
    expect(compareNames({ first: "Юлиян", last: "Георгиев" }, "Julian Georgiev")).toBe("match");
    expect(compareNames({ full: "Мария Петрова" }, "Maria Petrova")).toBe("match");
  });

  it("matches when only the first OR only the last name is alike (nicknames, married names, a middle name, initials)", () => {
    expect(compareNames({ first: "Иван", last: "Тест" }, "Ivan T.")).toBe("match");
    expect(compareNames({ first: "Мария", last: "Петрова" }, "Maria Ivanova")).toBe("match"); // first name
    expect(compareNames({ first: "Мария", last: "Петрова" }, "Dr. Petrova")).toBe("match"); // last name
    expect(compareNames({ first: "Иван", middle: "Петров", last: "Тест" }, "Petrov Ivan")).toBe("match");
  });

  it("is a mismatch when both names are known and no word is alike", () => {
    expect(compareNames({ first: "Мария", last: "Петрова" }, "Ivan Test")).toBe("mismatch");
    expect(compareNames({ first: "Иван", last: "Тест" }, "Elon Musk")).toBe("mismatch");
    expect(compareNames({ full: "Иван Тест" }, "Георги Димитров")).toBe("mismatch");
  });

  it("does not block when a name is missing on either side: there is nothing to compare", () => {
    expect(compareNames({}, "Ivan Test")).toBe("unknown");
    expect(compareNames({ first: "", last: null, full: undefined }, "Ivan Test")).toBe("unknown");
    expect(compareNames({ first: "Иван" }, "")).toBe("unknown");
    expect(compareNames({ first: "Иван" }, null)).toBe("unknown");
    expect(compareNames({ first: "Иван" }, "!!! 123")).toBe("unknown");
    expect(compareNames({ first: "A", last: "B" }, "Ivan Test")).toBe("unknown"); // one-letter initials carry no name
  });

  it("never throws on hostile or very long input", () => {
    expect(compareNames({ first: "x".repeat(100_000) }, "y".repeat(100_000))).toBe("mismatch");
    expect(compareNames({ first: "\u0000\ud83d" }, "‮")).toBe("unknown");
  });
});

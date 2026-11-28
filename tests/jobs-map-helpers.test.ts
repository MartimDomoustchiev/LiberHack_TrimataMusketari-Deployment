import { describe, expect, it } from "vitest";
import {
  DEFAULT_RESULTS,
  MAX_DESCRIPTION_LENGTH,
  MAX_KEYWORD_LENGTH,
  canonicalUrl,
  capText,
  checkedSiteUrl,
  cleanDescription,
  cleanKeyword,
  cleanLine,
  cleanTechStack,
  clampMaxResults,
  decodeEntities,
  hostMatches,
  isSearchableKeyword,
  parseHttpsUrl,
  parseIsoDate,
  parseMoney,
  readKey,
  salaryText,
  searchArgs,
  stableIdFromUrl,
} from "@/lib/jobs/map-helpers";

describe("cleanKeyword", () => {
  it("removes control characters, collapses blanks and trims", () => {
    expect(cleanKeyword("  junior\u0000 \u0007developer\n\t ")).toBe("junior developer");
    expect(cleanKeyword("front​end‮")).toBe("frontend");
  });

  it("allows at most 80 characters and trims again after the cut", () => {
    const long = "a".repeat(200);
    expect(cleanKeyword(long)).toHaveLength(MAX_KEYWORD_LENGTH);
    expect(cleanKeyword(`${"a".repeat(79)} b`)).toBe("a".repeat(79));
  });

  it("counts characters, so an emoji is never cut in half", () => {
    const out = cleanKeyword("😀".repeat(100));
    expect(Array.from(out)).toHaveLength(MAX_KEYWORD_LENGTH);
    expect(out).toBe("😀".repeat(80));
  });

  it("never throws on junk and handles a huge string fast", () => {
    for (const junk of [null, undefined, 42, {}, [], Symbol("x"), BigInt(10)]) expect(cleanKeyword(junk)).toBe("");
    const started = Date.now();
    expect(cleanKeyword("x".repeat(5_000_000)).length).toBe(MAX_KEYWORD_LENGTH);
    expect(Date.now() - started).toBeLessThan(500);
  });

  it("keeps Bulgarian text as it is", () => {
    expect(cleanKeyword("  младши разработчик ")).toBe("младши разработчик");
  });
});

describe("isSearchableKeyword (the caller must refuse a keyword that fails it)", () => {
  it("needs a letter or a digit", () => {
    expect(isSearchableKeyword("")).toBe(false);
    expect(isSearchableKeyword("!!! ---")).toBe(false);
    expect(isSearchableKeyword("c#")).toBe(true);
    expect(isSearchableKeyword("стажант")).toBe(true);
    expect(isSearchableKeyword("3d")).toBe(true);
  });
});

describe("clampMaxResults", () => {
  it("lands in 1..50 for every input, and never 0 (0 means no limit for these actors)", () => {
    const cases: [unknown, number][] = [
      [0, 1],
      [-5, 1],
      [-Infinity, 1],
      [1, 1],
      [3.9, 3],
      [20, 20],
      [50, 50],
      [51, 50],
      [1e9, 50],
      [Infinity, 50],
      ["20", 20],
      ["0", 1],
      [NaN, DEFAULT_RESULTS],
      [null, DEFAULT_RESULTS],
      [undefined, DEFAULT_RESULTS],
      ["abc", DEFAULT_RESULTS],
      ["", DEFAULT_RESULTS],
      [{}, DEFAULT_RESULTS],
      [[5], DEFAULT_RESULTS],
      [BigInt(10), DEFAULT_RESULTS],
    ];
    for (const [input, expected] of cases) expect(clampMaxResults(input), String(typeof input)).toBe(expected);
  });

  it("searchArgs clamps both in one place", () => {
    expect(searchArgs("  node\u0000 js ", 500)).toEqual({ keyword: "node js", maxResults: 50 });
  });
});

describe("text cleaning", () => {
  it("cleanLine decodes entities, drops control and invisible characters and caps", () => {
    expect(cleanLine("  R&amp;D\u0000 Engineer​ \n ", 50)).toBe("R&D Engineer");
    expect(cleanLine("a".repeat(500), 200)).toHaveLength(200);
    expect(cleanLine("   \u0000​ ", 50)).toBeNull();
    expect(cleanLine(42, 50)).toBeNull();
    expect(cleanLine(null, 50)).toBeNull();
  });

  it("removes hidden Unicode characters by property: tag characters, bidi marks, fillers, selectors, soft hyphen", () => {
    // "ASCII smuggling": the tag block U+E0000-E007F shows nothing but spells out text a model can read
    const tags = String.fromCodePoint(0xe0049, 0xe0067, 0xe006e, 0xe006f, 0xe0072, 0xe0065);
    expect(cleanLine(`Dev${tags}`, 200)).toBe("Dev");
    expect(cleanDescription(`Hello ${tags}world`)).toBe("Hello world");
    expect(cleanKeyword(`node${tags}js`)).toBe("nodejs");
    for (const hidden of ["\u061c", "\u180e", "\u3164", "\u034f", "\ufe0f", "\u00ad", "\u200d", "\u2066", "\u2069", "\ufeff", "\u2062"]) {
      expect(cleanLine(`a${hidden}b${hidden}c`, 50), hidden.codePointAt(0)!.toString(16)).toBe("abc");
      expect(cleanDescription(`a${hidden}b\n${hidden}\nc`), hidden.codePointAt(0)!.toString(16)).toBe("ab\n\nc");
    }
    // visible text of every script the site shows is untouched
    expect(cleanLine("Junior офис асистент (м/ж) – C# / .NET, 日本語, ñ, é", 200)).toBe("Junior офис асистент (м/ж) – C# / .NET, 日本語, ñ, é");
    // a line that is nothing but hidden characters is empty, not a blank-looking title
    expect(cleanLine(`${tags}\u061c\u3164`, 50)).toBeNull();
  });

  it("decodeEntities decodes once and refuses invalid code points", () => {
    expect(decodeEntities("&amp;lt;b&amp;gt;")).toBe("&lt;b&gt;");
    expect(decodeEntities("&#65;&#x42;&nbsp;&hellip;")).toBe("AB …");
    expect(decodeEntities("&#0;&#xD800;&#99999999;x")).toBe("&#99999999;x");
    expect(decodeEntities("&unknown; &constructor;")).toBe("&unknown; &constructor;");
  });

  it("capText never leaves half of a surrogate pair", () => {
    const s = "ab😀cd";
    expect(capText(s, 3)).toBe("ab");
    expect(capText(s, 4)).toBe("ab😀");
    expect(capText("abc", 10)).toBe("abc");
  });

  it("drops lone surrogates, which break JSON and Postgres", () => {
    expect(cleanLine("a\ud800b\udc00c😀", 50)).toBe("abc😀");
    expect(cleanDescription("x\ud83dy")).toBe("xy");
  });

  it("cleanDescription removes tags and control characters but keeps line breaks", () => {
    const html = "<p>Първи ред.</p><p>Втори&nbsp;ред &amp; още</p><ul><li>React</li><li>SQL</li></ul><script>steal()</script>";
    expect(cleanDescription(html)).toBe("Първи ред.\n\nВтори ред & още\n\n- React\n- SQL");
    expect(cleanDescription("a\u0000b\u0007c\r\nd\re\tf")).toBe("abc\nd\ne f");
    expect(cleanDescription("a\n\n\n\n\nb")).toBe("a\n\nb");
    expect(cleanDescription("one<br>two<br/>three<br />four")).toBe("one\ntwo\nthree\nfour");
    expect(cleanDescription("  \n ")).toBeNull();
  });

  it("cleanDescription keeps text that only looks like a tag: generics, comparisons, C++ (dev.bg ads are full of them)", () => {
    expect(cleanDescription("Experience with List<String> and Map<K,V> and C# / C++ <3 java")).toBe(
      "Experience with List<String> and Map<K,V> and C# / C++ <3 java",
    );
    expect(cleanDescription("Know vector<int> and a < b > c")).toBe("Know vector<int> and a < b > c");
    expect(cleanDescription("Use Foo<T> or Dictionary<string, List<int>> here")).toBe("Use Foo<T> or Dictionary<string, List<int>> here");
    // an entity-escaped tag is text too, and is decoded once
    expect(cleanDescription("Use &lt;div&gt; sparingly")).toBe("Use <div> sparingly");
  });

  it("cleanDescription still removes real HTML around such text", () => {
    expect(cleanDescription("<p>Know <b>List<String></b> and <a href=\"https://x.example\">Map<K,V></a></p><br/><ul><li>C++ <3</li></ul>")).toBe(
      "Know List<String> and Map<K,V>\n\n- C++ <3", // blank runs collapse to one blank line
    );
    expect(cleanDescription("<DIV class='x'>One</DIV><SPAN>Two</SPAN>")).toBe("One\nTwo");
  });

  it("cleanDescription strips the markup a page or a Word document is pasted with, not only the usual tags", () => {
    // Word's namespaced tags and an embed: no hidden text is left, and an ad with ONLY these still counts as HTML
    expect(cleanDescription('<o:p>x</o:p><iframe src="https://x.example"></iframe>')).toBe("x");
    expect(cleanDescription("<w:sdt>a</w:sdt><st1:place w:st=\"on\">b</st1:place>")).toBe("ab");
    expect(cleanDescription('<iframe src="https://x.example/v"></iframe>one<br>two')).toBe("one\ntwo");
    expect(cleanDescription("<html><head><title>T</title><meta charset='utf-8'></head><body>Body</body></html>")).toBe("TBody");
    expect(cleanDescription("<del>old</del><ins>new</ins><s>x</s><strike>y</strike><noscript>n</noscript>")).toBe("oldnewxyn");
    expect(cleanDescription('<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>Hi<button type="button">Go</button><input value="v"/><label>L</label>')).toBe("HiGoL");
    // capitals, as in old-style HTML
    expect(cleanDescription("<DIV>One</DIV><UL><LI>A</LI><LI>B</LI></UL><BR>End")).toBe("One\n- A\n- B\n\nEnd");
  });

  it("cleanDescription keeps type names that collide with an HTML name when they are capitalised or a single capital letter", () => {
    for (const text of [
      "Observable<Form> and Promise<Option> and Array<Button>",
      "Functor<A> over Either<A, B> and Component<P>",
      "Use <T> and <K, V> and <Input> and <Select>",
      "#include <map> <vector> <string>",
    ]) {
      expect(cleanDescription(text), text).toBe(text);
    }
  });

  it("cleanDescription joins an array of lines and ignores anything that is not a string", () => {
    expect(cleanDescription(["Linux", 5, null, "Мрежи"])).toBe("Linux\nМрежи");
    expect(cleanDescription({ a: 1 })).toBeNull();
    expect(cleanDescription(null)).toBeNull();
    expect(cleanDescription(12)).toBeNull();
  });

  it("cleanDescription caps at 8000 characters and stays fast on hostile input", () => {
    expect(cleanDescription("x ".repeat(20_000))!.length).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
    const started = Date.now();
    for (const nasty of ["<".repeat(2_000_000), "<a ".repeat(500_000), "<script>".repeat(300_000), "&".repeat(2_000_000), "\n".repeat(2_000_000), "😀".repeat(1_000_000), "</p     ".repeat(300_000)]) {
      const out = cleanDescription(nasty);
      expect(out === null || out.length <= MAX_DESCRIPTION_LENGTH).toBe(true);
    }
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it("a surrogate pair at the cut is not split", () => {
    const out = cleanDescription(`x${"😀".repeat(9000)}`)!;
    expect(out).toHaveLength(7999); // 1 + 3999 pairs; the 8000th unit would be half of an emoji
    const last = out.charCodeAt(out.length - 1);
    expect(last >= 0xd800 && last <= 0xdbff).toBe(false);
  });
});

describe("cleanTechStack", () => {
  it("deduplicates case-insensitively, keeping the first spelling", () => {
    expect(cleanTechStack(["React", "react", "REACT", "TypeScript", " Git "])).toEqual(["React", "TypeScript", "Git"]);
  });

  it("accepts objects with a name and separated strings, drops empties, numbers and non-names", () => {
    expect(cleanTechStack([{ name: "Go" }, { label: "Docker" }, "", "  ", 7, null, "x".repeat(61), ["nested"]])).toEqual(["Go", "Docker"]);
    expect(cleanTechStack("Selenium, Cypress; Jira | selenium\nGit")).toEqual(["Selenium", "Cypress", "Jira", "Git"]);
  });

  it("returns [] for anything else and caps the list", () => {
    for (const junk of [null, undefined, 5, {}, true, Symbol("x")]) expect(cleanTechStack(junk)).toEqual([]);
    expect(cleanTechStack(Array.from({ length: 500 }, (_, i) => `tech${i}`))).toHaveLength(50);
  });
});

describe("readKey", () => {
  it("reads own properties of plain objects only, and never throws", () => {
    expect(readKey({ a: 1 }, "a")).toBe(1);
    expect(readKey({ a: 1 }, "toString")).toBeUndefined();
    expect(readKey({ a: 1 }, "constructor")).toBeUndefined();
    expect(readKey(null, "a")).toBeUndefined();
    expect(readKey("text", "length")).toBeUndefined();
    expect(readKey([1, 2], "length")).toBeUndefined();
    const getter = Object.defineProperty({}, "a", { get() { throw new Error("boom"); }, enumerable: true });
    expect(readKey(getter, "a")).toBeUndefined();
    const proxy = new Proxy({}, { get() { throw new Error("boom"); }, getOwnPropertyDescriptor() { throw new Error("boom"); } });
    expect(readKey(proxy, "a")).toBeUndefined();
  });
});

describe("parseIsoDate", () => {
  it("accepts ISO dates and date-times and gives an ISO string", () => {
    expect(parseIsoDate("2026-07-02")).toBe("2026-07-02T00:00:00.000Z");
    expect(parseIsoDate("2026-07-02T10:30:00Z")).toBe("2026-07-02T10:30:00.000Z");
    expect(parseIsoDate("2026-07-02T10:30:00.5Z")).toBe("2026-07-02T10:30:00.500Z");
    expect(parseIsoDate("2026-07-02T09:30:00+02:00")).toBe("2026-07-02T07:30:00.000Z");
    expect(parseIsoDate("2026-07-02 09:30")).toBe("2026-07-02T09:30:00.000Z");
    expect(parseIsoDate("  2026-07-02  ")).toBe("2026-07-02T00:00:00.000Z");
  });

  it("reads the Bulgarian format day first (the jobtiger.bg page shows 02.07.2026 next to 2026-07-02)", () => {
    expect(parseIsoDate("02.07.2026")).toBe("2026-07-02T00:00:00.000Z");
    expect(parseIsoDate("2.7.2026")).toBe("2026-07-02T00:00:00.000Z");
    expect(parseIsoDate("31.12.2026")).toBe("2026-12-31T00:00:00.000Z");
  });

  it("refuses what is not clearly a date", () => {
    for (const bad of ["", "1", "2026", "yesterday", "2 days ago", "02/07/2026", "07-02-2026", "2026-13-01", "2026-02-30", "2026-04-31", "13.13.2026", "31.02.2026", "00.01.2026", "0001-01-01", "9999-12-31", "1999-12-31", "2026-07-02T25:00:00Z", "2026-07-02T10:61:00Z", "2026-07-02-05", "2026-07-02T10:00:00+99:00", "2026-07-02T10:00:00 garbage", "x".repeat(500)]) {
      expect(parseIsoDate(bad), bad.slice(0, 30)).toBeNull();
    }
  });

  it("accepts epoch seconds and milliseconds in a plausible range, nothing else", () => {
    expect(parseIsoDate(1782864000)).toBe("2026-07-01T00:00:00.000Z");
    expect(parseIsoDate(1782864000000)).toBe("2026-07-01T00:00:00.000Z");
    for (const bad of [0, 5, -1, NaN, Infinity, 1e20, 123456789012]) expect(parseIsoDate(bad)).toBeNull();
  });

  it("never throws on junk", () => {
    for (const junk of [null, undefined, {}, [], true, Symbol("x"), BigInt(10)]) expect(parseIsoDate(junk)).toBeNull();
  });
});

describe("salaryText", () => {
  it("uses a ready-made string as it is (jobs.bg, LinkedIn)", () => {
    expect(salaryText({ text: " 4000 - 7000 BGN ", min: 1, max: 2 })).toBe("4000 - 7000 BGN");
  });

  it("builds a range from min, max, currency and period", () => {
    expect(salaryText({ min: 500, max: 1000, currency: "BGN", period: "monthly" })).toBe("500 - 1000 BGN");
    expect(salaryText({ min: "1 200", currency: "bgn", period: "MONTH" })).toBe("1200+ BGN");
    expect(salaryText({ max: 2500, currency: "EUR" })).toBe("≤ 2500 EUR");
    expect(salaryText({ min: 3000, max: 2000, currency: "EUR", period: "YEAR" })).toBe("2000 - 3000 EUR/yr");
    expect(salaryText({ min: 1500, max: 1500 })).toBe("1500");
    expect(salaryText({ min: 15.5, period: "hourly", currency: "лв." })).toBe("15.5+ лв./h");
  });

  it("never guesses a currency or a period", () => {
    expect(salaryText({ min: 500, max: 600, period: "per fortnight" })).toBe("500 - 600");
    expect(salaryText({ min: 500, max: 600, currency: "  " })).toBe("500 - 600");
  });

  it("returns null without a usable amount", () => {
    for (const parts of [{}, { min: 0 }, { min: -5, max: -1 }, { min: "abc" }, { min: NaN }, { max: Infinity }, { min: 1e12 }, { min: null, max: {} }]) {
      expect(salaryText(parts), JSON.stringify(parts)).toBeNull();
    }
  });

  it("parseMoney reads the usual number spellings", () => {
    expect(parseMoney("1,500")).toBe(1500);
    expect(parseMoney("1500,50")).toBe(1500.5);
    expect(parseMoney("1 500")).toBe(1500);
    expect(parseMoney("1.500,00")).toBe(1500); // Bulgarian thousands dot and decimal comma
    expect(parseMoney("BGN 5")).toBeNull();
  });

  it("parseMoney reads the Bulgarian thousands dot as thousands, not as a decimal point", () => {
    expect(parseMoney("1.500")).toBe(1500);
    expect(parseMoney("2.500")).toBe(2500);
    expect(parseMoney("12.500")).toBe(12500);
    expect(parseMoney("1.500.000")).toBe(1_500_000);
    expect(parseMoney("1.500,50")).toBe(1500.5);
    expect(parseMoney("1,500.50")).toBe(1500.5);
    expect(salaryText({ min: "1.500", max: "2.500", currency: "BGN" })).toBe("1500 - 2500 BGN");
    // not thousands: real decimals and a leading zero
    expect(parseMoney("1.5")).toBe(1.5);
    expect(parseMoney("15.50")).toBe(15.5);
    expect(parseMoney("0.500")).toBe(0.5);
    expect(parseMoney("1.50.0")).toBeNull();
    expect(parseMoney("1500.500")).toBe(1500.5);
  });

  it("salaryText writes the period as a language-neutral symbol, and nothing for the usual monthly pay", () => {
    expect(salaryText({ min: 1000, max: 1500, currency: "BGN", period: "monthly" })).toBe("1000 - 1500 BGN");
    expect(salaryText({ min: 1000, max: 1500, currency: "BGN", period: "месечно" })).toBe("1000 - 1500 BGN");
    expect(salaryText({ min: 12, max: 18, currency: "EUR", period: "hourly" })).toBe("12 - 18 EUR/h");
    expect(salaryText({ min: 120, currency: "EUR", period: "daily" })).toBe("120+ EUR/d");
    expect(salaryText({ min: 500, currency: "EUR", period: "weekly" })).toBe("500+ EUR/wk");
    expect(salaryText({ min: 36000, currency: "EUR", period: "annual" })).toBe("36000+ EUR/yr");
    // no English word is ever built into the text: it is shown as it is in the Bulgarian interface
    for (const period of ["month", "monthly", "year", "yearly", "hour", "hourly", "day", "week", "per fortnight", "месец", "час"]) {
      expect(salaryText({ min: 10, max: 20, currency: "BGN", period }), period).not.toMatch(/month|year|hour|day|week/i);
    }
  });
});

describe("urls", () => {
  it("parseHttpsUrl accepts only a clean https link", () => {
    expect(parseHttpsUrl(" https://dev.bg/company/jobads/x/ ")?.hostname).toBe("dev.bg");
    for (const bad of [
      "http://dev.bg/x",
      "javascript:alert(1)",
      "data:text/html,<b>x</b>",
      "ftp://dev.bg/x",
      "//dev.bg/x",
      "/company/jobads/x/",
      "dev.bg/x",
      "https://user:pass@dev.bg/x",
      "https://dev.bg@evil.com/x",
      "https://dev.bg:8443/x",
      "https://dev.bg/x y",
      "https://dev.bg/\u0000x",
      "https://dev.bg/\nx",
      "https://",
      "",
      "   ",
      `https://dev.bg/${"a".repeat(3000)}`,
    ]) {
      expect(parseHttpsUrl(bad), bad.slice(0, 40)).toBeNull();
    }
    for (const junk of [null, undefined, 5, {}, [], Symbol("x")]) expect(parseHttpsUrl(junk)).toBeNull();
  });

  it("hostMatches is exact or a real subdomain, never a substring", () => {
    expect(hostMatches("dev.bg", "dev.bg")).toBe(true);
    expect(hostMatches("www.dev.bg", "dev.bg")).toBe(true);
    expect(hostMatches("a.b.dev.bg", "dev.bg")).toBe(true);
    for (const host of ["evil-dev.bg", "evildev.bg", "dev.bg.evil.com", "dev.bgx", "xdev.bg", "dev.bg.", "dev.com", ""]) {
      expect(hostMatches(host, "dev.bg"), host).toBe(false);
    }
  });

  it("checkedSiteUrl needs https and the site's host", () => {
    const m = (u: URL) => hostMatches(u.hostname, "dev.bg");
    expect(checkedSiteUrl("https://www.dev.bg/x", m)?.hostname).toBe("www.dev.bg");
    expect(checkedSiteUrl("http://dev.bg/x", m)).toBeNull();
    expect(checkedSiteUrl("https://example.com/https://dev.bg/x", m)).toBeNull();
    expect(checkedSiteUrl("https://example.com/?next=dev.bg", m)).toBeNull();
    expect(checkedSiteUrl("https://dev.bg/x", () => { throw new Error("boom"); })).toBeNull();
  });

  it("canonicalUrl drops the fragment and tracking parameters only", () => {
    const c = (s: string) => canonicalUrl(new URL(s));
    expect(c("https://dev.bg/job/1/?utm_source=x&utm_medium=y#apply")).toBe("https://dev.bg/job/1/");
    expect(c("https://www.linkedin.com/jobs/view/1/?trackingId=a&refId=b&trk=c&keep=1")).toBe("https://www.linkedin.com/jobs/view/1/?keep=1");
    expect(c("https://dev.bg/job.php?id=5&fbclid=z")).toBe("https://dev.bg/job.php?id=5");
    expect(c("https://dev.bg/job/1")).toBe("https://dev.bg/job/1");
    expect(c("https://dev.bg/job/1?a=b%20c")).toBe("https://dev.bg/job/1?a=b%20c");
  });

  it("stableIdFromUrl is deterministic and ignores tracking, trailing slashes and fragments", () => {
    const id = (s: string) => stableIdFromUrl(new URL(s));
    expect(id("https://www.zaplata.bg/job/9000021")).toBe("job/9000021");
    expect(id("https://www.zaplata.bg/job/9000021/")).toBe("job/9000021");
    expect(id("https://www.zaplata.bg/job/9000021/?utm_source=a#x")).toBe("job/9000021");
    expect(id("https://dev.bg/job.php?id=5")).toBe("job.php?id=5");
    expect(id("https://dev.bg/job.php?id=5")).not.toBe(id("https://dev.bg/job.php?id=6"));
    expect(id("https://dev.bg/job.php?b=2&a=1")).toBe(id("https://dev.bg/job.php?a=1&b=2"));
  });

  it("stableIdFromUrl gives a hash for a link with no path and shortens long paths", () => {
    expect(stableIdFromUrl(new URL("https://dev.bg/"))).toMatch(/^h[0-9a-f]{8}$/);
    expect(stableIdFromUrl(new URL("https://dev.bg/"))).toBe(stableIdFromUrl(new URL("https://dev.bg/#x")));
    const long = stableIdFromUrl(new URL(`https://dev.bg/${"a".repeat(500)}`));
    expect(long.length).toBeLessThanOrEqual(120);
    expect(long).toBe(stableIdFromUrl(new URL(`https://dev.bg/${"a".repeat(500)}`)));
    expect(long).not.toBe(stableIdFromUrl(new URL(`https://dev.bg/${"a".repeat(499)}b`)));
  });
});

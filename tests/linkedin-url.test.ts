import { describe, expect, it } from "vitest";
import { extractLinkedInUsername, parseLinkedInUrl } from "@/lib/linkedin/url";

describe("parseLinkedInUrl: links that are accepted", () => {
  const good: [string, string][] = [
    ["https://linkedin.com/in/ivan-test", "ivan-test"],
    ["https://www.linkedin.com/in/ivan-test", "ivan-test"],
    ["https://www.linkedin.com/in/ivan-test/", "ivan-test"],
    ["https://www.linkedin.com/in/ivan-test?utm_source=share&utm_medium=member_ios", "ivan-test"],
    ["https://bg.linkedin.com/in/ivan-test#experience", "ivan-test"],
    ["https://uk.linkedin.com/in/ivan-test/?trk=x#y", "ivan-test"],
    ["  https://WWW.LinkedIn.com/in/ivan-test  ", "ivan-test"],
    ["HTTPS://www.linkedin.com/in/ivan-test", "ivan-test"],
    ["https://www.linkedin.com/in/ivan-test-1a2b3c4d", "ivan-test-1a2b3c4d"],
    ["https://www.linkedin.com/in/%D0%B8%D0%B2%D0%B0%D0%BD-%D1%82%D0%B5%D1%81%D1%82", "иван-тест"],
    ["https://www.linkedin.com/in/иван-тест/", "иван-тест"],
  ];
  it.each(good)("%s", (input, username) => {
    expect(extractLinkedInUsername(input)).toBe(username);
  });

  it("returns one canonical address, without the pasted query or hash, and a decoded username", () => {
    expect(parseLinkedInUrl("https://bg.linkedin.com/in/ivan-test/?utm=1#x")).toEqual({
      username: "ivan-test",
      url: "https://www.linkedin.com/in/ivan-test",
    });
    expect(parseLinkedInUrl("https://www.linkedin.com/in/%D0%B8%D0%B2%D0%B0%D0%BD")?.url).toBe("https://www.linkedin.com/in/%D0%B8%D0%B2%D0%B0%D0%BD");
  });
});

describe("parseLinkedInUrl: hostile and wrong inputs are refused", () => {
  const bad: [string, unknown][] = [
    // scheme
    ["http, not https", "http://www.linkedin.com/in/ivan-test"],
    ["ftp", "ftp://www.linkedin.com/in/ivan-test"],
    ["javascript:", "javascript:alert(1)"],
    ["javascript: with the address in a comment", "javascript:alert(1)//https://www.linkedin.com/in/ivan-test"],
    ["data:", "data:text/html,<script>alert(1)</script>"],
    ["no scheme", "linkedin.com/in/ivan-test"],
    ["no scheme with www", "www.linkedin.com/in/ivan-test"],
    ["protocol-relative", "//www.linkedin.com/in/ivan-test"],
    ["one slash", "https:/www.linkedin.com/in/ivan-test"],
    ["no slashes", "https:www.linkedin.com/in/ivan-test"],
    ["three slashes", "https:///www.linkedin.com/in/ivan-test"],
    ["backslashes", "https:\\\\www.linkedin.com\\in\\ivan-test"],
    ["backslash after the host", "https://www.linkedin.com\\in\\ivan-test"],
    // host
    ["look-alike: linkedin.com.evil.com", "https://linkedin.com.evil.com/in/ivan-test"],
    ["look-alike: www.linkedin.com.evil.com", "https://www.linkedin.com.evil.com/in/ivan-test"],
    ["look-alike: notlinkedin.com", "https://notlinkedin.com/in/ivan-test"],
    ["look-alike: linkedin.co", "https://linkedin.co/in/ivan-test"],
    ["look-alike: linkedin.com.au", "https://linkedin.com.au/in/ivan-test"],
    ["look-alike: linkedln.com", "https://linkedln.com/in/ivan-test"],
    ["look-alike: evil-linkedin.com", "https://evil-linkedin.com/in/ivan-test"],
    ["look-alike with a Cyrillic i", "https://lіnkedin.com/in/ivan-test"],
    ["look-alike with full-width letters", "https://ｌｉｎｋｅｄｉｎ.com/in/ivan-test"],
    ["address inside another site's path", "https://evil.com/linkedin.com/in/ivan-test"],
    ["address inside a query", "https://evil.com/?u=https://www.linkedin.com/in/ivan-test"],
    ["userinfo: linkedin.com@evil.com", "https://linkedin.com@evil.com/in/ivan-test"],
    ["userinfo: www.linkedin.com@evil.com", "https://www.linkedin.com@evil.com/in/ivan-test"],
    ["userinfo with a password", "https://user:pw@www.linkedin.com/in/ivan-test"],
    ["a port", "https://www.linkedin.com:8443/in/ivan-test"],
    ["the default port written out", "https://www.linkedin.com:443/in/ivan-test"],
    ["trailing dot in the host", "https://www.linkedin.com./in/ivan-test"],
    ["three-letter subdomain", "https://abc.linkedin.com/in/ivan-test"],
    ["one-letter subdomain", "https://m.linkedin.com/in/ivan-test"],
    ["two subdomains", "https://a.bg.linkedin.com/in/ivan-test"],
    ["a digit in the country code", "https://b1.linkedin.com/in/ivan-test"],
    // path
    ["company page", "https://www.linkedin.com/company/example"],
    ["school page", "https://www.linkedin.com/school/example"],
    ["no username", "https://www.linkedin.com/in/"],
    ["no username, no slash", "https://www.linkedin.com/in"],
    ["home page", "https://www.linkedin.com/"],
    ["host only", "https://www.linkedin.com"],
    ["empty segment", "https://www.linkedin.com/in//ivan-test"],
    ["extra path segments", "https://www.linkedin.com/in/ivan-test/details/experience"],
    ["dot segments", "https://www.linkedin.com/in/../in/ivan-test"],
    ["encoded dot segments", "https://www.linkedin.com/in/%2e%2e"],
    ["encoded slash", "https://www.linkedin.com/in/ivan%2Ftest"],
    ["encoded NUL", "https://www.linkedin.com/in/ivan%00test"],
    ["double-encoded percent", "https://www.linkedin.com/in/ivan%2541"],
    ["malformed percent-encoding", "https://www.linkedin.com/in/%E0%A4%A"],
    ["an at sign in the username", "https://www.linkedin.com/in/ivan@evil.com"],
    ["a dot in the username", "https://www.linkedin.com/in/ivan.test"],
    ["an underscore in the username", "https://www.linkedin.com/in/ivan_test"],
    ["a leading hyphen", "https://www.linkedin.com/in/-ivan-test"],
    ["a trailing hyphen", "https://www.linkedin.com/in/ivan-test-"],
    ["a zero-width space in the username", "https://www.linkedin.com/in/ivan​test"],
    ["a space in the username", "https://www.linkedin.com/in/ivan test"],
    ["a newline in the middle", "https://www.linkedin.com/in/ivan\ntest"],
    ["a tab in the middle", "https://www.linkedin.com/in/ivan\ttest"],
    ["a NUL character", "https://www.linkedin.com/in/ivan\u0000test"],
    ["two letters (too short)", "https://www.linkedin.com/in/iv"],
    ["101 letters (too long)", `https://www.linkedin.com/in/${"a".repeat(101)}`],
    // junk
    ["empty", ""],
    ["only spaces", "   "],
    ["words", "my linkedin profile"],
    ["a very long string", `https://www.linkedin.com/in/ivan-test?${"a".repeat(900)}`],
    ["null", null],
    ["undefined", undefined],
    ["a number", 42],
    ["an object", { url: "https://www.linkedin.com/in/ivan-test" }],
    ["a list", ["https://www.linkedin.com/in/ivan-test"]],
  ];
  it.each(bad)("%s", (_name, input) => {
    expect(parseLinkedInUrl(input)).toBeNull();
    expect(extractLinkedInUsername(input)).toBeNull();
  });

  it("accepts a 100-letter username and refuses a 101-letter one", () => {
    expect(extractLinkedInUsername(`https://www.linkedin.com/in/${"a".repeat(100)}`)).toBe("a".repeat(100));
  });
});

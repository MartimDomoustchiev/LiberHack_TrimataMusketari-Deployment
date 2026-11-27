import { describe, expect, it } from "vitest";
import { renderAuthEmail } from "@/lib/email/templates";

const site = "https://liber-hack-trimata-musketari.vercel.app";

describe("auth emails", () => {
  it("are branded OneForAll, in Bulgarian, and link only to our website", () => {
    const link = `${site}/auth/confirm?token_hash=abc&type=signup&next=/dashboard`;
    const e = renderAuthEmail("confirm", "bg", { name: "Мария Иванова", link, siteUrl: site });
    expect(e.subject).toBe("Потвърди имейла си за OneForAll");
    expect(e.html).toContain("Здравей, Мария!");
    expect(e.html).toContain("Потвърди имейла");
    expect(e.html).not.toMatch(/supabase/i);
    const hrefs = [...e.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const h of hrefs) expect(h.startsWith(site)).toBe(true);
    expect(e.text).toContain(link);
  });

  it("has an English version and escapes names", () => {
    const e = renderAuthEmail("reset", "en", { name: "<script>", link: `${site}/x`, siteUrl: site });
    expect(e.subject).toBe("Reset your OneForAll password");
    expect(e.html).not.toContain("<script>");
  });
});

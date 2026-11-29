import { describe, expect, it } from "vitest";
import { buildCvText } from "@/lib/cv-export/text";
import type { CvDocument } from "@/lib/cv-export/document";

describe("the plain-text CV", () => {
  it("writes the name, the headline and each section with its rows", () => {
    const cv: CvDocument = {
      lang: "en",
      name: "Ana Petrova",
      headline: "Junior designer",
      sections: [
        { title: "Experience", rows: [{ label: "2025", heading: "Studio", paragraphs: ["Built the site"], bullets: ["Shipped 3 pages"] }] },
        { title: "Skills", rows: [{ details: [{ label: "Tools", value: "Figma" }] }] },
      ],
    };
    expect(buildCvText(cv)).toBe(
      "Ana Petrova\nJunior designer\n\nEXPERIENCE\n2025 — Studio\nBuilt the site\n- Shipped 3 pages\n\nSKILLS\nTools: Figma\n",
    );
  });
});

import { describe, expect, it, vi } from "vitest";
import { deflateRawSync } from "node:zlib";

vi.mock("server-only", () => ({}));

import { CV_UPLOAD_LIMIT, CV_UPLOAD_MAX_BYTES, kindFromName, looksLike } from "@/lib/cv-upload/files";
import { docxText } from "@/lib/cv-upload/extract";

const enc = (s: string) => new TextEncoder().encode(s);

/** A minimal zip archive with one entry, written by hand (stored or deflated), the way Word writes a .docx. */
function zipWith(name: string, content: string, deflate: boolean): Uint8Array {
  const raw = enc(content);
  const data = deflate ? deflateRawSync(raw) : raw;
  const nameBytes = enc(name);
  const local = Buffer.alloc(30 + nameBytes.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(deflate ? 8 : 0, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(raw.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  Buffer.from(nameBytes).copy(local, 30);
  const central = Buffer.alloc(46 + nameBytes.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(deflate ? 8 : 0, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(raw.length, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  central.writeUInt32LE(0, 42);
  Buffer.from(nameBytes).copy(central, 46);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(local.length + data.length, 16);
  return new Uint8Array(Buffer.concat([local, Buffer.from(data), central, end]));
}

const documentXml = (paragraphs: string[]) =>
  `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`;

describe("which files are accepted", () => {
  it("takes the kind from the name: TXT, DOCX and PDF only", () => {
    expect(kindFromName("cv.TXT")).toBe("txt");
    expect(kindFromName("cv.docx")).toBe("docx");
    expect(kindFromName("cv.pdf")).toBe("pdf");
    expect(kindFromName("cv.exe")).toBeNull();
    expect(kindFromName("cv")).toBeNull();
  });

  it("checks the content too: a renamed file is refused", () => {
    expect(looksLike("txt", enc("Опит: дизайнер"))).toBe(true);
    expect(looksLike("txt", new Uint8Array([0x4d, 0x5a, 0x00, 0x03]))).toBe(false);
    expect(looksLike("pdf", enc("%PDF-1.7 ..."))).toBe(true);
    expect(looksLike("pdf", enc("just text"))).toBe(false);
    expect(looksLike("docx", enc("PK\u0003\u0004..."))).toBe(true);
    expect(looksLike("docx", enc("plain text"))).toBe(false);
    expect(looksLike("txt", new Uint8Array())).toBe(false);
  });

  it("caps the size and the number of files", () => {
    // below the 3 MB server-action body limit in next.config.ts, with room for the form around the file
    expect(CV_UPLOAD_MAX_BYTES).toBe(2 * 1024 * 1024);
    expect(CV_UPLOAD_LIMIT).toBe(5);
  });
});

describe("reading a Word file", () => {
  it("reads the paragraphs of word/document.xml, stored or deflated", () => {
    const xml = documentXml(["Опит &amp; умения", "Figma &lt;3"]);
    expect(docxText(zipWith("word/document.xml", xml, false))).toBe("Опит & умения\nFigma <3");
    expect(docxText(zipWith("word/document.xml", xml, true))).toBe("Опит & умения\nFigma <3");
  });

  it("returns null for an archive without a document body", () => {
    expect(docxText(zipWith("other.xml", "<x/>", false))).toBeNull();
    expect(docxText(enc("not a zip"))).toBeNull();
  });

  it("returns null instead of throwing for a damaged archive", () => {
    const good = zipWith("word/document.xml", documentXml(["x"]), true);
    const badDeflate = new Uint8Array(good);
    badDeflate.fill(0xff, 30 + "word/document.xml".length, 30 + "word/document.xml".length + 4);
    expect(() => docxText(badDeflate)).not.toThrow();
    expect(docxText(badDeflate)).toBeNull();
    const pastTheEnd = new Uint8Array(good);
    Buffer.from(pastTheEnd.buffer).writeUInt32LE(0xfffffff0, pastTheEnd.length - 6); // central directory offset past the end
    expect(() => docxText(pastTheEnd)).not.toThrow();
  });
});

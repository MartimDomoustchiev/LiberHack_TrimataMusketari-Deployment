import { inflateRawSync } from "node:zlib";
import { Packer } from "docx";
import { expect, it } from "vitest";
import { buildCvDocument } from "@/lib/cv-export/document";
import { buildCvDocx } from "@/lib/cv-export/docx";
import { cvExportFixture } from "./fixtures/v3/cv-export";

function readZipText(zip: Buffer, path: string): string {
  // Find the end record and use the central directory's sizes, even if the local header has none.
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error("Missing ZIP directory");
  let entry = zip.readUInt32LE(end + 16);
  const entryCount = zip.readUInt16LE(end + 10);
  for (let i = 0; i < entryCount; i++) {
    if (zip.readUInt32LE(entry) !== 0x02014b50) throw new Error("Invalid ZIP entry");
    const nameLength = zip.readUInt16LE(entry + 28);
    const extraLength = zip.readUInt16LE(entry + 30);
    const commentLength = zip.readUInt16LE(entry + 32);
    const name = zip.toString("utf8", entry + 46, entry + 46 + nameLength);
    if (name === path) {
      const method = zip.readUInt16LE(entry + 10);
      const size = zip.readUInt32LE(entry + 20);
      const local = zip.readUInt32LE(entry + 42);
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + size);
      if (method === 0) return data.toString("utf8");
      if (method === 8) return inflateRawSync(data).toString("utf8");
      throw new Error(`Unsupported ZIP method ${method}`);
    }
    entry += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error(`Missing ZIP entry ${path}`);
}

it("packs editable Word text, styled headings and numbered bullets in a borderless A4 grid", async () => {
  const cv = buildCvDocument(cvExportFixture);
  const zip = await Packer.toBuffer(buildCvDocx(cv));
  const xml = readZipText(zip, "word/document.xml");
  const styles = readZipText(zip, "word/styles.xml");
  expect(xml).toMatch(/<w:t[^>]*>Неда Каравелчева<\/w:t>/);
  expect(xml).toMatch(/<w:t[^>]*>Трудов опит<\/w:t>/);
  expect(xml).toMatch(/<w:t[^>]*>Създадох табло за измерване на времето за обработка на поръчки\.<\/w:t>/);
  expect(xml).toContain('<w:pStyle w:val="Heading1"/>');
  expect(xml).toContain('<w:pStyle w:val="Heading2"/>');
  expect(xml).toContain('<w:pStyle w:val="ListBullet"/>');
  expect(xml).toContain("<w:numPr>");
  expect(xml).toContain("<w:tblBorders>");
  expect(xml).toContain('<w:insideV w:val="none"/>');
  expect(xml).toContain('<w:pgSz w:w="11906" w:h="16838"');
  expect(styles).toContain('w:styleId="ListBullet"');
  expect(xml).not.toMatch(/<w:txbxContent\b|<v:textbox\b|<w:drawing\b/);
});

it("embeds an optional profile photo as an inline drawing", async () => {
  const cv = buildCvDocument(cvExportFixture);
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/a0AAAAASUVORK5CYII=", "base64",
  );
  const zip = await Packer.toBuffer(buildCvDocx({ ...cv, photo: { png, width: 1, height: 1 } }));
  const xml = readZipText(zip, "word/document.xml");
  expect(xml).toContain("<wp:inline");
  expect(xml).not.toMatch(/<wp:anchor\b|<w:tblpPr\b|<w:txbxContent\b|<v:textbox\b/);
});

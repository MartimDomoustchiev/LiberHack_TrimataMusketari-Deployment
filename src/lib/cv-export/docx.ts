import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
  convertMillimetersToTwip,
  type IParagraphOptions,
  type IStylesOptions,
} from "docx";
import type { CvDocument, CvDocumentRow } from "./document";

// A4 dimensions in twips.
const pageWidth = 11906;
const pageHeight = 16838;
const margin = convertMillimetersToTwip(18);
const contentWidth = pageWidth - margin * 2;
const labelWidth = Math.round(contentWidth * 0.27);
const noBorder = { style: BorderStyle.NONE };
const styles: IStylesOptions = {
  default: {
    document: {
      run: { font: "Arial", size: 21, color: "000000" },
      paragraph: { spacing: { after: 55, line: 260 } },
    },
    title: {
      run: { bold: true, size: 48, color: "000000" },
      paragraph: { spacing: { after: 90 }, keepNext: true },
    },
    heading1: {
      run: { bold: true, size: 27, color: "000000" },
      paragraph: { spacing: { before: 170, after: 65 }, keepNext: true },
    },
    heading2: {
      run: { bold: true, size: 22, color: "000000" },
      paragraph: { spacing: { after: 55 }, keepNext: true },
    },
  },
  paragraphStyles: [{ id: "ListBullet", name: "List Bullet", basedOn: "Normal", quickFormat: true }],
};

function paragraph(text: string, options: IParagraphOptions = {}): Paragraph {
  const lines = text.split(/\r\n|\r|\n/);
  const children = lines.map((line, index) => new TextRun({ text: line, break: index ? 1 : 0 }));
  return new Paragraph({ ...options, children });
}

function grid(rows: TableRow[], firstColumnWidth: number): Table {
  return new Table({
    rows,
    columnWidths: [firstColumnWidth, contentWidth - firstColumnWidth],
    width: { size: contentWidth, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    margins: { top: 30, bottom: 30, left: 0, right: 160 },
    borders: {
      top: noBorder,
      bottom: noBorder,
      left: noBorder,
      right: noBorder,
      insideHorizontal: noBorder,
      insideVertical: noBorder,
    },
  });
}

function gridRow(row: CvDocumentRow): TableRow {
  const children: Paragraph[] = [];
  if (row.heading) {
    const keepNext = Boolean(row.paragraphs?.length || row.bullets?.length || row.details?.length);
    children.push(paragraph(row.heading, { heading: HeadingLevel.HEADING_2, keepNext }));
  }
  for (const text of row.paragraphs ?? []) children.push(paragraph(text));
  for (const detail of row.details ?? []) children.push(paragraph(`${detail.label}: ${detail.value}`));
  for (const text of row.bullets ?? []) {
    children.push(paragraph(text, {
      style: "ListBullet",
      bullet: { level: 0 },
      indent: { left: 290, hanging: 230 },
    }));
  }
  return new TableRow({
    children: [
      new TableCell({ children: [paragraph(row.label ?? "")] }),
      new TableCell({ children: children.length > 0 ? children : [new Paragraph("")] }),
    ],
  });
}

function identity({ name, headline, photo }: CvDocument): (Paragraph | Table)[] {
  const title = paragraph(name, { heading: HeadingLevel.TITLE });
  const text = headline ? [title, paragraph(headline)] : [title];
  if (!photo) return text;

  const scale = 96 / Math.max(photo.width, photo.height);
  const image = new ImageRun({
    type: "png",
    data: photo.png,
    transformation: { width: photo.width * scale, height: photo.height * scale },
  });
  const row = new TableRow({
    cantSplit: true,
    children: [
      new TableCell({ children: text }),
      new TableCell({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [image] })] }),
    ],
  });
  return [grid([row], contentWidth - 1640)];
}

/** Make an editable A4 Word document from the shared Europass rows. */
export function buildCvDocx(cv: CvDocument): Document {
  const children = identity(cv);
  for (const section of cv.sections) {
    children.push(paragraph(section.title, { heading: HeadingLevel.HEADING_1 }));
    children.push(grid(section.rows.map(gridRow), labelWidth));
  }

  return new Document({
    styles,
    sections: [{
      properties: {
        page: {
          size: { width: pageWidth, height: pageHeight },
          margin: { top: margin, right: margin, bottom: margin, left: margin },
        },
      },
      children,
    }],
  });
}

/**
 * Builds the English user guides (student, lecturer, administrator) as .docx
 * from the walkthrough's annotated screenshots.
 *
 * Every picture comes from scripts/guide/flow (the app on the local emulator,
 * with a fictional demo class). The numbered notes under a picture are the
 * ones written next to its boxes in the flow, read from manifest.jsonl, so a
 * number on a picture always matches the note under it.
 *
 * The `docx` package is not a dependency of this repo: copy this file and
 * guides/ into a folder where `npm install docx` has run, then
 *
 *   node build-guides.mjs <GUIDE_OUT> <output-dir> [extra-shots.json]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { STUDENT } from './guides/student.mjs';
import { LECTURER } from './guides/lecturer.mjs';
import { ADMIN } from './guides/admin.mjs';

const GUIDE_OUT = process.argv[2] ?? 'guide-out';
const OUT_DIR = process.argv[3] ?? 'guides-out';
const EXTRA = process.argv[4];

const BRAND = '1E6F45';
const MARK = 'E11D48';
const MUTED = '5B6670';
/** A4 with 2 cm margins leaves about 16.9 cm: this many pixels at 96 dpi. */
const FULL_WIDTH = 630;
const PHONE_WIDTH = 270;

const manifest = new Map();
for (const line of readFileSync(join(GUIDE_OUT, 'manifest.jsonl'), 'utf8').trim().split('\n')) {
  const entry = JSON.parse(line);
  manifest.set(entry.name, { ...entry, file: join(GUIDE_OUT, 'shots', `${entry.name}.png`) });
}
if (EXTRA) {
  for (const entry of JSON.parse(readFileSync(EXTRA, 'utf8'))) manifest.set(entry.name, entry);
}

/** "**bold**" and "`code`" inside a string, the only markup the content uses. */
function runs(value, base = {}) {
  const out = [];
  for (const part of value.split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
    if (!part) continue;
    if (part.startsWith('**'))
      out.push(new TextRun({ text: part.slice(2, -2), bold: true, ...base }));
    else if (part.startsWith('`'))
      out.push(new TextRun({ text: part.slice(1, -1), font: 'Consolas', ...base }));
    else out.push(new TextRun({ text: part, ...base }));
  }
  return out;
}

const para = (value, options = {}) =>
  new Paragraph({ children: runs(value), spacing: { after: 120 }, ...options });

function shotBlock(name, caption) {
  const entry = manifest.get(name);
  if (!entry) throw new Error(`no screenshot named ${name}`);
  if (!existsSync(entry.file)) throw new Error(`missing file ${entry.file}`);
  const phone = entry.width < 600;
  const width = phone ? PHONE_WIDTH : FULL_WIDTH;
  const height = Math.round((entry.height / entry.width) * width);
  const blocks = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 60 },
      keepNext: true,
      children: [
        new ImageRun({
          type: entry.file.endsWith('.jpg') ? 'jpg' : 'png',
          data: readFileSync(entry.file),
          transformation: { width, height },
          outline: { type: 'solidFill', solidFillType: 'rgb', value: 'D0D5DA' },
        }),
      ],
    }),
  ];
  if (caption) {
    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 100 },
        keepNext: Boolean(entry.notes?.length),
        children: [new TextRun({ text: caption, italics: true, color: MUTED, size: 18 })],
      }),
    );
  }
  if (entry.notes?.length) {
    const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
    const borders = {
      top: none,
      bottom: none,
      left: none,
      right: none,
      insideHorizontal: none,
      insideVertical: none,
    };
    blocks.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders,
        rows: entry.notes.map(
          (note, index) =>
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  width: { size: 5, type: WidthType.PERCENTAGE },
                  verticalAlign: VerticalAlign.CENTER,
                  borders: { top: none, bottom: none, left: none, right: none },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      keepNext: index < entry.notes.length - 1,
                      children: [
                        new TextRun({
                          text: ` ${index + 1} `,
                          bold: true,
                          color: 'FFFFFF',
                          size: 20,
                          shading: { type: ShadingType.CLEAR, fill: MARK, color: 'auto' },
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 95, type: WidthType.PERCENTAGE },
                  borders: { top: none, bottom: none, left: none, right: none },
                  children: [
                    new Paragraph({
                      spacing: { after: 40 },
                      keepNext: index < entry.notes.length - 1,
                      children: runs(note),
                    }),
                  ],
                }),
              ],
            }),
        ),
      }),
      new Paragraph({ spacing: { after: 120 }, children: [] }),
    );
  }
  return blocks;
}

function box(lines, { label, fill, edge }) {
  const side = { style: BorderStyle.SINGLE, size: 18, color: edge };
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { type: ShadingType.CLEAR, fill, color: 'auto' },
              borders: { left: side, top: none, bottom: none, right: none },
              margins: { top: 100, bottom: 100, left: 160, right: 160 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: label, bold: true, color: edge })],
                }),
                ...(Array.isArray(lines) ? lines : [lines]).map(
                  (line) => new Paragraph({ spacing: { before: 40 }, children: runs(line) }),
                ),
              ],
            }),
          ],
        }),
      ],
    }),
    new Paragraph({ spacing: { after: 80 }, children: [] }),
  ];
}

function table(rows) {
  const [head, ...body] = rows;
  const cell = (value, header) =>
    new TableCell({
      shading: header ? { type: ShadingType.CLEAR, fill: 'E8F1EC', color: 'auto' } : undefined,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [new Paragraph({ children: runs(value, header ? { bold: true } : {}) })],
    });
  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({ tableHeader: true, children: head.map((v) => cell(v, true)) }),
        ...body.map(
          (row) => new TableRow({ cantSplit: true, children: row.map((v) => cell(v, false)) }),
        ),
      ],
    }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}

function render(block) {
  const [kind, value, extra] = block;
  switch (kind) {
    case 'h1':
      return [
        new Paragraph({ text: value, heading: HeadingLevel.HEADING_1, pageBreakBefore: true }),
      ];
    case 'h2':
      return [new Paragraph({ text: value, heading: HeadingLevel.HEADING_2, keepNext: true })];
    case 'h3':
      return [new Paragraph({ text: value, heading: HeadingLevel.HEADING_3, keepNext: true })];
    case 'p':
      return [para(value)];
    case 'bullets':
      return value.map(
        (item) =>
          new Paragraph({
            children: runs(item),
            numbering: { reference: 'bullets', level: 0 },
            spacing: { after: 60 },
          }),
      );
    case 'steps':
      return value.map(
        (item) =>
          new Paragraph({
            children: runs(item),
            numbering: { reference: 'steps', level: 0, instance: stepInstance },
            spacing: { after: 60 },
          }),
      );
    case 'shot':
      return shotBlock(value, extra);
    case 'tip':
      return box(value, { label: 'Tip', fill: 'EEF7F1', edge: BRAND });
    case 'note':
      return box(value, { label: 'Good to know', fill: 'EEF3FA', edge: '2F5E9E' });
    case 'warn':
      return box(value, { label: 'Important', fill: 'FDF1F3', edge: MARK });
    case 'table':
      return table(value);
    default:
      throw new Error(`unknown block ${kind}`);
  }
}

/** Each list of steps starts again from 1. */
let stepInstance = 0;

function cover(guide) {
  return [
    new Paragraph({ spacing: { before: 2400 }, children: [] }),
    new Paragraph({
      children: [new TextRun({ text: 'CaseStudy Hub', bold: true, size: 64, color: BRAND })],
    }),
    new Paragraph({
      spacing: { after: 240 },
      children: [new TextRun({ text: guide.title, size: 44 })],
    }),
    new Paragraph({
      spacing: { after: 600 },
      children: [new TextRun({ text: guide.subtitle, size: 26, color: MUTED })],
    }),
    ...guide.coverLines.map(
      (line) =>
        new Paragraph({ spacing: { after: 80 }, children: runs(line, { size: 22, color: MUTED }) }),
    ),
    new Paragraph({
      pageBreakBefore: true,
      children: [new TextRun({ text: 'Contents', bold: true, size: 32, color: BRAND })],
    }),
    new TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-2' }),
  ];
}

function build(guide) {
  const children = [...cover(guide)];
  for (const block of guide.blocks) {
    if (block[0] === 'steps') stepInstance += 1;
    children.push(...render(block));
  }
  return new Document({
    creator: 'CaseStudy Hub',
    title: `CaseStudy Hub — ${guide.title}`,
    styles: {
      default: { document: { run: { font: 'Calibri', size: 22 } } },
      paragraphStyles: [
        {
          id: 'Heading1',
          name: 'Heading 1',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: { size: 36, bold: true, color: BRAND },
          paragraph: { spacing: { before: 120, after: 200 } },
        },
        {
          id: 'Heading2',
          name: 'Heading 2',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: { size: 28, bold: true, color: '1F2937' },
          paragraph: { spacing: { before: 320, after: 120 } },
        },
        {
          id: 'Heading3',
          name: 'Heading 3',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: { size: 24, bold: true, color: BRAND },
          paragraph: { spacing: { before: 200, after: 80 } },
        },
      ],
    },
    numbering: {
      config: [
        {
          reference: 'bullets',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '•',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 440, hanging: 260 } } },
            },
          ],
        },
        {
          reference: 'steps',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 440, hanging: 300 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `CaseStudy Hub — ${guide.title}  ·  page `,
                    color: MUTED,
                    size: 18,
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], color: MUTED, size: 18 }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}

mkdirSync(OUT_DIR, { recursive: true });
for (const guide of [STUDENT, LECTURER, ADMIN]) {
  const buffer = await Packer.toBuffer(build(guide));
  const file = join(OUT_DIR, `${guide.file}.docx`);
  writeFileSync(file, buffer);
  console.log(`${file}  ${(buffer.length / 1024).toFixed(0)} KB`);
}

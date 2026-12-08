import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRESENTATION_POLICY,
  acceptAttribute,
  bytesMatchExtension,
  canonicalContentType,
  contentTypeUnknown,
  itemForExtension,
  pdfPageCount,
  precheckUpload,
  slidesLookWrong,
  uploadExtensions,
  wrongFileFlags,
} from '../index';

/**
 * The checks made before a file is handed in, and the "might be the wrong
 * file" flags after. Taken from what happened in ECOM OCT 2026: PDFs chosen for
 * the PowerPoint-only item, and a role sheet handed in as the slides.
 */

const items = DEFAULT_PRESENTATION_POLICY.deliverables;
const item = (id: string) => items.find((deliverable) => deliverable.id === id)!;

/** A PDF with `pages` page objects, as a page tree writes them. */
function pdfWithPages(pages: number): Uint8Array {
  const body = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    `2 0 obj << /Type /Pages /Count ${pages} >> endobj`,
    ...Array.from(
      { length: pages },
      (_, n) => `${n + 3} 0 obj << /Type /Page /Parent 2 0 R >> endobj`,
    ),
    '%%EOF',
  ].join('\n');
  return new TextEncoder().encode(body);
}

describe('what the file picker offers', () => {
  it('offers only PowerPoint files for the editable slides item', () => {
    const accept = acceptAttribute(item('slides-source').formats);
    expect(accept).toContain('.pptx');
    expect(accept).toContain('.ppt');
    expect(accept).toContain(
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    );
    expect(accept).not.toContain('.pdf');
  });

  it('offers only PDFs for the slides PDF item', () => {
    expect(uploadExtensions(item('slides-pdf').formats)).toEqual(['.pdf']);
  });
});

describe('checking a file before it is sent', () => {
  it('refuses a PDF for the PowerPoint-only item, naming the extension', () => {
    expect(
      precheckUpload({ name: 'Slide nhom 3.pdf', size: 273_000 }, item('slides-source')),
    ).toEqual({
      reason: 'wrongType',
      extension: '.pdf',
    });
  });

  it('takes the right file whatever the browser guesses its type to be', () => {
    // No MIME type is read here: some machines report none for a real .pptx.
    expect(
      precheckUpload({ name: 'Deck.PPTX', size: 5_000_000 }, item('slides-source')),
    ).toBeNull();
  });

  it('refuses an empty file and one over the item’s limit', () => {
    expect(precheckUpload({ name: 'a.pdf', size: 0 }, item('slides-pdf'))).toEqual({
      reason: 'empty',
    });
    expect(
      precheckUpload({ name: 'a.pdf', size: 40 * 1024 * 1024 }, item('role-allocation-sheet')),
    ).toEqual({ reason: 'tooLarge', maxMb: 10 });
  });

  it('points a refused PDF at its sibling item, even one already holding a file', () => {
    expect(itemForExtension(items, '.pdf', 'slides-source')?.id).toBe('slides-pdf');
    // The incident: the slides PDF item held the role sheet, and the real
    // deck was refused by the PowerPoint item.
    expect(itemForExtension(items, '.pdf', 'slides-source', new Set(['slides-pdf']))?.id).toBe(
      'slides-pdf',
    );
    // No sibling: the first item that takes it and is still empty.
    expect(itemForExtension(items, '.pdf', 'reference-list', new Set(['slides-pdf']))?.id).toBe(
      'role-allocation-sheet',
    );
    expect(itemForExtension(items, '.key', 'slides-source')).toBeNull();
  });
});

describe('a file whose type the browser did not know', () => {
  it('treats no type, or the generic one, as unknown', () => {
    expect(contentTypeUnknown('')).toBe(true);
    expect(contentTypeUnknown('application/octet-stream')).toBe(true);
    expect(contentTypeUnknown('application/pdf')).toBe(false);
  });

  it('lets the first bytes vouch for the extension, and refuses a disguise', () => {
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const pdf = new TextEncoder().encode('%PDF-1.7');
    const program = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);
    expect(bytesMatchExtension(zip, '.pptx')).toBe(true);
    expect(bytesMatchExtension(pdf, '.pdf')).toBe(true);
    expect(bytesMatchExtension(program, '.pdf')).toBe(false);
    expect(bytesMatchExtension(pdf, '.pptx')).toBe(false);
  });

  it('stores it as the type its extension stands for', () => {
    expect(canonicalContentType('.pptx')).toBe(
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    );
    expect(canonicalContentType('.ppt')).toBe('application/vnd.ms-powerpoint');
    expect(canonicalContentType('.jpg')).toBe('image/jpeg');
    expect(canonicalContentType('.exe')).toBeNull();
  });
});

describe('telling slides from another document', () => {
  it('counts the pages of a PDF, and says 0 when it cannot tell', () => {
    expect(pdfPageCount(pdfWithPages(1))).toBe(1);
    expect(pdfPageCount(pdfWithPages(16))).toBe(16);
    expect(pdfPageCount(new TextEncoder().encode('%PDF-1.7 compressed'))).toBe(0);
  });

  it('counts a page once when an incremental update rewrote it', () => {
    // Saved twice: the second revision appends new copies of pages 3 and 4.
    const first = new TextDecoder().decode(pdfWithPages(16));
    const update = [
      '3 0 obj << /Type /Page /Parent 2 0 R /Rotate 0 >> endobj',
      '4 0 obj << /Type /Page /Parent 2 0 R /Rotate 0 >> endobj',
      '%%EOF',
    ].join('\n');
    expect(pdfPageCount(new TextEncoder().encode(`${first}\n${update}`))).toBe(16);
  });

  it('flags a one-page PDF as slides, and leaves a real deck alone', () => {
    const range = DEFAULT_PRESENTATION_POLICY.slides;
    expect(slidesLookWrong(1, range)).toBe(true);
    expect(slidesLookWrong(16, range)).toBe(false);
    expect(slidesLookWrong(20, range)).toBe(false);
    expect(slidesLookWrong(0, range)).toBe(false);
  });
});

describe('files that may be the wrong file', () => {
  const range = { min: 14, max: 18 };
  const targets = [
    { targetId: 'A22', groupId: 'G22', groupName: 'Group 22', slidesRange: range },
    { targetId: 'A23', groupId: 'G23', groupName: 'Group 23', slidesRange: range },
  ];
  const file = (
    assignmentId: string,
    deliverableId: string,
    extra: Record<string, unknown> = {},
  ) => ({
    id: `${assignmentId}-${deliverableId}-${String(extra.versionNumber ?? 1)}`,
    assignmentId,
    deliverableId,
    versionNumber: 1,
    fileName: '01---Bang-phan-vai-kich-ban.pdf',
    sizeBytes: 186_760,
    ...extra,
  });

  it('flags the role sheet handed in as the slides, as two items and as another group’s', () => {
    const flags = wrongFileFlags({
      targets,
      submissions: [
        file('A23', 'slides-pdf', { pageCount: 1 }),
        file('A23', 'role-allocation-sheet'),
        file('A22', 'slides-pdf', { pageCount: 1 }),
      ],
    });

    expect(flags).toContainEqual(
      expect.objectContaining({
        groupName: 'Group 23',
        deliverableId: 'slides-pdf',
        reason: 'sameFileTwoItems',
        other: 'role-allocation-sheet',
      }),
    );
    expect(flags).toContainEqual(
      expect.objectContaining({
        groupName: 'Group 22',
        reason: 'sameAsOtherGroup',
        other: 'Group 23',
      }),
    );
    expect(flags).toContainEqual(
      expect.objectContaining({ groupName: 'Group 23', reason: 'slidesPageCount', pages: 1 }),
    );
  });

  it('forgets a mistake once a new version replaced it', () => {
    const flags = wrongFileFlags({
      targets: [targets[1]!],
      submissions: [
        file('A23', 'slides-pdf', { pageCount: 1 }),
        file('A23', 'role-allocation-sheet'),
        file('A23', 'slides-pdf', {
          versionNumber: 2,
          fileName: 'TikTok-slides.pdf',
          sizeBytes: 2_400_000,
          sha256: 'a'.repeat(64),
          pageCount: 16,
        }),
      ],
    });
    expect(flags).toEqual([]);
  });

  it('forgets a file once a link replaced it', () => {
    const flags = wrongFileFlags({
      targets,
      submissions: [
        file('A23', 'slides-pdf', { pageCount: 1 }),
        file('A23', 'role-allocation-sheet'),
        file('A23', 'slides-pdf', {
          versionNumber: 2,
          externalUrl: 'https://canva.com/x',
          fileName: 'canva.com',
        }),
      ],
    });
    expect(flags).toEqual([]);
  });

  it('never flags a link, and tells files apart by fingerprint when there is one', () => {
    const flags = wrongFileFlags({
      targets,
      submissions: [
        file('A22', 'presentation-video', {
          externalUrl: 'https://youtu.be/x',
          fileName: 'youtu.be',
        }),
        file('A23', 'presentation-video', {
          externalUrl: 'https://youtu.be/x',
          fileName: 'youtu.be',
        }),
        file('A22', 'reference-list', { sha256: 'b'.repeat(64) }),
        file('A23', 'reference-list', { sha256: 'c'.repeat(64) }),
      ],
    });
    expect(flags).toEqual([]);
  });
});

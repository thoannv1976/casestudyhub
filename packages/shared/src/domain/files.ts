import { z } from 'zod';
import type { Deliverable, DeliverableFormat } from '../policy/presentation-policy';

/**
 * File validation (SRS 9.3, 20).
 *
 * Every upload is checked on the server before a byte reaches storage. The
 * browser's declared content type is a hint, not evidence, so the extension
 * has to agree with it: a .exe renamed to .pdf fails, and so does a real PDF
 * sent with a content type that claims something else.
 */

/**
 * One platform-wide ceiling, below what the policy allows for a deliverable.
 * Uploads are buffered in the request handler, and a container that accepts
 * several 100 MB files at once runs out of memory. Raising this means moving
 * to resumable uploads first.
 */
export const MAX_UPLOAD_BYTES = 32 * 1024 * 1024;

export const FORMAT_MIME_TYPES: Readonly<Record<DeliverableFormat, readonly string[]>> = {
  PDF: ['application/pdf'],
  DOCX: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
  ],
  PPTX: [
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-powerpoint',
  ],
  IMAGE: ['image/png', 'image/jpeg', 'image/webp'],
  LINK: [],
  FORM: [],
  YOUTUBE: [],
};

export const FORMAT_EXTENSIONS: Readonly<Record<DeliverableFormat, readonly string[]>> = {
  PDF: ['.pdf'],
  DOCX: ['.docx', '.doc'],
  PPTX: ['.pptx', '.ppt'],
  IMAGE: ['.png', '.jpg', '.jpeg', '.webp'],
  LINK: [],
  FORM: [],
  YOUTUBE: [],
};

/**
 * Whether a file is a PowerPoint deck.
 *
 * Worth a named predicate because two places have to agree about it: the
 * model reads a deck as the text of each slide and nothing more, and the
 * submission card tells the group so before they choose which file to hand in.
 */
export function isPowerPoint(contentType: string | undefined): boolean {
  return contentType !== undefined && FORMAT_MIME_TYPES.PPTX.includes(contentType);
}

export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot === -1 ? '' : fileName.slice(dot).toLowerCase();
}

/**
 * Strips a name down to something safe to put in a storage path: no
 * directories, no separators, nothing that could climb out of its folder.
 */
export function safeFileName(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop() ?? 'file';
  const cleaned = base
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[.-]+/, '')
    .slice(0, 120);
  return cleaned.length > 0 ? cleaned : 'file';
}

/** What a browser sends when it does not know a file's type. */
export function contentTypeUnknown(contentType: string): boolean {
  const base = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  return base === '' || base === 'application/octet-stream';
}

/** The type a file with this extension is stored as, when its own was unknown. */
export function canonicalContentType(extension: string): string | null {
  for (const format of Object.keys(FORMAT_EXTENSIONS) as DeliverableFormat[]) {
    const index = FORMAT_EXTENSIONS[format].indexOf(extension);
    if (index === -1) continue;
    const types = FORMAT_MIME_TYPES[format];
    if (format === 'IMAGE') {
      return extension === '.png'
        ? 'image/png'
        : extension === '.webp'
          ? 'image/webp'
          : 'image/jpeg';
    }
    // .doc and .ppt are the second entry of their format's types.
    return (extension === '.doc' || extension === '.ppt' ? types[1] : types[0]) ?? null;
  }
  return null;
}

/**
 * Whether a file's first bytes are what its extension promises. Asked only
 * when the browser could not say what the file is: then the bytes are the
 * evidence, so a program renamed to .pdf is still refused.
 */
export function bytesMatchExtension(bytes: Uint8Array, extension: string): boolean {
  const starts = (...signature: number[]) =>
    signature.every((value, index) => bytes[index] === value);
  switch (extension) {
    case '.pdf':
      return starts(0x25, 0x50, 0x44, 0x46); // %PDF
    case '.pptx':
    case '.docx':
      return starts(0x50, 0x4b, 0x03, 0x04); // a ZIP container
    case '.ppt':
    case '.doc':
      return starts(0xd0, 0xcf, 0x11, 0xe0); // an OLE compound file
    case '.png':
      return starts(0x89, 0x50, 0x4e, 0x47);
    case '.jpg':
    case '.jpeg':
      return starts(0xff, 0xd8, 0xff);
    case '.webp':
      return starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45;
    default:
      return false;
  }
}

export interface UploadCandidate {
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface UploadProblem {
  messageKey: string;
  details?: Record<string, unknown>;
}

/** Returns null when the file is acceptable, or the reason it is not. */
export function validateUpload(
  candidate: UploadCandidate,
  allowedFormats: readonly DeliverableFormat[],
  maxSizeMb?: number,
): UploadProblem | null {
  if (candidate.sizeBytes <= 0) {
    return { messageKey: 'errors.fileEmpty' };
  }

  const ceiling = Math.min(
    maxSizeMb ? maxSizeMb * 1024 * 1024 : MAX_UPLOAD_BYTES,
    MAX_UPLOAD_BYTES,
  );
  if (candidate.sizeBytes > ceiling) {
    return {
      messageKey: 'errors.fileTooLarge',
      details: { maxMb: Math.floor(ceiling / (1024 * 1024)) },
    };
  }

  const uploadable = allowedFormats.filter((format) => FORMAT_MIME_TYPES[format].length > 0);
  if (uploadable.length === 0) {
    return { messageKey: 'errors.fileFormatNotUploadable' };
  }

  const extension = extensionOf(candidate.fileName);
  const contentType = candidate.contentType.split(';')[0]?.trim().toLowerCase() ?? '';

  const matching = uploadable.find(
    (format) =>
      FORMAT_EXTENSIONS[format].includes(extension) &&
      FORMAT_MIME_TYPES[format].includes(contentType),
  );

  if (!matching) {
    return {
      messageKey: 'errors.fileFormatRejected',
      details: { allowed: uploadable.join(', '), extension },
    };
  }

  return null;
}

/** The extensions a deliverable takes as a file, in the order the framework lists them. */
export function uploadExtensions(formats: readonly DeliverableFormat[]): string[] {
  return [...new Set(formats.flatMap((format) => FORMAT_EXTENSIONS[format]))];
}

/**
 * The `accept` attribute for a deliverable's file picker: its extensions and
 * MIME types, so the picker offers the files that will be taken and hides the
 * rest. A hint to the browser only - the server still decides.
 */
export function acceptAttribute(formats: readonly DeliverableFormat[]): string {
  return [
    ...uploadExtensions(formats),
    ...new Set(formats.flatMap((format) => FORMAT_MIME_TYPES[format])),
  ].join(',');
}

/** Why a file was refused before it left the student's device. */
export type UploadPrecheck =
  | { reason: 'empty' }
  | { reason: 'tooLarge'; maxMb: number }
  | { reason: 'wrongType'; extension: string };

/**
 * The checks a browser can make honestly, before a byte is sent: is there
 * anything in the file, is it small enough, does its name end the way this
 * item wants. The browser's guess at the MIME type is not checked here - some
 * machines report none for a perfectly good .pptx - and the server, which
 * checks both, stays the authority.
 */
export function precheckUpload(
  file: { name: string; size: number },
  deliverable: Pick<Deliverable, 'formats' | 'maxFileSizeMb'>,
): UploadPrecheck | null {
  if (file.size <= 0) return { reason: 'empty' };
  const ceiling = Math.min(
    deliverable.maxFileSizeMb ? deliverable.maxFileSizeMb * 1024 * 1024 : MAX_UPLOAD_BYTES,
    MAX_UPLOAD_BYTES,
  );
  if (file.size > ceiling)
    return { reason: 'tooLarge', maxMb: Math.floor(ceiling / (1024 * 1024)) };
  const extension = extensionOf(file.name);
  if (!uploadExtensions(deliverable.formats).includes(extension)) {
    return { reason: 'wrongType', extension };
  }
  return null;
}

/** Two forms of one piece of work: "slides-pdf" and "slides-source". */
export function areSiblings(a: string, b: string): boolean {
  const base = (id: string) => id.replace(/-(source|pdf)$/, '');
  return a !== b && base(a) === base(b);
}

/**
 * Another item in the same list that takes a file with this extension - where
 * the student most likely meant it to go.
 *
 * The item's own sibling first: a PDF refused by "slides-source" belongs in
 * "slides-pdf", a Word file refused by "project-report" in
 * "project-report-source" - even when that sibling already holds a file, since
 * the likeliest story is that the wrong file is sitting there. Then the first
 * such item with nothing handed in, then any.
 */
export function itemForExtension<T extends Pick<Deliverable, 'id' | 'formats'>>(
  deliverables: readonly T[],
  extension: string,
  exceptId: string,
  handedIn: ReadonlySet<string> = new Set(),
): T | null {
  const candidates = deliverables.filter(
    (deliverable) =>
      deliverable.id !== exceptId && uploadExtensions(deliverable.formats).includes(extension),
  );
  return (
    candidates.find((deliverable) => areSiblings(deliverable.id, exceptId)) ??
    candidates.find((deliverable) => !handedIn.has(deliverable.id)) ??
    candidates[0] ??
    null
  );
}

/**
 * How many pages a PDF has, read from its page objects; 0 when it cannot
 * tell (a file that packs its objects into compressed streams). Used only for
 * a soft "is this the right file?" warning, never to refuse a file.
 *
 * Page objects are counted by object number, not by occurrence: a PDF saved
 * with incremental updates keeps the old copy of every page it changed beside
 * the new one, and counting both would double a perfectly good deck.
 */
export function pdfPageCount(bytes: Uint8Array): number {
  // Latin-1 (as browsers and Node read the label) keeps one character per
  // byte, so the ASCII markers are found wherever they sit.
  const text = new TextDecoder('latin1').decode(bytes);
  const pages = new Set<string>();
  const start = /(\d+)\s+\d+\s+obj\b/g;
  for (let match = start.exec(text); match; match = start.exec(text)) {
    const end = text.indexOf('endobj', start.lastIndex);
    const body = text.slice(start.lastIndex, end === -1 ? undefined : end);
    if (/\/Type\s*\/Page(?![a-zA-Z])/.test(body)) pages.add(match[1]!);
  }
  return pages.size;
}

/**
 * Whether a PDF handed in as the slides has a page count that does not look
 * like the deck the framework asks for. Generous on purpose: a cover, a
 * sources page and an appendix are normal; a one-page document is not slides.
 */
export function slidesLookWrong(
  pages: number,
  range: { min: number; max: number } | null | undefined,
): boolean {
  if (!range || pages <= 0) return false;
  return pages < Math.max(1, range.min - 4) || pages > range.max + 6;
}

export const attachmentUploadSchema = z.object({
  kind: z.enum(['case', 'guide', 'slide_template', 'reference', 'video']),
});

/**
 * A submission that is a link rather than a file (SRS Module 09).
 *
 * A presentation video is recorded on a phone and uploaded to YouTube; asking
 * a group to also push a gigabyte through this platform would be asking them
 * to do the same work twice. So a deliverable whose format is `LINK` is
 * satisfied by a URL.
 *
 * Any https address is accepted. Restricting to a list of hosts would block a
 * faculty that uses something this project never heard of, and would not make
 * the link safer: what makes it readable is that the interface shows where it
 * goes before anybody follows it.
 */
export function hostOfLink(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.hostname.replace(/^www\./, '') : null;
  } catch {
    return null;
  }
}

/** Whether a deliverable can be handed in as a link of any kind. */
export function acceptsLink(formats: readonly DeliverableFormat[]): boolean {
  return formats.includes('LINK') || formats.includes('YOUTUBE');
}

/** Whether a deliverable can be handed in as a file. */
export function acceptsFile(formats: readonly DeliverableFormat[]): boolean {
  return formats.some((format) => FORMAT_MIME_TYPES[format].length > 0);
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * The id of the one YouTube video a link points at, or null.
 *
 * The forms a student actually pastes: watch?v=, youtu.be/, shorts/, live/ and
 * embed/, on www., m. or music. hosts. A channel, a playlist on its own or a
 * search page is not one video, so it is refused here rather than failing in
 * front of the class.
 */
export function youtubeVideoId(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase().replace(/^(www|m|music)\./, '');

  let candidate: string | null = null;
  if (host === 'youtu.be') {
    candidate = parsed.pathname.split('/')[1] ?? null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const [first, second] = parsed.pathname.split('/').filter(Boolean);
    if (first === 'watch') candidate = parsed.searchParams.get('v');
    else if (first && ['shorts', 'live', 'embed', 'v'].includes(first)) candidate = second ?? null;
  }
  return candidate && YOUTUBE_ID.test(candidate) ? candidate : null;
}

export function validateLink(
  url: string,
  allowedFormats: readonly DeliverableFormat[],
): UploadProblem | null {
  if (!acceptsLink(allowedFormats)) {
    return { messageKey: 'errors.deliverableIsNotALink' };
  }
  if (url.trim().length > 2000) return { messageKey: 'errors.linkTooLong' };

  // http, a bare domain or a file:// path all fail here, and they should: a
  // link a class will open for years has to be one a browser can open safely.
  if (!hostOfLink(url)) return { messageKey: 'errors.linkNotHttps' };

  // Only a YouTube video will do, and this address is not one.
  if (!allowedFormats.includes('LINK') && !youtubeVideoId(url)) {
    return { messageKey: 'errors.linkNotYoutube' };
  }

  return null;
}

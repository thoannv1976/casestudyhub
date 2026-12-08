import { currentVersionsOf } from './progress';
import { slidesLookWrong } from './files';

/**
 * "This might be the wrong file" - noticed, never enforced.
 *
 * Validation checks a file's type, not what is in it, so a role sheet saved as
 * PDF is a perfectly valid "Presentation slides (PDF)". That happened: two
 * groups handed in the role sheet as their slides, and the slides slot is the
 * deck the class is shown and the one the model reads. Three signals catch
 * most of it without reading a word:
 *
 * - the same file is the current version of two items of one piece of work;
 * - the same file is handed in by two different groups;
 * - the slides are a PDF with far fewer (or more) pages than a deck has.
 *
 * Same file means the same fingerprint, or - for files handed in before the
 * fingerprint was recorded - the same name and the same size to the byte.
 */

export type WrongFileReason = 'sameFileTwoItems' | 'sameAsOtherGroup' | 'slidesPageCount';

export interface WrongFileFlag {
  targetId: string;
  groupName: string;
  deliverableId: string;
  reason: WrongFileReason;
  /** The other item (same work) or the other group, as the reason needs. */
  other?: string;
  pages?: number;
}

interface FileLike {
  id: string;
  assignmentId: string;
  deliverableId: string;
  versionNumber: number;
  fileName: string;
  sizeBytes: number;
  sha256?: string;
  pageCount?: number;
  externalUrl?: string;
}

/** What makes two files "the same file", with or without a fingerprint. */
export function sameFileKey(file: Pick<FileLike, 'sha256' | 'fileName' | 'sizeBytes'>): string {
  return file.sha256 ? `sha:${file.sha256}` : `name:${file.fileName}|${file.sizeBytes}`;
}

/** The deliverable whose PDF is the deck: checked against the framework's slide count. */
export const SLIDES_DELIVERABLE_ID = 'slides-pdf';

/**
 * Flags for one class: every piece of work (a case assignment or a group's
 * project), its group, and every file handed in to it. Only current versions
 * count - a mistake already replaced is not a mistake any more.
 */
export function wrongFileFlags(input: {
  targets: readonly {
    targetId: string;
    groupId: string;
    groupName: string;
    /** The slide count this piece of work's framework asks for, if any. */
    slidesRange?: { min: number; max: number } | null;
  }[];
  submissions: readonly FileLike[];
}): WrongFileFlag[] {
  const targetOf = new Map(input.targets.map((target) => [target.targetId, target]));
  const flags: WrongFileFlag[] = [];

  // The current version of each item first, links included: a file replaced
  // by a link is no longer the item's file. Then the links are set aside.
  const current = input.targets.flatMap((target) =>
    currentVersionsOf(
      input.submissions.filter((file) => file.assignmentId === target.targetId),
    ).filter((file) => !file.externalUrl),
  );

  // Same file, two items of the same work.
  for (const target of input.targets) {
    const mine = current.filter((file) => file.assignmentId === target.targetId);
    const byKey = new Map<string, FileLike[]>();
    for (const file of mine) {
      const key = sameFileKey(file);
      byKey.set(key, [...(byKey.get(key) ?? []), file]);
    }
    for (const files of byKey.values()) {
      if (files.length < 2) continue;
      for (const file of files) {
        flags.push({
          targetId: target.targetId,
          groupName: target.groupName,
          deliverableId: file.deliverableId,
          reason: 'sameFileTwoItems',
          other: files.find((otherFile) => otherFile !== file)!.deliverableId,
        });
      }
    }
  }

  // Same file, two groups. Compared across the class, once per pair of groups.
  const byKey = new Map<string, FileLike[]>();
  for (const file of current) {
    const key = sameFileKey(file);
    byKey.set(key, [...(byKey.get(key) ?? []), file]);
  }
  for (const files of byKey.values()) {
    const groups = new Set(files.map((file) => targetOf.get(file.assignmentId)?.groupId));
    if (groups.size < 2) continue;
    for (const file of files) {
      const target = targetOf.get(file.assignmentId)!;
      const other = files
        .map((otherFile) => targetOf.get(otherFile.assignmentId)!)
        .find((otherTarget) => otherTarget.groupId !== target.groupId);
      flags.push({
        targetId: target.targetId,
        groupName: target.groupName,
        deliverableId: file.deliverableId,
        reason: 'sameAsOtherGroup',
        other: other?.groupName,
      });
    }
  }

  // Slides that do not look like a deck.
  for (const file of current) {
    if (file.deliverableId !== SLIDES_DELIVERABLE_ID || !file.pageCount) continue;
    const target = targetOf.get(file.assignmentId)!;
    if (!slidesLookWrong(file.pageCount, target.slidesRange)) continue;
    flags.push({
      targetId: target.targetId,
      groupName: target.groupName,
      deliverableId: file.deliverableId,
      reason: 'slidesPageCount',
      pages: file.pageCount,
    });
  }

  // One line per item and reason, groups in name order.
  const seen = new Set<string>();
  return flags
    .filter((flag) => {
      const key = `${flag.targetId}|${flag.deliverableId}|${flag.reason}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort(
      (a, b) =>
        a.groupName.localeCompare(b.groupName, undefined, { numeric: true }) ||
        a.deliverableId.localeCompare(b.deliverableId),
    );
}

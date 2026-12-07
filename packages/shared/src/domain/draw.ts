import { z } from 'zod';

/**
 * Drawing the groups that present next (plan 06/12/2026, part C).
 *
 * A class of sixteen to twenty groups hands everything in before the first
 * presentation day, and every class day the lecturer draws one or two of them
 * by lot. The draw is made on the server and written down - who drew, when,
 * from how many groups, and every redraw with the reason the lecturer gave -
 * so nobody can say the lot was steered, and a group sent back because it was
 * absent is visibly sent back.
 */

export const DRAW_MAX_GROUPS = 2;

export const drawPickSchema = z.object({
  assignmentId: z.string().min(1),
  groupId: z.string().min(1),
});
export type DrawPick = z.infer<typeof drawPickSchema>;

export const redrawSchema = z.object({
  replacedAssignmentId: z.string().min(1),
  replacedGroupId: z.string().min(1),
  /** Null when no other group was left to draw: the pick was only withdrawn. */
  newAssignmentId: z.string().min(1).nullable(),
  newGroupId: z.string().min(1).nullable(),
  /**
   * Typed by the lecturer ("nhóm vắng"). Content, like a comment: it is
   * stored as written, never translated.
   */
  reason: z.string().trim().min(1).max(300),
  at: z.string().min(1),
  byUid: z.string().min(1),
});
export type Redraw = z.infer<typeof redrawSchema>;

export const presentationDrawSchema = z.object({
  id: z.string().min(1),
  classId: z.string().min(1),
  drawnAt: z.string().min(1),
  drawnByUid: z.string().min(1),
  /** How many groups the lecturer asked for. */
  requested: z.number().int().min(1).max(DRAW_MAX_GROUPS),
  /** Whether groups that had not handed everything in were in the lot. */
  includeIncomplete: z.boolean(),
  /** How many groups were in the lot. */
  poolSize: z.number().int().nonnegative(),
  /** In presenting order. A redraw replaces a pick where it stands. */
  picks: z.array(drawPickSchema),
  redraws: z.array(redrawSchema).default([]),
});
export type PresentationDraw = z.infer<typeof presentationDrawSchema>;

export const drawRequestSchema = z.object({
  count: z.number().int().min(1).max(DRAW_MAX_GROUPS),
  includeIncomplete: z.boolean().default(false),
});

/** One case set to one group, as the lot sees it. */
export interface DrawCandidate {
  assignmentId: string;
  groupId: string;
  /** A session exists: the group has presented, or is presenting now. */
  presented: boolean;
  /** Every required item is handed in. */
  complete: boolean;
}

/**
 * Who is in the lot: every group that has not presented yet, and - unless the
 * lecturer says otherwise - only those that handed everything in. A group
 * standing in the current draw is left out of a redraw by `exclude`.
 */
export function drawPool(
  candidates: readonly DrawCandidate[],
  options: { includeIncomplete: boolean; exclude?: readonly string[] },
): DrawCandidate[] {
  const excluded = new Set(options.exclude ?? []);
  return candidates.filter(
    (candidate) =>
      !candidate.presented &&
      (options.includeIncomplete || candidate.complete) &&
      !excluded.has(candidate.assignmentId),
  );
}

/**
 * Draws `count` of the pool without replacement. `randomInt(n)` returns an
 * integer in [0, n): on the server it is `crypto.randomInt`, so the draw is as
 * fair as the machine can make it; tests pass a fixed sequence.
 */
export function pickAtRandom<T>(
  pool: readonly T[],
  count: number,
  randomInt: (n: number) => number,
): T[] {
  const remaining = [...pool];
  const picked: T[] = [];
  while (picked.length < count && remaining.length > 0) {
    const index = randomInt(remaining.length);
    const [item] = remaining.splice(index, 1);
    if (item !== undefined) picked.push(item);
  }
  return picked;
}

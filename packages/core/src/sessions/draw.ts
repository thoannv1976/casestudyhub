import { randomInt } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import {
  COLLECTIONS,
  drawPool,
  pickAtRandom,
  presentationDrawSchema,
  type DrawCandidate,
  type PresentationDraw,
  type PresentationSession,
} from '@casestudyhub/shared';
import { getDb } from '../firebase/admin';
import { writeAuditLog } from '../audit/audit-log';
import { AppError } from '../errors';
import { listAssignments } from '../assignments/assignments';
import { progressOfAssignments } from '../dashboard/dashboard';
import { listSessions } from './sessions';
import type { SessionUser } from '../auth/types';

/**
 * Drawing the groups that present next (plan 06/12/2026, part C).
 *
 * The lot is drawn here, with the machine's cryptographic random source, and
 * never in the browser: a draw the lecturer's own page computed could be
 * re-run until it came out "right", and the class would have no way to know.
 * Every draw is a document of its own, so the record of who drew whom on
 * which day is the history of the class's presentations.
 */

function parse(data: FirebaseFirestore.DocumentData): PresentationDraw | null {
  const parsed = presentationDrawSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/**
 * Every draw of the class, newest first. A class draws once a class day, so
 * this is tens of documents at most; sorting them here avoids a composite
 * index on (classId, drawnAt).
 */
export async function listDraws(classId: string): Promise<PresentationDraw[]> {
  const snapshot = await getDb()
    .collection(COLLECTIONS.presentationDraws)
    .where('classId', '==', classId)
    .get();
  return snapshot.docs
    .map((doc) => parse(doc.data()))
    .filter((draw): draw is PresentationDraw => draw !== null)
    .sort((a, b) => b.drawnAt.localeCompare(a.drawnAt));
}

export interface DrawState {
  /** The latest draw: the one a redraw changes. */
  current: PresentationDraw | null;
  /** Every case of the class, as the lot sees it. */
  candidates: (DrawCandidate & { missingIds: string[] })[];
  /** Groups that have presented or are presenting, by when they started. */
  presented: {
    assignmentId: string;
    groupId: string;
    sessionId: string;
    startedAt: string | null;
    status: PresentationSession['status'];
  }[];
}

/** Where the class stands: who has presented, who waits, what was drawn last. */
export async function drawState(classId: string, now = Date.now()): Promise<DrawState> {
  const [assignments, sessions, draws] = await Promise.all([
    listAssignments(classId),
    listSessions(classId),
    listDraws(classId),
  ]);
  const progress = await progressOfAssignments(assignments, now);
  const sessionOf = new Map(sessions.map((session) => [session.assignmentId, session]));

  const candidates = assignments.map((assignment) => {
    const missingIds = progress[assignment.id]?.missingIds ?? [];
    return {
      assignmentId: assignment.id,
      groupId: assignment.groupId,
      presented: sessionOf.has(assignment.id),
      complete: missingIds.length === 0,
      missingIds,
    };
  });

  const presented = assignments
    .filter((assignment) => sessionOf.has(assignment.id))
    .map((assignment) => {
      const session = sessionOf.get(assignment.id)!;
      return {
        assignmentId: assignment.id,
        groupId: assignment.groupId,
        sessionId: session.id,
        startedAt: session.startedAt ?? null,
        status: session.status,
      };
    })
    .sort((a, b) => (a.startedAt ?? '').localeCompare(b.startedAt ?? ''));

  return { current: draws[0] ?? null, candidates, presented };
}

/**
 * Draws one or two groups from those that have not presented. Groups still
 * standing in an earlier draw that never started go back into the lot: a new
 * draw is a new class day.
 */
export async function drawPresenters(
  actor: SessionUser,
  classId: string,
  options: { count: number; includeIncomplete: boolean },
  random: (n: number) => number = randomInt,
): Promise<PresentationDraw> {
  const state = await drawState(classId);
  const pool = drawPool(state.candidates, { includeIncomplete: options.includeIncomplete });
  if (pool.length === 0) throw new AppError('POLICY_VIOLATION', 'errors.drawPoolEmpty');

  const picks = pickAtRandom(pool, options.count, random).map((candidate) => ({
    assignmentId: candidate.assignmentId,
    groupId: candidate.groupId,
  }));

  const ref = getDb().collection(COLLECTIONS.presentationDraws).doc();
  const draw: PresentationDraw = {
    id: ref.id,
    classId,
    drawnAt: new Date().toISOString(),
    drawnByUid: actor.uid,
    requested: options.count,
    includeIncomplete: options.includeIncomplete,
    poolSize: pool.length,
    picks,
    redraws: [],
  };
  await ref.create({ ...draw, createdAt: FieldValue.serverTimestamp() });

  await writeAuditLog({
    action: 'presentation.drawn',
    actorUid: actor.uid,
    actorRole: actor.role,
    target: `${COLLECTIONS.presentationDraws}/${ref.id}`,
    classId,
    after: {
      requested: options.count,
      includeIncomplete: options.includeIncomplete,
      poolSize: pool.length,
      groupIds: picks.map((pick) => pick.groupId),
    },
  });

  return draw;
}

/**
 * Sends one drawn group back to the lot - absent, say - and draws another in
 * its place, from the groups not already standing in this draw. The reason is
 * required and kept. A group that has started presenting cannot be sent back:
 * its questions and scores already exist.
 */
export async function redrawPick(
  actor: SessionUser,
  classId: string,
  drawId: string,
  assignmentId: string,
  reason: string,
  random: (n: number) => number = randomInt,
): Promise<PresentationDraw> {
  const state = await drawState(classId);
  if (!state.current || state.current.id !== drawId) {
    // Only today's draw can be changed; an old one is history.
    throw new AppError('CONFLICT', 'errors.drawNotCurrent');
  }
  const draw = state.current;
  const index = draw.picks.findIndex((pick) => pick.assignmentId === assignmentId);
  if (index < 0) throw new AppError('NOT_FOUND', 'errors.drawPickNotFound');
  const replaced = draw.picks[index]!;
  if (state.candidates.some((row) => row.assignmentId === assignmentId && row.presented)) {
    throw new AppError('CONFLICT', 'errors.drawAlreadyStarted');
  }

  const pool = drawPool(state.candidates, {
    includeIncomplete: draw.includeIncomplete,
    exclude: draw.picks.map((pick) => pick.assignmentId),
  });
  const [next] = pickAtRandom(pool, 1, random);

  const picks = [...draw.picks];
  if (next) picks[index] = { assignmentId: next.assignmentId, groupId: next.groupId };
  else picks.splice(index, 1);

  const redraw = {
    replacedAssignmentId: replaced.assignmentId,
    replacedGroupId: replaced.groupId,
    newAssignmentId: next?.assignmentId ?? null,
    newGroupId: next?.groupId ?? null,
    reason: reason.trim(),
    at: new Date().toISOString(),
    byUid: actor.uid,
  };

  const ref = getDb().collection(COLLECTIONS.presentationDraws).doc(drawId);
  // The draw is re-read inside the transaction: two lecturers pressing
  // "redraw" at once must not both replace the same pick.
  await getDb().runTransaction(async (tx) => {
    const fresh = await tx.get(ref);
    const stored = fresh.exists ? parse(fresh.data()!) : null;
    if (!stored || JSON.stringify(stored.picks) !== JSON.stringify(draw.picks)) {
      throw new AppError('CONFLICT', 'errors.drawChanged');
    }
    tx.update(ref, {
      picks,
      redraws: FieldValue.arrayUnion(redraw),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  await writeAuditLog({
    action: 'presentation.redrawn',
    actorUid: actor.uid,
    actorRole: actor.role,
    target: `${COLLECTIONS.presentationDraws}/${drawId}`,
    classId,
    before: { groupId: replaced.groupId },
    after: { groupId: next?.groupId ?? null, reason: redraw.reason },
  });

  return { ...draw, picks, redraws: [...draw.redraws, redraw] };
}

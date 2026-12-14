import { randomInt } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import {
  COLLECTIONS,
  answerCallId,
  answerCallSchema,
  callQuestionPool,
  callStudentPool,
  countsAsCalled,
  isOpenCall,
  pickAtRandom,
  type AnswerCall,
  type CallAction,
  type CallOutcome,
  type CallQuestionSource,
  type CallStudent,
  type ClassQuestion,
  type PresentationSession,
} from '@casestudyhub/shared';
import { getDb } from '../firebase/admin';
import { writeAuditLog, type AuditAction } from '../audit/audit-log';
import { AppError } from '../errors';
import { listRoster } from '../academic/enrollment';
import { listMembers } from '../groups/groups';
import { listCaseQuestions, listSessionQuestions } from '../questions/questions';
import { getSession } from './sessions';
import type { SessionUser } from '../auth/types';

/**
 * Calling on a student to answer one of the class's questions (plan
 * 14/12/2026).
 *
 * The lot is drawn here, with the machine's cryptographic random source, for
 * the reason the presenting groups are: a draw the lecturer's page computed
 * could be re-run until it named the "right" student. Every call is a
 * document whose id carries its order in the session (`${sessionId}__001`),
 * and that is what keeps one call open at a time: two presses of "draw" both
 * try to create the same next id, and the database refuses the second.
 */

/** A call may be drawn while the group presents, takes questions, or is scored. */
const RUNNING: readonly PresentationSession['status'][] = ['live', 'qa', 'review'];

function parse(data: FirebaseFirestore.DocumentData | undefined): AnswerCall | null {
  if (!data) return null;
  const parsed = answerCallSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

function parseAll(docs: readonly FirebaseFirestore.QueryDocumentSnapshot[]): AnswerCall[] {
  return docs
    .map((doc) => parse(doc.data()))
    .filter((call): call is AnswerCall => call !== null)
    .sort((a, b) => a.seq - b.seq);
}

const callsOfSessionQuery = (sessionId: string) =>
  getDb().collection(COLLECTIONS.answerCalls).where('sessionId', '==', sessionId);

/** Every call of one presentation, in the order they were made. */
export async function listCallsOfSession(sessionId: string): Promise<AnswerCall[]> {
  return parseAll((await callsOfSessionQuery(sessionId).get()).docs);
}

/**
 * Every call of a class. Tens per presentation at the very most, so this is
 * read whole and sorted here rather than through a composite index.
 */
export async function listCallsOfClass(classId: string): Promise<AnswerCall[]> {
  const snapshot = await getDb()
    .collection(COLLECTIONS.answerCalls)
    .where('classId', '==', classId)
    .get();
  return parseAll(snapshot.docs).sort(
    (a, b) => a.drawnAt.localeCompare(b.drawnAt) || a.seq - b.seq,
  );
}

async function requireSession(sessionId: string): Promise<PresentationSession> {
  const session = await getSession(sessionId);
  if (!session) throw new AppError('NOT_FOUND', 'errors.sessionNotFound');
  return session;
}

function assertRunning(session: PresentationSession): void {
  if (!RUNNING.includes(session.status)) {
    throw new AppError('POLICY_VIOLATION', 'errors.callSessionNotRunning');
  }
}

/** Every question id this presentation has already put to somebody. */
function usedQuestionIds(calls: readonly AnswerCall[]): string[] {
  return calls.flatMap((call) => [
    call.questionId,
    ...call.questionChanges.map((change) => change.fromQuestionId),
  ]);
}

interface Lots {
  students: CallStudent[];
  sessionQuestions: ClassQuestion[];
  bankQuestions: ClassQuestion[];
}

/** What the lots are drawn from, read once per action. */
async function readLots(session: PresentationSession, calls: readonly AnswerCall[]): Promise<Lots> {
  const [roster, members, sessionQuestions, bankQuestions, classCalls] = await Promise.all([
    listRoster(session.classId),
    listMembers(session.classId),
    listSessionQuestions(session.id),
    // A class group project has no case, and so no earlier cohorts.
    session.caseStudyId ? listCaseQuestions(session.caseStudyId) : Promise.resolve([]),
    listCallsOfClass(session.classId),
  ]);

  const timesCalled = new Map<string, number>();
  for (const call of classCalls) {
    if (!countsAsCalled(call)) continue;
    timesCalled.set(call.studentUid, (timesCalled.get(call.studentUid) ?? 0) + 1);
  }

  const studentsOfClass = roster
    .filter((row) => row.status === 'active' && row.studentUid)
    .map((row) => ({
      uid: row.studentUid as string,
      studentId: row.studentId,
      fullName: row.fullName,
    }));
  const pool = {
    students: studentsOfClass,
    presenterUids: members
      .filter((member) => member.groupId === session.groupId)
      .map((member) => member.studentUid),
    calledInSession: calls.map((call) => call.studentUid),
  };
  return {
    students: callStudentPool({ ...pool, timesCalled }),
    sessionQuestions,
    bankQuestions,
  };
}

/**
 * Draws a student and, for them, a question. A question kept from an absent
 * student's call is reused unless it was the new student's own.
 */
function drawPair(
  lots: Lots,
  calls: readonly AnswerCall[],
  options: {
    onlyUnanswered: boolean;
    keepQuestion?: { id: string; text: string; source: CallQuestionSource };
  },
  random: (n: number) => number,
): {
  student: CallStudent;
  question: { id: string; text: string; source: CallQuestionSource };
  questionPool: number;
} {
  const [student] = pickAtRandom(lots.students, 1, random);
  if (!student) throw new AppError('POLICY_VIOLATION', 'errors.callNoStudent');

  const pool = callQuestionPool({
    sessionQuestions: lots.sessionQuestions,
    bankQuestions: lots.bankQuestions,
    studentUid: student.uid,
    usedQuestionIds: usedQuestionIds(calls),
    onlyUnanswered: options.onlyUnanswered,
  });

  const kept = options.keepQuestion;
  const keptIsOwn =
    kept !== undefined &&
    [...lots.sessionQuestions, ...lots.bankQuestions].some(
      (question) => question.id === kept.id && question.askedByUid === student.uid,
    );
  if (kept && !keptIsOwn) {
    return { student, question: kept, questionPool: pool.questions.length + 1 };
  }

  const [question] = pickAtRandom(pool.questions, 1, random);
  if (!question) throw new AppError('POLICY_VIOLATION', 'errors.callNoQuestion');
  return {
    student,
    question: { id: question.id, text: question.text, source: pool.source },
    questionPool: pool.questions.length,
  };
}

function newCall(
  session: PresentationSession,
  seq: number,
  actor: SessionUser,
  pair: ReturnType<typeof drawPair>,
  extra: { onlyUnanswered: boolean; studentPool: number; replacesCallId?: string },
): AnswerCall {
  return {
    id: answerCallId(session.id, seq),
    classId: session.classId,
    sessionId: session.id,
    seq,
    groupId: session.groupId,
    ...(session.caseStudyId ? { caseStudyId: session.caseStudyId } : {}),
    studentUid: pair.student.uid,
    studentId: pair.student.studentId,
    studentName: pair.student.fullName,
    questionId: pair.question.id,
    questionText: pair.question.text,
    questionSource: pair.question.source,
    onlyUnanswered: extra.onlyUnanswered,
    studentPool: extra.studentPool,
    questionPool: pair.questionPool,
    drawnAt: new Date().toISOString(),
    drawnByUid: actor.uid,
    ...(extra.replacesCallId ? { replacesCallId: extra.replacesCallId } : {}),
    questionChanges: [],
  };
}

/**
 * The calls as the transaction sees them: re-read inside it, so a call made
 * or closed by another press since the lots were read stops this one.
 */
async function freshCalls(
  tx: FirebaseFirestore.Transaction,
  sessionId: string,
  expected: readonly AnswerCall[],
): Promise<AnswerCall[]> {
  const fresh = parseAll((await tx.get(callsOfSessionQuery(sessionId))).docs);
  const shape = (calls: readonly AnswerCall[]) =>
    JSON.stringify(calls.map((call) => [call.id, call.outcome ?? null, call.questionId]));
  if (shape(fresh) !== shape(expected)) throw new AppError('CONFLICT', 'errors.callChanged');
  return fresh;
}

async function audit(
  actor: SessionUser,
  action: AuditAction,
  call: AnswerCall,
  details: { before?: Record<string, unknown>; after?: Record<string, unknown> },
): Promise<void> {
  await writeAuditLog({
    action,
    actorUid: actor.uid,
    actorRole: actor.role,
    target: `${COLLECTIONS.answerCalls}/${call.id}`,
    classId: call.classId,
    ...details,
  });
}

/**
 * Calls on the next student. Refused while a call is still open: the
 * lecturer records how the student did, or withdraws the call, first.
 */
export async function drawCall(
  actor: SessionUser,
  sessionId: string,
  options: { onlyUnanswered: boolean },
  random: (n: number) => number = randomInt,
): Promise<AnswerCall> {
  const session = await requireSession(sessionId);
  assertRunning(session);

  const calls = await listCallsOfSession(sessionId);
  if (calls.some(isOpenCall)) throw new AppError('CONFLICT', 'errors.callStillOpen');

  const lots = await readLots(session, calls);
  const pair = drawPair(lots, calls, options, random);
  const call = newCall(session, calls.length + 1, actor, pair, {
    onlyUnanswered: options.onlyUnanswered,
    studentPool: lots.students.length,
  });

  const db = getDb();
  await db.runTransaction(async (tx) => {
    await freshCalls(tx, sessionId, calls);
    tx.create(db.collection(COLLECTIONS.answerCalls).doc(call.id), {
      ...call,
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  await audit(actor, 'answer_call.drawn', call, {
    after: {
      studentUid: call.studentUid,
      questionId: call.questionId,
      questionSource: call.questionSource,
      studentPool: call.studentPool,
      questionPool: call.questionPool,
      onlyUnanswered: call.onlyUnanswered,
    },
  });
  return call;
}

export interface CallActionResult {
  call: AnswerCall;
  /** The student called next, when an absent one was replaced. */
  next: AnswerCall | null;
}

/** Records how a call ended, changes its question, or withdraws it. */
export async function actOnCall(
  actor: SessionUser,
  sessionId: string,
  callId: string,
  action: CallAction,
  random: (n: number) => number = randomInt,
): Promise<CallActionResult> {
  const session = await requireSession(sessionId);
  const calls = await listCallsOfSession(sessionId);
  const call = calls.find((candidate) => candidate.id === callId);
  if (!call) throw new AppError('NOT_FOUND', 'errors.callNotFound');

  const db = getDb();
  const ref = db.collection(COLLECTIONS.answerCalls).doc(callId);
  const now = new Date().toISOString();

  switch (action.action) {
    case 'rate': {
      // A rating may be corrected; a call that ended as absent or withdrawn
      // was never answered, so there is nothing to rate.
      if (call.outcome === 'absent' || call.outcome === 'cancelled') {
        throw new AppError('CONFLICT', 'errors.callClosed');
      }
      const patch: Record<string, unknown> = {
        outcome: action.outcome,
        ratedAt: now,
        ratedByUid: actor.uid,
        updatedAt: FieldValue.serverTimestamp(),
      };
      if (action.note !== undefined) {
        patch.note = action.note === '' ? FieldValue.delete() : action.note;
      }
      await db.runTransaction(async (tx) => {
        await freshCalls(tx, sessionId, calls);
        tx.update(ref, patch);
      });
      const note = action.note === undefined ? call.note : action.note || undefined;
      const updated: AnswerCall = {
        ...call,
        outcome: action.outcome,
        ratedAt: now,
        ratedByUid: actor.uid,
        ...(note ? { note } : {}),
      };
      if (!note) delete updated.note;
      await audit(actor, 'answer_call.rated', updated, {
        before: { outcome: call.outcome ?? null },
        after: { outcome: action.outcome },
      });
      return { call: updated, next: null };
    }

    case 'cancel': {
      if (!isOpenCall(call)) throw new AppError('CONFLICT', 'errors.callClosed');
      await db.runTransaction(async (tx) => {
        await freshCalls(tx, sessionId, calls);
        tx.update(ref, {
          outcome: 'cancelled' satisfies CallOutcome,
          ratedAt: now,
          ratedByUid: actor.uid,
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
      const updated: AnswerCall = {
        ...call,
        outcome: 'cancelled',
        ratedAt: now,
        ratedByUid: actor.uid,
      };
      await audit(actor, 'answer_call.cancelled', updated, {});
      return { call: updated, next: null };
    }

    case 'changeQuestion': {
      if (!isOpenCall(call)) throw new AppError('CONFLICT', 'errors.callClosed');
      const lots = await readLots(session, calls);
      const pool = callQuestionPool({
        sessionQuestions: lots.sessionQuestions,
        bankQuestions: lots.bankQuestions,
        studentUid: call.studentUid,
        usedQuestionIds: usedQuestionIds(calls),
        onlyUnanswered: call.onlyUnanswered,
      });
      const [question] = pickAtRandom(pool.questions, 1, random);
      if (!question) throw new AppError('POLICY_VIOLATION', 'errors.callNoQuestion');

      const change = {
        fromQuestionId: call.questionId,
        toQuestionId: question.id,
        ...(action.reason ? { reason: action.reason } : {}),
        at: now,
        byUid: actor.uid,
      };
      await db.runTransaction(async (tx) => {
        await freshCalls(tx, sessionId, calls);
        tx.update(ref, {
          questionId: question.id,
          questionText: question.text,
          questionSource: pool.source,
          questionPool: pool.questions.length,
          questionChanges: FieldValue.arrayUnion(change),
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
      const updated: AnswerCall = {
        ...call,
        questionId: question.id,
        questionText: question.text,
        questionSource: pool.source,
        questionPool: pool.questions.length,
        questionChanges: [...call.questionChanges, change],
      };
      await audit(actor, 'answer_call.question_changed', updated, {
        before: { questionId: call.questionId },
        after: { questionId: question.id, reason: action.reason ?? null },
      });
      return { call: updated, next: null };
    }

    case 'absent': {
      if (!isOpenCall(call)) throw new AppError('CONFLICT', 'errors.callClosed');
      const closed: AnswerCall = {
        ...call,
        outcome: 'absent',
        ratedAt: now,
        ratedByUid: actor.uid,
      };

      // The next student takes the same question, while the room is still
      // running and somebody is left to call. Otherwise the call only closes.
      let next: AnswerCall | null = null;
      if (RUNNING.includes(session.status)) {
        const after = calls.map((candidate) => (candidate.id === call.id ? closed : candidate));
        const lots = await readLots(session, after);
        if (lots.students.length > 0) {
          try {
            const pair = drawPair(
              lots,
              after,
              {
                onlyUnanswered: call.onlyUnanswered,
                keepQuestion: {
                  id: call.questionId,
                  text: call.questionText,
                  source: call.questionSource,
                },
              },
              random,
            );
            next = newCall(session, calls.length + 1, actor, pair, {
              onlyUnanswered: call.onlyUnanswered,
              studentPool: lots.students.length,
              replacesCallId: call.id,
            });
          } catch (error) {
            // No question left for the one student remaining: the absent
            // call still closes; the lecturer sees that nobody was called.
            if (!(error instanceof AppError)) throw error;
          }
        }
      }

      await db.runTransaction(async (tx) => {
        await freshCalls(tx, sessionId, calls);
        tx.update(ref, {
          outcome: 'absent' satisfies CallOutcome,
          ratedAt: now,
          ratedByUid: actor.uid,
          updatedAt: FieldValue.serverTimestamp(),
        });
        if (next) {
          tx.create(db.collection(COLLECTIONS.answerCalls).doc(next.id), {
            ...next,
            createdAt: FieldValue.serverTimestamp(),
          });
        }
      });

      await audit(actor, 'answer_call.absent', closed, {
        after: { nextStudentUid: next?.studentUid ?? null },
      });
      if (next) {
        await audit(actor, 'answer_call.drawn', next, {
          after: {
            studentUid: next.studentUid,
            questionId: next.questionId,
            questionSource: next.questionSource,
            studentPool: next.studentPool,
            questionPool: next.questionPool,
            replacesCallId: call.id,
          },
        });
      }
      return { call: closed, next };
    }
  }
}

// ----- what the room shows ----------------------------------------------------

/** The call now open, as anybody in the room may see it. */
export interface OpenCallView {
  id: string;
  studentName: string;
  /** The staff only: the name is read out in class, the student ID is not. */
  studentId?: string;
  questionText: string;
  questionSource: CallQuestionSource;
  /** The viewer is the student being called. */
  isMe: boolean;
}

/** A call of the viewer's own, with how the lecturer recorded it. */
export interface OwnCallView {
  id: string;
  questionText: string;
  outcome: CallOutcome | null;
}

export interface RoomCalls {
  open: OpenCallView | null;
  /** The viewer's own calls in this presentation; empty for the staff. */
  mine: OwnCallView[];
  /** The staff only: every call of the presentation, notes included. */
  all: AnswerCall[] | null;
}

/**
 * The calls as one viewer may see them. The name and question of the open
 * call are for the whole room - they are read out in class anyway (plan
 * decision 5) - but how each student did is for the lecturer and for that
 * student alone, and the lecturer's notes for the lecturer.
 */
export function viewCalls(
  calls: readonly AnswerCall[],
  viewer: { uid: string; isStaff: boolean },
): RoomCalls {
  const openCall = calls.find(isOpenCall) ?? null;
  return {
    open: openCall
      ? {
          id: openCall.id,
          studentName: openCall.studentName,
          ...(viewer.isStaff ? { studentId: openCall.studentId } : {}),
          questionText: openCall.questionText,
          questionSource: openCall.questionSource,
          isMe: openCall.studentUid === viewer.uid,
        }
      : null,
    mine: viewer.isStaff
      ? []
      : calls
          .filter((call) => call.studentUid === viewer.uid && call.outcome !== 'cancelled')
          .map((call) => ({
            id: call.id,
            questionText: call.questionText,
            outcome: call.outcome ?? null,
          })),
    all: viewer.isStaff ? [...calls] : null,
  };
}

export async function roomCalls(
  sessionId: string,
  viewer: { uid: string; isStaff: boolean },
): Promise<RoomCalls> {
  return viewCalls(await listCallsOfSession(sessionId), viewer);
}

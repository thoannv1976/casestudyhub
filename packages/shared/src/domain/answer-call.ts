import { z } from 'zod';
import { officialAnswer, type ClassQuestion } from './questions';

/**
 * Calling on a student to answer one of the class's questions (plan
 * 14/12/2026, "gọi sinh viên trả lời").
 *
 * The class asks and scores on the app, and still half of it does not listen:
 * nothing it does depends on having heard the group. So once a group has
 * presented, the lecturer draws a student of the class and a question the
 * class asked, and that student answers aloud. Anyone may be called, so
 * everyone has a reason to listen.
 *
 * Like the draw of the presenting groups, the lot is drawn on the server and
 * every call is a record of its own: who was called, on which question, out
 * of how many, what the lecturer recorded - so nobody can say it was steered.
 */

/**
 * What the lecturer records once the student has answered. `absent` calls the
 * next student on the same question; `cancelled` withdraws a call that should
 * not count at all (the class ran out of time, say).
 */
export const CALL_OUTCOMES = ['good', 'ok', 'not_answered', 'absent', 'cancelled'] as const;
export const callOutcomeSchema = z.enum(CALL_OUTCOMES);
export type CallOutcome = z.infer<typeof callOutcomeSchema>;

/** The outcomes the lecturer rates an answer with: the others close a call another way. */
export const RATED_OUTCOMES = ['good', 'ok', 'not_answered'] as const;
export const ratedOutcomeSchema = z.enum(RATED_OUTCOMES);
export type RatedOutcome = z.infer<typeof ratedOutcomeSchema>;

/** Where the question came from: this presentation, or the case's earlier cohorts. */
export const callQuestionSourceSchema = z.enum(['session', 'bank']);
export type CallQuestionSource = z.infer<typeof callQuestionSourceSchema>;

/** A lecturer's note or reason: content, stored as written, never translated. */
const CALL_NOTE_MAX = 300;

export const questionChangeSchema = z.object({
  fromQuestionId: z.string().min(1),
  toQuestionId: z.string().min(1),
  /** Optional: a question the lecturer finds unsuitable needs no justification. */
  reason: z.string().max(CALL_NOTE_MAX).optional(),
  at: z.string().min(1),
  byUid: z.string().min(1),
});
export type QuestionChange = z.infer<typeof questionChangeSchema>;

export const answerCallSchema = z.object({
  id: z.string().min(1),
  classId: z.string().min(1),
  sessionId: z.string().min(1),
  /** The order of the call within its session, from 1. Also the end of its id. */
  seq: z.number().int().min(1),
  /** The group presenting, never the one called from. */
  groupId: z.string().min(1),
  caseStudyId: z.string().min(1).optional(),
  studentUid: z.string().min(1),
  studentId: z.string().min(1),
  studentName: z.string().min(1),
  questionId: z.string().min(1),
  /**
   * The question as it read when drawn. A question may still be edited while
   * the window is open; the record keeps what the student was asked.
   */
  questionText: z.string().min(1),
  questionSource: callQuestionSourceSchema,
  /** The lecturer asked for unanswered questions only. */
  onlyUnanswered: z.boolean().default(false),
  /** How many students and questions were in the lot. */
  studentPool: z.number().int().nonnegative(),
  questionPool: z.number().int().nonnegative(),
  drawnAt: z.string().min(1),
  drawnByUid: z.string().min(1),
  /** The call that sent the previous student back as absent, when there was one. */
  replacesCallId: z.string().min(1).optional(),
  questionChanges: z.array(questionChangeSchema).default([]),
  /** Absent while the student is still answering: the call is open. */
  outcome: callOutcomeSchema.optional(),
  ratedAt: z.string().optional(),
  ratedByUid: z.string().optional(),
  /** For the lecturer only. */
  note: z.string().max(CALL_NOTE_MAX).optional(),
});
export type AnswerCall = z.infer<typeof answerCallSchema>;

/** Ids sort in the order the calls were made: `${sessionId}__001`. */
export function answerCallId(sessionId: string, seq: number): string {
  return `${sessionId}__${String(seq).padStart(3, '0')}`;
}

export function isOpenCall(call: Pick<AnswerCall, 'outcome'>): boolean {
  return call.outcome === undefined;
}

/**
 * Whether a call counts as having been called, for fairness over the term:
 * an absent student was not heard, and a withdrawn call never happened, so
 * neither moves the student to the back of the queue.
 */
export function countsAsCalled(call: Pick<AnswerCall, 'outcome'>): boolean {
  return call.outcome !== 'absent' && call.outcome !== 'cancelled';
}

// ----- requests -------------------------------------------------------------

export const drawCallRequestSchema = z.object({
  onlyUnanswered: z.boolean().default(false),
});

export const callActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('rate'),
    outcome: ratedOutcomeSchema,
    note: z.string().trim().max(CALL_NOTE_MAX, 'errors.callNoteTooLong').optional(),
  }),
  z.object({ action: z.literal('absent') }),
  z.object({
    action: z.literal('changeQuestion'),
    reason: z.string().trim().max(CALL_NOTE_MAX, 'errors.callNoteTooLong').optional(),
  }),
  z.object({ action: z.literal('cancel') }),
]);
export type CallAction = z.infer<typeof callActionSchema>;

// ----- who is in the lot ------------------------------------------------------

export interface CallStudent {
  uid: string;
  studentId: string;
  fullName: string;
}

/**
 * The students who may be called now.
 *
 * Everyone in the class but the group presenting, and but those already
 * called in this presentation - present or not. Among them, only those
 * called least often in the class so far (plan decision 4): everybody is
 * called once before anybody is called twice, and within that group the lot
 * is still a lot, so nobody can tell when their turn comes.
 */
export function callStudentPool(input: {
  students: readonly CallStudent[];
  presenterUids: readonly string[];
  /** Everyone called in this presentation, however the call ended. */
  calledInSession: readonly string[];
  /** Calls that count, per student, over the whole class (see `countsAsCalled`). */
  timesCalled: ReadonlyMap<string, number>;
}): CallStudent[] {
  const presenters = new Set(input.presenterUids);
  const called = new Set(input.calledInSession);
  const eligible = input.students.filter(
    (student) => !presenters.has(student.uid) && !called.has(student.uid),
  );
  if (eligible.length === 0) return [];
  const fewest = Math.min(...eligible.map((student) => input.timesCalled.get(student.uid) ?? 0));
  return eligible.filter((student) => (input.timesCalled.get(student.uid) ?? 0) === fewest);
}

/**
 * The questions the called student may be asked.
 *
 * This presentation's questions first (plan decision 1): those are what the
 * room has just heard about. Never the student's own question - answering it
 * would test nothing - and never one already drawn in this presentation.
 * Only when none is left (or the class asked its questions in another app)
 * do the questions earlier cohorts asked about the same case come in, and the
 * call says so.
 */
export function callQuestionPool(input: {
  sessionQuestions: readonly ClassQuestion[];
  bankQuestions: readonly ClassQuestion[];
  studentUid: string;
  usedQuestionIds: readonly string[];
  onlyUnanswered: boolean;
}): { source: CallQuestionSource; questions: ClassQuestion[] } {
  const used = new Set(input.usedQuestionIds);
  const fits = (question: ClassQuestion) =>
    question.askedByUid !== input.studentUid &&
    !used.has(question.id) &&
    (!input.onlyUnanswered || officialAnswer(question) === null);

  const fromSession = input.sessionQuestions.filter(fits);
  if (fromSession.length > 0) return { source: 'session', questions: fromSession };

  const sessionIds = new Set(input.sessionQuestions.map((question) => question.id));
  const fromBank = input.bankQuestions.filter(
    (question) => !sessionIds.has(question.id) && fits(question),
  );
  return { source: 'bank', questions: fromBank };
}

/** What one student's calls came to, for the attendance table. */
export interface CallTally {
  good: number;
  ok: number;
  notAnswered: number;
  absent: number;
}

export function emptyCallTally(): CallTally {
  return { good: 0, ok: 0, notAnswered: 0, absent: 0 };
}

export function tallyCalls(calls: readonly Pick<AnswerCall, 'outcome'>[]): CallTally {
  const tally = emptyCallTally();
  for (const call of calls) {
    if (call.outcome === 'good') tally.good += 1;
    else if (call.outcome === 'ok') tally.ok += 1;
    else if (call.outcome === 'not_answered') tally.notAnswered += 1;
    else if (call.outcome === 'absent') tally.absent += 1;
  }
  return tally;
}

export function callCount(tally: CallTally): number {
  return tally.good + tally.ok + tally.notAnswered + tally.absent;
}

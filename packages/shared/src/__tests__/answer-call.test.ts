import { describe, expect, it } from 'vitest';
import {
  answerCallId,
  attendancePolicySchema,
  attendanceScore,
  callActionSchema,
  callCount,
  callQuestionPool,
  callStudentPool,
  classQuestionSchema,
  countsAsCalled,
  tallyCalls,
  type ClassQuestion,
} from '../index';

/** Plan 14/12/2026: calling on a student to answer one of the class's questions. */

function question(overrides: Partial<ClassQuestion> = {}): ClassQuestion {
  return classQuestionSchema.parse({
    id: 'S1__u1',
    sessionId: 'S1',
    caseStudyId: 'CASE1',
    classId: 'C1',
    groupId: 'G1',
    askedByUid: 'u1',
    askedByName: 'Nguyen Van A',
    askedByStudentId: 'SV1',
    category: 'evidence',
    text: 'Which number proves the claim about margins?',
    status: 'submitted',
    ...overrides,
  });
}

const students = ['a', 'b', 'c', 'p1', 'p2'].map((uid) => ({
  uid,
  studentId: `SV-${uid}`,
  fullName: `Student ${uid}`,
}));

describe('who may be called', () => {
  it('never the presenting group, nor anyone already called in this session', () => {
    const pool = callStudentPool({
      students,
      presenterUids: ['p1', 'p2'],
      calledInSession: ['a'],
      timesCalled: new Map(),
    });
    expect(pool.map((student) => student.uid)).toEqual(['b', 'c']);
  });

  it('only those called least often this term: everyone once before anyone twice', () => {
    const pool = callStudentPool({
      students,
      presenterUids: ['p1', 'p2'],
      calledInSession: [],
      timesCalled: new Map([
        ['a', 1],
        ['b', 2],
      ]),
    });
    expect(pool.map((student) => student.uid)).toEqual(['c']);

    const allCalled = callStudentPool({
      students,
      presenterUids: ['p1', 'p2'],
      calledInSession: [],
      timesCalled: new Map([
        ['a', 1],
        ['b', 2],
        ['c', 1],
      ]),
    });
    expect(allCalled.map((student) => student.uid)).toEqual(['a', 'c']);
  });

  it('an absent or withdrawn call does not count: the student is not sent to the back', () => {
    expect(countsAsCalled({ outcome: 'absent' })).toBe(false);
    expect(countsAsCalled({ outcome: 'cancelled' })).toBe(false);
    expect(countsAsCalled({ outcome: 'good' })).toBe(true);
    expect(countsAsCalled({ outcome: 'not_answered' })).toBe(true);
    // Still answering counts: the student is being heard right now.
    expect(countsAsCalled({})).toBe(true);
  });

  it('nobody left gives an empty lot, not an error', () => {
    expect(
      callStudentPool({
        students,
        presenterUids: ['p1', 'p2'],
        calledInSession: ['a', 'b', 'c'],
        timesCalled: new Map(),
      }),
    ).toEqual([]);
  });
});

describe('which question may be drawn', () => {
  const own = question({ id: 'S1__a', askedByUid: 'a' });
  const other = question({ id: 'S1__b', askedByUid: 'b' });
  const answered = question({
    id: 'S1__c',
    askedByUid: 'c',
    answerText: 'Exhibit 3 shows the margin rising from 38% to 44%.',
    status: 'answered',
  });
  const earlier = question({ id: 'S0__x', sessionId: 'S0', askedByUid: 'x' });

  it("never the student's own question, nor one already drawn this session", () => {
    const pool = callQuestionPool({
      sessionQuestions: [own, other, answered],
      bankQuestions: [],
      studentUid: 'a',
      usedQuestionIds: ['S1__c'],
      onlyUnanswered: false,
    });
    expect(pool).toEqual({ source: 'session', questions: [other] });
  });

  it('answered questions are in the lot unless the lecturer asks for unanswered only', () => {
    const base = {
      sessionQuestions: [answered, other],
      bankQuestions: [],
      studentUid: 'a',
      usedQuestionIds: [],
    };
    expect(callQuestionPool({ ...base, onlyUnanswered: false }).questions).toHaveLength(2);
    expect(callQuestionPool({ ...base, onlyUnanswered: true }).questions).toEqual([other]);
  });

  it("turns to the case's earlier questions only once this session's are used up", () => {
    // The case's bank holds this session's questions too; they are not drawn twice.
    const bank = [own, other, earlier];
    expect(
      callQuestionPool({
        sessionQuestions: [own, other],
        bankQuestions: bank,
        studentUid: 'a',
        usedQuestionIds: [],
        onlyUnanswered: false,
      }).source,
    ).toBe('session');

    expect(
      callQuestionPool({
        sessionQuestions: [own, other],
        bankQuestions: bank,
        studentUid: 'a',
        usedQuestionIds: ['S1__b'],
        onlyUnanswered: false,
      }),
    ).toEqual({ source: 'bank', questions: [earlier] });
  });

  it('a session with no questions on the app (asked in ClassInteract) uses the bank', () => {
    expect(
      callQuestionPool({
        sessionQuestions: [],
        bankQuestions: [earlier],
        studentUid: 'a',
        usedQuestionIds: [],
        onlyUnanswered: false,
      }),
    ).toEqual({ source: 'bank', questions: [earlier] });
  });
});

describe('what a call adds to attendance', () => {
  const policy = attendancePolicySchema.parse({});
  const both = { eligible: true, asked: true, reviewed: true };
  const asked = { eligible: true, asked: true, reviewed: false };

  it('answering well adds the bonus, 0.5 by default', () => {
    expect(policy.calledGoodBonus).toBe(0.5);
    expect(attendanceScore([asked, asked], 0, policy, 0)).toBe(5);
    expect(attendanceScore([asked, asked], 0, policy, 2)).toBe(6);
  });

  it('never above ten, and nothing when the lecturer sets the bonus to zero', () => {
    expect(attendanceScore([both], 0, policy, 3)).toBe(10);
    expect(attendanceScore([asked, asked], 0, { ...policy, calledGoodBonus: 0 }, 4)).toBe(5);
  });

  it('a stored policy from before this plan still reads, with the default bonus', () => {
    const stored = attendancePolicySchema.parse({
      questionWeight: 1,
      reviewWeight: 0,
      featuredBonus: 0,
    });
    expect(stored.calledGoodBonus).toBe(0.5);
  });

  it('tallies how the calls ended, leaving out withdrawn and open ones', () => {
    const tally = tallyCalls([
      { outcome: 'good' },
      { outcome: 'good' },
      { outcome: 'absent' },
      { outcome: 'cancelled' },
      {},
    ]);
    expect(tally).toEqual({ good: 2, ok: 0, notAnswered: 0, absent: 1 });
    expect(callCount(tally)).toBe(3);
  });
});

describe('requests', () => {
  it('ids sort in the order the calls were made', () => {
    expect(answerCallId('S1', 2)).toBe('S1__002');
    expect([answerCallId('S1', 10), answerCallId('S1', 9)].sort()).toEqual(['S1__009', 'S1__010']);
  });

  it('a rating is one of three; absent and withdrawn are actions of their own', () => {
    expect(callActionSchema.safeParse({ action: 'rate', outcome: 'good' }).success).toBe(true);
    expect(callActionSchema.safeParse({ action: 'rate', outcome: 'absent' }).success).toBe(false);
    expect(callActionSchema.safeParse({ action: 'absent' }).success).toBe(true);
  });

  it('a note longer than 300 characters is refused with its own message', () => {
    const result = callActionSchema.safeParse({
      action: 'rate',
      outcome: 'ok',
      note: 'x'.repeat(301),
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('errors.callNoteTooLong');
  });
});

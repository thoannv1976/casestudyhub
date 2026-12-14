import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * Calling on a student to answer one of the class's questions (plan
 * 14/12/2026), against the emulator: who is in the lot, one open call at a
 * time even when the button is pressed twice at once, an absent student
 * replaced on the same question, and what the calls add to attendance.
 */

process.env.GOOGLE_CLOUD_PROJECT ??= 'demo-casestudyhub';
process.env.FIREBASE_STORAGE_BUCKET ??= 'demo-casestudyhub.appspot.com';

const { getDb, actOnCall, classParticipation, drawCall, listCallsOfSession, roomCalls } =
  await import('@casestudyhub/core');
const { COLLECTIONS, DEFAULT_PRESENTATION_POLICY } = await import('@casestudyhub/shared');

const CLASS_ID = 'AC-CLASS';
const CASE_ID = 'AC-CASE';
const S1 = 'AC-S1';
const S2 = 'AC-S2';
const G1 = 'AC-G1';
const G2 = 'AC-G2';
/** An earlier cohort that studied the same case. */
const OLD_CLASS = 'AC-OLD';
const OLD_SESSION = 'AC-OLD-S';

const lecturer = { uid: 'ac_lecturer', email: 'ac.gv@x.edu.vn', role: 'lecturer' as const };
/** Presents in S1; sits in the audience of S2. */
const PRESENTER = 'ac_p';
/** The audience of S1, in student-id order. */
const A = 'ac_a';
const B = 'ac_b';
const C = 'ac_c';

/** Always the first of what is left: a draw the test can predict. */
const first = () => 0;

async function wipe() {
  const db = getDb();
  const jobs = [
    db.collection(COLLECTIONS.answerCalls).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.presentationSessions).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.questions).where('caseStudyId', '==', CASE_ID).get(),
    db.collection(COLLECTIONS.groupMembers).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.classEnrollments).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.peerReviews).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.auditLogs).where('classId', '==', CLASS_ID).get(),
  ];
  for (const snapshot of await Promise.all(jobs)) {
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
  }
  await db.collection(COLLECTIONS.classes).doc(CLASS_ID).delete();
}

async function seedStudent(uid: string, groupId: string) {
  const db = getDb();
  const row = {
    classId: CLASS_ID,
    studentUid: uid,
    studentId: uid.toUpperCase(),
    fullName: `Name ${uid}`,
  };
  await db
    .collection(COLLECTIONS.classEnrollments)
    .doc(`${CLASS_ID}__${uid}`)
    .set({
      id: `${CLASS_ID}__${uid}`,
      ...row,
      email: `${uid}@x.edu.vn`,
      status: 'active',
      joinedVia: 'class_code',
    });
  await db
    .collection(COLLECTIONS.groupMembers)
    .doc(`${CLASS_ID}__${uid}`)
    .set({ id: `${CLASS_ID}__${uid}`, ...row, groupId, roleIds: [], isLeader: false });
}

async function seedSession(id: string, groupId: string, extra: Record<string, unknown> = {}) {
  await getDb()
    .collection(COLLECTIONS.presentationSessions)
    .doc(id)
    .set({
      id,
      classId: CLASS_ID,
      assignmentId: `${id}-A`,
      groupId,
      caseStudyId: CASE_ID,
      status: 'qa',
      currentRoleId: null,
      runningSinceMs: null,
      accumulatedMs: 0,
      roleMs: {},
      questionsOpen: true,
      peerReviewOpen: false,
      startedAt: new Date().toISOString(),
      ...extra,
    });
}

async function seedQuestion(
  sessionId: string,
  askedByUid: string,
  extra: Record<string, unknown> = {},
) {
  const id = `${sessionId}__${askedByUid}`;
  await getDb()
    .collection(COLLECTIONS.questions)
    .doc(id)
    .set({
      id,
      kind: 'case_study',
      caseStudyId: CASE_ID,
      sessionId,
      classId: CLASS_ID,
      groupId: G1,
      askedByUid,
      askedByName: `Name ${askedByUid}`,
      askedByStudentId: askedByUid.toUpperCase(),
      category: 'evidence',
      text: `Question asked by ${askedByUid}: which figure supports the claim?`,
      status: 'submitted',
      ...extra,
    });
}

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('These tests must run against the emulator, never a real project.');
  }
});

beforeEach(async () => {
  await wipe();
  const policy = DEFAULT_PRESENTATION_POLICY;
  await getDb()
    .collection(COLLECTIONS.classes)
    .doc(CLASS_ID)
    .set({
      id: CLASS_ID,
      classCode: 'AC01',
      className: 'Goi tra loi',
      courseId: 'AC-COURSE',
      semesterId: 'AC-SEM',
      lecturerIds: [lecturer.uid],
      language: 'vi',
      presentationPolicyId: policy.id,
      presentationPolicyVersion: policy.version,
      joinMode: 'code',
      status: 'active',
    });
  await seedStudent(PRESENTER, G1);
  for (const uid of [A, B, C]) await seedStudent(uid, G2);
  await seedSession(S1, G1);
  // A asked first, B second: the question of A is the only one B may get.
  await seedQuestion(S1, A);
  await seedQuestion(S1, B);
});

afterAll(async () => {
  await wipe();
});

describe('drawing a call', () => {
  it('calls a student of the audience on a question somebody else asked, and records it', async () => {
    const call = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);

    expect(call.id).toBe(`${S1}__001`);
    expect(call.studentUid).toBe(A);
    expect(call.studentPool).toBe(3);
    // A's own question is never put to A.
    expect(call.questionId).toBe(`${S1}__${B}`);
    expect(call.questionSource).toBe('session');
    expect(call.questionPool).toBe(1);

    const logs = await getDb()
      .collection(COLLECTIONS.auditLogs)
      .where('classId', '==', CLASS_ID)
      .where('action', '==', 'answer_call.drawn')
      .get();
    expect(logs.size).toBe(1);
    expect(logs.docs[0]?.get('after.studentUid')).toBe(A);
  });

  it('never calls a member of the presenting group', async () => {
    // A question from outside the audience, so everyone has one left to answer.
    await seedQuestion(S1, 'ac_other');
    for (let index = 0; index < 3; index += 1) {
      const call = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
      expect(call.studentUid).not.toBe(PRESENTER);
      await actOnCall(lecturer, S1, call.id, { action: 'rate', outcome: 'ok' });
    }
    // Everyone in the audience has been called: nobody is left.
    await expect(drawCall(lecturer, S1, { onlyUnanswered: false }, first)).rejects.toMatchObject({
      messageKey: 'errors.callNoStudent',
    });
  });

  it('refuses a second call while one is open', async () => {
    await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    await expect(drawCall(lecturer, S1, { onlyUnanswered: false }, first)).rejects.toMatchObject({
      messageKey: 'errors.callStillOpen',
    });
  });

  it('two presses at the same moment make one call, not two', async () => {
    const results = await Promise.allSettled([
      drawCall(lecturer, S1, { onlyUnanswered: false }, first),
      drawCall(lecturer, S1, { onlyUnanswered: false }, first),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(await listCallsOfSession(S1)).toHaveLength(1);
  });

  it('only while the session runs', async () => {
    await seedSession(S1, G1, { status: 'completed' });
    await expect(drawCall(lecturer, S1, { onlyUnanswered: false }, first)).rejects.toMatchObject({
      messageKey: 'errors.callSessionNotRunning',
    });
  });

  it("turns to the case's earlier cohorts when this session has no question left", async () => {
    await getDb()
      .collection(COLLECTIONS.questions)
      .doc(`${OLD_SESSION}__old`)
      .set({
        id: `${OLD_SESSION}__old`,
        kind: 'case_study',
        caseStudyId: CASE_ID,
        sessionId: OLD_SESSION,
        classId: OLD_CLASS,
        groupId: 'AC-OLD-G',
        askedByUid: 'old_student',
        askedByName: 'Old Student',
        askedByStudentId: 'OLD1',
        category: 'critical',
        text: 'What would change if the marketplace dropped its fees?',
        status: 'submitted',
      });

    // A gets B's question; B then has only A's left; C has neither left.
    const toA = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    await actOnCall(lecturer, S1, toA.id, { action: 'rate', outcome: 'good' });
    const toB = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    expect(toB.studentUid).toBe(B);
    expect(toB.questionId).toBe(`${S1}__${A}`);
    await actOnCall(lecturer, S1, toB.id, { action: 'rate', outcome: 'ok' });

    const toC = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    expect(toC.studentUid).toBe(C);
    expect(toC.questionSource).toBe('bank');
    expect(toC.questionId).toBe(`${OLD_SESSION}__old`);
  });

  it('unanswered only leaves out a question the group has answered', async () => {
    await seedQuestion(S1, B, {
      status: 'answered',
      answerText: 'Exhibit 3: the margin went from 38% to 44% after the launch.',
      answeredByUid: PRESENTER,
      answeredByName: 'Presenter',
    });
    await seedQuestion(S1, C);
    const call = await drawCall(lecturer, S1, { onlyUnanswered: true }, first);
    expect(call.studentUid).toBe(A);
    expect(call.questionId).toBe(`${S1}__${C}`);
    expect(call.onlyUnanswered).toBe(true);
  });
});

describe('what becomes of a call', () => {
  it('absent: the next student is called on the same question', async () => {
    const first_ = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    const { call, next } = await actOnCall(lecturer, S1, first_.id, { action: 'absent' }, first);

    expect(call.outcome).toBe('absent');
    expect(next?.studentUid).toBe(B);
    // B asked that question, so B gets another one rather than their own.
    expect(next?.questionId).toBe(`${S1}__${A}`);
    expect(next?.replacesCallId).toBe(first_.id);

    const calls = await listCallsOfSession(S1);
    expect(calls.map((row) => [row.studentUid, row.outcome ?? null])).toEqual([
      [A, 'absent'],
      [B, null],
    ]);
  });

  it('absent keeps the question when the next student did not ask it', async () => {
    await seedQuestion(S1, C);
    // A is called on C's question; A is absent; B is called on the same.
    const toA = await drawCall(lecturer, S1, { onlyUnanswered: false }, () => 0);
    expect(toA.questionId).toBe(`${S1}__${B}`);
    await actOnCall(lecturer, S1, toA.id, { action: 'changeQuestion' }, () => 0);
    const changed = (await listCallsOfSession(S1))[0]!;
    expect(changed.questionId).toBe(`${S1}__${C}`);
    expect(changed.questionChanges).toHaveLength(1);

    const { next } = await actOnCall(lecturer, S1, toA.id, { action: 'absent' }, first);
    expect(next?.studentUid).toBe(B);
    expect(next?.questionId).toBe(`${S1}__${C}`);
  });

  it('an absent student is not sent to the back of the queue for the term', async () => {
    const toA = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    await actOnCall(lecturer, S1, toA.id, { action: 'absent' }, first);
    // B was called next and answered.
    const [, toB] = await listCallsOfSession(S1);
    await actOnCall(lecturer, S1, toB!.id, { action: 'rate', outcome: 'good' });

    // Next presentation: the presenter of S1 sits in the audience of S2.
    // A group with nobody of this test in it presents S2.
    await seedSession(S2, 'AC-G3');
    await seedQuestion(S2, B);
    const call = await drawCall(lecturer, S2, { onlyUnanswered: false }, first);
    // A (absent, not counted), C and the presenter have never been heard: B is not in the lot.
    expect(call.studentPool).toBe(3);
    expect(call.studentUid).not.toBe(B);
  });

  it('withdrawing frees the session for the next call, and counts for nobody', async () => {
    const call = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    await actOnCall(lecturer, S1, call.id, { action: 'cancel' });
    await expect(
      actOnCall(lecturer, S1, call.id, { action: 'rate', outcome: 'good' }),
    ).rejects.toMatchObject({ messageKey: 'errors.callClosed' });
    const next = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    expect(next.seq).toBe(2);
  });

  it('a rating may be corrected, and the note is the lecturer’s alone', async () => {
    const call = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    await actOnCall(lecturer, S1, call.id, {
      action: 'rate',
      outcome: 'ok',
      note: 'thiếu số liệu',
    });
    await actOnCall(lecturer, S1, call.id, { action: 'rate', outcome: 'good' });

    const staff = await roomCalls(S1, { uid: lecturer.uid, isStaff: true });
    expect(staff.all?.[0]?.outcome).toBe('good');
    expect(staff.all?.[0]?.note).toBe('thiếu số liệu');

    const own = await roomCalls(S1, { uid: A, isStaff: false });
    expect(own.mine).toEqual([{ id: call.id, questionText: call.questionText, outcome: 'good' }]);
    expect(JSON.stringify(own)).not.toContain('thiếu số liệu');
    expect(own.all).toBeNull();

    // A classmate sees neither A's result nor the note.
    const classmate = await roomCalls(S1, { uid: B, isStaff: false });
    expect(classmate).toEqual({ open: null, mine: [], all: null });
  });
});

describe('the room', () => {
  it('shows the open call to everyone, and tells the student it is them', async () => {
    const call = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    const called = await roomCalls(S1, { uid: A, isStaff: false });
    const classmate = await roomCalls(S1, { uid: C, isStaff: false });

    expect(called.open).toMatchObject({ id: call.id, studentName: `Name ${A}`, isMe: true });
    expect(classmate.open).toMatchObject({ id: call.id, isMe: false });
    expect(classmate.open?.questionText).toBe(call.questionText);
    // The name is read out in class; the student ID stays with the staff.
    expect(classmate.open?.studentId).toBeUndefined();
    const staff = await roomCalls(S1, { uid: lecturer.uid, isStaff: true });
    expect(staff.open?.studentId).toBe(A.toUpperCase());
  });
});

describe('attendance', () => {
  it('answering well adds the bonus; absent and not answered take nothing off', async () => {
    await seedQuestion(S1, 'ac_other');
    const before = await classParticipation(CLASS_ID);
    const scoreOf = (data: typeof before, uid: string) =>
      data.rows.find((row) => row.studentUid === uid)?.attendance;
    // A asked in S1 and did not score: 0.5 of 1.
    expect(scoreOf(before, A)).toBe(5);

    const toA = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    await actOnCall(lecturer, S1, toA.id, { action: 'rate', outcome: 'good' });
    const toB = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    await actOnCall(lecturer, S1, toB.id, { action: 'rate', outcome: 'not_answered' });
    const toC = await drawCall(lecturer, S1, { onlyUnanswered: false }, first);
    await actOnCall(lecturer, S1, toC.id, { action: 'absent' }, first);

    const after = await classParticipation(CLASS_ID);
    expect(scoreOf(after, A)).toBe(5.5);
    expect(scoreOf(after, B)).toBe(scoreOf(before, B));
    expect(scoreOf(after, C)).toBe(scoreOf(before, C));
    expect(after.rows.find((row) => row.studentUid === A)?.calls).toEqual({
      good: 1,
      ok: 0,
      notAnswered: 0,
      absent: 0,
    });
    expect(after.rows.find((row) => row.studentUid === C)?.calls.absent).toBe(1);
  });
});

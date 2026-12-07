import { afterAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * Drawing the presenting groups by lot, and the audience's short scoring form
 * (plan 06/12/2026, parts C and D), against the emulator: who is in the lot,
 * what a redraw keeps, and a quick score that names only the presenters.
 */

process.env.GOOGLE_CLOUD_PROJECT ??= 'demo-casestudyhub';
process.env.FIREBASE_STORAGE_BUCKET ??= 'demo-casestudyhub.appspot.com';

const {
  getDb,
  drawPresenters,
  drawState,
  redrawPick,
  startSession,
  setWindow,
  getSession,
  submitPeerReview,
  listPeerReviews,
} = await import('@casestudyhub/core');
const { COLLECTIONS, DRAW_PRESENTATION_POLICY } = await import('@casestudyhub/shared');

const CLASS_ID = 'DR-CLASS';
const lecturer = { uid: 'dr_lecturer', email: 'dr.gv@x.edu.vn', role: 'lecturer' as const };
const audience = { uid: 'dr_audience', email: 'dr.sv@x.edu.vn', role: 'student' as const };
const profile = { fullName: 'Khán giả', studentId: 'SVDR00' };

/** Groups 1 and 2 handed everything in; group 3 only its deck. */
const GROUPS = ['DR-G1', 'DR-G2', 'DR-G3'] as const;
const assignmentOf = (groupId: string) => `DR-A-${groupId.slice(-1)}`;
const presenterOf = (groupId: string) => `dr_presenter_${groupId.slice(-1)}`;

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

/** Always the first of what is left: a draw the test can predict. */
const first = () => 0;

async function wipe() {
  const db = getDb();
  for (const name of [
    COLLECTIONS.assignments,
    COLLECTIONS.groups,
    COLLECTIONS.groupMembers,
    COLLECTIONS.presentationSessions,
    COLLECTIONS.presentationDraws,
    COLLECTIONS.peerReviews,
    COLLECTIONS.auditLogs,
  ]) {
    const snapshot = await db.collection(name).where('classId', '==', CLASS_ID).get();
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
  }
  for (const groupId of GROUPS) {
    const snapshot = await db
      .collection(COLLECTIONS.submissions)
      .where('groupId', '==', groupId)
      .get();
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
  }
}

async function handIn(groupId: string, deliverableId: string) {
  const id = `${assignmentOf(groupId)}__${deliverableId}`;
  await getDb()
    .collection(COLLECTIONS.submissions)
    .doc(id)
    .set({
      id,
      assignmentId: assignmentOf(groupId),
      groupId,
      deliverableId,
      submittedByUid: presenterOf(groupId),
      submittedAt: new Date().toISOString(),
      fileName: 'youtu.be',
      externalUrl: 'https://youtu.be/dQw4w9WgXcQ',
      versionNumber: 1,
      isLate: false,
      status: 'ready',
    });
}

async function seed() {
  const db = getDb();
  await db
    .collection(COLLECTIONS.classes)
    .doc(CLASS_ID)
    .set({
      id: CLASS_ID,
      classCode: 'DR01',
      className: 'Lớp bốc thăm',
      courseId: 'DR-COURSE',
      semesterId: 'DR-S',
      lecturerIds: [lecturer.uid],
      language: 'vi',
      presentationPolicyId: DRAW_PRESENTATION_POLICY.id,
      presentationPolicyVersion: DRAW_PRESENTATION_POLICY.version,
      joinMode: 'code',
      caseSelection: 'groups_choose',
      groupsPerCase: 1,
      studentCount: 0,
      status: 'active',
    });
  for (const [index, groupId] of GROUPS.entries()) {
    await db
      .collection(COLLECTIONS.groups)
      .doc(groupId)
      .set({
        id: groupId,
        groupCode: `G0${index + 1}`,
        groupName: `Nhóm ${index + 1}`,
        classId: CLASS_ID,
        maxMembers: 6,
        memberCount: 1,
        formationMode: 'lecturer_assignment',
        locked: false,
        status: 'forming',
      });
    await db
      .collection(COLLECTIONS.groupMembers)
      .doc(`${CLASS_ID}__${presenterOf(groupId)}`)
      .set({
        id: `${CLASS_ID}__${presenterOf(groupId)}`,
        classId: CLASS_ID,
        groupId,
        studentUid: presenterOf(groupId),
        studentId: `SVDR0${index + 1}`,
        fullName: `Trình bày ${index + 1}`,
        roleIds: [],
        isLeader: true,
      });
    await db
      .collection(COLLECTIONS.assignments)
      .doc(assignmentOf(groupId))
      .set({
        id: assignmentOf(groupId),
        classId: CLASS_ID,
        groupId,
        caseStudyId: `DR-CASE-${index + 1}`,
        caseVersionId: 'v1',
        policyId: DRAW_PRESENTATION_POLICY.id,
        policyVersion: DRAW_PRESENTATION_POLICY.version,
        rubricVersion: DRAW_PRESENTATION_POLICY.rubric.version,
        submissionDeadline: inDays(7),
        fixedDeadline: true,
        status: 'submission_open',
      });
    await handIn(groupId, 'slides-pdf');
    if (groupId !== 'DR-G3') await handIn(groupId, 'presentation-video');
  }
}

beforeEach(async () => {
  await wipe();
  await seed();
});

afterAll(async () => {
  await wipe();
});

describe('who is in the lot', () => {
  it('draws only from groups that handed everything in, and records the draw', async () => {
    const draw = await drawPresenters(
      lecturer,
      CLASS_ID,
      { count: 2, includeIncomplete: false },
      first,
    );

    expect(draw.poolSize).toBe(2);
    expect(draw.picks.map((pick) => pick.groupId)).toEqual(['DR-G1', 'DR-G2']);

    const logs = await getDb()
      .collection(COLLECTIONS.auditLogs)
      .where('classId', '==', CLASS_ID)
      .where('action', '==', 'presentation.drawn')
      .get();
    expect(logs.size).toBe(1);
    expect(logs.docs[0]?.get('after.groupIds')).toEqual(['DR-G1', 'DR-G2']);

    const state = await drawState(CLASS_ID);
    expect(state.current?.id).toBe(draw.id);
    expect(state.candidates.find((row) => row.groupId === 'DR-G3')?.missingIds).toEqual([
      'presentation-video',
    ]);
  });

  it('takes the incomplete groups too when the lecturer ticks it', async () => {
    const draw = await drawPresenters(
      lecturer,
      CLASS_ID,
      { count: 1, includeIncomplete: true },
      () => 2,
    );
    expect(draw.poolSize).toBe(3);
    expect(draw.picks.map((pick) => pick.groupId)).toEqual(['DR-G3']);
  });

  it('never draws a group that has presented', async () => {
    await startSession(lecturer, assignmentOf('DR-G1'));
    const draw = await drawPresenters(
      lecturer,
      CLASS_ID,
      { count: 2, includeIncomplete: false },
      first,
    );
    expect(draw.picks.map((pick) => pick.groupId)).toEqual(['DR-G2']);
    expect((await drawState(CLASS_ID)).presented.map((row) => row.groupId)).toEqual(['DR-G1']);
  });

  it('says so when nobody is left to draw', async () => {
    await startSession(lecturer, assignmentOf('DR-G1'));
    await startSession(lecturer, assignmentOf('DR-G2'));
    await expect(
      drawPresenters(lecturer, CLASS_ID, { count: 1, includeIncomplete: false }, first),
    ).rejects.toThrow(/drawPoolEmpty/);
  });
});

describe('a redraw', () => {
  it('sends the group back with its reason and draws one not already standing', async () => {
    const draw = await drawPresenters(
      lecturer,
      CLASS_ID,
      { count: 1, includeIncomplete: true },
      first,
    );
    expect(draw.picks[0]?.groupId).toBe('DR-G1');

    const after = await redrawPick(
      lecturer,
      CLASS_ID,
      draw.id,
      assignmentOf('DR-G1'),
      '  nhóm vắng ',
      first,
    );
    expect(after.picks.map((pick) => pick.groupId)).toEqual(['DR-G2']);
    expect(after.redraws).toHaveLength(1);
    expect(after.redraws[0]).toMatchObject({
      replacedGroupId: 'DR-G1',
      newGroupId: 'DR-G2',
      reason: 'nhóm vắng',
      byUid: lecturer.uid,
    });

    const stored = await drawState(CLASS_ID);
    expect(stored.current?.picks).toEqual(after.picks);
    expect(stored.current?.redraws[0]?.reason).toBe('nhóm vắng');

    // Group 1 went back to the lot: the next class day can draw it again.
    const next = await drawPresenters(
      lecturer,
      CLASS_ID,
      { count: 1, includeIncomplete: false },
      first,
    );
    expect(next.picks[0]?.groupId).toBe('DR-G1');
  });

  it('withdraws the pick when no other group is left', async () => {
    await startSession(lecturer, assignmentOf('DR-G2'));
    const draw = await drawPresenters(
      lecturer,
      CLASS_ID,
      { count: 1, includeIncomplete: false },
      first,
    );
    const after = await redrawPick(
      lecturer,
      CLASS_ID,
      draw.id,
      assignmentOf('DR-G1'),
      'vắng',
      first,
    );
    expect(after.picks).toEqual([]);
    expect(after.redraws[0]?.newGroupId).toBeNull();
  });

  it('cannot send back a group that has started presenting', async () => {
    const draw = await drawPresenters(
      lecturer,
      CLASS_ID,
      { count: 1, includeIncomplete: false },
      first,
    );
    await startSession(lecturer, assignmentOf('DR-G1'));
    await expect(
      redrawPick(lecturer, CLASS_ID, draw.id, assignmentOf('DR-G1'), 'vắng', first),
    ).rejects.toThrow(/drawAlreadyStarted/);
  });

  it('changes only the latest draw', async () => {
    const old = await drawPresenters(
      lecturer,
      CLASS_ID,
      { count: 1, includeIncomplete: false },
      first,
    );
    // Drawn a moment later, so it is the latest.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await drawPresenters(lecturer, CLASS_ID, { count: 1, includeIncomplete: false }, first);
    await expect(
      redrawPick(lecturer, CLASS_ID, old.id, assignmentOf('DR-G1'), 'vắng', first),
    ).rejects.toThrow(/drawNotCurrent/);
  });
});

describe('the short scoring form', () => {
  async function openQuick() {
    const session = await startSession(lecturer, assignmentOf('DR-G1'));
    await setWindow(session.id, 'peerReview', true, 'quick');
    return session.id;
  }

  it('is fixed the first time scoring opens and kept after', async () => {
    const sessionId = await openQuick();
    expect((await getSession(sessionId))?.audienceScoring).toBe('quick');

    await setWindow(sessionId, 'peerReview', false);
    await setWindow(sessionId, 'peerReview', true, 'rubric');
    expect((await getSession(sessionId))?.audienceScoring).toBe('quick');
  });

  it('records the group out of ten and the presenters scored, and nobody else', async () => {
    const sessionId = await openQuick();
    const presenter = presenterOf('DR-G1');

    const review = await submitPeerReview(audience, sessionId, profile, {
      scores: {},
      groupScore: 8,
      memberScores: { [presenter]: 9 },
    });
    expect(review).toMatchObject({ mode: 'quick', total: 8, memberScores: { [presenter]: 9 } });

    await expect(
      submitPeerReview(audience, sessionId, profile, {
        scores: {},
        groupScore: 8,
        memberScores: { [presenterOf('DR-G2')]: 9 },
      }),
    ).rejects.toThrow(/notAPresenter/);
    await expect(
      submitPeerReview(audience, sessionId, profile, { scores: {}, groupScore: 11 }),
    ).rejects.toThrow(/quickScoreOutOfRange/);
  });

  it('forgets a presenter left out on a second try', async () => {
    const sessionId = await openQuick();
    await submitPeerReview(audience, sessionId, profile, {
      scores: {},
      groupScore: 8,
      memberScores: { [presenterOf('DR-G1')]: 9 },
    });
    await submitPeerReview(audience, sessionId, profile, { scores: {}, groupScore: 6 });

    const [stored] = await listPeerReviews(sessionId);
    expect(stored?.total).toBe(6);
    expect(stored?.memberScores ?? {}).toEqual({});
  });

  it('keeps a session already scored on the rubric on the rubric', async () => {
    const session = await startSession(lecturer, assignmentOf('DR-G2'));
    await getDb()
      .collection(COLLECTIONS.peerReviews)
      .doc(`${session.id}__old`)
      .set({ sessionId: session.id, classId: CLASS_ID });

    await setWindow(session.id, 'peerReview', true, 'quick');
    expect((await getSession(session.id))?.audienceScoring).toBe('rubric');
  });
});

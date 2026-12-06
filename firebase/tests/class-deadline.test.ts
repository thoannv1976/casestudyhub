import { afterAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * A class that draws its presenting groups by lot (plan 06/12/2026, part B):
 * the framework that asks for a presentation and a YouTube video, every
 * group's chosen case set with one deadline, and a late optional document that
 * no longer costs the group the late penalty.
 */

process.env.GOOGLE_CLOUD_PROJECT ??= 'demo-casestudyhub';
process.env.FIREBASE_STORAGE_BUCKET ??= 'demo-casestudyhub.appspot.com';

const {
  getDb,
  assignClaimedCases,
  setClassPolicy,
  listAssignments,
  listClaims,
  policyOfClass,
  submitLink,
  reschedulePresentation,
  groupSubmittedLate,
} = await import('@casestudyhub/core');
const { COLLECTIONS, DEFAULT_PRESENTATION_POLICY, DRAW_PRESENTATION_POLICY, caseClaimId } =
  await import('@casestudyhub/shared');

const CLASS_ID = 'CD-CLASS';
const COURSE_ID = 'CD-COURSE';
const lecturer = { uid: 'cd_lecturer', email: 'cd.gv@x.edu.vn', role: 'lecturer' as const };
const student = { uid: 'cd_student', email: 'cd.sv@x.edu.vn', role: 'student' as const };
const GROUPS = ['CD-G1', 'CD-G2', 'CD-G3'] as const;
const CASES = ['CD-CASE-A', 'CD-CASE-B', 'CD-CASE-DRAFT'] as const;

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

async function claim(groupId: string, caseStudyId: string) {
  const id = caseClaimId(CLASS_ID, caseStudyId);
  await getDb().collection(COLLECTIONS.caseClaims).doc(id).set({
    id,
    classId: CLASS_ID,
    caseStudyId,
    groupId,
    claimedByUid: student.uid,
    claimedByName: 'Sinh viên',
    claimedAt: new Date().toISOString(),
    slot: 1,
  });
}

async function wipe() {
  const db = getDb();
  for (const name of [
    COLLECTIONS.assignments,
    COLLECTIONS.caseClaims,
    COLLECTIONS.groups,
    COLLECTIONS.submissions,
    COLLECTIONS.grades,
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

async function seed() {
  const db = getDb();
  await db
    .collection(COLLECTIONS.classes)
    .doc(CLASS_ID)
    .set({
      id: CLASS_ID,
      classCode: 'CD01',
      className: 'Lớp bốc thăm',
      courseId: COURSE_ID,
      semesterId: 'CD-S',
      lecturerIds: [lecturer.uid],
      language: 'vi',
      presentationPolicyId: DEFAULT_PRESENTATION_POLICY.id,
      presentationPolicyVersion: DEFAULT_PRESENTATION_POLICY.version,
      joinMode: 'code',
      caseSelection: 'groups_choose',
      groupsPerCase: 1,
      studentCount: 0,
      status: 'active',
    });
  for (const [index, id] of GROUPS.entries()) {
    await db
      .collection(COLLECTIONS.groups)
      .doc(id)
      .set({
        id,
        groupCode: `G0${index + 1}`,
        groupName: `Nhóm ${index + 1}`,
        classId: CLASS_ID,
        maxMembers: 6,
        memberCount: 0,
        formationMode: 'lecturer_assignment',
        locked: false,
        status: 'forming',
      });
  }
  for (const id of CASES) {
    await db
      .collection(COLLECTIONS.caseStudies)
      .doc(id)
      .set({
        id,
        caseCode: id,
        title: id,
        courseId: COURSE_ID,
        language: 'vi',
        status: id === 'CD-CASE-DRAFT' ? 'draft' : 'published',
        currentVersionId: 'v1',
      });
  }
}

beforeEach(async () => {
  await wipe();
  await seed();
});

afterAll(async () => {
  await wipe();
});

describe('class framework', () => {
  it('moves a class onto the draw framework while nothing is set', async () => {
    await setClassPolicy(
      lecturer,
      CLASS_ID,
      DRAW_PRESENTATION_POLICY.id,
      DRAW_PRESENTATION_POLICY.version,
    );
    const policy = await policyOfClass(CLASS_ID);
    expect(policy.id).toBe(DRAW_PRESENTATION_POLICY.id);

    const required = policy.deliverables.filter((item) => item.required).map((item) => item.id);
    expect(required).toEqual(['slides-pdf', 'presentation-video']);
  });

  it('refuses a framework version that does not exist', async () => {
    await expect(setClassPolicy(lecturer, CLASS_ID, 'nope', '1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('is frozen once a case is set', async () => {
    await claim('CD-G1', 'CD-CASE-A');
    await assignClaimedCases(lecturer, CLASS_ID, inDays(7));
    await expect(
      setClassPolicy(
        lecturer,
        CLASS_ID,
        DRAW_PRESENTATION_POLICY.id,
        DRAW_PRESENTATION_POLICY.version,
      ),
    ).rejects.toMatchObject({ messageKey: 'errors.policyLockedByAssignments' });
  });
});

describe('setting every chosen case with one deadline', () => {
  it('sets each claimed case, undated, with the class deadline', async () => {
    await setClassPolicy(
      lecturer,
      CLASS_ID,
      DRAW_PRESENTATION_POLICY.id,
      DRAW_PRESENTATION_POLICY.version,
    );
    await claim('CD-G1', 'CD-CASE-A');
    await claim('CD-G2', 'CD-CASE-B');
    const deadline = inDays(10);

    const outcome = await assignClaimedCases(lecturer, CLASS_ID, deadline);
    expect(outcome.created.sort()).toEqual(['CD-G1', 'CD-G2']);
    expect(outcome.withoutCase).toEqual(['CD-G3']);

    const assignments = await listAssignments(CLASS_ID);
    expect(assignments).toHaveLength(2);
    for (const assignment of assignments) {
      expect(assignment.presentationDate).toBeUndefined();
      expect(assignment.fixedDeadline).toBe(true);
      expect(assignment.submissionDeadline).toBe(deadline);
      expect(assignment.policyId).toBe(DRAW_PRESENTATION_POLICY.id);
    }

    // The claims now say they are scheduled, which stops them being released.
    const claims = await listClaims(CLASS_ID);
    expect(claims.every((item) => Boolean(item.assignmentId))).toBe(true);
  });

  it('can be pressed again: nothing twice, late choosers picked up, deadline moved', async () => {
    await claim('CD-G1', 'CD-CASE-A');
    await assignClaimedCases(lecturer, CLASS_ID, inDays(5));

    await claim('CD-G2', 'CD-CASE-B');
    const later = inDays(8);
    const outcome = await assignClaimedCases(lecturer, CLASS_ID, later);

    expect(outcome.created).toEqual(['CD-G2']);
    expect(outcome.deadlineMoved).toEqual(['CD-G1']);
    const assignments = await listAssignments(CLASS_ID);
    expect(assignments).toHaveLength(2);
    expect(new Set(assignments.map((item) => item.submissionDeadline))).toEqual(new Set([later]));

    const again = await assignClaimedCases(lecturer, CLASS_ID, later);
    expect(again.created).toEqual([]);
    expect(again.unchanged.sort()).toEqual(['CD-G1', 'CD-G2']);
  });

  it('two presses at once still set a group once', async () => {
    await claim('CD-G1', 'CD-CASE-A');
    const deadline = inDays(6);
    await Promise.all([
      assignClaimedCases(lecturer, CLASS_ID, deadline),
      assignClaimedCases(lecturer, CLASS_ID, deadline),
    ]);
    expect(await listAssignments(CLASS_ID)).toHaveLength(1);
  });

  it('does not move the deadline under a published mark', async () => {
    await claim('CD-G1', 'CD-CASE-A');
    const first = inDays(5);
    await assignClaimedCases(lecturer, CLASS_ID, first);
    const [assignment] = await listAssignments(CLASS_ID);
    await getDb().collection(COLLECTIONS.grades).doc('CD-GRADE').set({
      id: 'CD-GRADE',
      assignmentId: assignment!.id,
      classId: CLASS_ID,
      groupId: 'CD-G1',
      status: 'published',
    });

    const outcome = await assignClaimedCases(lecturer, CLASS_ID, inDays(9));
    expect(outcome.deadlineMoved).toEqual([]);
    expect((await listAssignments(CLASS_ID))[0]!.submissionDeadline).toBe(first);
    await getDb().collection(COLLECTIONS.grades).doc('CD-GRADE').delete();
  });

  it('skips a case that is not published, and refuses a past deadline', async () => {
    await claim('CD-G1', 'CD-CASE-DRAFT');
    const outcome = await assignClaimedCases(lecturer, CLASS_ID, inDays(4));
    expect(outcome.skipped).toEqual([{ groupId: 'CD-G1', reasonKey: 'errors.caseNotPublished' }]);
    expect(await listAssignments(CLASS_ID)).toHaveLength(0);

    await expect(assignClaimedCases(lecturer, CLASS_ID, inDays(-1))).rejects.toMatchObject({
      messageKey: 'errors.deadlineInPast',
    });
  });

  it('giving one group a date later keeps the class deadline', async () => {
    await claim('CD-G1', 'CD-CASE-A');
    const deadline = inDays(5);
    await assignClaimedCases(lecturer, CLASS_ID, deadline);
    const [assignment] = await listAssignments(CLASS_ID);

    const moved = await reschedulePresentation(
      lecturer,
      CLASS_ID,
      assignment!.id,
      inDays(12),
      'Nhóm được bốc thăm trình bày buổi này',
    );
    expect(moved.submissionDeadline).toBe(deadline);
  });
});

describe('handing in under the draw framework', () => {
  async function setUp() {
    await setClassPolicy(
      lecturer,
      CLASS_ID,
      DRAW_PRESENTATION_POLICY.id,
      DRAW_PRESENTATION_POLICY.version,
    );
    await claim('CD-G1', 'CD-CASE-A');
    await assignClaimedCases(lecturer, CLASS_ID, inDays(5));
    return (await listAssignments(CLASS_ID))[0]!;
  }

  it('takes a YouTube video and refuses any other link for the video', async () => {
    const assignment = await setUp();

    await expect(
      submitLink(student, 'CD-G1', {
        assignmentId: assignment.id,
        deliverableId: 'presentation-video',
        url: 'https://drive.google.com/file/d/abc/view',
      }),
    ).rejects.toMatchObject({ messageKey: 'errors.linkNotYoutube' });

    const video = await submitLink(student, 'CD-G1', {
      assignmentId: assignment.id,
      deliverableId: 'presentation-video',
      url: 'https://youtu.be/dQw4w9WgXcQ',
    });
    expect(video.isLate).toBe(false);

    // The presentation itself may be any https link: Google Slides, Canva…
    const deck = await submitLink(student, 'CD-G1', {
      assignmentId: assignment.id,
      deliverableId: 'slides-pdf',
      url: 'https://docs.google.com/presentation/d/xyz/edit',
    });
    expect(deck.fileName).toBe('docs.google.com');
  });

  it('a late optional document does not make the group late', async () => {
    const assignment = await setUp();
    const db = getDb();
    const base = {
      assignmentId: assignment.id,
      groupId: 'CD-G1',
      classId: CLASS_ID,
      submittedByUid: student.uid,
      submittedAt: new Date().toISOString(),
      sizeBytes: 0,
      versionNumber: 1,
      status: 'ready',
    };
    await db
      .collection(COLLECTIONS.submissions)
      .doc('CD-S1')
      .set({
        ...base,
        id: 'CD-S1',
        deliverableId: 'slides-pdf',
        fileName: 'docs.google.com',
        externalUrl: 'https://docs.google.com/presentation/d/xyz',
        isLate: false,
      });
    await db
      .collection(COLLECTIONS.submissions)
      .doc('CD-S2')
      .set({
        ...base,
        id: 'CD-S2',
        deliverableId: 'reference-list',
        fileName: 'example.com',
        externalUrl: 'https://example.com/refs',
        isLate: true,
      });
    expect(await groupSubmittedLate(assignment.id)).toBe(false);

    await db
      .collection(COLLECTIONS.submissions)
      .doc('CD-S3')
      .set({
        ...base,
        id: 'CD-S3',
        deliverableId: 'presentation-video',
        fileName: 'youtu.be',
        externalUrl: 'https://youtu.be/dQw4w9WgXcQ',
        isLate: true,
      });
    expect(await groupSubmittedLate(assignment.id)).toBe(true);
  });
});

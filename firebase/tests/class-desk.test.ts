import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * The lecturer's class home, against the real database: the four figures, the
 * list of what is waiting, and what falls due in the next fortnight.
 *
 * The list is only useful if it is right. A task that stays after the work is
 * done teaches the lecturer to ignore the list; one that never appears hides
 * exactly the kind of thing it exists for - groups that chose a case and are
 * still waiting for a deadline.
 */

process.env.GOOGLE_CLOUD_PROJECT ??= 'demo-casestudyhub';
process.env.FIREBASE_STORAGE_BUCKET ??= 'demo-casestudyhub.appspot.com';

const { getDb, classDesk, classMenuCounts, setProjectDeadline } =
  await import('@casestudyhub/core');
const { COLLECTIONS, DEFAULT_PRESENTATION_POLICY } = await import('@casestudyhub/shared');

const CLASS_ID = 'DESK-A01';
const GROUP_A = 'DESK-G1';
const GROUP_B = 'DESK-G2';
const CASE_ID = 'DESK-CS1';
const ASSIGNMENT = 'DESK-AS1';

const policy = DEFAULT_PRESENTATION_POLICY;
const required = policy.deliverables.filter((item) => item.required);
const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const lecturer = { uid: 'desk_lecturer', email: 'gv@x.edu.vn', role: 'lecturer' as const };

async function seedClass(caseSelection: 'lecturer_assigns' | 'groups_choose') {
  await getDb()
    .collection(COLLECTIONS.classes)
    .doc(CLASS_ID)
    .set({
      id: CLASS_ID,
      classCode: 'DESK01',
      className: 'Lop thu',
      courseId: 'DESK-C1',
      semester: '2026.1',
      lecturerUid: lecturer.uid,
      lecturerIds: [lecturer.uid],
      presentationPolicyId: policy.id,
      presentationPolicyVersion: policy.version,
      status: 'active',
      caseSelection,
      ...(caseSelection === 'groups_choose' ? { caseSelectionDeadline: inDays(3) } : {}),
    });
}

async function seedGroup(groupId: string, groupName: string, memberCount: number) {
  await getDb().collection(COLLECTIONS.groups).doc(groupId).set({
    id: groupId,
    groupCode: groupId,
    groupName,
    classId: CLASS_ID,
    maxMembers: 5,
    memberCount,
    formationMode: 'lecturer_assignment',
    locked: false,
    status: 'forming',
  });
}

async function enrol(
  uid: string,
  groupId: string | null,
  status: 'active' | 'pending' = 'active',
  withAccount = true,
) {
  const db = getDb();
  await db
    .collection(COLLECTIONS.classEnrollments)
    .doc(`${CLASS_ID}__${uid}`)
    .set({
      id: `${CLASS_ID}__${uid}`,
      classId: CLASS_ID,
      ...(withAccount ? { studentUid: uid } : {}),
      studentId: uid.toUpperCase(),
      fullName: uid,
      email: `${uid}@x.edu.vn`,
      status,
      joinedVia: 'class_code',
    });
  if (!groupId) return;
  await db
    .collection(COLLECTIONS.groupMembers)
    .doc(`${CLASS_ID}__${uid}`)
    .set({
      id: `${CLASS_ID}__${uid}`,
      classId: CLASS_ID,
      groupId,
      studentUid: uid,
      studentId: uid.toUpperCase(),
      fullName: uid,
      roleIds: [],
      isLeader: false,
    });
}

async function claim(groupId: string, assignmentId?: string) {
  const id = `${CLASS_ID}__${CASE_ID}__${groupId}`;
  await getDb()
    .collection(COLLECTIONS.caseClaims)
    .doc(id)
    .set({
      id,
      classId: CLASS_ID,
      caseStudyId: CASE_ID,
      groupId,
      claimedByUid: `${groupId}_student`,
      claimedByName: 'Sinh vien',
      claimedAt: new Date().toISOString(),
      slot: 1,
      ...(assignmentId ? { assignmentId } : {}),
    });
}

async function seedAssignment(groupId: string, deadlineInDays: number) {
  await getDb()
    .collection(COLLECTIONS.assignments)
    .doc(ASSIGNMENT)
    .set({
      id: ASSIGNMENT,
      classId: CLASS_ID,
      groupId,
      caseStudyId: CASE_ID,
      caseVersionId: 'v1',
      policyId: policy.id,
      policyVersion: policy.version,
      rubricVersion: policy.rubric.version,
      presentationDate: inDays(deadlineInDays + 1),
      submissionDeadline: inDays(deadlineInDays),
      status: 'submission_open',
    });
}

async function handInEverything(groupId: string) {
  let index = 0;
  for (const deliverable of required) {
    index += 1;
    await getDb()
      .collection(COLLECTIONS.submissions)
      .doc(`${ASSIGNMENT}__S${index}`)
      .set({
        id: `${ASSIGNMENT}__S${index}`,
        assignmentId: ASSIGNMENT,
        groupId,
        deliverableId: deliverable.id,
        submittedByUid: 'desk_a',
        submittedAt: new Date().toISOString(),
        fileName: `${deliverable.id}.pdf`,
        contentType: 'application/pdf',
        sizeBytes: 100,
        storagePath: `x/${deliverable.id}.pdf`,
        versionNumber: 1,
        isLate: false,
        status: 'ready',
      });
  }
}

async function wipe() {
  const db = getDb();
  const jobs = [
    db.collection(COLLECTIONS.classes).where('courseId', '==', 'DESK-C1').get(),
    db.collection(COLLECTIONS.groups).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.classEnrollments).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.groupMembers).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.assignments).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.caseClaims).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.presentationSessions).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.submissions).where('assignmentId', '==', ASSIGNMENT).get(),
  ];
  for (const snapshot of await Promise.all(jobs)) {
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
  }
  await db.collection(COLLECTIONS.classProjects).doc(CLASS_ID).delete();
  await db.collection(COLLECTIONS.lecturerAssessments).doc(ASSIGNMENT).delete();
}

const kinds = (desk: Awaited<ReturnType<typeof classDesk>>) => desk!.tasks.map((task) => task.kind);

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('These tests must run against the emulator, never a real project.');
  }
});

beforeEach(wipe);
afterAll(wipe);

describe("the lecturer's class home", () => {
  it('asks for the class list first in a class with nobody on it', async () => {
    await seedClass('lecturer_assigns');

    const desk = await classDesk(CLASS_ID);
    expect(kinds(desk)).toEqual(['importRoster']);
    expect(desk!.students).toEqual({ joined: 0, expected: 0, waiting: 0, ungrouped: 0 });
    expect(desk!.project).toBeNull();
    expect(desk!.upcoming).toEqual([]);
  });

  it('asks for groups once students have joined and there are none', async () => {
    await seedClass('lecturer_assigns');
    await enrol('desk_a', null);
    // On the imported list, no account yet: counted as expected, not joined.
    await enrol('desk_b', null, 'active', false);

    const desk = await classDesk(CLASS_ID);
    expect(kinds(desk)).toEqual(['createGroups']);
    expect(desk!.students).toMatchObject({ joined: 1, expected: 2 });
    // Nobody can be placed before there is a group, so the menu stays quiet.
    expect((await classMenuCounts(CLASS_ID)).students).toBe(0);
  });

  it('counts join requests and students without a group, in the list and the menu', async () => {
    await seedClass('lecturer_assigns');
    await seedGroup(GROUP_A, 'Nhom 1', 1);
    await enrol('desk_a', GROUP_A);
    await enrol('desk_b', null);
    await enrol('desk_c', null, 'pending');

    const desk = await classDesk(CLASS_ID);
    expect(desk!.tasks).toEqual(
      expect.arrayContaining([
        { kind: 'approveJoin', section: 'students', count: 1 },
        { kind: 'placeStudents', section: 'students', count: 1 },
        { kind: 'casesToAssign', section: 'cases', count: 1 },
        { kind: 'openProject', section: 'project' },
      ]),
    );
    expect(await classMenuCounts(CLASS_ID)).toEqual({
      joined: 2,
      expected: 3,
      students: 2,
      cases: 0,
    });
  });

  it('shows chosen cases waiting for a deadline until the lecturer confirms them', async () => {
    await seedClass('groups_choose');
    await seedGroup(GROUP_A, 'Nhom 1', 1);
    await seedGroup(GROUP_B, 'Nhom 2', 1);
    await enrol('desk_a', GROUP_A);
    await enrol('desk_b', GROUP_B);
    await claim(GROUP_A);

    let desk = await classDesk(CLASS_ID);
    expect(desk!.tasks).toEqual(
      expect.arrayContaining([
        { kind: 'confirmClaims', section: 'cases', count: 1 },
        { kind: 'groupsToChoose', section: 'cases', count: 1 },
      ]),
    );
    expect((await classMenuCounts(CLASS_ID)).cases).toBe(1);
    expect(desk!.upcoming.map((item) => item.kind)).toContain('caseChoiceDeadline');

    // Confirmed: the claim now carries its assignment, and the task is gone.
    await seedAssignment(GROUP_A, 7);
    await claim(GROUP_A, ASSIGNMENT);
    desk = await classDesk(CLASS_ID);
    expect(kinds(desk)).not.toContain('confirmClaims');
    expect((await classMenuCounts(CLASS_ID)).cases).toBe(0);
  });

  it('asks for marking once a group has handed in everything, and lists what falls due', async () => {
    await seedClass('lecturer_assigns');
    await seedGroup(GROUP_A, 'Nhom 1', 1);
    await enrol('desk_a', GROUP_A);
    await seedAssignment(GROUP_A, 5);
    await handInEverything(GROUP_A);

    const desk = await classDesk(CLASS_ID);
    expect(desk!.cases).toEqual({ groups: 1, complete: 1, presented: 0 });
    expect(desk!.tasks).toEqual(
      expect.arrayContaining([{ kind: 'toMark', section: 'tracking', count: 1 }]),
    );
    expect(desk!.upcoming).toEqual([
      expect.objectContaining({ kind: 'caseDeadline', groups: 1, section: 'cases' }),
      expect.objectContaining({ kind: 'presentation', groupName: 'Nhom 1' }),
    ]);
  });

  it('leaves out what falls due after the next fortnight', async () => {
    await seedClass('lecturer_assigns');
    await seedGroup(GROUP_A, 'Nhom 1', 1);
    await enrol('desk_a', GROUP_A);
    await seedAssignment(GROUP_A, 20);

    const desk = await classDesk(CLASS_ID);
    expect(desk!.upcoming).toEqual([]);
  });

  it('shows the group project once it is set, and stops asking for it', async () => {
    await seedClass('lecturer_assigns');
    await seedGroup(GROUP_A, 'Nhom 1', 1);
    await enrol('desk_a', GROUP_A);
    await setProjectDeadline(
      lecturer,
      CLASS_ID,
      inDays(10),
      'Final week of the course, as announced.',
      'ecom-app',
    );

    const desk = await classDesk(CLASS_ID);
    expect(kinds(desk)).not.toContain('openProject');
    expect(desk!.project).toMatchObject({ groups: 1, complete: 0 });
    expect(desk!.upcoming.map((item) => item.kind)).toEqual(['projectDeadline']);
  });

  it('answers nothing for a class that does not exist', async () => {
    expect(await classDesk('DESK-NOPE')).toBeNull();
  });
});

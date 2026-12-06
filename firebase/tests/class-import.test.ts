import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * The class list imported in one step, sign-in with a student code, and the
 * reset e-mail - against the real Auth and Firestore emulators.
 *
 * What matters most here is what the import refuses to do: give an existing
 * account a new password, merge two accounts, readmit a removed student, or
 * change a group's case. And that the same student reaches the same account
 * whether they come from the list, from Moodle or from the sign-in page.
 */

process.env.GOOGLE_CLOUD_PROJECT ??= 'demo-casestudyhub';
process.env.FIREBASE_STORAGE_BUCKET ??= 'demo-casestudyhub.appspot.com';
process.env.LTI_ENABLED = 'true';
process.env.LTI_HUB_URL = 'https://hub.example.test';
process.env.LTI_TENANTS = 'aiedu2026';

const {
  getDb,
  getAdminAuth,
  importClassList,
  listGroups,
  listMembers,
  listClaims,
  handleLtiLaunch,
  ltiContextKey,
  signInWithStudentId,
  requestPasswordReset,
  createImportedStudentAccount,
} = await import('@casestudyhub/core');
const { COLLECTIONS, DEFAULT_PRESENTATION_POLICY, parseClassList } =
  await import('@casestudyhub/shared');

const RUN = Date.now().toString().slice(-6);
const CLASS_ID = 'CI-CLASS';
const COURSE_ID = 'CI-COURSE';
const CASE_A = 'CI-CASE-A';
const CASE_B = 'CI-CASE-B';
const API_KEY = 'demo-key';
const PROJECT = process.env.GOOGLE_CLOUD_PROJECT;
const lecturer = { uid: `ci_lecturer_${RUN}`, email: 'ci.gv@x.edu.vn', role: 'lecturer' as const };

const code = (n: number) => `CI${RUN}${n}`;
const mail = (n: number) => `ci${RUN}.${n}@ftu.edu.vn`;

function list(rows: string[][], header = ['MSSV', 'Họ tên', 'Email', 'Nhóm', 'Case']) {
  return [header, ...rows].map((row) => row.join('\t')).join('\n');
}

async function run(content: string, options: { dryRun?: boolean; createAccounts?: boolean } = {}) {
  const parsed = parseClassList(content);
  expect(parsed.problems).toEqual([]);
  return importClassList(lecturer, CLASS_ID, parsed.rows, options);
}

async function seed() {
  const db = getDb();
  const policy = DEFAULT_PRESENTATION_POLICY;
  await db
    .collection(COLLECTIONS.classes)
    .doc(CLASS_ID)
    .set({
      id: CLASS_ID,
      classCode: 'CI01',
      className: 'ECOM OCT test',
      courseId: COURSE_ID,
      semesterId: 'CI-S',
      lecturerIds: [lecturer.uid],
      language: 'vi',
      presentationPolicyId: policy.id,
      presentationPolicyVersion: policy.version,
      joinMode: 'code',
      caseSelection: 'groups_choose',
      // Closed for groups: the lecturer's import must still record the case.
      caseSelectionDeadline: '2020-01-01T00:00:00.000Z',
      groupsPerCase: 1,
      studentCount: 0,
      status: 'active',
    });
  for (const [id, number] of [
    ['CI-G1', 1],
    ['CI-G2', 2],
  ] as const) {
    await db
      .collection(COLLECTIONS.groups)
      .doc(id)
      .set({
        id,
        groupCode: `G0${number}`,
        groupName: `Group ${number}`,
        classId: CLASS_ID,
        maxMembers: 2,
        memberCount: 0,
        formationMode: 'lecturer_assignment',
        locked: false,
        status: 'forming',
      });
  }
  for (const id of [CASE_A, CASE_B]) {
    await db.collection(COLLECTIONS.caseStudies).doc(id).set({
      id,
      caseCode: id,
      title: id,
      courseId: COURSE_ID,
      language: 'vi',
      status: 'published',
      currentVersionId: 'v1',
    });
  }
}

async function wipe() {
  const db = getDb();
  const auth = getAdminAuth();
  for (let n = 0; n < 10; n += 1) {
    const user = await auth.getUserByEmail(mail(n)).catch(() => null);
    if (user) {
      await auth.deleteUser(user.uid);
      await db.collection(COLLECTIONS.users).doc(user.uid).delete();
    }
    await db.collection(COLLECTIONS.studentIdIndex).doc(code(n).toUpperCase()).delete();
  }
  const jobs = [
    db.collection(COLLECTIONS.caseClaims).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.classEnrollments).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.groupMembers).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.groups).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.caseStudies).where('courseId', '==', COURSE_ID).get(),
    db.collection(COLLECTIONS.auditLogs).where('actorUid', '==', lecturer.uid).get(),
    db.collection(COLLECTIONS.ltiContexts).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.ltiActivities).where('classId', '==', CLASS_ID).get(),
    db.collection('rateLimits').get(),
  ];
  for (const snapshot of await Promise.all(jobs)) {
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
  }
  await db.collection(COLLECTIONS.ltiUsers).doc(`ci-hub-${RUN}`).delete();
  await db.collection(COLLECTIONS.classes).doc(CLASS_ID).delete();
}

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('These tests must run against the emulator, never a real project.');
  }
});

beforeEach(async () => {
  await wipe();
  await seed();
});

afterAll(wipe);

const firstList = () =>
  list([
    [code(1), 'Nguyễn Văn An', mail(1), 'Nhóm 1', CASE_A],
    [code(2), 'Trần Thị Bình', mail(2), '1', ''],
    [code(3), 'Lê Văn Cường', mail(3), 'G02', CASE_B],
    [code(4), 'Phạm Thị Dung', mail(4), '3', ''],
  ]);

describe('the class list, previewed', () => {
  it('says what would happen and writes nothing', async () => {
    const outcome = await run(firstList(), { dryRun: true });

    expect(outcome.problems).toEqual([]);
    expect(outcome.rows.map((row) => row.account)).toEqual([
      'created',
      'created',
      'created',
      'created',
    ]);
    expect(outcome.rows.every((row) => !row.temporaryPassword)).toBe(true);
    expect(outcome.groupsCreated).toEqual(['Group 3']);
    expect(outcome.rows.find((row) => row.studentId === code(1))?.caseChange).toBe('claimed');

    expect(
      await getAdminAuth()
        .getUserByEmail(mail(1))
        .catch(() => null),
    ).toBeNull();
    expect(await listGroups(CLASS_ID)).toHaveLength(2);
    expect(await listClaims(CLASS_ID)).toHaveLength(0);
  });
});

describe('the class list, imported', () => {
  it('makes accounts, lets them in, places them and records the cases', async () => {
    const outcome = await run(firstList());
    expect(outcome.problems).toEqual([]);

    // Every new account has a temporary password, shown once, owed a change.
    for (const row of outcome.rows) {
      expect(row.account).toBe('created');
      expect(row.temporaryPassword).toMatch(/^[A-Za-z]{8}\d{3}$/);
      expect(row.enrolment).toBe('added');
      const user = await getAdminAuth().getUserByEmail(row.email);
      expect(user.customClaims?.mustChangePassword).toBe(true);
    }

    const enrolments = await getDb()
      .collection(COLLECTIONS.classEnrollments)
      .where('classId', '==', CLASS_ID)
      .get();
    expect(enrolments.docs.map((doc) => doc.get('status'))).toEqual([
      'active',
      'active',
      'active',
      'active',
    ]);
    expect(
      (await getDb().collection(COLLECTIONS.classes).doc(CLASS_ID).get()).get('studentCount'),
    ).toBe(4);

    const groups = await listGroups(CLASS_ID);
    expect(groups.map((group) => [group.groupName, group.memberCount])).toEqual([
      ['Group 1', 2],
      ['Group 2', 1],
      ['Group 3', 1],
    ]);

    const claims = await listClaims(CLASS_ID);
    expect(claims.map((claim) => [claim.groupId, claim.caseStudyId]).sort()).toEqual([
      ['CI-G1', CASE_A],
      ['CI-G2', CASE_B],
    ]);

    const log = await getDb()
      .collection(COLLECTIONS.auditLogs)
      .where('actorUid', '==', lecturer.uid)
      .get();
    const entry = log.docs.map((doc) => doc.data()).find((e) => e.action === 'class.list_imported');
    expect(entry?.after).toMatchObject({ rows: 4, accountsCreated: 4, grouped: 4 });
    // The passwords are nowhere in the log.
    expect(JSON.stringify(entry)).not.toMatch(/[A-Za-z]{8}\d{3}/);
  });

  it('leaves everything alone when the same list comes in twice', async () => {
    await run(firstList());
    const before = (await getAdminAuth().getUserByEmail(mail(1))).tokensValidAfterTime;

    const again = await run(firstList());

    expect(again.problems).toEqual([]);
    expect(again.rows.map((row) => row.account)).toEqual([
      'existing',
      'existing',
      'existing',
      'existing',
    ]);
    expect(again.rows.every((row) => !row.temporaryPassword)).toBe(true);
    expect(again.rows.map((row) => row.enrolment)).toEqual([
      'already',
      'already',
      'already',
      'already',
    ]);
    expect(again.rows.map((row) => row.groupChange)).toEqual([
      'unchanged',
      'unchanged',
      'unchanged',
      'unchanged',
    ]);
    expect(again.groupsCreated).toEqual([]);
    // Nobody arrived, so no group needed more room.
    expect(again.groupsResized).toEqual([]);
    expect((await getAdminAuth().getUserByEmail(mail(1))).tokensValidAfterTime).toBe(before);
    expect(
      (await getDb().collection(COLLECTIONS.classes).doc(CLASS_ID).get()).get('studentCount'),
    ).toBe(4);
  });

  it('moves a student whose group changed, and makes room for them', async () => {
    await run(firstList());

    const outcome = await run(list([[code(1), 'Nguyễn Văn An', mail(1), '2', '']]));

    expect(outcome.rows[0]?.groupChange).toBe('moved');
    // Group 2 had one member and room for two: nothing to resize.
    expect(outcome.groupsResized).toEqual([]);
    const members = await listMembers(CLASS_ID);
    const an = members.find((member) => member.studentId === code(1));
    expect(an?.groupId).toBe('CI-G2');
  });

  it('raises a group size when the list puts more people in it', async () => {
    const outcome = await run(
      list([
        [code(1), 'An Le', mail(1), '1', ''],
        [code(2), 'Binh Tran', mail(2), '1', ''],
        [code(3), 'Cuong Pham', mail(3), '1', ''],
      ]),
    );
    expect(outcome.problems).toEqual([]);
    expect(outcome.groupsResized).toEqual([{ group: 'Group 1', from: 2, to: 3 }]);
    const groupOne = (await listGroups(CLASS_ID)).find((group) => group.id === 'CI-G1');
    expect(groupOne?.memberCount).toBe(3);
  });

  it('keeps the case a group already holds', async () => {
    await run(firstList());
    const outcome = await run(list([[code(1), 'Nguyễn Văn An', mail(1), '1', CASE_B]]));

    expect(outcome.rows[0]?.notes).toContainEqual({
      messageKey: 'importNotes.groupHasOtherCase',
      value: CASE_A,
    });
    const claims = await listClaims(CLASS_ID);
    expect(claims.find((claim) => claim.groupId === 'CI-G1')?.caseStudyId).toBe(CASE_A);
  });

  it('reports a case code the class does not have', async () => {
    const outcome = await run(list([[code(1), 'An Le', mail(1), '1', 'NO-SUCH-CASE']]));
    expect(outcome.problems).toContainEqual(
      expect.objectContaining({ messageKey: 'errors.importCaseNotFound', value: 'NO-SUCH-CASE' }),
    );
  });

  it('holds places, without accounts, when asked not to make any', async () => {
    const outcome = await run(list([[code(1), 'An Le', mail(1), '1', '']]), {
      createAccounts: false,
    });
    expect(outcome.rows[0]).toMatchObject({ account: 'none', enrolment: 'pending' });
    expect(outcome.rows[0]?.notes).toContainEqual({ messageKey: 'importNotes.noAccountNoGroup' });
    expect(
      await getAdminAuth()
        .getUserByEmail(mail(1))
        .catch(() => null),
    ).toBeNull();
  });
});

describe('what the import refuses', () => {
  it('will not join a student code and an e-mail that are two accounts', async () => {
    await createImportedStudentAccount({ studentId: code(1), fullName: 'An Le', email: mail(1) });
    await createImportedStudentAccount({
      studentId: code(2),
      fullName: 'Binh Tran',
      email: mail(2),
    });

    const outcome = await run(list([[code(1), 'An Le', mail(2), '1', '']]));

    expect(outcome.rows).toHaveLength(0);
    expect(outcome.problems).toContainEqual(
      expect.objectContaining({ messageKey: 'errors.importCodeAndEmailTwoAccounts' }),
    );
  });

  it('will not take an address held under another student code', async () => {
    await createImportedStudentAccount({ studentId: code(5), fullName: 'An Le', email: mail(1) });

    const outcome = await run(list([[code(1), 'An Le', mail(1), '1', '']]));

    expect(outcome.problems).toContainEqual(
      expect.objectContaining({
        messageKey: 'errors.importEmailHasOtherStudentId',
        value: code(5),
      }),
    );
  });

  it('will not readmit a student the lecturer removed', async () => {
    await run(list([[code(1), 'An Le', mail(1), '', '']]));
    const ref = getDb()
      .collection(COLLECTIONS.classEnrollments)
      .doc(`${CLASS_ID}__${code(1).toUpperCase()}`);
    await ref.update({ status: 'removed' });

    const outcome = await run(list([[code(1), 'An Le', mail(1), '1', '']]));

    expect(outcome.problems).toContainEqual(
      expect.objectContaining({ messageKey: 'errors.importSkippedRemoved' }),
    );
    expect((await ref.get()).get('status')).toBe('removed');
  });
});

describe('a removed place with no account behind it', () => {
  it('stays removed, and no account is made for it', async () => {
    await run(list([[code(6), 'Giang Vo', mail(6), '', '']]), { createAccounts: false });
    await getDb()
      .collection(COLLECTIONS.classEnrollments)
      .doc(`${CLASS_ID}__${code(6).toUpperCase()}`)
      .update({ status: 'removed' });

    const outcome = await run(list([[code(6), 'Giang Vo', mail(6), '1', '']]));

    expect(outcome.problems).toContainEqual(
      expect.objectContaining({ messageKey: 'errors.importSkippedRemoved' }),
    );
    expect(
      await getAdminAuth()
        .getUserByEmail(mail(6))
        .catch(() => null),
    ).toBeNull();
  });
});

describe('one student, three ways in', () => {
  it('signs in with the student code and the temporary password', async () => {
    const outcome = await run(list([[code(1), 'An Le', mail(1), '1', '']]));
    const password = outcome.rows[0]!.temporaryPassword!;

    const idToken = await signInWithStudentId(code(1).toLowerCase(), password, API_KEY);
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    expect(decoded.email).toBe(mail(1));
  });

  it('gives a wrong password and an unknown code the same answer', async () => {
    await run(list([[code(1), 'An Le', mail(1), '1', '']]));

    await expect(signInWithStudentId(code(1), 'wrongPass123', API_KEY)).rejects.toThrow(
      /wrongCredentials/,
    );
    await expect(signInWithStudentId('NOBODY999', 'wrongPass123', API_KEY)).rejects.toThrow(
      /wrongCredentials/,
    );
  });

  it('lands a Moodle launch with the same e-mail on the imported account', async () => {
    const outcome = await run(list([[code(1), 'Nguyễn Văn An', mail(1), '1', '']]));
    const uid = (await getAdminAuth().getUserByEmail(mail(1))).uid;

    const contextKey = ltiContextKey({
      tenantId: 'aiedu2026',
      issuer: 'https://moodle.ci.test',
      contextId: 'ci-course',
    });
    await getDb().collection(COLLECTIONS.ltiContexts).doc(contextKey).set({
      key: contextKey,
      classId: CLASS_ID,
      tenantId: 'aiedu2026',
      issuer: 'https://moodle.ci.test',
      contextId: 'ci-course',
    });

    const result = await handleLtiLaunch({
      ticketId: 't',
      hubUserId: `ci-hub-${RUN}`,
      tenantId: 'aiedu2026',
      gameId: 'casestudyhub',
      platform: { issuer: 'https://moodle.ci.test', deploymentId: 'd1' },
      ltiSub: 'sub-ci',
      name: 'Nguyễn Văn An',
      email: mail(1).toUpperCase(),
      username: code(1),
      role: 'learner',
      context: { id: 'ci-course', title: 'ECOM OCT', label: 'ECOM' },
      resourceLink: { id: 'res-ci', title: 'Vào lớp' },
      activity: 'class',
      launchId: 'l1',
    } as Parameters<typeof handleLtiLaunch>[0]);

    // The custom token is for the imported account, and says it came from Moodle.
    const payload = JSON.parse(
      Buffer.from(result.customToken.split('.')[1]!, 'base64url').toString('utf8'),
    ) as { uid: string; claims?: { viaLms?: boolean } };
    expect(payload.uid).toBe(uid);
    expect(payload.claims?.viaLms).toBe(true);
    expect(result.next).toBe(`/classes/${CLASS_ID}`);
    expect(outcome.rows[0]?.account).toBe('created');
  });

  it('e-mails a reset link for a student code, and stays quiet for nobody', async () => {
    await run(list([[code(1), 'An Le', mail(1), '1', '']]));

    await requestPasswordReset(code(1), API_KEY);
    await requestPasswordReset('NOBODY999', API_KEY);
    await requestPasswordReset('nobody@nowhere.test', API_KEY);

    const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    const response = await fetch(`http://${host}/emulator/v1/projects/${PROJECT}/oobCodes`);
    const { oobCodes } = (await response.json()) as {
      oobCodes: { email: string; requestType: string }[];
    };
    const mine = oobCodes.filter((entry) => entry.email === mail(1));
    expect(mine.some((entry) => entry.requestType === 'PASSWORD_RESET')).toBe(true);
    expect(oobCodes.some((entry) => entry.email === 'nobody@nowhere.test')).toBe(false);
  });
});

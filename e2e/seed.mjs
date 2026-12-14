/**
 * Seeds the Firebase Emulator with the one account the smoke test cannot create
 * for itself: the first administrator. Everything else in the test is created
 * through the interface, the way a real user would.
 */
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT ?? 'demo-casestudyhub';

if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Refusing to seed: no emulator host set. This must never touch a real project.');
  process.exit(1);
}

const app = initializeApp({ projectId: PROJECT_ID }, 'e2e-seed');
const auth = getAuth(app);
const db = getFirestore(app);

const ADMIN = {
  email: 'admin@e2e.test',
  password: 'e2eAdmin2026',
  fullName: 'E2E Administrator',
};

const record = await auth.createUser({
  email: ADMIN.email,
  password: ADMIN.password,
  displayName: ADMIN.fullName,
});

await auth.setCustomUserClaims(record.uid, { role: 'admin', preferredLanguage: 'en' });

await db.collection('users').doc(record.uid).set({
  uid: record.uid,
  fullName: ADMIN.fullName,
  email: ADMIN.email,
  globalRole: 'admin',
  preferredLanguage: 'en',
  status: 'active',
  createdAt: FieldValue.serverTimestamp(),
  updatedAt: FieldValue.serverTimestamp(),
});

console.log(`Seeded administrator ${ADMIN.email} (${record.uid})`);

/**
 * Four more students. Three of them fill the presenting group to the four
 * members the course framework requires before roles may be allocated; the
 * fourth sits in the audience, because the question wall only means anything
 * when somebody in the room is not in the group being asked. The first student
 * still registers through the interface - that path needs covering too.
 */
for (const index of [2, 3, 4, 5]) {
  const student = {
    studentId: `SVSEED${index}`,
    email: `student${index}@e2e.test`,
    password: 'student2026',
    fullName: `Seeded Student ${index}`,
  };

  const created = await auth.createUser({
    email: student.email,
    password: student.password,
    displayName: student.fullName,
  });
  await auth.setCustomUserClaims(created.uid, { role: 'student', preferredLanguage: 'en' });

  await db.collection('users').doc(created.uid).set({
    uid: created.uid,
    studentId: student.studentId,
    fullName: student.fullName,
    email: student.email,
    globalRole: 'student',
    preferredLanguage: 'en',
    status: 'active',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await db.collection('studentIdIndex').doc(student.studentId).set({
    uid: created.uid,
    studentId: student.studentId,
    createdAt: FieldValue.serverTimestamp(),
  });

  console.log(`Seeded student ${student.email}`);
}

/**
 * A class that draws its presenting groups by lot (plan 06/12/2026, part B),
 * apart from the class the rest of the suite builds, so switching its
 * framework cannot change what any earlier test sees. One group has chosen
 * its case and nothing is set yet: what the lecturer finds the week the
 * groups have chosen and the first draw is coming.
 */
const DRAW = {
  classId: 'E2E-DRAW-CLASS',
  classCode: 'E2E-DRAW',
  courseId: 'E2E-DRAW-COURSE',
  groupId: 'E2E-DRAW-G1',
  caseId: 'E2E-DRAW-CASE',
  student: {
    studentId: 'SVDRAW6',
    email: 'student6@e2e.test',
    password: 'student2026',
    fullName: 'Draw Class Student',
  },
};

const drawStudent = await auth.createUser({
  email: DRAW.student.email,
  password: DRAW.student.password,
  displayName: DRAW.student.fullName,
});
await auth.setCustomUserClaims(drawStudent.uid, { role: 'student', preferredLanguage: 'en' });
await db.collection('users').doc(drawStudent.uid).set({
  uid: drawStudent.uid,
  studentId: DRAW.student.studentId,
  fullName: DRAW.student.fullName,
  email: DRAW.student.email,
  globalRole: 'student',
  preferredLanguage: 'en',
  status: 'active',
  createdAt: FieldValue.serverTimestamp(),
  updatedAt: FieldValue.serverTimestamp(),
});
await db.collection('studentIdIndex').doc(DRAW.student.studentId).set({
  uid: drawStudent.uid,
  studentId: DRAW.student.studentId,
  createdAt: FieldValue.serverTimestamp(),
});

await db
  .collection('classes')
  .doc(DRAW.classId)
  .set({
    id: DRAW.classId,
    classCode: DRAW.classCode,
    className: 'Draw by lot class',
    courseId: DRAW.courseId,
    semesterId: 'E2E-DRAW-SEM',
    lecturerIds: ['e2e-draw-lecturer'],
    language: 'en',
    presentationPolicyId: 'ecom-2026-standard',
    presentationPolicyVersion: '2026.1',
    joinMode: 'code',
    caseSelection: 'groups_choose',
    groupsPerCase: 1,
    studentCount: 1,
    status: 'active',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
await db
  .collection('classEnrollments')
  .doc(`${DRAW.classId}__${DRAW.student.studentId}`)
  .set({
    id: `${DRAW.classId}__${DRAW.student.studentId}`,
    classId: DRAW.classId,
    studentId: DRAW.student.studentId,
    studentUid: drawStudent.uid,
    fullName: DRAW.student.fullName,
    email: DRAW.student.email,
    status: 'active',
    joinedVia: 'import',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
for (const [id, name, count] of [
  [DRAW.groupId, 'Draw Group 1', 1],
  ['E2E-DRAW-G2', 'Draw Group 2', 0],
]) {
  await db
    .collection('groups')
    .doc(id)
    .set({
      id,
      groupCode: id.slice(-2),
      groupName: name,
      classId: DRAW.classId,
      maxMembers: 6,
      memberCount: count,
      formationMode: 'lecturer_assignment',
      locked: false,
      status: 'forming',
    });
}
await db
  .collection('groupMembers')
  .doc(`${DRAW.classId}__${drawStudent.uid}`)
  .set({
    id: `${DRAW.classId}__${drawStudent.uid}`,
    groupId: DRAW.groupId,
    classId: DRAW.classId,
    studentUid: drawStudent.uid,
    studentId: DRAW.student.studentId,
    fullName: DRAW.student.fullName,
    roleIds: [],
    isLeader: false,
  });
await db.collection('caseStudies').doc(DRAW.caseId).set({
  id: DRAW.caseId,
  caseCode: 'DRAW01',
  title: 'Shopee Vietnam',
  courseId: DRAW.courseId,
  language: 'en',
  status: 'published',
  currentVersionId: 'v1',
  attachments: [],
});
await db
  .collection('caseClaims')
  .doc(`${DRAW.classId}__${DRAW.caseId}`)
  .set({
    id: `${DRAW.classId}__${DRAW.caseId}`,
    classId: DRAW.classId,
    caseStudyId: DRAW.caseId,
    groupId: DRAW.groupId,
    claimedByUid: drawStudent.uid,
    claimedByName: DRAW.student.fullName,
    claimedAt: new Date().toISOString(),
    slot: 1,
  });

// A question an earlier cohort asked about the same case. The draw class asks
// nothing on the app before a student is called on to answer (plan
// 14/12/2026), so the call falls back on this one.
await db.collection('questions').doc('E2E-OLD-SESSION__e2e_old_student').set({
  id: 'E2E-OLD-SESSION__e2e_old_student',
  kind: 'case_study',
  caseStudyId: DRAW.caseId,
  sessionId: 'E2E-OLD-SESSION',
  classId: 'E2E-OLD-CLASS',
  groupId: 'E2E-OLD-GROUP',
  askedByUid: 'e2e_old_student',
  askedByName: 'Earlier Cohort Student',
  askedByStudentId: 'SVOLD1',
  category: 'critical',
  text: 'Why did Shopee subsidise shipping instead of cutting its commission?',
  status: 'submitted',
});

// The audience: a student of the second group, who asks and scores while the
// first group presents (plan 06/12/2026, parts C and D).
const audienceStudent = {
  studentId: 'SVDRAW7',
  email: 'student7@e2e.test',
  password: 'student2026',
  fullName: 'Draw Class Audience',
};
const drawAudience = await auth.createUser({
  email: audienceStudent.email,
  password: audienceStudent.password,
  displayName: audienceStudent.fullName,
});
await auth.setCustomUserClaims(drawAudience.uid, { role: 'student', preferredLanguage: 'en' });
await db.collection('users').doc(drawAudience.uid).set({
  uid: drawAudience.uid,
  studentId: audienceStudent.studentId,
  fullName: audienceStudent.fullName,
  email: audienceStudent.email,
  globalRole: 'student',
  preferredLanguage: 'en',
  status: 'active',
  createdAt: FieldValue.serverTimestamp(),
  updatedAt: FieldValue.serverTimestamp(),
});
await db.collection('studentIdIndex').doc(audienceStudent.studentId).set({
  uid: drawAudience.uid,
  studentId: audienceStudent.studentId,
  createdAt: FieldValue.serverTimestamp(),
});
await db
  .collection('classEnrollments')
  .doc(`${DRAW.classId}__${audienceStudent.studentId}`)
  .set({
    id: `${DRAW.classId}__${audienceStudent.studentId}`,
    classId: DRAW.classId,
    studentId: audienceStudent.studentId,
    studentUid: drawAudience.uid,
    fullName: audienceStudent.fullName,
    email: audienceStudent.email,
    status: 'active',
    joinedVia: 'import',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
await db
  .collection('groupMembers')
  .doc(`${DRAW.classId}__${drawAudience.uid}`)
  .set({
    id: `${DRAW.classId}__${drawAudience.uid}`,
    groupId: 'E2E-DRAW-G2',
    classId: DRAW.classId,
    studentUid: drawAudience.uid,
    studentId: audienceStudent.studentId,
    fullName: audienceStudent.fullName,
    roleIds: [],
    isLeader: false,
  });
await db.collection('groups').doc('E2E-DRAW-G2').update({ memberCount: 1 });

console.log(`Seeded draw-by-lot class ${DRAW.classCode}`);

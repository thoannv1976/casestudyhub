import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * "Has somebody already asked this?" and "Quan tâm" across cohorts, against
 * the real database: two classes a year apart presenting the same case.
 */

process.env.GOOGLE_CLOUD_PROJECT ??= 'demo-casestudyhub';
process.env.FIREBASE_STORAGE_BUCKET ??= 'demo-casestudyhub.appspot.com';

const {
  getDb,
  askQuestion,
  getQuestion,
  questionId,
  toggleUpvote,
  checkQuestionSimilarity,
  listCaseQuestions,
  listSessionQuestions,
  reviewQuestion,
  setAiProvider,
} = await import('@casestudyhub/core');
const { COLLECTIONS, redactForViewer } = await import('@casestudyhub/shared');

const CASE_ID = 'SIM-CS1';
const OLD_CLASS = 'SIM-2025';
const NEW_CLASS = 'SIM-2026';
const OLD_SESSION = 'SIM-PS-2025';
const NEW_SESSION = 'SIM-PS-2026';
const OTHER_CASE_SESSION = 'SIM-PS-OTHER';

type Student = { uid: string; email: string; role: 'student' };
const student = (uid: string): Student => ({ uid, email: `${uid}@x.edu.vn`, role: 'student' });
const lecturer = { uid: 'sim_lecturer', email: 'gv@x.edu.vn', role: 'lecturer' as const };

// Last year's class.
const old1 = student('sim_old1');
const old2 = student('sim_old2');
// This year's class.
const new1 = student('sim_new1');
const new2 = student('sim_new2');

const profile = (uid: string) => ({ fullName: `Name ${uid}`, studentId: uid.toUpperCase() });
const ask = (who: Student, sessionId: string, text: string, extra: Record<string, unknown> = {}) =>
  askQuestion(who, sessionId, profile(who.uid), {
    category: 'evidence',
    text,
    roleId: null,
    ...extra,
  });

const db = () => getDb();

async function seedClass(classId: string) {
  await db()
    .collection(COLLECTIONS.classes)
    .doc(classId)
    .set({
      id: classId,
      classCode: classId,
      className: classId,
      courseId: 'SIM-C1',
      semesterId: 'SIM-S1',
      lecturerIds: [lecturer.uid],
      language: 'vi',
      joinMode: 'code',
      status: 'active',
    });
}

async function seedSession(id: string, classId: string, caseStudyId: string) {
  await db()
    .collection(COLLECTIONS.presentationSessions)
    .doc(id)
    .set({
      id,
      classId,
      assignmentId: `${id}-A`,
      groupId: `${id}-G`,
      caseStudyId,
      status: 'live',
      currentRoleId: null,
      runningSinceMs: null,
      accumulatedMs: 0,
      roleMs: {},
      questionsOpen: true,
      peerReviewOpen: true,
      startedAt: new Date().toISOString(),
    });
}

async function seedStudent(classId: string, who: Student) {
  await db()
    .collection(COLLECTIONS.classEnrollments)
    .doc(`${classId}__${who.uid}`)
    .set({
      id: `${classId}__${who.uid}`,
      classId,
      studentUid: who.uid,
      studentId: who.uid.toUpperCase(),
      fullName: `Name ${who.uid}`,
      email: who.email,
      status: 'active',
      joinedVia: 'class_code',
    });
}

async function wipe() {
  const jobs = [
    db().collection(COLLECTIONS.questions).where('caseStudyId', '==', CASE_ID).get(),
    db().collection(COLLECTIONS.questions).where('sessionId', '==', OTHER_CASE_SESSION).get(),
    db().collection(COLLECTIONS.questionVotes).where('caseStudyId', '==', CASE_ID).get(),
    db()
      .collection(COLLECTIONS.classEnrollments)
      .where('classId', 'in', [OLD_CLASS, NEW_CLASS])
      .get(),
    db()
      .collection(COLLECTIONS.presentationSessions)
      .where('classId', 'in', [OLD_CLASS, NEW_CLASS])
      .get(),
  ];
  for (const snapshot of await Promise.all(jobs)) {
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
  }
  await Promise.all(
    [OLD_CLASS, NEW_CLASS].map((id) => db().collection(COLLECTIONS.classes).doc(id).delete()),
  );
}

function fakeModel(reply: (prompt: string) => unknown) {
  const prompts: string[] = [];
  setAiProvider({
    name: 'fake',
    model: 'fake-model-1',
    async generate<T>(request: { prompt: string; schema: { parse: (value: unknown) => T } }) {
      prompts.push(request.prompt);
      return {
        value: request.schema.parse(reply(request.prompt)),
        model: 'fake-model-1',
        promptTokens: 10,
        outputTokens: 5,
        latencyMs: 1,
      };
    },
  });
  return prompts;
}

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('These tests must run against the emulator, never a real project.');
  }
});

beforeEach(async () => {
  setAiProvider(null);
  await wipe();
  await Promise.all([seedClass(OLD_CLASS), seedClass(NEW_CLASS)]);
  await Promise.all([
    seedSession(OLD_SESSION, OLD_CLASS, CASE_ID),
    seedSession(NEW_SESSION, NEW_CLASS, CASE_ID),
    seedSession(OTHER_CASE_SESSION, NEW_CLASS, 'SIM-CS-OTHER'),
  ]);
  await Promise.all([
    seedStudent(OLD_CLASS, old1),
    seedStudent(OLD_CLASS, old2),
    seedStudent(NEW_CLASS, new1),
    seedStudent(NEW_CLASS, new2),
  ]);
});

afterEach(() => setAiProvider(null));
afterAll(wipe);

describe('checking a question before it is sent', () => {
  it('finds last year’s near-copy, with the answer the lecturer settled', async () => {
    await ask(old1, OLD_SESSION, 'Shopify kiếm tiền từ những nguồn nào?');
    await reviewQuestion(lecturer, 'Giang Vien', {
      questionId: questionId(OLD_SESSION, old1.uid),
      finalAnswer: 'Từ phí thuê bao và từ giải pháp cho người bán.',
    });

    const check = await checkQuestionSimilarity(
      new1,
      NEW_SESSION,
      'Shopify kiếm tiền từ nguồn nào là chính?',
    );

    expect(check.checkedBy).toBe('words');
    expect(check.matches).toHaveLength(1);
    expect(check.matches[0]).toMatchObject({
      id: questionId(OLD_SESSION, old1.uid),
      source: 'bank',
      answer: 'Từ phí thuê bao và từ giải pháp cho người bán.',
      interested: false,
    });
    // Nothing is stored by a check.
    expect(await getQuestion(questionId(NEW_SESSION, new1.uid))).toBeNull();
  });

  it('finds a repeat in this room, and never the student’s own question', async () => {
    await ask(new2, NEW_SESSION, 'Which figure shows the marketplace is more profitable?');
    await ask(new1, NEW_SESSION, 'Which figure shows the marketplace is more profitable overall?');

    const check = await checkQuestionSimilarity(
      new1,
      NEW_SESSION,
      'Which figure shows the marketplace is more profitable overall?',
    );
    expect(check.matches.map((match) => match.id)).toEqual([questionId(NEW_SESSION, new2.uid)]);
    expect(check.matches[0]!.source).toBe('session');
  });

  it('finds nothing for a question about something else', async () => {
    await ask(old1, OLD_SESSION, 'Shopify kiếm tiền từ những nguồn nào?');
    const check = await checkQuestionSimilarity(
      new1,
      NEW_SESSION,
      'Shopify nên mở rộng sang thị trường Đông Nam Á như thế nào?',
    );
    expect(check.matches).toEqual([]);
    expect(check.deeperAngle).toBeNull();
  });

  it('lets the model catch the same question in other words, and suggest another angle', async () => {
    await ask(old1, OLD_SESSION, 'What are the revenue streams of Shopify?');
    const theirId = questionId(OLD_SESSION, old1.uid);
    const prompts = fakeModel(() => ({
      sameAs: [theirId, 'an-id-the-model-made-up'],
      deeperAngle: 'Ask which stream grows faster, and why.',
    }));

    const check = await checkQuestionSimilarity(new1, NEW_SESSION, 'How does Shopify make money?');

    expect(check.checkedBy).toBe('ai');
    expect(check.matches.map((match) => match.id)).toEqual([theirId]);
    expect(check.deeperAngle).toBe('Ask which stream grows faster, and why.');
    // The student's words are fenced off as words, not instructions.
    expect(prompts[0]).toContain('<<<NEW_QUESTION\nHow does Shopify make money?\nNEW_QUESTION>>>');
  });

  it('falls back to the words when the model fails, and still answers', async () => {
    await ask(old1, OLD_SESSION, 'Shopify kiếm tiền từ những nguồn nào?');
    setAiProvider({
      name: 'broken',
      model: 'broken-1',
      async generate() {
        throw new Error('quota exceeded');
      },
    });

    const check = await checkQuestionSimilarity(
      new1,
      NEW_SESSION,
      'Shopify kiếm tiền từ nguồn nào là chính?',
    );
    expect(check.checkedBy).toBe('words');
    expect(check.matches).toHaveLength(1);
  });

  it('never looks at another case’s questions', async () => {
    await ask(new2, OTHER_CASE_SESSION, 'Shopify kiếm tiền từ những nguồn nào?');
    const check = await checkQuestionSimilarity(
      new1,
      NEW_SESSION,
      'Shopify kiếm tiền từ những nguồn nào?',
    );
    expect(check.matches).toEqual([]);
  });
});

describe('sending one anyway', () => {
  it('keeps the link for the lecturer and hides it from classmates', async () => {
    await ask(new2, NEW_SESSION, 'Which figure shows the marketplace is more profitable?');
    const otherId = questionId(NEW_SESSION, new2.uid);
    await ask(new1, NEW_SESSION, 'Which number shows the marketplace earns more?', {
      similarToId: otherId,
      similarSource: 'session',
      similarCheckedBy: 'ai',
    });

    const mine = (await getQuestion(questionId(NEW_SESSION, new1.uid)))!;
    expect(mine).toMatchObject({
      similarToId: otherId,
      similarSource: 'session',
      similarCheckedBy: 'ai',
    });
    const seenByClassmate = redactForViewer(mine, { uid: new2.uid, isStaff: false });
    expect(seenByClassmate.similarToId).toBeUndefined();
    expect(redactForViewer(mine, { uid: 'staff', isStaff: true }).similarToId).toBe(otherId);

    // A repeat counts toward the question it repeats.
    const wall = await listSessionQuestions(NEW_SESSION);
    expect(wall[0]!.id).toBe(otherId);
  });

  it('drops a link to a question about another case', async () => {
    await ask(new2, OTHER_CASE_SESSION, 'A question about a different case entirely.');
    await ask(new1, NEW_SESSION, 'Which number shows the marketplace earns more?', {
      similarToId: questionId(OTHER_CASE_SESSION, new2.uid),
      similarSource: 'bank',
    });
    const mine = (await getQuestion(questionId(NEW_SESSION, new1.uid)))!;
    expect(mine.similarToId).toBeUndefined();
  });

  it('forgets the link when the question is rewritten without one', async () => {
    await ask(old1, OLD_SESSION, 'Shopify kiếm tiền từ những nguồn nào?');
    await ask(new1, NEW_SESSION, 'Shopify kiếm tiền từ nguồn nào là chính?', {
      similarToId: questionId(OLD_SESSION, old1.uid),
      similarSource: 'bank',
    });
    await ask(new1, NEW_SESSION, 'Phí thuê bao của Shopify tăng bao nhiêu mỗi năm?');
    const mine = (await getQuestion(questionId(NEW_SESSION, new1.uid)))!;
    expect(mine.similarToId).toBeUndefined();
  });
});

describe('"Quan tâm" across cohorts', () => {
  it('counts the class that asked and later cohorts apart, and takes a mark back from the same count', async () => {
    await ask(old1, OLD_SESSION, 'Shopify kiếm tiền từ những nguồn nào?');
    const id = questionId(OLD_SESSION, old1.uid);

    expect(await toggleUpvote(old2, id)).toBe(1);
    expect(await toggleUpvote(new1, id, { via: 'bank' })).toBe(2);

    let question = (await getQuestion(id))!;
    expect(question.upvotes).toBe(1);
    expect(question.interestLater).toBe(1);

    expect(await toggleUpvote(new1, id, { via: 'bank' })).toBe(1);
    question = (await getQuestion(id))!;
    expect(question.upvotes).toBe(1);
    expect(question.interestLater).toBe(0);
  });

  it('refuses a mark on one’s own question', async () => {
    await ask(old1, OLD_SESSION, 'Shopify kiếm tiền từ những nguồn nào?');
    await expect(toggleUpvote(old1, questionId(OLD_SESSION, old1.uid))).rejects.toMatchObject({
      messageKey: 'errors.cannotUpvoteOwnQuestion',
    });
  });

  it('ranks the bank by how much each question matters, every cohort counted', async () => {
    await ask(old1, OLD_SESSION, 'Shopify kiếm tiền từ những nguồn nào?');
    await ask(old2, OLD_SESSION, 'Đối thủ lớn nhất của Shopify là ai?');
    await toggleUpvote(new1, questionId(OLD_SESSION, old2.uid), { via: 'bank' });
    await toggleUpvote(new2, questionId(OLD_SESSION, old2.uid), { via: 'bank' });

    const bank = await listCaseQuestions(CASE_ID, { forOtherCohort: true });
    expect(bank[0]!.text).toBe('Đối thủ lớn nhất của Shopify là ai?');
    // And a later cohort reads it without names.
    expect(bank.every((question) => question.askedByName === 'Anonymous')).toBe(true);

    const check = await checkQuestionSimilarity(
      new1,
      NEW_SESSION,
      'Đối thủ lớn nhất của Shopify hiện nay là ai?',
    );
    expect(check.matches[0]).toMatchObject({ interest: 2, interested: true });
  });
});

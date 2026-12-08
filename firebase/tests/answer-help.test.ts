import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * Plan 08/12/2026 against the real database: the presenting group asking the
 * model for a suggestion within the class's cap, the answer saying how much
 * of it came from the model, and what the room adds once it is over - the
 * top ten, and the class's averages for the group.
 *
 * The provider is injected, so nothing here reaches a network. The session
 * presents the class group project, whose deck is what the model reads.
 */

process.env.GOOGLE_CLOUD_PROJECT ??= 'demo-casestudyhub';
process.env.FIREBASE_STORAGE_BUCKET ??= 'demo-casestudyhub.appspot.com';

const {
  getDb,
  setAiProvider,
  setProjectDeadline,
  submitDeliverable,
  askQuestion,
  answerQuestion,
  getQuestion,
  suggestAnswer,
  aiHelpUsed,
  roomExtras,
  getSession,
  listSessionQuestions,
} = await import('@casestudyhub/core');
const { COLLECTIONS, DEFAULT_PRESENTATION_POLICY, projectTargetId, aiUseOf } =
  await import('@casestudyhub/shared');

const CLASS_ID = 'AH-A01';
const G1 = 'AH-G1';
const G2 = 'AH-G2';
const SESSION = 'AH-PS1';
const TARGET = projectTargetId(CLASS_ID, G1);
const REASON = 'Final week of the course, as announced in week one.';

const lecturer = { uid: 'ah_lecturer', email: 'gv@x.edu.vn', role: 'lecturer' as const };
const presenter = { uid: 'ah_presenter', email: 'p@x.edu.vn', role: 'student' as const };
const audience = ['ah_a1', 'ah_a2', 'ah_a3', 'ah_a4'].map((uid) => ({
  uid,
  email: `${uid}@x.edu.vn`,
  role: 'student' as const,
}));

const TINY_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  'utf8',
);

const SUGGESTION =
  'The deck shows 20,000 visits a month at a 3% conversion rate, which is where the revenue figure comes from.';

interface Call {
  prompt: string;
  fileCount: number;
}

/** Answers every question it is asked with the same suggestion. */
function fakeProvider(calls: Call[], fail = false) {
  return {
    name: 'fake',
    model: 'fake-model-1',
    async generate<T>(request: {
      prompt: string;
      files?: unknown[];
      schema: { parse: (value: unknown) => T };
    }) {
      calls.push({ prompt: request.prompt, fileCount: request.files?.length ?? 0 });
      if (fail) throw new Error('vendor down');
      const ids = [...request.prompt.matchAll(/^(\S+__\S+) \[/gm)].map((match) => match[1]);
      return {
        value: request.schema.parse({
          answers: ids.map((questionId) => ({
            questionId,
            answer: SUGGESTION,
            groundedInCase: true,
          })),
        }),
        model: 'fake-model-1',
        promptTokens: 10,
        outputTokens: 5,
        latencyMs: 1,
      };
    },
  };
}

async function seedStudent(uid: string, groupId: string) {
  const db = getDb();
  await db
    .collection(COLLECTIONS.classEnrollments)
    .doc(`${CLASS_ID}__${uid}`)
    .set({
      id: `${CLASS_ID}__${uid}`,
      classId: CLASS_ID,
      studentUid: uid,
      studentId: uid.toUpperCase(),
      fullName: `Name ${uid}`,
      email: `${uid}@x.edu.vn`,
      status: 'active',
      joinedVia: 'class_code',
    });
  await db
    .collection(COLLECTIONS.groupMembers)
    .doc(`${CLASS_ID}__${uid}`)
    .set({
      id: `${CLASS_ID}__${uid}`,
      classId: CLASS_ID,
      groupId,
      studentUid: uid,
      studentId: uid.toUpperCase(),
      fullName: `Name ${uid}`,
      roleIds: [],
      isLeader: false,
    });
}

async function seed() {
  const db = getDb();
  const policy = DEFAULT_PRESENTATION_POLICY;
  await db
    .collection(COLLECTIONS.classes)
    .doc(CLASS_ID)
    .set({
      id: CLASS_ID,
      classCode: 'AH01',
      className: 'Tro giup tra loi',
      courseId: 'AH-C1',
      semesterId: 'AH-S1',
      lecturerIds: [lecturer.uid],
      language: 'vi',
      presentationPolicyId: policy.id,
      presentationPolicyVersion: policy.version,
      joinMode: 'code',
      caseSelection: 'lecturer_assigns',
      status: 'active',
    });
  for (const [id, name] of [
    [G1, 'Nhom 1'],
    [G2, 'Nhom 2'],
  ] as const) {
    await db.collection(COLLECTIONS.groups).doc(id).set({
      id,
      groupCode: id,
      groupName: name,
      classId: CLASS_ID,
      maxMembers: 6,
      memberCount: 1,
      formationMode: 'lecturer_assignment',
      locked: false,
      status: 'forming',
    });
  }
  await seedStudent(presenter.uid, G1);
  for (const student of audience) await seedStudent(student.uid, G2);

  await setProjectDeadline(
    lecturer,
    CLASS_ID,
    new Date(Date.now() + 30 * 86400000).toISOString(),
    REASON,
  );
  await submitDeliverable(presenter, G1, {
    assignmentId: TARGET,
    deliverableId: 'project-pitch-deck',
    fileName: 'deck.pdf',
    contentType: 'application/pdf',
    body: TINY_PDF,
  });

  await db.collection(COLLECTIONS.presentationSessions).doc(SESSION).set({
    id: SESSION,
    classId: CLASS_ID,
    assignmentId: TARGET,
    groupId: G1,
    kind: 'group_project',
    status: 'live',
    currentRoleId: null,
    runningSinceMs: null,
    accumulatedMs: 0,
    roleMs: {},
    questionsOpen: true,
    peerReviewOpen: false,
    startedAt: new Date().toISOString(),
  });
}

async function ask(index: number, text: string) {
  const student = audience[index]!;
  return askQuestion(
    student,
    SESSION,
    { fullName: `Name ${student.uid}`, studentId: student.uid.toUpperCase() },
    { category: 'evidence', text, roleId: null },
  );
}

async function wipe() {
  const db = getDb();
  const jobs = [
    db.collection(COLLECTIONS.groups).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.groupMembers).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.classEnrollments).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.submissions).where('groupId', '==', G1).get(),
    db.collection(COLLECTIONS.presentationSessions).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.questions).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.questionVotes).where('sessionId', '==', SESSION).get(),
    db.collection(COLLECTIONS.questionResponses).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.peerReviews).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.aiAnswerHelp).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.audienceSnapshots).where('classId', '==', CLASS_ID).get(),
    db.collection(COLLECTIONS.aiUsage).get(),
  ];
  for (const snapshot of await Promise.all(jobs)) {
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
  }
  await db.collection(COLLECTIONS.classProjects).doc(CLASS_ID).delete();
  await db.collection(COLLECTIONS.classes).doc(CLASS_ID).delete();
  setAiProvider(null);
}

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('These tests must run against the emulator, never a real project.');
  }
});

beforeEach(async () => {
  await wipe();
  await seed();
});

afterAll(wipe);

describe('the presenting group asks the model for a suggestion', () => {
  it('is given one, from the deck, kept beside the question and counted', async () => {
    const calls: Call[] = [];
    setAiProvider(fakeProvider(calls));
    const question = await ask(0, 'Where does the revenue figure on slide 9 come from?');

    const result = await suggestAnswer(presenter, question.id, {
      group: { groupId: G1, limit: 3 },
    });

    expect(result.text).toBe(SUGGESTION);
    expect(result.left).toBe(2);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.prompt).toContain('Where does the revenue figure');
    expect(calls[0]!.fileCount).toBe(1);
    const stored = await getQuestion(question.id);
    expect(stored?.aiSuggestion?.text).toBe(SUGGESTION);
    expect(stored?.aiSuggestion?.requestedBy).toBe('group');
    // A suggestion is not an answer: the question waits for the group.
    expect(stored?.status).toBe('submitted');
    expect(stored?.answerText).toBeUndefined();
    expect(await aiHelpUsed(SESSION, G1)).toBe(1);
  });

  it('stops at the class cap, before the model is called', async () => {
    const calls: Call[] = [];
    setAiProvider(fakeProvider(calls));
    const question = await ask(0, 'Where does the revenue figure on slide 9 come from?');

    await suggestAnswer(presenter, question.id, { group: { groupId: G1, limit: 1 } });
    await expect(
      suggestAnswer(presenter, question.id, { group: { groupId: G1, limit: 1 } }),
    ).rejects.toMatchObject({ messageKey: 'errors.aiHelpUsedUp' });

    expect(calls).toHaveLength(1);
    expect(await aiHelpUsed(SESSION, G1)).toBe(1);
  });

  it('lets two members pressing at once take the last suggestion only once', async () => {
    setAiProvider(fakeProvider([]));
    const question = await ask(0, 'Where does the revenue figure on slide 9 come from?');

    const results = await Promise.allSettled([
      suggestAnswer(presenter, question.id, { group: { groupId: G1, limit: 1 } }),
      suggestAnswer(presenter, question.id, { group: { groupId: G1, limit: 1 } }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(await aiHelpUsed(SESSION, G1)).toBe(1);
  });

  it('gives the suggestion back when the model fails', async () => {
    setAiProvider(fakeProvider([], true));
    const question = await ask(0, 'Where does the revenue figure on slide 9 come from?');

    await expect(
      suggestAnswer(presenter, question.id, { group: { groupId: G1, limit: 3 } }),
    ).rejects.toThrow();

    expect(await aiHelpUsed(SESSION, G1)).toBe(0);
    expect((await getQuestion(question.id))?.aiSuggestion).toBeUndefined();
  });

  it('does not count the lecturer, who is not capped', async () => {
    setAiProvider(fakeProvider([]));
    const question = await ask(0, 'Where does the revenue figure on slide 9 come from?');

    const result = await suggestAnswer(lecturer, question.id);

    expect(result.left).toBeNull();
    expect((await getQuestion(question.id))?.aiSuggestion?.requestedBy).toBe('lecturer');
    expect(await aiHelpUsed(SESSION, G1)).toBe(0);
  });
});

describe('an answer says how much of it came from the model', () => {
  it('records the judgement on the question and on the evidence of who answered', async () => {
    setAiProvider(fakeProvider([]));
    const question = await ask(0, 'Where does the revenue figure on slide 9 come from?');
    await suggestAnswer(presenter, question.id, { group: { groupId: G1, limit: 3 } });
    const stored = await getQuestion(question.id);

    await answerQuestion(
      presenter,
      'Name ah_presenter',
      question.id,
      SUGGESTION,
      'class',
      aiUseOf(SUGGESTION, stored?.aiSuggestion?.text),
    );

    const answered = await getQuestion(question.id);
    expect(answered?.answerAiUse).toBe('verbatim');
    expect(answered?.status).toBe('answered');
    const responses = await getDb()
      .collection(COLLECTIONS.questionResponses)
      .where('questionId', '==', question.id)
      .get();
    expect(responses.docs.map((doc) => doc.get('aiUse'))).toEqual(['verbatim']);
  });
});

describe('what the room adds', () => {
  async function seedReviews(count: number, total = (index: number) => 7 + index, from = 0) {
    for (let index = from; index < from + count; index += 1) {
      const reviewer = audience[index] ?? {
        uid: `ah_extra${index}`,
        email: `ah_extra${index}@x.edu.vn`,
        role: 'student' as const,
      };
      await getDb()
        .collection(COLLECTIONS.peerReviews)
        .doc(`${SESSION}__${reviewer.uid}`)
        .set({
          id: `${SESSION}__${reviewer.uid}`,
          sessionId: SESSION,
          classId: CLASS_ID,
          groupId: G1,
          reviewerUid: reviewer.uid,
          reviewerName: `Name ${reviewer.uid}`,
          reviewerStudentId: reviewer.uid.toUpperCase(),
          reviewerGroupId: G2,
          mode: 'quick',
          scores: {},
          total: total(index),
          memberScores: { [presenter.uid]: 8 },
          rubricId: 'default',
          rubricVersion: '1',
          submittedAt: new Date().toISOString(),
        });
    }
  }

  async function end(peerReviewOpen: boolean) {
    await getDb().collection(COLLECTIONS.presentationSessions).doc(SESSION).update({
      status: 'completed',
      questionsOpen: false,
      peerReviewOpen,
      audienceScoring: 'quick',
      endedAt: new Date().toISOString(),
    });
    return (await getSession(SESSION))!;
  }

  it('shows no top ten and no averages while the presentation runs', async () => {
    await ask(0, 'Where does the revenue figure on slide 9 come from?');
    await seedReviews(3);
    const session = (await getSession(SESSION))!;

    const extras = await roomExtras(session, await listSessionQuestions(SESSION), {
      uid: presenter.uid,
      isPresenter: true,
    });

    expect(extras.topIds).toEqual([]);
    expect(extras.audience).toBeNull();
    expect(extras.aiHelp).toEqual({ limit: 20, used: 0 });
  });

  it('gives the group its averages once over and closed, and nobody else', async () => {
    const asked = await ask(0, 'Where does the revenue figure on slide 9 come from?');
    await seedReviews(3);
    const session = await end(false);
    const questions = await listSessionQuestions(SESSION);

    const forGroup = await roomExtras(session, questions, {
      uid: presenter.uid,
      isPresenter: true,
    });
    expect(forGroup.topIds).toEqual([asked.id]);
    expect(forGroup.audience).toMatchObject({ mode: 'quick', count: 3, group: 8, own: 8 });
    expect(forGroup.audienceState).toBe('shown');

    const forClass = await roomExtras(session, questions, {
      uid: audience[1]!.uid,
      isPresenter: false,
    });
    expect(forClass.topIds).toEqual([asked.id]);
    expect(forClass.audience).toBeNull();
    expect(forClass.aiHelp).toBeNull();
  });

  it('hides the averages while scoring is reopened, and below three scores', async () => {
    await seedReviews(3);
    const reopened = await end(true);
    expect(
      (await roomExtras(reopened, [], { uid: presenter.uid, isPresenter: true })).audience,
    ).toBeNull();

    await getDb()
      .collection(COLLECTIONS.peerReviews)
      .doc(`${SESSION}__${audience[2]!.uid}`)
      .delete();
    const closed = await end(false);
    expect(
      (await roomExtras(closed, [], { uid: presenter.uid, isPresenter: true })).audience,
    ).toBeNull();
  });

  it('keeps the averages the group read until three more scores arrive', async () => {
    await seedReviews(3, () => 8);
    const first = await end(false);
    const shown = await roomExtras(first, [], { uid: presenter.uid, isPresenter: true });
    expect(shown.audience?.group).toBe(8);

    // Scoring reopens and one classmate changes their score: reading the
    // difference would give that score away, so the figure stays.
    await reopenAndChange();
    const after = await end(false);
    expect(
      (await roomExtras(after, [], { uid: presenter.uid, isPresenter: true })).audience,
    ).toMatchObject({ group: 8, count: 3 });

    // Three more scores: enough to move on to a new figure.
    await seedReviews(3, () => 2, 3);
    const later = await end(false);
    const moved = await roomExtras(later, [], { uid: presenter.uid, isPresenter: true });
    expect(moved.audience?.count).toBe(6);
  });

  it('says when nobody scored the presentation at all', async () => {
    const session = await end(false);
    const extras = await roomExtras(session, [], { uid: presenter.uid, isPresenter: true });
    expect(extras.audience).toBeNull();
    expect(extras.audienceState).toBe('notScored');
  });

  async function reopenAndChange() {
    await getDb().collection(COLLECTIONS.presentationSessions).doc(SESSION).update({
      peerReviewOpen: true,
    });
    await getDb()
      .collection(COLLECTIONS.peerReviews)
      .doc(`${SESSION}__${audience[0]!.uid}`)
      .update({ total: 1 });
  }
});

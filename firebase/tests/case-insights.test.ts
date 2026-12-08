import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * A case's knowledge across cohorts, against the real database: the model's
 * draft, the lecturer's versions, what a later class is shown, and what the
 * tutor is told.
 */

process.env.GOOGLE_CLOUD_PROJECT ??= 'demo-casestudyhub';
process.env.FIREBASE_STORAGE_BUCKET ??= 'demo-casestudyhub.appspot.com';

const {
  getDb,
  askQuestion,
  questionId,
  toggleUpvote,
  draftCaseInsight,
  publishCaseInsight,
  listCaseInsights,
  sharedCaseInsight,
  getCaseInsightDraft,
  caseQuestionRows,
  askTutor,
  setAiProvider,
  getAdminStorage,
} = await import('@casestudyhub/core');
const { COLLECTIONS } = await import('@casestudyhub/shared');

const CASE_ID = 'INS-CS1';
const CLASS_ID = 'INS-2025';
const SESSION_ID = 'INS-PS1';

type Student = { uid: string; email: string; role: 'student' };
const student = (uid: string): Student => ({ uid, email: `${uid}@x.edu.vn`, role: 'student' });
const lecturer = { uid: 'ins_lecturer', email: 'gv@x.edu.vn', role: 'lecturer' as const };
const askers = [student('ins_s1'), student('ins_s2'), student('ins_s3'), student('ins_s4')];

const db = () => getDb();
const MATERIAL_PATH = `cases/${CASE_ID}/material.txt`;
const MATERIAL = Buffer.from('Shopify earns subscription and merchant solutions revenue.');

async function seed() {
  await db()
    .collection(COLLECTIONS.caseStudies)
    .doc(CASE_ID)
    .set({
      id: CASE_ID,
      caseCode: 'INSCASE',
      title: 'Shopify',
      company: 'Shopify Inc.',
      cloIds: ['CLO1'],
      courseId: 'INS-COURSE',
      language: 'en',
      status: 'published',
      learningObjectives: [],
      mainQuestions: [],
      supportingQuestions: [],
      references: [],
      // The tutor will not answer without material to read.
      attachments: [
        {
          id: 'att1',
          fileName: 'material.txt',
          contentType: 'text/plain',
          sizeBytes: MATERIAL.byteLength,
          storagePath: MATERIAL_PATH,
          kind: 'case',
          uploadedAt: new Date().toISOString(),
        },
      ],
    });
  await getAdminStorage()
    .bucket(process.env.FIREBASE_STORAGE_BUCKET)
    .file(MATERIAL_PATH)
    .save(MATERIAL, { contentType: 'text/plain' });
  await db()
    .collection(COLLECTIONS.presentationSessions)
    .doc(SESSION_ID)
    .set({
      id: SESSION_ID,
      classId: CLASS_ID,
      assignmentId: `${SESSION_ID}-A`,
      groupId: `${SESSION_ID}-G`,
      caseStudyId: CASE_ID,
      status: 'live',
      currentRoleId: null,
      runningSinceMs: null,
      accumulatedMs: 0,
      roleMs: {},
      questionsOpen: true,
      peerReviewOpen: true,
      startedAt: new Date().toISOString(),
    });
  await db()
    .collection(COLLECTIONS.lecturerAssessments)
    .doc(`${SESSION_ID}-A`)
    .set({
      id: `${SESSION_ID}-A`,
      assignmentId: `${SESSION_ID}-A`,
      classId: CLASS_ID,
      groupId: `${SESSION_ID}-G`,
      kind: 'case_study',
      caseStudyId: CASE_ID,
      comment: 'The group confused gross merchandise volume with revenue.',
    });

  const texts = [
    'How does Shopify make money?',
    'Why does Shopify not run its own marketplace?',
    'What share of revenue comes from merchant solutions?',
    'Who are Shopify’s main competitors in Vietnam?',
  ];
  for (const [index, who] of askers.entries()) {
    await askQuestion(
      who,
      SESSION_ID,
      { fullName: `Nguyen Van ${index}`, studentId: `SV00${index}` },
      { category: 'evidence', text: texts[index]!, roleId: null },
    );
  }
  // The first question is the one the class cared about.
  await toggleUpvote(askers[1]!, questionId(SESSION_ID, askers[0]!.uid));
  await toggleUpvote(askers[2]!, questionId(SESSION_ID, askers[0]!.uid));
  // And the third is one the case could not answer.
  await db()
    .collection(COLLECTIONS.questions)
    .doc(questionId(SESSION_ID, askers[2]!.uid))
    .update({
      aiSuggestion: {
        text: 'The case does not give the split.',
        groundedInCase: false,
        provider: 'fake',
        model: 'fake-model-1',
        createdAt: new Date().toISOString(),
      },
    });
}

async function wipe() {
  const jobs = [
    db().collection(COLLECTIONS.questions).where('caseStudyId', '==', CASE_ID).get(),
    db().collection(COLLECTIONS.questionVotes).where('caseStudyId', '==', CASE_ID).get(),
    db().collection(COLLECTIONS.caseInsights).where('caseStudyId', '==', CASE_ID).get(),
    db().collection(COLLECTIONS.aiTutorSessions).where('caseStudyId', '==', CASE_ID).get(),
  ];
  for (const snapshot of await Promise.all(jobs)) {
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
  }
  await Promise.all([
    db().collection(COLLECTIONS.caseInsightDrafts).doc(CASE_ID).delete(),
    db().collection(COLLECTIONS.caseStudies).doc(CASE_ID).delete(),
    db().collection(COLLECTIONS.presentationSessions).doc(SESSION_ID).delete(),
    db().collection(COLLECTIONS.lecturerAssessments).doc(`${SESSION_ID}-A`).delete(),
  ]);
}

function fakeModel(reply: () => unknown) {
  const prompts: { system: string; prompt: string }[] = [];
  setAiProvider({
    name: 'fake',
    model: 'fake-model-1',
    async generate<T>(request: {
      system: string;
      prompt: string;
      schema: { parse: (value: unknown) => T };
    }) {
      prompts.push({ system: request.system, prompt: request.prompt });
      return {
        value: request.schema.parse(reply()),
        model: 'fake-model-1',
        promptTokens: 10,
        outputTokens: 5,
        latencyMs: 1,
      };
    },
  });
  return prompts;
}

const draftReply = () => ({
  topics: [
    {
      title: 'Revenue model',
      summary: 'How Shopify earns its money.',
      questionIds: [
        questionId(SESSION_ID, askers[0]!.uid),
        questionId(SESSION_ID, askers[2]!.uid),
        'an-id-the-model-made-up',
      ],
    },
    {
      title: 'Competition',
      summary: 'Who it competes with.',
      questionIds: [questionId(SESSION_ID, askers[3]!.uid)],
    },
  ],
  misconceptions: ['GMV is not revenue.'],
  caseGaps: ['The revenue split by segment.'],
  discussionQuestions: ['Which revenue stream grows faster, and why?'],
  caseAdditions: ['Add the 2025 segment table.'],
  faq: [{ question: 'How does Shopify make money?', answer: 'Subscriptions and merchant fees.' }],
});

const body = {
  topics: [],
  misconceptions: ['GMV is not revenue.'],
  caseGaps: [],
  discussionQuestions: ['Which revenue stream grows faster, and why?'],
  caseAdditions: [],
  faq: [{ question: 'How does Shopify make money?', answer: 'Subscriptions and merchant fees.' }],
};

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('These tests must run against the emulator, never a real project.');
  }
});

beforeEach(async () => {
  setAiProvider(null);
  await wipe();
  await seed();
});

afterEach(() => setAiProvider(null));
afterAll(wipe);

describe('the model’s draft', () => {
  it('reads the questions weighed, the thin places and the comments - never a name', async () => {
    const prompts = fakeModel(draftReply);
    const draft = await draftCaseInsight(lecturer, CASE_ID);

    const prompt = prompts[0]!.prompt;
    // Heaviest first, with its weight.
    expect(prompt.indexOf('How does Shopify make money?')).toBeLessThan(
      prompt.indexOf('Why does Shopify not run'),
    );
    expect(prompt).toContain(`${questionId(SESSION_ID, askers[0]!.uid)} | 2 | evidence`);
    expect(prompt).toContain('[not in case]');
    expect(prompt).toContain('confused gross merchandise volume');
    expect(prompt).not.toContain('Nguyen Van');
    expect(prompt).not.toContain('SV00');

    expect(draft.basis).toEqual({ questions: 4, classes: 1, comments: 1, notInCase: 1 });
    // An id the model invented is dropped; topics are weighed and sorted.
    expect(draft.topics[0]).toMatchObject({ title: 'Revenue model', weight: 2 });
    expect(draft.topics[0]!.questionIds).toHaveLength(2);
    expect(await getCaseInsightDraft(CASE_ID)).toMatchObject({ model: 'fake-model-1' });
    // A draft is not a version.
    expect(await listCaseInsights(CASE_ID)).toEqual([]);
  });

  it('refuses with too few questions to read a pattern from', async () => {
    await db()
      .collection(COLLECTIONS.questions)
      .where('caseStudyId', '==', CASE_ID)
      .get()
      .then((snapshot) => Promise.all(snapshot.docs.slice(1).map((doc) => doc.ref.delete())));
    fakeModel(draftReply);
    await expect(draftCaseInsight(lecturer, CASE_ID)).rejects.toMatchObject({
      messageKey: 'errors.tooFewQuestionsForInsight',
    });
  });
});

describe('published versions', () => {
  it('adds a version each time and never changes an earlier one', async () => {
    const first = await publishCaseInsight(lecturer, 'Giang Vien', CASE_ID, {
      ...body,
      cohortLabel: 'ECOM 2025',
      shareWithStudents: true,
    });
    const second = await publishCaseInsight(lecturer, 'Giang Vien', CASE_ID, {
      ...body,
      misconceptions: ['Something else entirely.'],
      cohortLabel: 'ECOM 2026',
      shareWithStudents: true,
    });

    expect([first.version, second.version]).toEqual([1, 2]);
    const versions = await listCaseInsights(CASE_ID);
    expect(versions.map((version) => version.version)).toEqual([2, 1]);
    expect(versions[1]!.misconceptions).toEqual(['GMV is not revenue.']);
    expect(versions[1]!.cohortLabel).toBe('ECOM 2025');
  });

  it('shows a later class only what the newest shared version shares', async () => {
    await publishCaseInsight(lecturer, 'Giang Vien', CASE_ID, {
      ...body,
      cohortLabel: 'ECOM 2025',
      shareWithStudents: true,
    });
    await publishCaseInsight(lecturer, 'Giang Vien', CASE_ID, {
      ...body,
      faq: [],
      discussionQuestions: ['Not for students yet.'],
      cohortLabel: 'ECOM 2026',
      shareWithStudents: false,
    });

    const shared = await sharedCaseInsight(CASE_ID);
    expect(shared).toEqual({
      faq: body.faq,
      discussionQuestions: body.discussionQuestions,
      cohortLabel: 'ECOM 2025',
      version: 1,
    });
    // The lecturer's own notes never reach a student.
    expect(shared).not.toHaveProperty('misconceptions');
  });

  it('gives the tutor the published answers, so it does not contradict them', async () => {
    await publishCaseInsight(lecturer, 'Giang Vien', CASE_ID, {
      ...body,
      cohortLabel: 'ECOM 2025',
      shareWithStudents: true,
    });
    const prompts = fakeModel(() => ({ reply: 'Think about the two layers.', pointer: '' }));
    await askTutor(askers[3]!, CASE_ID, 'explain', 'How does it make money?');
    expect(prompts[0]!.prompt).toContain('Q: How does Shopify make money?');
    expect(prompts[0]!.prompt).toContain('A: Subscriptions and merchant fees.');
  });
});

describe('the spreadsheet', () => {
  it('lists every question with how much it mattered, and no names', async () => {
    const rows = await caseQuestionRows(CASE_ID);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ question: 'How does Shopify make money?', importance: 2 });
    expect(rows.find((row) => row.notInCase)?.question).toContain('merchant solutions');
    expect(JSON.stringify(rows)).not.toContain('Nguyen Van');
  });
});

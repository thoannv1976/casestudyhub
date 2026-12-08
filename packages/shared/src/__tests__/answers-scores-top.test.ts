import { describe, expect, it } from 'vitest';
import {
  answerChannelFor,
  MIN_REVIEWS_TO_SHOW,
  TOP_QUESTIONS,
  afterClassQaSchema,
  aiUseOf,
  audienceView,
  audienceVisible,
  classQuestionSchema,
  DEFAULT_RUBRIC,
  peerReviewSchema,
  rankByImportance,
  redactForViewer,
  topQuestionIds,
  type ClassQuestion,
  type PeerReview,
} from '../index';

/** Plan 08/12/2026: answering with the model, the class's averages, top ten. */

function question(overrides: Partial<ClassQuestion> = {}): ClassQuestion {
  return classQuestionSchema.parse({
    id: 'S1__u1',
    sessionId: 'S1',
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

const suggestion = {
  text: 'Gross margin rose from 38% to 44% after the private-label launch, which the case reports in Exhibit 3.',
  groundedInCase: true,
  provider: 'gemini',
  model: 'gemini-test',
  createdAt: '2026-12-08T00:00:00.000Z',
  requestedBy: 'group' as const,
};

describe('how much of an answer came from the model', () => {
  it('is none without a suggestion, whatever the form claims', () => {
    expect(aiUseOf('Our own answer, written by the group.', null, true)).toBe('none');
  });

  it('is verbatim when the suggestion is sent as it stood, spacing aside', () => {
    expect(aiUseOf(`  ${suggestion.text.replace(/ /g, '  ')} `, suggestion.text)).toBe('verbatim');
  });

  it('is edited when the form says the suggestion was used, even reworded far', () => {
    expect(aiUseOf('We think margins improved because of own brands.', suggestion.text, true)).toBe(
      'edited',
    );
  });

  it('is edited when most of the wording is the suggestion, though the form says nothing', () => {
    const reworded = suggestion.text.replace('rose', 'went up').replace('Exhibit 3', 'the exhibit');
    expect(aiUseOf(reworded, suggestion.text)).toBe('edited');
  });

  it('is none for an answer in the group own words', () => {
    expect(
      aiUseOf('Shopify lowers the cost of starting a store for small sellers.', suggestion.text),
    ).toBe('none');
  });

  it('is none for a short own answer that shares the case vocabulary with a long suggestion', () => {
    const long = `${suggestion.text} ${'Private label goods carry higher margins than branded goods because the retailer sets the price and avoids the brand premium. '.repeat(4)}`;
    expect(aiUseOf('Margins rose because private label goods are cheaper to source.', long)).toBe(
      'none',
    );
    expect(
      aiUseOf(
        'Gross margin went up mainly because the retailer launched private label goods, Exhibit 3 shows.',
        long,
      ),
    ).toBe('none');
  });
});

describe('who receives the model suggestion', () => {
  const asked = question({ aiSuggestion: suggestion, similarToId: 'S1__u9' });
  const presenter = { uid: 'p1', isStaff: false, isPresenter: true, aiHelpOn: true };

  it('the presenting group does not receive the lecturer drafts, nor any once help is off', () => {
    const lecturers = question({ aiSuggestion: { ...suggestion, requestedBy: 'lecturer' } });
    const { requestedBy: _none, ...older } = suggestion;
    const legacy = question({ aiSuggestion: older });
    expect(redactForViewer(lecturers, presenter).aiSuggestion).toBeUndefined();
    expect(redactForViewer(legacy, presenter).aiSuggestion).toBeUndefined();
    expect(redactForViewer(asked, { ...presenter, aiHelpOn: false }).aiSuggestion).toBeUndefined();
  });

  it('the presenting group does, and the asker stays hidden from it', () => {
    const seen = redactForViewer(asked, presenter);
    expect(seen.aiSuggestion?.text).toBe(suggestion.text);
    expect(seen.askedByName).toBe('Anonymous');
    expect(seen.askedByUid).toBe('anonymous');
    // The lecturer's note that it repeats another question is still not theirs.
    expect(seen.similarToId).toBeUndefined();
  });

  it('a classmate does not, nor the asker', () => {
    expect(redactForViewer(asked, { uid: 'u7', isStaff: false }).aiSuggestion).toBeUndefined();
    expect(redactForViewer(asked, { uid: 'u1', isStaff: false }).aiSuggestion).toBeUndefined();
    expect(
      redactForViewer(asked, { uid: 'u7', isStaff: false, isPresenter: false }).aiSuggestion,
    ).toBeUndefined();
  });

  it('the lecturer sees everything', () => {
    expect(redactForViewer(asked, { uid: 'l1', isStaff: true })).toEqual(asked);
  });

  it('the label of how the answer was written travels with the answer', () => {
    const answered = question({
      answerText: suggestion.text,
      answerAiUse: 'verbatim',
      status: 'answered',
    });
    expect(redactForViewer(answered, { uid: 'u7', isStaff: false }).answerAiUse).toBe('verbatim');
  });
});

describe('the group cap on suggestions', () => {
  it('defaults to twenty and allows zero to turn it off', () => {
    expect(afterClassQaSchema.parse({}).groupAiHelp).toBe(20);
    expect(afterClassQaSchema.parse({ groupAiHelp: 0 }).groupAiHelp).toBe(0);
    expect(afterClassQaSchema.safeParse({ groupAiHelp: 51 }).success).toBe(false);
  });
});

describe('the top questions', () => {
  const many = Array.from({ length: 14 }, (_, index) =>
    question({ id: `S1__u${String(index).padStart(2, '0')}`, upvotes: index % 5 }),
  );

  it('holds at most ten, heaviest first', () => {
    const ids = topQuestionIds(many);
    expect(ids).toHaveLength(TOP_QUESTIONS);
    const weights = ids.map((id) => many.find((item) => item.id === id)!.upvotes);
    expect([...weights].sort((a, b) => b - a)).toEqual(weights);
  });

  it('counts repeats and the lecturer mark, which students are not sent', () => {
    const quiet = question({ id: 'S1__quiet', upvotes: 0 });
    const loud = question({ id: 'S1__loud', upvotes: 3 });
    const repeats = [1, 2].map((n) =>
      question({ id: `S1__r${n}`, upvotes: 0, similarToId: 'S1__quiet' }),
    );
    const ranked = rankByImportance([loud, quiet, ...repeats]);
    // Two repeats weigh four, above three marks of interest.
    expect(ranked[0]!.id).toBe('S1__quiet');
    const featured = question({ id: 'S1__feat', upvotes: 1, featuredQuestion: true });
    expect(rankByImportance([loud, featured])[0]!.id).toBe('S1__feat');
  });

  it('is empty for a wall with no questions', () => {
    expect(topQuestionIds([])).toEqual([]);
  });
});

function review(n: number, overrides: Partial<PeerReview> = {}): PeerReview {
  return peerReviewSchema.parse({
    id: `S1__r${n}`,
    sessionId: 'S1',
    classId: 'C1',
    groupId: 'G1',
    reviewerUid: `r${n}`,
    reviewerName: `Reviewer ${n}`,
    reviewerStudentId: `SV${n}`,
    mode: 'rubric',
    scores: {},
    total: 0,
    rubricId: 'default',
    rubricVersion: '1',
    submittedAt: '2026-12-08T00:00:00.000Z',
    ...overrides,
  });
}

describe("the class's scores, as the group reads them", () => {
  const rubric = DEFAULT_RUBRIC;
  const scoresOf = (value: number) =>
    Object.fromEntries(
      rubric.criteria.map((criterion) => [criterion.id, Math.min(value, criterion.maxPoints)]),
    );
  const totalOf = (value: number) =>
    rubric.criteria.reduce((sum, criterion) => sum + Math.min(value, criterion.maxPoints), 0);

  it('shows nothing below three scores', () => {
    const two = [1, 2].map((n) => review(n, { scores: scoresOf(5), total: totalOf(5) }));
    expect(MIN_REVIEWS_TO_SHOW).toBe(3);
    expect(audienceView(two, { mode: 'rubric', rubric, viewerUid: 'p1' })).toBeNull();
  });

  it('gives the group average, out of the rubric, and each criterion', () => {
    const three = [4, 5, 6].map((value, n) =>
      review(n, { scores: scoresOf(value), total: totalOf(value) }),
    );
    const view = audienceView(three, { mode: 'rubric', rubric, viewerUid: 'p1' })!;
    expect(view.count).toBe(3);
    expect(view.group).toBe(totalOf(5));
    expect(view.outOf).toBe(
      rubric.criteria.reduce((sum, criterion) => sum + criterion.maxPoints, 0),
    );
    expect(view.byCriterion).toHaveLength(rubric.criteria.length);
    expect(view.byCriterion[0]!.mean).toBe(Math.min(5, rubric.criteria[0]!.maxPoints));
    expect(view.own).toBeNull();
  });

  it('never carries who gave what', () => {
    const three = [1, 2, 3].map((n) => review(n, { scores: scoresOf(n), total: totalOf(n) }));
    const text = JSON.stringify(audienceView(three, { mode: 'rubric', rubric, viewerUid: 'p1' }));
    expect(text).not.toContain('Reviewer');
    expect(text).not.toContain('SV1');
  });

  it('on the quick form gives the presenter their own average, once three scored them', () => {
    const quick = (n: number, mine?: number) =>
      review(n, {
        mode: 'quick',
        total: 7 + (n % 2),
        memberScores: mine === undefined ? { other: 6 } : { p1: mine, other: 6 },
      });
    const twoForMe = [quick(1, 9), quick(2, 8), quick(3)];
    const view = audienceView(twoForMe, { mode: 'quick', rubric, viewerUid: 'p1' })!;
    expect(view.outOf).toBe(10);
    expect(view.count).toBe(3);
    expect(view.own).toBeNull();

    const threeForMe = [quick(1, 9), quick(2, 8), quick(3, 7)];
    expect(audienceView(threeForMe, { mode: 'quick', rubric, viewerUid: 'p1' })!.own).toBe(8);
  });

  it('is read only once the presentation is over and scoring is closed', () => {
    expect(audienceVisible({ status: 'completed', peerReviewOpen: false })).toBe(true);
    expect(audienceVisible({ status: 'completed', peerReviewOpen: true })).toBe(false);
    expect(audienceVisible({ status: 'live', peerReviewOpen: false })).toBe(false);
  });
});

describe('where an answer was given', () => {
  it('in the room for a chosen question during the session, in the app otherwise', () => {
    expect(answerChannelFor({ status: 'live' }, { status: 'selected' })).toBe('class');
    expect(answerChannelFor({ status: 'live' }, { status: 'submitted' })).toBe('app');
    expect(answerChannelFor({ status: 'completed' }, { status: 'selected' })).toBe('app');
  });
});

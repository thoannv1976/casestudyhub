import { z } from 'zod';
import type { Rubric } from './rubric';

/**
 * Peer assessment (SRS Module 11).
 *
 * The class scores the group that has just presented, against the same rubric
 * the lecturer uses. What the score is *for* is the decision that shapes this
 * whole module: it is evidence, not arithmetic. Nothing here is added to a
 * final mark. The lecturer reads the distribution the way they would read the
 * room, and decides.
 */

export const peerReviewSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  classId: z.string().min(1),
  /** Absent when the class scored a group project rather than a case study. */
  caseStudyId: z.string().min(1).optional(),
  /** The group being scored. */
  groupId: z.string().min(1),
  reviewerUid: z.string().min(1),
  reviewerName: z.string().min(1),
  reviewerStudentId: z.string().min(1),
  /** The reviewer's own group, so a lecturer can see who scored whom. */
  reviewerGroupId: z.string().nullable().default(null),
  /**
   * Which form was filled in. A quick review leaves `scores` empty and keeps
   * the group's 1-10 in `total`, so every summary of totals still reads it.
   */
  mode: z.enum(['rubric', 'quick']).default('rubric'),
  /** One score per rubric criterion, keyed by criterion id. */
  scores: z.record(z.string(), z.number().nonnegative()),
  total: z.number().nonnegative(),
  /** Quick form only: 1-10 for each presenter scored, keyed by their uid. */
  memberScores: z.record(z.string(), z.number().int().min(1).max(10)).optional(),
  comment: z.string().max(2000).optional(),
  rubricId: z.string().min(1),
  rubricVersion: z.string().min(1),
  submittedAt: z.string().min(1),
});
export type PeerReview = z.infer<typeof peerReviewSchema>;

export const submitPeerReviewSchema = z.object({
  scores: z
    .record(z.string(), z.number({ error: 'errors.peerScoreRequired' }).nonnegative())
    .default({}),
  /** Quick form: the group, 1-10. */
  groupScore: z.number().optional(),
  /** Quick form: the presenters this student could judge, 1-10 each. */
  memberScores: z.record(z.string(), z.number()).optional(),
  comment: z.string().trim().max(2000).optional(),
});
export type SubmitPeerReviewRequest = z.infer<typeof submitPeerReviewSchema>;

/**
 * Checks a set of scores against the rubric the class was given. Every
 * criterion must be scored, and none above its own maximum - a peer score of
 * 30 on a criterion worth 20 is not a strong opinion, it is a mistake.
 */
export function validatePeerScores(
  scores: Record<string, number>,
  rubric: Rubric,
): { ok: true; total: number } | { ok: false; messageKey: string; criterionId?: string } {
  let total = 0;

  for (const criterion of rubric.criteria) {
    const score = scores[criterion.id];
    if (score === undefined || Number.isNaN(score)) {
      return { ok: false, messageKey: 'errors.peerScoreRequired', criterionId: criterion.id };
    }
    if (score < 0 || score > criterion.maxPoints) {
      return { ok: false, messageKey: 'errors.peerScoreOutOfRange', criterionId: criterion.id };
    }
    total += score;
  }

  const extra = Object.keys(scores).filter(
    (id) => !rubric.criteria.some((criterion) => criterion.id === id),
  );
  if (extra.length > 0) return { ok: false, messageKey: 'errors.peerScoreUnknownCriterion' };

  return { ok: true, total };
}

export interface PeerSummary {
  count: number;
  mean: number;
  median: number;
  lowest: number;
  highest: number;
  /** Per criterion, keyed by criterion id. */
  byCriterion: Record<string, { mean: number; lowest: number; highest: number }>;
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/**
 * What the lecturer reads: the shape of the class's opinion, not a number to
 * paste into a grade. The median sits beside the mean on purpose - one
 * friendly group marking a rival down moves the mean and leaves the median
 * alone, and that difference is exactly what the lecturer needs to notice.
 */
export function summarisePeerReviews(reviews: readonly PeerReview[], rubric: Rubric): PeerSummary {
  const totals = reviews.map((review) => review.total);
  const byCriterion: PeerSummary['byCriterion'] = {};

  for (const criterion of rubric.criteria) {
    const values = reviews
      .map((review) => review.scores[criterion.id])
      .filter((value): value is number => typeof value === 'number');

    byCriterion[criterion.id] = {
      mean: values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length,
      lowest: values.length === 0 ? 0 : Math.min(...values),
      highest: values.length === 0 ? 0 : Math.max(...values),
    };
  }

  return {
    count: reviews.length,
    mean: totals.length === 0 ? 0 : totals.reduce((sum, value) => sum + value, 0) / totals.length,
    median: median(totals),
    lowest: totals.length === 0 ? 0 : Math.min(...totals),
    highest: totals.length === 0 ? 0 : Math.max(...totals),
    byCriterion,
  };
}

/** The quick form's scale: one to ten, whole numbers. */
export const QUICK_SCORE_MIN = 1;
export const QUICK_SCORE_MAX = 10;

function onQuickScale(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= QUICK_SCORE_MIN &&
    value <= QUICK_SCORE_MAX
  );
}

/**
 * Checks the short form: the group must be scored, a presenter may be left
 * out (nobody should be made to score a member they did not see speak), and
 * only members of the presenting group can be scored.
 */
export function validateQuickScores(
  input: { groupScore?: number; memberScores?: Record<string, number> },
  presenterUids: readonly string[],
):
  | { ok: true; groupScore: number; memberScores: Record<string, number> }
  | { ok: false; messageKey: string } {
  if (input.groupScore === undefined || Number.isNaN(input.groupScore)) {
    return { ok: false, messageKey: 'errors.peerScoreRequired' };
  }
  if (!onQuickScale(input.groupScore)) {
    return { ok: false, messageKey: 'errors.quickScoreOutOfRange' };
  }
  const memberScores: Record<string, number> = {};
  for (const [uid, value] of Object.entries(input.memberScores ?? {})) {
    if (!presenterUids.includes(uid)) {
      return { ok: false, messageKey: 'errors.notAPresenter' };
    }
    if (!onQuickScale(value)) return { ok: false, messageKey: 'errors.quickScoreOutOfRange' };
    memberScores[uid] = value;
  }
  return { ok: true, groupScore: input.groupScore, memberScores };
}

/**
 * The mean once the most extreme scores are set aside: the top and bottom
 * tenth, rounded down, so it starts trimming at ten scores. A few students
 * marking at random - all ones for a rival, all tens for a friend - then move
 * the figure the lecturer reads far less than they move the plain mean.
 */
export function trimmedMean(values: readonly number[], fraction = 0.1): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const cut = Math.floor(sorted.length * fraction);
  const kept = sorted.slice(cut, sorted.length - cut);
  return kept.reduce((sum, value) => sum + value, 0) / kept.length;
}

export interface QuickStats {
  count: number;
  mean: number;
  median: number;
  trimmedMean: number;
  lowest: number;
  highest: number;
}

function statsOf(values: readonly number[]): QuickStats {
  return {
    count: values.length,
    mean: values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length,
    median: median(values),
    trimmedMean: trimmedMean(values),
    lowest: values.length === 0 ? 0 : Math.min(...values),
    highest: values.length === 0 ? 0 : Math.max(...values),
  };
}

export interface QuickSummary {
  group: QuickStats;
  /** Per presenter, keyed by uid; a presenter nobody scored has count 0. */
  members: Record<string, QuickStats>;
}

/** The class's short-form opinion: of the group, and of each presenter. */
export function summariseQuickReviews(
  reviews: readonly PeerReview[],
  presenterUids: readonly string[],
): QuickSummary {
  const quick = reviews.filter((review) => review.mode === 'quick');
  return {
    group: statsOf(quick.map((review) => review.total)),
    members: Object.fromEntries(
      presenterUids.map((uid) => [
        uid,
        statsOf(
          quick
            .map((review) => review.memberScores?.[uid])
            .filter((value): value is number => typeof value === 'number'),
        ),
      ]),
    ),
  };
}

/**
 * Below this many scores the class's average is not shown to the group: with
 * one or two, the average is somebody's own score.
 */
export const MIN_REVIEWS_TO_SHOW = 3;

/** One criterion's average, as the group reads it. */
export interface AudienceCriterion {
  id: string;
  /** The message key of the criterion's name. */
  key: string;
  mean: number;
  maxPoints: number;
}

/**
 * What the class gave a group, as the group may read it: averages only, never
 * who gave what, and nothing at all below `MIN_REVIEWS_TO_SHOW` scores.
 * Averages are the 10% trimmed mean, the same reading the lecturer's summary
 * gives, rounded to one decimal.
 */
export interface AudienceView {
  mode: 'rubric' | 'quick';
  count: number;
  group: number;
  outOf: number;
  /** Rubric scoring: each criterion's average. */
  byCriterion: AudienceCriterion[];
  /** Quick scoring: the average the class gave this one presenter, if enough did. */
  own: number | null;
}

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/**
 * The group's reading of the class's scores, worked out on the server so no
 * single score reaches a page. Null when there is nothing safe to show.
 */
/** The part of a score the averages are read from: no names, no ids. */
export type ScoreOnly = Pick<PeerReview, 'mode' | 'total' | 'scores' | 'memberScores'>;

export function audienceView(
  reviews: readonly ScoreOnly[],
  input: { mode: 'rubric' | 'quick'; rubric: Rubric; viewerUid: string },
): AudienceView | null {
  if (input.mode === 'quick') {
    const quick = reviews.filter((review) => review.mode === 'quick');
    if (quick.length < MIN_REVIEWS_TO_SHOW) return null;
    const own = quick
      .map((review) => review.memberScores?.[input.viewerUid])
      .filter((value): value is number => typeof value === 'number');
    return {
      mode: 'quick',
      count: quick.length,
      group: oneDecimal(trimmedMean(quick.map((review) => review.total))),
      outOf: QUICK_SCORE_MAX,
      byCriterion: [],
      own: own.length >= MIN_REVIEWS_TO_SHOW ? oneDecimal(trimmedMean(own)) : null,
    };
  }

  const scored = reviews.filter((review) => review.mode !== 'quick');
  if (scored.length < MIN_REVIEWS_TO_SHOW) return null;
  return {
    mode: 'rubric',
    count: scored.length,
    group: oneDecimal(trimmedMean(scored.map((review) => review.total))),
    outOf: input.rubric.criteria.reduce((sum, criterion) => sum + criterion.maxPoints, 0),
    byCriterion: input.rubric.criteria.map((criterion) => ({
      id: criterion.id,
      key: criterion.key,
      mean: oneDecimal(
        trimmedMean(
          scored
            .map((review) => review.scores[criterion.id])
            .filter((value): value is number => typeof value === 'number'),
        ),
      ),
      maxPoints: criterion.maxPoints,
    })),
    own: null,
  };
}

/**
 * Whether the group may read the class's scores: the presentation is over and
 * scoring is closed. A lecturer who reopens scoring hides them again until it
 * closes, so nobody reads an average that is still moving.
 */
export function audienceVisible(session: { status: string; peerReviewOpen: boolean }): boolean {
  return session.status === 'completed' && !session.peerReviewOpen;
}

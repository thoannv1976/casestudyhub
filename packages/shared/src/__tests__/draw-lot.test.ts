import { describe, expect, it } from 'vitest';
import {
  drawPool,
  drawRequestSchema,
  pickAtRandom,
  presentationDrawSchema,
  summariseQuickReviews,
  trimmedMean,
  validateQuickScores,
  type DrawCandidate,
  type PeerReview,
} from '../index';

/**
 * Drawing the presenting groups by lot, and the audience's short scoring form
 * (plan 06/12/2026, parts C and D).
 */

const candidates: DrawCandidate[] = [
  { assignmentId: 'A1', groupId: 'G1', presented: true, complete: true },
  { assignmentId: 'A2', groupId: 'G2', presented: false, complete: true },
  { assignmentId: 'A3', groupId: 'G3', presented: false, complete: false },
  { assignmentId: 'A4', groupId: 'G4', presented: false, complete: true },
];

/** A fixed sequence standing in for the machine's random source. */
function sequence(...values: number[]) {
  let index = 0;
  return (n: number) => {
    const value = values[index++] ?? 0;
    expect(value).toBeLessThan(n);
    return value;
  };
}

describe('who is in the lot', () => {
  it('leaves out groups that have presented, and those that have not handed everything in', () => {
    expect(drawPool(candidates, { includeIncomplete: false }).map((row) => row.groupId)).toEqual([
      'G2',
      'G4',
    ]);
  });

  it('takes the incomplete ones too when the lecturer says so', () => {
    expect(drawPool(candidates, { includeIncomplete: true }).map((row) => row.groupId)).toEqual([
      'G2',
      'G3',
      'G4',
    ]);
  });

  it('leaves out the groups already standing in a draw being redrawn', () => {
    expect(
      drawPool(candidates, { includeIncomplete: true, exclude: ['A2', 'A4'] }).map(
        (row) => row.groupId,
      ),
    ).toEqual(['G3']);
  });
});

describe('drawing without replacement', () => {
  it('never draws the same group twice', () => {
    expect(pickAtRandom(['a', 'b', 'c'], 2, sequence(0, 0))).toEqual(['a', 'b']);
    expect(pickAtRandom(['a', 'b', 'c'], 2, sequence(2, 1))).toEqual(['c', 'b']);
  });

  it('draws what there is when fewer are left than asked for', () => {
    expect(pickAtRandom(['a'], 2, sequence(0))).toEqual(['a']);
    expect(pickAtRandom([], 2, sequence())).toEqual([]);
  });

  it('reaches every group over many draws', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      for (const pick of pickAtRandom(['a', 'b', 'c', 'd'], 1, (n) =>
        Math.floor(Math.random() * n),
      )) {
        seen.add(pick);
      }
    }
    expect([...seen].sort()).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('what a draw may ask for and records', () => {
  it('draws one or two groups, no more', () => {
    expect(drawRequestSchema.safeParse({ count: 1 }).success).toBe(true);
    expect(drawRequestSchema.safeParse({ count: 2, includeIncomplete: true }).success).toBe(true);
    expect(drawRequestSchema.safeParse({ count: 3 }).success).toBe(false);
    expect(drawRequestSchema.safeParse({ count: 0 }).success).toBe(false);
  });

  it('keeps a redraw with its reason, or a withdrawal with nobody drawn instead', () => {
    const parsed = presentationDrawSchema.safeParse({
      id: 'D1',
      classId: 'C1',
      drawnAt: '2026-12-08T01:00:00.000Z',
      drawnByUid: 'lecturer',
      requested: 2,
      includeIncomplete: false,
      poolSize: 2,
      picks: [{ assignmentId: 'A4', groupId: 'G4' }],
      redraws: [
        {
          replacedAssignmentId: 'A2',
          replacedGroupId: 'G2',
          newAssignmentId: null,
          newGroupId: null,
          reason: 'nhóm vắng',
          at: '2026-12-08T01:05:00.000Z',
          byUid: 'lecturer',
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});

describe('the short scoring form', () => {
  const presenters = ['u1', 'u2'];

  it('needs the group scored, from 1 to 10 in whole numbers', () => {
    expect(validateQuickScores({}, presenters)).toEqual({
      ok: false,
      messageKey: 'errors.peerScoreRequired',
    });
    for (const groupScore of [0, 11, 7.5]) {
      expect(validateQuickScores({ groupScore }, presenters)).toEqual({
        ok: false,
        messageKey: 'errors.quickScoreOutOfRange',
      });
    }
    expect(validateQuickScores({ groupScore: 8 }, presenters)).toEqual({
      ok: true,
      groupScore: 8,
      memberScores: {},
    });
  });

  it('lets a presenter be skipped, but scores only members of the presenting group', () => {
    expect(validateQuickScores({ groupScore: 8, memberScores: { u1: 9 } }, presenters)).toEqual({
      ok: true,
      groupScore: 8,
      memberScores: { u1: 9 },
    });
    expect(
      validateQuickScores({ groupScore: 8, memberScores: { stranger: 9 } }, presenters),
    ).toEqual({ ok: false, messageKey: 'errors.notAPresenter' });
    expect(validateQuickScores({ groupScore: 8, memberScores: { u2: 12 } }, presenters)).toEqual({
      ok: false,
      messageKey: 'errors.quickScoreOutOfRange',
    });
  });
});

describe('setting the extreme scores aside', () => {
  it('trims nothing below ten scores', () => {
    expect(trimmedMean([1, 10, 10])).toBe(7);
    expect(trimmedMean([])).toBe(0);
  });

  it('trims the top and bottom tenth from ten scores up', () => {
    // One 1 and one 10 set aside: what is left is eight sevens.
    expect(trimmedMean([1, 7, 7, 7, 7, 7, 7, 7, 7, 10])).toBe(7);
  });
});

function quick(uid: string, group: number, members: Record<string, number> = {}): PeerReview {
  return {
    id: `PS1__${uid}`,
    sessionId: 'PS1',
    classId: 'C1',
    groupId: 'G1',
    reviewerUid: uid,
    reviewerName: uid,
    reviewerStudentId: uid,
    reviewerGroupId: 'G2',
    mode: 'quick',
    scores: {},
    total: group,
    memberScores: members,
    rubricId: 'r',
    rubricVersion: '1',
    submittedAt: '2026-12-08T01:00:00.000Z',
  };
}

describe("the class's short-form opinion", () => {
  it('reads the group and each presenter, and counts only who scored them', () => {
    const summary = summariseQuickReviews(
      [quick('a', 8, { u1: 9 }), quick('b', 6, { u1: 7, u2: 5 }), quick('c', 10)],
      ['u1', 'u2', 'u3'],
    );
    expect(summary.group).toMatchObject({ count: 3, mean: 8, median: 8, lowest: 6, highest: 10 });
    expect(summary.members.u1).toMatchObject({ count: 2, mean: 8 });
    expect(summary.members.u2).toMatchObject({ count: 1, mean: 5 });
    expect(summary.members.u3).toMatchObject({ count: 0, mean: 0 });
  });

  it('ignores rubric scores, which are on another scale', () => {
    const rubricReview = { ...quick('d', 80), mode: 'rubric' as const };
    expect(summariseQuickReviews([quick('a', 8), rubricReview], []).group.count).toBe(1);
  });
});

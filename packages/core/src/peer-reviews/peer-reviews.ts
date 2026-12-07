import { FieldValue } from 'firebase-admin/firestore';
import {
  COLLECTIONS,
  peerReviewSchema,
  validatePeerScores,
  validateQuickScores,
  type PeerReview,
} from '@casestudyhub/shared';
import { getDb } from '../firebase/admin';
import { policyOfAssignmentId } from '../policy/policy-store';
import { AppError } from '../errors';
import { getSession } from '../sessions/sessions';
import { findMembership, listMembers } from '../groups/groups';
import type { SessionUser } from '../auth/types';

/**
 * Peer assessment (SRS Module 11).
 *
 * One review per student per presentation, so the document id is
 * `sessionId__uid` for the same reason a question's is: a student who presses
 * submit twice has changed their mind, not voted twice.
 *
 * These scores are never added to a grade. The shared module says why; this
 * file is what keeps it true - nothing here writes to `grades`.
 */

export function peerReviewId(sessionId: string, uid: string): string {
  return `${sessionId}__${uid}`;
}

function parse(data: FirebaseFirestore.DocumentData): PeerReview | null {
  const parsed = peerReviewSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export interface ReviewerProfile {
  fullName: string;
  studentId: string;
}

export async function submitPeerReview(
  reviewer: SessionUser,
  sessionId: string,
  profile: ReviewerProfile,
  input: {
    scores: Record<string, number>;
    groupScore?: number;
    memberScores?: Record<string, number>;
    comment?: string;
  },
): Promise<PeerReview> {
  const session = await getSession(sessionId);
  if (!session) throw new AppError('NOT_FOUND', 'errors.sessionNotFound');
  if (!session.peerReviewOpen) throw new AppError('POLICY_VIOLATION', 'errors.peerReviewClosed');

  // A group cannot score itself. That is the whole point of peer assessment.
  const membership = await findMembership(session.classId, reviewer.uid);
  if (membership?.groupId === session.groupId) {
    throw new AppError('POLICY_VIOLATION', 'errors.cannotReviewOwnGroup');
  }

  const rubric = (await policyOfAssignmentId(session.assignmentId)).rubric;
  let scored: Pick<PeerReview, 'mode' | 'scores' | 'total' | 'memberScores'>;
  if (session.audienceScoring === 'quick') {
    // Who presented is read here, not taken from the form: a score for
    // someone outside the group would be a score of nobody.
    const presenterUids = (await listMembers(session.classId))
      .filter((member) => member.groupId === session.groupId)
      .map((member) => member.studentUid);
    const quick = validateQuickScores(input, presenterUids);
    if (!quick.ok) throw new AppError('VALIDATION_FAILED', quick.messageKey);
    scored = {
      mode: 'quick',
      scores: {},
      total: quick.groupScore,
      memberScores: quick.memberScores,
    };
  } else {
    const checked = validatePeerScores(input.scores, rubric);
    if (!checked.ok) {
      throw new AppError('VALIDATION_FAILED', checked.messageKey, {
        details: checked.criterionId ? { criterionId: checked.criterionId } : undefined,
      });
    }
    scored = { mode: 'rubric', scores: input.scores, total: checked.total };
  }

  const review: PeerReview = {
    id: peerReviewId(sessionId, reviewer.uid),
    sessionId,
    classId: session.classId,
    ...(session.caseStudyId ? { caseStudyId: session.caseStudyId } : {}),
    groupId: session.groupId,
    reviewerUid: reviewer.uid,
    reviewerName: profile.fullName,
    reviewerStudentId: profile.studentId,
    reviewerGroupId: membership?.groupId ?? null,
    ...scored,
    ...(input.comment ? { comment: input.comment } : {}),
    rubricId: rubric.id,
    rubricVersion: rubric.version,
    submittedAt: new Date().toISOString(),
  };

  await getDb()
    .collection(COLLECTIONS.peerReviews)
    .doc(review.id)
    // Replaced whole, not merged: a presenter left out on a second try must
    // lose the score the first try gave them.
    .set({ ...review, updatedAt: FieldValue.serverTimestamp() });

  return review;
}

export async function listPeerReviews(sessionId: string): Promise<PeerReview[]> {
  const snapshot = await getDb()
    .collection(COLLECTIONS.peerReviews)
    .where('sessionId', '==', sessionId)
    .get();

  return snapshot.docs
    .map((doc) => parse(doc.data()))
    .filter((review): review is PeerReview => review !== null)
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
}

export async function getOwnPeerReview(sessionId: string, uid: string): Promise<PeerReview | null> {
  const snapshot = await getDb()
    .collection(COLLECTIONS.peerReviews)
    .doc(peerReviewId(sessionId, uid))
    .get();
  return snapshot.exists ? parse(snapshot.data() as FirebaseFirestore.DocumentData) : null;
}

/** Every peer score a group has collected across its presentations. */
export async function listPeerReviewsForGroup(groupId: string): Promise<PeerReview[]> {
  const snapshot = await getDb()
    .collection(COLLECTIONS.peerReviews)
    .where('groupId', '==', groupId)
    .get();

  return snapshot.docs
    .map((doc) => parse(doc.data()))
    .filter((review): review is PeerReview => review !== null);
}

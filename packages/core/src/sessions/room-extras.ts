import { FieldValue } from 'firebase-admin/firestore';
import {
  COLLECTIONS,
  DEFAULT_RUBRIC,
  MIN_REVIEWS_TO_SHOW,
  audienceView,
  topQuestionIds,
  type AudienceView,
  type ClassQuestion,
  type PeerReview,
  type PresentationSession,
  type ScoreOnly,
} from '@casestudyhub/shared';
import { getDb } from '../firebase/admin';
import { policyOfAssignment, policyOfClass } from '../policy/policy-store';
import { getAssignment } from '../assignments/assignments';
import { projectTargetOf } from '../projects/projects';
import { listPeerReviews } from '../peer-reviews/peer-reviews';
import { qaPolicyOfClass } from '../questions/questions';
import { aiHelpUsed } from '../ai/answers';

/** Why the group sees what it sees of the class's scores. */
export type AudienceState = 'shown' | 'scoringOpen' | 'tooFew' | 'notScored';

export interface RoomExtras {
  /** Once the presentation is over: its most important questions, at most ten. */
  topIds: string[];
  /** The presenting group's suggestions from the model: the class's cap and how many are used. */
  aiHelp: { limit: number; used: number } | null;
  /** The class's scores as the presenting group may read them, once it may. */
  audience: AudienceView | null;
  /** For the presenting group once the presentation is over; null otherwise. */
  audienceState: AudienceState | null;
}

/**
 * What the room shows beside the wall, worked out on the server from data the
 * viewer never receives whole: the ranking reads the links between repeated
 * questions that students are not sent, and the averages read every score.
 */
export async function roomExtras(
  session: PresentationSession,
  questions: readonly ClassQuestion[],
  viewer: { uid: string; isPresenter: boolean },
): Promise<RoomExtras> {
  const topIds = session.status === 'completed' ? topQuestionIds(questions) : [];
  if (!viewer.isPresenter) return { topIds, aiHelp: null, audience: null, audienceState: null };

  const { afterClassQa } = await qaPolicyOfClass(session.classId);
  const aiHelp =
    afterClassQa.groupAiHelp > 0
      ? { limit: afterClassQa.groupAiHelp, used: await aiHelpUsed(session.id, session.groupId) }
      : null;

  return { topIds, aiHelp, ...(await audienceFor(session, viewer.uid)) };
}

/**
 * The class's averages for one presenter of the session, and why. Read only
 * once the presentation is over and scoring is closed; a lecturer who reopens
 * scoring hides them until it closes again.
 */
export async function audienceFor(
  session: PresentationSession,
  viewerUid: string,
): Promise<{ audience: AudienceView | null; audienceState: AudienceState | null }> {
  if (session.status !== 'completed') return { audience: null, audienceState: null };
  if (session.peerReviewOpen) return { audience: null, audienceState: 'scoringOpen' };

  const reviews = await listPeerReviews(session.id);
  if (reviews.length === 0) return { audience: null, audienceState: 'notScored' };

  // A session scored before the choice of form existed was scored on the
  // rubric, as its reviews say.
  const mode = session.audienceScoring ?? 'rubric';
  const policy = mode === 'rubric' ? await policyOfSession(session) : null;
  const audience = audienceView(await scoresToShow(session, reviews), {
    mode,
    // The quick form reads no rubric; any will do.
    rubric: policy?.rubric ?? DEFAULT_RUBRIC,
    viewerUid,
  });
  return { audience, audienceState: audience ? 'shown' : 'tooFew' };
}

/**
 * The scores the group's averages are read from.
 *
 * Once the group has read its averages, they stay what they were until at
 * least `MIN_REVIEWS_TO_SHOW` more scores arrive: otherwise one late score,
 * or one score changed after scoring reopened, could be read off the
 * difference - which is the very thing the threshold is there to prevent.
 */
async function scoresToShow(
  session: PresentationSession,
  reviews: readonly PeerReview[],
): Promise<ScoreOnly[]> {
  const current: ScoreOnly[] = reviews.map((review) => ({
    mode: review.mode,
    total: review.total,
    scores: review.scores,
    ...(review.memberScores ? { memberScores: review.memberScores } : {}),
  }));
  const ref = getDb().collection(COLLECTIONS.audienceSnapshots).doc(session.id);
  const snapshot = await ref.get();
  const shown = snapshot.exists ? (snapshot.get('scores') as ScoreOnly[] | undefined) : undefined;

  if (shown && current.length - shown.length < MIN_REVIEWS_TO_SHOW) return shown;
  if (current.length >= MIN_REVIEWS_TO_SHOW) {
    await ref.set({
      sessionId: session.id,
      classId: session.classId,
      scores: current,
      count: current.length,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  return current;
}

/**
 * The framework a session was scored under: the version its case froze, or
 * the one recorded on the class group project - which has no assignment row.
 */
async function policyOfSession(session: PresentationSession) {
  const assignment = await getAssignment(session.assignmentId);
  if (assignment) return policyOfAssignment(assignment);
  const project = await projectTargetOf(session.assignmentId);
  return project ? policyOfAssignment(project) : policyOfClass(session.classId);
}

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  CLASS_VISIBLE_DELIVERABLE_IDS,
  CLASS_VISIBLE_VIDEO_IDS,
  listDraws,
  listSessions,
  sessionAskers,
  assertCanViewClass,
  currentVersions,
  findMembership,
  getAssignment,
  getCase,
  getClassById,
  getOwnPeerReview,
  getSession,
  listGroups,
  listMembers,
  listPeerReviews,
  listResponders,
  listSessionQuestions,
  listSubmissions,
  qaCompletion,
  policyOfAssignment,
  policyOfClass,
  projectTargetOf,
  votesOf,
  qaPolicyOfClass,
  roomCalls,
  roomExtras,
} from '@casestudyhub/core';
import {
  redactForViewer,
  roleKeyOf,
  summarisePeerReviews,
  summariseQuickReviews,
  type Submission,
} from '@casestudyhub/shared';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import { Badge, Card, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/form';
import { Link } from '@/i18n/navigation';
import { SessionRoom } from './session-room';
import { PresentationMaterials, type MaterialView } from './presentation-materials';
import { NextGroup } from './next-group';

function materialOf(submission: Submission | undefined): MaterialView | null {
  if (!submission) return null;
  return {
    id: submission.id,
    fileName: submission.fileName,
    versionNumber: submission.versionNumber,
    contentType: submission.contentType ?? null,
    externalUrl: submission.externalUrl ?? null,
  };
}

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}): Promise<Metadata> {
  const { sessionId } = await params;
  const session = await getSession(sessionId);
  if (!session) return { title: 'Session' };
  const caseStudy = session.caseStudyId ? await getCase(session.caseStudyId) : null;
  return { title: caseStudy?.title ?? 'Session' };
}

/**
 * The room, as everyone in it sees it.
 *
 * One page serves three audiences at once: the lecturer running the clock,
 * the group presenting, and the rest of the class watching and asking. What
 * differs between them is which controls are rendered, never which data is
 * fetched behind their back - every read here has already passed
 * `assertCanViewClass`.
 */
export default async function SessionPage({
  params,
}: {
  params: Promise<{ locale: string; sessionId: string }>;
}) {
  const { locale, sessionId } = await params;
  setRequestLocale(locale);

  const user = await requireSessionUser();
  const t = await getTranslations('session');
  const tPeer = await getTranslations('peerReview');
  const tRubric = await getTranslations('rubric');
  const tRoles = await getTranslations('roles');
  const tError = await getTranslations('errors');
  const tProject = await getTranslations('project');

  const session = await getSession(sessionId);
  if (!session) notFound();

  try {
    await assertCanViewClass(user, session.classId);
  } catch {
    return <Alert tone="error">{tError('notInThisClass')}</Alert>;
  }

  const isStaff = user.role === 'admin' || user.role === 'lecturer';
  const qaPolicy = await qaPolicyOfClass(session.classId);

  const [details, assignment, caseStudy, groups, members, membership, questions, myVotes] =
    await Promise.all([
      getClassById(session.classId),
      getAssignment(session.assignmentId),
      session.caseStudyId ? getCase(session.caseStudyId) : Promise.resolve(null),
      listGroups(session.classId),
      listMembers(session.classId),
      findMembership(session.classId, user.uid),
      listSessionQuestions(sessionId),
      votesOf(user.uid, sessionId),
    ]);

  // Everything in the room reads from one framework: the clock's limits, the
  // rubric the class scores against, the Q&A checklist. It is the version the
  // work froze, so opening an old session still shows its own rules - which
  // for the class group project is the version recorded on the project, not
  // whatever the class runs under today.
  const project = assignment ? null : await projectTargetOf(session.assignmentId);
  const policy = assignment
    ? await policyOfAssignment(assignment)
    : project
      ? await policyOfAssignment(project)
      : await policyOfClass(session.classId);

  const group = groups.find((candidate) => candidate.id === session.groupId);
  const presenters = members.filter((member) => member.groupId === session.groupId);
  const isPresenter = membership?.groupId === session.groupId;
  // The top ten, the group's suggestions left, the class's averages.
  const extras = await roomExtras(session, questions, { uid: user.uid, isPresenter });

  // The deck is the one thing the rest of the class may open, and only once
  // the session has started (see `classMayViewSubmission`). Read against the
  // session's own target rather than an assignment: the class group project
  // has no assignment row, and its pitch deck is what the room shows.
  const submissions = currentVersions(await listSubmissions(session.assignmentId));
  const slides = submissions.find(
    (submission) => submission.deliverableId === CLASS_VISIBLE_DELIVERABLE_IDS[session.kind],
  );
  const video = submissions.find(
    (submission) => submission.deliverableId === CLASS_VISIBLE_VIDEO_IDS[session.kind],
  );

  // Drawn by lot with a second group behind this one: the lecturer starts it
  // from here once this room is done.
  let nextGroup: { assignmentId: string; groupName: string } | null = null;
  if (isStaff) {
    const [draws, classSessions] = await Promise.all([
      listDraws(session.classId),
      listSessions(session.classId),
    ]);
    const picks = draws[0]?.picks ?? [];
    const here = picks.findIndex((pick) => pick.assignmentId === session.assignmentId);
    const started = new Set(classSessions.map((row) => row.assignmentId));
    const next =
      here >= 0 ? picks.slice(here + 1).find((pick) => !started.has(pick.assignmentId)) : undefined;
    if (next) {
      nextGroup = {
        assignmentId: next.assignmentId,
        groupName: groups.find((row) => row.id === next.groupId)?.groupName ?? next.groupId,
      };
    }
  }

  // A student reads back only their own score; the distribution is the
  // lecturer's to read. Peers scoring each other's scores would be a spiral.
  const ownReview = await getOwnPeerReview(sessionId, user.uid);
  const peerReviews = isStaff ? await listPeerReviews(sessionId) : [];
  const quickScoring = session.audienceScoring === 'quick';
  const peerSummary =
    isStaff && !quickScoring ? summarisePeerReviews(peerReviews, policy.rubric) : null;
  const quickSummary =
    isStaff && quickScoring
      ? summariseQuickReviews(
          peerReviews,
          presenters.map((member) => member.studentUid),
        )
      : null;

  // The Q&A checklist of the Guide is the lecturer's, not the class's: it
  // names members who have not yet answered anything.
  const completion = isStaff
    ? qaCompletion(
        questions,
        presenters.map((member) => member.studentUid),
        await listResponders(sessionId),
        policy.qa.minClassQuestions,
      )
    : null;

  return (
    <div className="space-y-8">
      <Card>
        <CardTitle>{t('presenters')}</CardTitle>
        <ul className="mt-4 space-y-2">
          {presenters.length === 0 ? (
            <li className="text-muted text-sm">{t('noPresenters')}</li>
          ) : (
            presenters.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{member.fullName}</span>
                <span className="text-muted font-mono text-xs">{member.studentId}</span>
                {member.roleIds.map((roleId) => (
                  <Badge key={roleId} tone="accent">
                    {roleId} · {tRoles(`${roleKeyOf(roleId)}.title`)}
                  </Badge>
                ))}
              </li>
            ))
          )}
        </ul>
      </Card>

      <Card>
        <CardTitle>{t('slides')}</CardTitle>
        <div className="mt-4">
          <PresentationMaterials deck={materialOf(slides)} video={materialOf(video)} />
        </div>
      </Card>

      {nextGroup ? (
        <Card>
          <CardTitle>{t('nextTitle')}</CardTitle>
          <div className="mt-3">
            <NextGroup assignmentId={nextGroup.assignmentId} groupName={nextGroup.groupName} />
          </div>
        </Card>
      ) : null}

      {completion ? (
        <Card>
          <CardTitle>{t('qaChecklist')}</CardTitle>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              {completion.enoughClassQuestions ? '✓' : '·'}{' '}
              {t('qaQuestions', {
                count: completion.classQuestions,
                min: policy.qa.minClassQuestions,
              })}
            </li>
            <li>
              {completion.everyMemberAnswered ? '✓' : '·'}{' '}
              {t('qaMembers', {
                answered: completion.membersAnswered.length,
                total: presenters.length,
              })}
            </li>
            {completion.membersWithoutAnswer.length > 0 ? (
              <li className="text-muted">
                {t('qaWaiting', {
                  names: completion.membersWithoutAnswer
                    .map(
                      (uid) =>
                        presenters.find((member) => member.studentUid === uid)?.fullName ?? uid,
                    )
                    .join(', '),
                })}
              </li>
            ) : null}
          </ul>
        </Card>
      ) : null}

      {quickSummary ? (
        <Card>
          <CardTitle>{tPeer('summaryTitle')}</CardTitle>
          <p className="text-muted mt-2 text-sm">{tPeer('evidenceOnly')}</p>
          <div data-testid="quick-summary">
            {quickSummary.group.count === 0 ? (
              <p className="text-muted mt-4 text-sm">{tPeer('noScores')}</p>
            ) : (
              <>
                <p className="mt-4 text-sm">
                  {tPeer('quickOverall', {
                    count: quickSummary.group.count,
                    mean: quickSummary.group.mean.toFixed(1),
                    trimmed: quickSummary.group.trimmedMean.toFixed(1),
                    median: quickSummary.group.median.toFixed(1),
                    lowest: quickSummary.group.lowest,
                    highest: quickSummary.group.highest,
                  })}
                </p>
                <ul className="mt-3 space-y-1 text-sm">
                  {presenters.map((member) => {
                    const row = quickSummary.members[member.studentUid];
                    return (
                      <li key={member.id} className="flex flex-wrap justify-between gap-2">
                        <span>{member.fullName}</span>
                        <span className="tabular-nums">
                          {row && row.count > 0
                            ? tPeer('quickMember', {
                                trimmed: row.trimmedMean.toFixed(1),
                                count: row.count,
                              })
                            : tPeer('quickMemberNone')}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-muted mt-3 text-xs">{tPeer('trimmedHint')}</p>
              </>
            )}
          </div>
        </Card>
      ) : null}

      {peerSummary ? (
        <Card>
          <CardTitle>{tPeer('summaryTitle')}</CardTitle>
          <p className="text-muted mt-2 text-sm">{tPeer('evidenceOnly')}</p>
          {peerSummary.count === 0 ? (
            <p className="text-muted mt-4 text-sm">{tPeer('noScores')}</p>
          ) : (
            <>
              <p className="mt-4 text-sm">
                {tPeer('overall', {
                  count: peerSummary.count,
                  mean: peerSummary.mean.toFixed(1),
                  median: peerSummary.median.toFixed(1),
                  lowest: peerSummary.lowest,
                  highest: peerSummary.highest,
                })}
              </p>
              <ul className="mt-3 space-y-1 text-sm">
                {policy.rubric.criteria.map((criterion) => {
                  const row = peerSummary.byCriterion[criterion.id];
                  return (
                    <li key={criterion.id} className="flex flex-wrap justify-between gap-2">
                      <span>{tRubric(criterion.key.replace(/^rubric\./, ''))}</span>
                      <span className="tabular-nums">
                        {(row?.mean ?? 0).toFixed(1)} / {criterion.maxPoints}
                        <span className="text-muted ml-2 text-xs">
                          {tPeer('range', { lowest: row?.lowest ?? 0, highest: row?.highest ?? 0 })}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Card>
      ) : null}

      {isStaff ? (
        <p className="text-sm">
          <Link
            href={`/teaching/${session.classId}/questions/${sessionId}`}
            className="text-brand-600 dark:text-brand-300 font-medium underline"
          >
            {t('questionBoardLink')}
          </Link>
        </p>
      ) : null}

      <SessionRoom
        sessionId={sessionId}
        presenters={presenters.map((member) => ({
          uid: member.studentUid,
          fullName: member.fullName,
        }))}
        policy={policy}
        afterClassQa={qaPolicy.afterClassQa}
        liveQaUrl={qaPolicy.liveQaUrl}
        ownUid={user.uid}
        isStaff={isStaff}
        isStudent={user.role === 'student'}
        // A project has no case to name, so the room is named after what is
        // being presented.
        title={caseStudy?.title ?? tProject('subject')}
        subtitle={`${group?.groupName ?? session.groupId}${details ? ` · ${details.className}` : ''}`}
        initial={{
          session,
          questions: questions.map((question) =>
            redactForViewer(question, {
              uid: user.uid,
              isStaff,
              isPresenter,
              aiHelpOn: extras.aiHelp !== null,
            }),
          ),
          myVotes,
          ownReview,
          isPresenter,
          askers: isStaff ? await sessionAskers(sessionId) : null,
          calls: await roomCalls(sessionId, { uid: user.uid, isStaff }),
          ...extras,
        }}
      />
    </div>
  );
}

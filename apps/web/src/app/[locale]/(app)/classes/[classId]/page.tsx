import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  listCaseQuestions,
  listClassQuestions,
  audienceFor,
  choosableCases,
  classParticipation,
  findSessionForAssignment,
  findMembership,
  getCase,
  getPolicy,
  getClassById,
  lateAtServerTime,
  listAssignmentsOfGroup,
  listClassesOfStudent,
  listGroups,
  listMembers,
  listPublishedGradesOfStudent,
  listSessions,
  listSubmissions,
  policyOfAssignment,
  projectTarget,
  volunteering,
} from '@casestudyhub/core';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import {
  callCount,
  officialAnswer,
  rankByImportance,
  redactForViewer,
  TOP_QUESTIONS,
  type AudienceView,
} from '@casestudyhub/shared';
import { Badge, Card, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { CasePicker } from './case-picker';
import { Alert } from '@/components/ui/form';
import { GroupPicker } from './group-picker';
import { GroupWorkspace } from './group-workspace';
import { VolunteerCard } from './volunteer-card';
import { BlockHeading, WorkSummary, requiredTally } from './work-blocks';
import { HeroBanner } from '@/components/ui/banner';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ classId: string }>;
}): Promise<Metadata> {
  const { classId } = await params;
  const details = await getClassById(classId);
  return { title: details?.className ?? 'Class' };
}

export default async function StudentClassPage({
  params,
}: {
  params: Promise<{ locale: string; classId: string }>;
}) {
  const { locale, classId } = await params;
  setRequestLocale(locale);

  const user = await requireSessionUser();
  const t = await getTranslations('groups');
  const tClasses = await getTranslations('classes');
  const tWorkspace = await getTranslations('workspace');
  const tSession = await getTranslations('session');
  const tGrading = await getTranslations('grading');
  const tProject = await getTranslations('project');
  const tVolunteer = await getTranslations('volunteer');
  const tError = await getTranslations('errors');
  const tParticipation = await getTranslations('participation');
  const tPage = await getTranslations('classPage');

  const details = await getClassById(classId);
  if (!details) notFound();

  // A student only sees a class they actually belong to.
  const enrollments = await listClassesOfStudent(user.uid);
  const enrolled = enrollments.some(
    (enrollment) => enrollment.classId === classId && enrollment.status === 'active',
  );
  if (!enrolled) {
    return <Alert tone="error">{tError('notInThisClass')}</Alert>;
  }

  const [groups, members, membership, sessions] = await Promise.all([
    listGroups(classId),
    listMembers(classId),
    findMembership(classId, user.uid),
    listSessions(classId),
  ]);

  // A session that has not started yet is not yet the class's business: the
  // slides and the question wall open when the group takes the floor.
  const openSessions = sessions.filter((session) => session.status !== 'scheduled');

  // The picker only appears in a class whose lecturer opened self-selection,
  // and it is built from the same reads the rest of the page already made.
  const picker = details.caseSelection === 'groups_choose' ? await choosableCases(classId) : null;
  const groupNameOf = (groupId: string) =>
    groups.find((group) => group.id === groupId)?.groupName ?? groupId;
  const ownGroupHasCase = Boolean(
    picker?.cases.some((row) => row.claims.some((claim) => claim.groupId === membership?.groupId)),
  );

  /**
   * A group's work area, one per case it has been given.
   *
   * Every case, not the first one: a group can be set more than one in a term,
   * and showing a single card left the other one with no way to hand anything
   * in at all.
   */
  const assignments = membership ? await listAssignmentsOfGroup(membership.groupId) : [];
  const published = await listPublishedGradesOfStudent(user.uid);

  const cards = await Promise.all(
    assignments.map(async (assignment) => {
      const [submissions, caseStudy, policy, bank] = await Promise.all([
        listSubmissions(assignment.id),
        getCase(assignment.caseStudyId),
        // The version this assignment froze, so two cases set under two
        // frameworks each ask for what they actually asked for.
        policyOfAssignment(assignment),
        listCaseQuestions(assignment.caseStudyId, { forOtherCohort: true }),
      ]);
      return {
        assignment,
        submissions,
        caseStudy,
        policy,
        // What earlier classes most wanted to know about this case, heaviest
        // first: the questions this group should expect, to prepare for.
        earlier: bank.filter((question) => question.classId !== classId).slice(0, TOP_QUESTIONS),
        // The server decides whether the window has closed, so every viewer
        // sees the same answer whatever their device clock says.
        overdue: lateAtServerTime(assignment),
        // A mark exists for a student only once the lecturer published it; a
        // draft is the lecturer's working note, not a result.
        grade: published.find((row) => row.assignmentId === assignment.id) ?? null,
      };
    }),
  );

  // The class group project is separate work from any case study: every group
  // hands the same one in, in the final week. It appears as soon as the
  // lecturer has set a deadline, whether or not the group has a case yet.
  const project = membership ? await projectTarget(classId, membership.groupId) : null;

  // Volunteering to present is open to a group whether or not it has handed
  // anything in yet. The window is decided on the server, so every student in
  // the class sees the same answer whatever their device clock says.
  // The student's own line of the attendance table: how they are doing, read
  // from the same calculation the lecturer sees.
  const participation =
    user.role === 'student'
      ? ((await classParticipation(classId)).rows.find((row) => row.studentUid === user.uid) ??
        null)
      : null;

  const floor = await volunteering(classId);
  const ownVolunteer = floor.volunteers.find((row) => row.groupId === membership?.groupId) ?? null;
  const projectSubmissions = project ? await listSubmissions(project.id) : [];
  const projectOverdue = project ? lateAtServerTime(project) : false;

  // Two different frameworks can be in play for one mark, and conflating them
  // would be a quiet lie: the deliverables a group still owes come from the
  // version their assignment froze, while the weighting behind a published
  // mark is whatever that mark was computed under.
  /**
   * What the class gave the group, shown to the group once the presentation
   * is over and scoring is closed (plan 08/12/2026, which brought it forward
   * from the published mark): averages only, never who gave what, nothing
   * below three scores. Worked out here, on the server, so no single score
   * reaches a page.
   */
  async function audienceOf(assignmentId: string): Promise<AudienceView | null> {
    const session = await findSessionForAssignment(assignmentId);
    return session ? (await audienceFor(session, user.uid)).audience : null;
  }

  // Every presentation that is over: the class's averages for the student's
  // own group, and the ten questions the class most wanted answered in each.
  const completed = sessions.filter((session) => session.status === 'completed');
  const caseTitles = new Map(
    await Promise.all(
      [...new Set(completed.map((session) => session.caseStudyId).filter(Boolean))].map(
        async (caseId) => [caseId!, (await getCase(caseId!))?.title ?? caseId!] as const,
      ),
    ),
  );
  const subjectOf = (session: (typeof completed)[number]) =>
    session.caseStudyId
      ? (caseTitles.get(session.caseStudyId) ?? session.caseStudyId)
      : tProject('subject');
  const ownScores = membership
    ? await Promise.all(
        completed
          .filter((session) => session.groupId === membership.groupId)
          .map(async (session) => ({ session, ...(await audienceFor(session, user.uid)) })),
      )
    : [];
  const classQuestions = completed.length > 0 ? await listClassQuestions(classId) : [];
  const topBySession = completed
    .map((session) => ({
      session,
      // Ranked on the full questions, then each redacted for this student:
      // the asker's name stays hidden as it is on the wall.
      top: rankByImportance(classQuestions.filter((question) => question.sessionId === session.id))
        .slice(0, TOP_QUESTIONS)
        .map((question) => redactForViewer(question, { uid: user.uid, isStaff: false })),
    }))
    .filter((row) => row.top.length > 0);

  const marks = await Promise.all(
    cards
      .filter((card) => card.grade !== null)
      .map(async (card) => ({
        assignmentId: card.assignment.id,
        title: card.caseStudy?.title ?? card.assignment.caseStudyId,
        grade: card.grade,
        policy: await getPolicy(card.grade!.policyId, card.grade!.policyVersion),
        audience: await audienceOf(card.assignment.id),
      })),
  );

  // What each block says when there is nothing to hand in yet, and why: a
  // block that simply vanished is what made two pieces of work look like one.
  // A group that has chosen is waiting on the lecturer, not on itself: telling
  // it "no case yet" under its own "Your group's" badge read as a fault.
  const caseEmpty = !membership
    ? tPage('joinGroupFirst')
    : picker && !ownGroupHasCase
      ? tPage('chooseCaseAbove')
      : picker
        ? tPage('caseChosenWaiting')
        : tPage('noCaseYet');
  const projectEmpty = !membership ? tPage('joinGroupFirst') : tPage('projectNotOpen');

  const caseSummary = cards.reduce(
    (sum, card) => {
      const tally = requiredTally(card.policy.deliverables, card.submissions);
      return {
        done: sum.done + tally.done,
        total: sum.total + tally.total,
        deadline:
          sum.deadline === null || card.assignment.submissionDeadline < sum.deadline
            ? card.assignment.submissionDeadline
            : sum.deadline,
      };
    },
    { done: 0, total: 0, deadline: null as string | null },
  );
  const projectSummary = project
    ? requiredTally(project.deliverables, projectSubmissions)
    : { done: 0, total: 0 };
  const ownGroupName = membership ? groupNameOf(membership.groupId) : null;

  return (
    <div className="space-y-8">
      <HeroBanner
        testId="class-banner"
        eyebrow={tPage('eyebrow')}
        title={details.className}
        image="classroom"
      >
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="font-mono font-semibold">{details.classCode}</span>
          {ownGroupName ? <span>{tPage('yourGroup', { group: ownGroupName })}</span> : null}
        </p>
      </HeroBanner>

      <nav aria-label={tPage('summaryLabel')} className="grid gap-3 sm:grid-cols-2">
        <WorkSummary
          href="#case-study"
          tint="case"
          number={1}
          title={tPage('caseTitle')}
          deadline={caseSummary.deadline}
          done={caseSummary.done}
          total={caseSummary.total}
          emptyText={caseSummary.total === 0 ? caseEmpty : null}
        />
        <WorkSummary
          href="#group-project"
          tint="project"
          number={2}
          title={tPage('projectTitle')}
          deadline={project?.submissionDeadline ?? null}
          done={projectSummary.done}
          total={projectSummary.total}
          emptyText={project ? null : projectEmpty}
        />
      </nav>

      <Card tint="case" id="case-study" testId="block-case-study">
        <BlockHeading
          number={1}
          title={tPage('caseTitle')}
          hint={tPage('caseHint')}
          image="caseAnalysis"
        />
        <div className="mt-5 space-y-5">
          {picker ? (
            <CasePicker
              classId={classId}
              deadline={details.caseSelectionDeadline ?? null}
              ownGroupHasCase={ownGroupHasCase}
              // Whether the window is open was decided by the server, with the
              // server's clock: the deadline is the same for everybody in the class.
              canChoose={Boolean(membership?.groupId) && picker.open && user.role === 'student'}
              cases={picker.cases.map((row) => ({
                study: {
                  id: row.study.id,
                  caseCode: row.study.caseCode,
                  title: row.study.title,
                  company: row.study.company,
                },
                takenByGroupNames: row.claims.map((claim) => groupNameOf(claim.groupId)),
                takenByOwnGroup: row.claims.some((claim) => claim.groupId === membership?.groupId),
                capacity: row.capacity,
              }))}
            />
          ) : null}

          {cards.length === 0 ? (
            <p className="text-sm font-medium" data-testid="case-empty">
              {caseEmpty}
            </p>
          ) : null}

          {cards.map((card) => (
            <div key={card.assignment.id} className="surface-card rounded-xl p-4 sm:p-5">
              <GroupWorkspace
                targetId={card.assignment.id}
                deliverables={[...card.policy.deliverables]}
                submissions={card.submissions}
                subjectLabel={tWorkspace('case')}
                subject={card.caseStudy?.title ?? card.assignment.caseStudyId}
                presentationDate={card.assignment.presentationDate}
                submissionDeadline={card.assignment.submissionDeadline}
                canSubmit={user.role === 'student'}
                overdue={card.overdue}
                slidesRange={card.policy.slides}
              />
              {card.earlier.length > 0 ? (
                <div
                  className="mt-5 rounded-xl bg-[var(--tint-case-bg)] p-4"
                  data-testid="earlier-questions"
                >
                  <h3 className="text-base font-semibold">{tPage('earlierTitle')}</h3>
                  <p className="text-muted mt-1 text-sm">{tPage('earlierHint')}</p>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
                    {card.earlier.map((question) => (
                      <li key={question.id}>
                        {question.text}
                        <span className="text-muted ml-2 text-xs">
                          {tPage('earlierInterest', {
                            count: question.upvotes + question.interestLater,
                          })}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <Link
                    href={`/cases/${card.assignment.caseStudyId}`}
                    className="text-brand-600 dark:text-brand-300 mt-3 inline-block text-sm font-medium underline"
                  >
                    {tPage('earlierAll')}
                  </Link>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Card>

      <Card tint="project" id="group-project" testId="block-group-project">
        <BlockHeading
          number={2}
          title={tPage('projectTitle')}
          hint={tPage('projectHint')}
          image="shopApp"
        />
        <div className="mt-5 space-y-5">
          {project ? (
            <div className="surface-card rounded-xl p-4 sm:p-5">
              {project.deliverables.some((item) => item.id === 'project-app-url') ? (
                <p className="mb-4 rounded-lg bg-[var(--tone-warning-bg)] px-3 py-2 text-sm text-[var(--tone-warning-fg)]">
                  {tPage('noPasswords')}
                </p>
              ) : null}
              <GroupWorkspace
                targetId={project.id}
                deliverables={project.deliverables}
                submissions={projectSubmissions}
                subjectLabel={tProject('subjectLabel')}
                subject={tProject('subject')}
                submissionDeadline={project.submissionDeadline}
                canSubmit={user.role === 'student'}
                overdue={projectOverdue}
              />
            </div>
          ) : (
            <p className="text-sm font-medium" data-testid="project-empty">
              {projectEmpty}
            </p>
          )}

          {floor.project ? (
            <div className="surface-card rounded-xl p-4 sm:p-5">
              <CardTitle>{tVolunteer('title')}</CardTitle>
              <div className="mt-3">
                <VolunteerCard
                  classId={classId}
                  slots={floor.project.presentationSlots}
                  taken={floor.volunteers.length}
                  ownGroupVolunteered={ownVolunteer !== null}
                  ownSlot={ownVolunteer?.slot ?? null}
                  canVolunteer={
                    floor.open && user.role === 'student' && Boolean(membership?.groupId)
                  }
                  closedBecause={floor.closedBecause}
                  volunteers={floor.volunteers.map((row) => groupNameOf(row.groupId))}
                />
              </div>
            </div>
          ) : null}
        </div>
      </Card>

      {participation ? (
        <Card tint="me">
          <CardTitle>{tParticipation('ownTitle')}</CardTitle>
          <div className="mt-2 space-y-1 text-sm" data-testid="own-participation">
            {participation.eligibleSessions === 0 ? (
              <p className="text-muted">{tParticipation('ownNone')}</p>
            ) : (
              <>
                <p>
                  {tParticipation('ownBody', {
                    eligible: participation.eligibleSessions,
                    asked: participation.sessionsAsked,
                    reviewed: participation.sessionsReviewed,
                    featured: participation.featuredQuestions,
                  })}
                </p>
                {callCount(participation.calls) > 0 ? (
                  <p data-testid="own-called">
                    {tParticipation('ownCalled', {
                      count: callCount(participation.calls),
                      ...participation.calls,
                    })}
                  </p>
                ) : null}
                {participation.attendance !== null ? (
                  <p className="font-semibold">
                    {tParticipation('ownScore', { score: participation.attendance })}
                  </p>
                ) : null}
              </>
            )}
          </div>
        </Card>
      ) : null}

      {ownScores.length > 0 ? (
        <Card tint="me" testId="own-audience">
          <CardTitle>{tPage('audienceTitle')}</CardTitle>
          <ul className="mt-3 space-y-3 text-sm">
            {ownScores.map(({ session, audience, audienceState }) => (
              <li key={session.id}>
                <p className="font-medium">{subjectOf(session)}</p>
                {audience ? (
                  <p data-testid="own-audience-score">
                    {tGrading('audienceGroup', {
                      score: audience.group,
                      outOf: audience.outOf,
                      count: audience.count,
                    })}
                    {audience.own !== null
                      ? ` ${tGrading('audienceOwn', { score: audience.own })}`
                      : ''}
                  </p>
                ) : (
                  <p className="text-muted">
                    {audienceState === 'scoringOpen'
                      ? tPage('audienceWaiting')
                      : audienceState === 'notScored'
                        ? tPage('audienceNotScored')
                        : tPage('audienceTooFew')}
                  </p>
                )}
                <Link
                  href={`/sessions/${session.id}`}
                  className="text-brand-600 dark:text-brand-300 text-xs font-medium underline"
                >
                  {tPage('audienceDetails')}
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-muted mt-3 text-xs">{tGrading('audienceNote')}</p>
        </Card>
      ) : null}

      {topBySession.length > 0 ? (
        <Card tint="case" testId="class-top-questions">
          <CardTitle icon="chat" tone="case">
            {tPage('topTitle')}
          </CardTitle>
          <p className="text-muted mt-2 text-sm">{tPage('topHint')}</p>
          <div className="mt-4 space-y-3">
            {topBySession.map(({ session, top }) => (
              <details key={session.id} className="surface-card rounded-xl p-4">
                <summary className="cursor-pointer text-sm">
                  <span className="font-semibold">{groupNameOf(session.groupId)}</span>
                  <span className="ml-2">{subjectOf(session)}</span>
                </summary>
                <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm">
                  {top.map((question) => {
                    const answer = officialAnswer(question);
                    return (
                      <li key={question.id}>
                        <p>{question.text}</p>
                        <p className="text-muted text-xs">
                          {tPage('earlierInterest', {
                            count: question.upvotes + question.interestLater,
                          })}
                        </p>
                        {answer ? (
                          <p className="border-brand-300 mt-1 border-l-2 pl-3">
                            {answer.text}
                            {answer.source === 'group' && question.answerAiUse === 'edited'
                              ? ` (${tPage('aiUseEdited')})`
                              : ''}
                            {answer.source === 'group' && question.answerAiUse === 'verbatim'
                              ? ` (${tPage('aiUseVerbatim')})`
                              : ''}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
                <Link
                  href={`/sessions/${session.id}`}
                  className="text-brand-600 dark:text-brand-300 mt-3 inline-block text-xs font-medium underline"
                >
                  {tPage('topOpen')}
                </Link>
              </details>
            ))}
          </div>
        </Card>
      ) : null}

      {marks.map((mark) => (
        <Card key={mark.assignmentId}>
          <CardTitle>{tGrading('yourMark')}</CardTitle>
          <p className="text-muted mt-1 text-sm">{mark.title}</p>
          <p className="mt-3 text-3xl font-semibold tabular-nums">{mark.grade?.finalScore}</p>
          <p className="text-muted mt-2 text-sm">
            {tGrading('yourMarkBreakdown', {
              group: mark.grade?.groupScore ?? 0,
              individual: mark.grade?.individualScore ?? 0,
              team: Math.round(mark.policy.grading.teamWeight * 100),
              solo: Math.round(mark.policy.grading.individualWeight * 100),
            })}
          </p>
          {mark.audience ? (
            <div className="mt-3 space-y-1 text-sm" data-testid="audience-mean">
              <p>
                {tGrading('audienceGroup', {
                  score: mark.audience.group,
                  outOf: mark.audience.outOf,
                  count: mark.audience.count,
                })}
              </p>
              {mark.audience.own ? (
                <p>{tGrading('audienceOwn', { score: mark.audience.own })}</p>
              ) : null}
              <p className="text-muted text-xs">{tGrading('audienceNote')}</p>
            </div>
          ) : null}
          <p className="text-muted mt-1 text-xs">
            {tGrading('policyVersion', { version: mark.grade?.policyVersion ?? '' })}
          </p>
        </Card>
      ))}

      {openSessions.length > 0 ? (
        <Card>
          <CardTitle>{tSession('inClassTitle')}</CardTitle>
          <p className="text-muted mt-2 text-sm">{tSession('inClassHint')}</p>
          {details?.liveQaUrl ? (
            <a
              href={details.liveQaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-600 dark:text-brand-300 mt-2 inline-block text-sm font-medium underline"
            >
              {tSession('liveQaLink')}
            </a>
          ) : null}
          <ul className="mt-4 space-y-2">
            {openSessions.map((session) => {
              const group = groups.find((candidate) => candidate.id === session.groupId);
              return (
                <li key={session.id} className="flex flex-wrap items-center gap-3 text-sm">
                  <Link
                    href={`/sessions/${session.id}`}
                    className="text-brand-600 dark:text-brand-300 font-medium underline"
                  >
                    {group?.groupName ?? session.groupId}
                  </Link>
                  <Badge tone={session.status === 'completed' ? 'neutral' : 'info'}>
                    {tSession(`status.${session.status}`)}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      <Card>
        <CardTitle>{t('title')}</CardTitle>
        <p className="text-muted mt-2 text-sm">{tClasses('groupsHint')}</p>
        <div className="mt-4">
          <GroupPicker classId={classId} groups={groups} members={members} ownUid={user.uid} />
        </div>
      </Card>
    </div>
  );
}

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  CLASS_VISIBLE_DELIVERABLE_IDS,
  aiIsAvailable,
  assertCanManageClass,
  currentVersions,
  getCase,
  getQuestionClusters,
  getSession,
  listGroups,
  listSessionQuestions,
  listSubmissions,
  sessionAskers,
} from '@casestudyhub/core';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import { Alert } from '@/components/ui/form';
import { Card } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { QuestionBoard } from '../question-board';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Questions' };

/**
 * Every question the class asked one presentation - a case study or the group
 * project alike: who still owes one, by name, and the model's grouping of the
 * wall into themes. Read on the server, because it needs the class roster.
 */
export default async function SessionQuestionsPage({
  params,
}: {
  params: Promise<{ locale: string; classId: string; sessionId: string }>;
}) {
  const { locale, classId, sessionId } = await params;
  setRequestLocale(locale);

  const user = await requireSessionUser();
  const t = await getTranslations('questionBoard');
  const tError = await getTranslations('errors');

  if (user.role !== 'lecturer' && user.role !== 'admin') {
    return <Alert tone="error">{tError('forbidden')}</Alert>;
  }
  try {
    await assertCanManageClass(user, classId);
  } catch {
    return <Alert tone="error">{tError('notYourClass')}</Alert>;
  }

  const session = await getSession(sessionId);
  if (!session || session.classId !== classId) notFound();

  const [groups, questions, askers, clusters, aiAvailable, caseStudy, submissions] =
    await Promise.all([
      listGroups(classId),
      listSessionQuestions(sessionId),
      sessionAskers(sessionId),
      getQuestionClusters(sessionId),
      aiIsAvailable(),
      session.caseStudyId ? getCase(session.caseStudyId) : Promise.resolve(null),
      listSubmissions(session.assignmentId).then(currentVersions),
    ]);

  const group = groups.find((candidate) => candidate.id === session.groupId);
  // The model reads the files a group handed in, never a link: a deck that
  // lives on Google Slides or Canva is out of its reach.
  const deck = submissions.find(
    (submission) => submission.deliverableId === CLASS_VISIBLE_DELIVERABLE_IDS[session.kind],
  );
  const onlyLinks = Boolean(deck?.externalUrl) && !submissions.some((row) => row.storagePath);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/sessions/${sessionId}`}
          className="text-brand-600 dark:text-brand-300 text-sm font-medium underline"
        >
          ← {t('backToRoom')}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted mt-2 text-sm">
          {group?.groupName ?? session.groupId}
          {caseStudy ? ` · ${caseStudy.title}` : ''}
        </p>
      </div>

      {onlyLinks ? (
        <p className="surface-card rounded-lg px-4 py-3 text-sm" data-testid="ai-case-only">
          {t('aiCaseOnly')}
        </p>
      ) : null}

      <Card>
        <QuestionBoard
          sessionId={sessionId}
          questions={questions}
          askers={askers}
          clusters={clusters}
          aiAvailable={aiAvailable}
        />
      </Card>
    </div>
  );
}

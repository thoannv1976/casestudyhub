import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  caseVotesOf,
  sharedCaseInsight,
  aiIsAvailable,
  assertCanReadCase,
  getCase,
  getTutorSession,
  listCaseQuestions,
  listCaseVersions,
} from '@casestudyhub/core';
import { officialAnswer, TOP_QUESTIONS } from '@casestudyhub/shared';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import { Badge, Card, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/form';
import { Link } from '@/i18n/navigation';
import { AnswerBank } from './answer-bank';
import { InterestButton } from './interest-button';
import { CaseEditor } from './case-editor';
import { SuggestedQuestions } from './suggested-questions';
import { Tutor } from './tutor';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ caseId: string }>;
}): Promise<Metadata> {
  const { caseId } = await params;
  const caseStudy = await getCase(caseId);
  return { title: caseStudy?.title ?? 'Case study' };
}

/**
 * The knowledge base a case accumulates (SRS Module 12.5).
 *
 * Every question every class ever asked about this case, with the answers -
 * the two or three the group gave in the room, and the rest answered against
 * the case material afterwards. A student from a later cohort reads it with
 * the askers' names removed: the questions are the material, the names are
 * not.
 */
export default async function CaseKnowledgePage({
  params,
}: {
  params: Promise<{ locale: string; caseId: string }>;
}) {
  const { locale, caseId } = await params;
  setRequestLocale(locale);

  const user = await requireSessionUser();
  const t = await getTranslations('caseBank');
  const tQuestions = await getTranslations('questions');
  const tTutor = await getTranslations('tutor');
  const tSuggestions = await getTranslations('suggestions');
  const tError = await getTranslations('errors');
  const tKnowledge = await getTranslations('caseKnowledge');

  const caseStudy = await getCase(caseId);
  if (!caseStudy) notFound();

  try {
    await assertCanReadCase(user, caseStudy);
  } catch {
    return <Alert tone="error">{tError('forbidden')}</Alert>;
  }

  const isStaff = user.role === 'admin' || user.role === 'lecturer';
  // A later cohort reads the bank anonymised; the lecturer of the class that
  // asked still sees who asked, because it counts toward the individual mark.
  const questions = await listCaseQuestions(caseId, { forOtherCohort: !isStaff });
  const versions = isStaff ? await listCaseVersions(caseId) : [];
  const myMarks = new Set(await caseVotesOf(user.uid, caseId));
  // What the lecturer published from earlier classes; staff edit it on its own page.
  const shared = isStaff ? null : await sharedCaseInsight(caseId);

  const aiAvailable = await aiIsAvailable();
  // A tutor conversation belongs to one student, and is loaded for them only.
  const tutorSession = isStaff ? null : await getTutorSession(caseId, user.uid);

  // What a reader is given: the lecturer's settled answer, else the group's.
  // An AI suggestion nobody settled is not an answer, and students never get it.
  const answered = questions.filter((question) => officialAnswer(question));
  // Answered aloud by the group, whether or not the lecturer settled it since.
  const byRoom = questions.filter(
    (question) => question.answerText && !question.answeredByAi && question.answerChannel !== 'app',
  );
  const unanswered = questions.length - answered.length;
  const awaitingSuggestion = questions.filter(
    (question) => !question.finalAnswer && !question.aiSuggestion,
  ).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{caseStudy.title}</h1>
          <p className="text-muted mt-2 font-mono text-sm">{caseStudy.caseCode}</p>
        </div>
        {isStaff ? (
          <Link
            href={`/cases/${caseId}/knowledge`}
            className="bg-accent-500 hover:bg-accent-600 inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold text-white"
            data-testid="knowledge-link"
          >
            {tKnowledge('open')}
          </Link>
        ) : null}
      </div>

      {shared ? (
        <Card tint="class" testId="shared-knowledge">
          <CardTitle icon="book" tone="class">
            {tKnowledge('sharedTitle')}
          </CardTitle>
          <p className="text-muted mt-2 text-sm">
            {tKnowledge('sharedHint', { cohort: shared.cohortLabel })}
          </p>
          {shared.discussionQuestions.length > 0 ? (
            <div className="mt-4">
              <h3 className="text-sm font-semibold">{tKnowledge('lists.discussionQuestions')}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {shared.discussionQuestions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {shared.faq.length > 0 ? (
            <div className="mt-4">
              <h3 className="text-sm font-semibold">{tKnowledge('faqTitle')}</h3>
              <dl className="mt-2 space-y-3 text-sm">
                {shared.faq.map((item) => (
                  <div key={item.question}>
                    <dt className="font-medium">{item.question}</dt>
                    <dd className="text-muted mt-1">{item.answer}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <CardTitle>{t('title')}</CardTitle>
        <p className="text-muted mt-2 text-sm">{t('purpose')}</p>
        <p className="mt-3 text-sm">
          {t('counts', {
            total: questions.length,
            inRoom: byRoom.length,
            open: unanswered,
          })}
        </p>

        {isStaff ? (
          <div className="mt-4">
            <AnswerBank caseId={caseId} available={aiAvailable} pending={awaitingSuggestion} />
          </div>
        ) : null}
      </Card>

      {isStaff ? <CaseEditor caseStudy={caseStudy} versions={versions} /> : null}

      {isStaff ? (
        <Card>
          <CardTitle>{tSuggestions('title')}</CardTitle>
          <div className="mt-4">
            <SuggestedQuestions caseId={caseId} available={aiAvailable} />
          </div>
        </Card>
      ) : (
        <Card>
          <CardTitle>{tTutor('title')}</CardTitle>
          <p className="text-muted mt-2 text-sm">{tTutor('purpose')}</p>
          <div className="mt-4">
            <Tutor caseId={caseId} available={aiAvailable} initial={tutorSession} />
          </div>
        </Card>
      )}

      {questions.length > TOP_QUESTIONS ? (
        // The bank is ranked already; the first ten are what every cohort
        // so far most wanted answered, read before the whole list.
        <Card tint="case" testId="case-top-questions">
          <CardTitle icon="chat" tone="case">
            {t('topTitle')}
          </CardTitle>
          <p className="text-muted mt-2 text-sm">{t('topHint')}</p>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm">
            {questions.slice(0, TOP_QUESTIONS).map((question) => {
              const answer = officialAnswer(question);
              return (
                <li key={question.id}>
                  <p>{question.text}</p>
                  <p className="text-muted text-xs">
                    {tQuestions('interestLabel', {
                      count: question.upvotes + question.interestLater,
                    })}
                  </p>
                  {answer ? (
                    <p className="border-brand-300 mt-1 border-l-2 pl-3">{answer.text}</p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </Card>
      ) : null}

      <ul className="space-y-3">
        {questions.length === 0 ? (
          <li className="text-muted text-sm">{t('empty')}</li>
        ) : (
          questions.map((question) => {
            const answer = officialAnswer(question);
            return (
              <li key={question.id} className="surface-card rounded-xl p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{tQuestions(`categories.${question.category}`)}</Badge>
                  {answer?.source === 'final' ? <Badge tone="brand">{t('settled')}</Badge> : null}
                  {answer?.source === 'ai' ? (
                    <Badge tone="accent">{t('answeredByAi')}</Badge>
                  ) : null}
                  {answer?.source === 'group' ? (
                    <Badge tone="brand">
                      {answer.channel === 'app' ? t('answeredInApp') : t('answeredInRoom')}
                    </Badge>
                  ) : null}
                  {answer?.source === 'group' && question.answerAiUse === 'edited' ? (
                    <Badge tone="warning">{tQuestions('aiUseEdited')}</Badge>
                  ) : null}
                  {answer?.source === 'group' && question.answerAiUse === 'verbatim' ? (
                    <Badge tone="warning">{tQuestions('aiUseVerbatim')}</Badge>
                  ) : null}
                  {question.featuredQuestion ? (
                    <Badge tone="accent">{tQuestions('featuredQuestion')}</Badge>
                  ) : null}
                  {question.featuredAnswer ? (
                    <Badge tone="accent">{tQuestions('featuredAnswer')}</Badge>
                  ) : null}
                  {question.aiGroundedInCase === false ? <Badge>{t('notInTheCase')}</Badge> : null}
                  <span className="ml-auto">
                    <InterestButton
                      caseId={caseId}
                      questionId={question.id}
                      count={question.upvotes + question.interestLater}
                      marked={myMarks.has(question.id)}
                      disabled={question.askedByUid === user.uid}
                    />
                  </span>
                </div>

                <p className="mt-3 text-sm font-medium">{question.text}</p>

                {answer ? (
                  <p className="border-brand-300 mt-3 border-l-2 pl-3 text-sm">{answer.text}</p>
                ) : (
                  <p className="text-muted mt-3 text-sm">{t('notYetAnswered')}</p>
                )}
                {answer?.source === 'final' &&
                question.answerText &&
                !question.answeredByAi &&
                question.answerText !== answer.text ? (
                  <p className="text-muted mt-2 text-xs">
                    {t('groupSaid')}: {question.answerText}
                  </p>
                ) : null}

                {isStaff && question.aiSuggestion && !question.finalAnswer ? (
                  <div className="mt-3 rounded-lg border border-dashed border-[var(--border-subtle)] p-3 text-sm">
                    <p className="text-muted text-xs">
                      {t('suggestionLabel', { model: question.aiSuggestion.model })}
                      {question.aiSuggestion.groundedInCase ? '' : ` · ${t('notInTheCase')}`}
                    </p>
                    <p className="mt-1">{question.aiSuggestion.text}</p>
                  </div>
                ) : null}
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  aiIsAvailable,
  getCase,
  getCaseInsightDraft,
  listCaseInsights,
  listCaseQuestions,
} from '@casestudyhub/core';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import { Alert } from '@/components/ui/form';
import { Link } from '@/i18n/navigation';
import { KnowledgeEditor } from './knowledge-editor';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; caseId: string }>;
}): Promise<Metadata> {
  const { locale, caseId } = await params;
  const [caseStudy, t] = await Promise.all([
    getCase(caseId),
    getTranslations({ locale, namespace: 'caseKnowledge' }),
  ]);
  return { title: `${t('title')} · ${caseStudy?.title ?? ''}` };
}

/**
 * What a case has taught every class that presented it, for the lecturer to
 * read, correct and publish for the classes after (see `cases/insights.ts`).
 */
export default async function CaseInsightPage({
  params,
}: {
  params: Promise<{ locale: string; caseId: string }>;
}) {
  const { locale, caseId } = await params;
  setRequestLocale(locale);

  const user = await requireSessionUser();
  const t = await getTranslations('caseKnowledge');
  const tError = await getTranslations('errors');
  if (user.role !== 'admin' && user.role !== 'lecturer') {
    return <Alert tone="error">{tError('forbidden')}</Alert>;
  }

  const caseStudy = await getCase(caseId);
  if (!caseStudy) notFound();

  const [draft, versions, questions, aiAvailable] = await Promise.all([
    getCaseInsightDraft(caseId),
    listCaseInsights(caseId),
    listCaseQuestions(caseId),
    aiIsAvailable(),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <Link
          href={`/cases/${caseId}`}
          className="text-brand-600 dark:text-brand-300 text-sm font-medium underline"
        >
          ← {caseStudy.title}
        </Link>
        <h1 className="page-title mt-3">{t('title')}</h1>
        <p className="text-muted mt-2 text-sm">{t('purpose')}</p>
      </div>

      <KnowledgeEditor
        caseId={caseId}
        draft={draft}
        versions={versions}
        aiAvailable={aiAvailable}
        questionCount={questions.length}
      />
    </div>
  );
}

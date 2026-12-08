'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type {
  CaseFaq,
  CaseInsight,
  CaseInsightBody,
  CaseInsightDraft,
  CaseInsightTopic,
} from '@casestudyhub/shared';
import { useRouter } from '@/i18n/navigation';
import { Alert, Button, Field, Input, Textarea } from '@/components/ui/form';
import { Badge, Card, CardTitle } from '@/components/ui/card';

/**
 * Drafting and publishing a case's knowledge.
 *
 * The model's draft fills the form; the lecturer changes what they disagree
 * with and publishes. A published version is never edited - publishing again
 * makes the next version - so the form always starts from the newest thing
 * there is, draft or version, and nothing already published can be lost.
 */

const LISTS = ['misconceptions', 'caseGaps', 'discussionQuestions', 'caseAdditions'] as const;
type ListKey = (typeof LISTS)[number];

interface FormState {
  cohortLabel: string;
  shareWithStudents: boolean;
  topics: CaseInsightTopic[];
  lists: Record<ListKey, string>;
  faq: CaseFaq[];
}

function fromBody(body: CaseInsightBody | null, cohortLabel = '', share = true): FormState {
  return {
    cohortLabel,
    shareWithStudents: share,
    topics: body?.topics ?? [],
    lists: Object.fromEntries(LISTS.map((key) => [key, (body?.[key] ?? []).join('\n')])) as Record<
      ListKey,
      string
    >,
    faq: body?.faq ?? [],
  };
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

export function KnowledgeEditor({
  caseId,
  draft,
  versions,
  aiAvailable,
  questionCount,
}: {
  caseId: string;
  draft: CaseInsightDraft | null;
  versions: CaseInsight[];
  aiAvailable: boolean;
  questionCount: number;
}) {
  const t = useTranslations('caseKnowledge');
  const tAi = useTranslations('ai');
  const tError = useTranslations();
  const locale = useLocale();
  const router = useRouter();

  const latest = versions[0] ?? null;
  // The draft wins only when it is newer than what was last published.
  const startFromDraft =
    draft !== null && (latest === null || draft.createdAt > latest.publishedAt);
  const [form, setForm] = useState<FormState>(() =>
    startFromDraft
      ? fromBody(draft, latest?.cohortLabel ?? '', latest?.shareWithStudents ?? true)
      : fromBody(latest, latest?.cohortLabel ?? '', latest?.shareWithStudents ?? true),
  );
  const [busy, setBusy] = useState<'draft' | 'publish' | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function post(body: Record<string, unknown>) {
    const response = await fetch(`/api/cases/${caseId}/insights`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
      return null;
    }
    return payload;
  }

  async function askModel() {
    setBusy('draft');
    setErrorKey(null);
    setNotice(null);
    try {
      const payload = (await post({ action: 'draft' })) as { draft: CaseInsightDraft } | null;
      if (payload) {
        setForm((current) => ({
          ...fromBody(payload.draft, current.cohortLabel, current.shareWithStudents),
        }));
        setNotice(t('drafted', { model: payload.draft.model }));
        router.refresh();
      }
    } finally {
      setBusy(null);
    }
  }

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    setBusy('publish');
    setErrorKey(null);
    setNotice(null);
    try {
      const payload = (await post({
        action: 'publish',
        cohortLabel: form.cohortLabel,
        shareWithStudents: form.shareWithStudents,
        topics: form.topics,
        ...Object.fromEntries(LISTS.map((key) => [key, lines(form.lists[key])])),
        faq: form.faq.filter((item) => item.question.trim() && item.answer.trim()),
      })) as { insight: CaseInsight } | null;
      if (payload) {
        setNotice(t('published', { version: payload.insight.version }));
        router.refresh();
      }
    } finally {
      setBusy(null);
    }
  }

  const setTopic = (index: number, patch: Partial<CaseInsightTopic>) =>
    setForm((current) => ({
      ...current,
      topics: current.topics.map((topic, at) => (at === index ? { ...topic, ...patch } : topic)),
    }));
  const setFaq = (index: number, patch: Partial<CaseFaq>) =>
    setForm((current) => ({
      ...current,
      faq: current.faq.map((item, at) => (at === index ? { ...item, ...patch } : item)),
    }));

  return (
    <div className="space-y-6">
      {errorKey ? <Alert tone="error">{tError(errorKey)}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <Card tint="case" testId="knowledge-draft">
        <CardTitle icon="chart" tone="case">
          {t('draftTitle')}
        </CardTitle>
        <p className="text-muted mt-2 text-sm">{t('draftHint', { count: questionCount })}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {aiAvailable ? (
            <Button onClick={() => void askModel()} disabled={busy !== null}>
              {busy === 'draft' ? tAi('reading') : t('draftButton')}
            </Button>
          ) : (
            <p className="text-muted text-sm">{tAi('notConfigured')}</p>
          )}
          <a
            className="text-brand-600 dark:text-brand-300 text-sm font-medium underline"
            href={`/api/cases/${caseId}/insights/export?format=csv&locale=${locale}`}
          >
            {t('exportCsv')}
          </a>
        </div>
        {draft ? (
          <p className="text-muted mt-3 text-xs" data-testid="draft-basis">
            {t('basis', { ...draft.basis })} · {draft.model}
          </p>
        ) : null}
        <p className="text-muted mt-2 text-xs">{tAi('advisory')}</p>
      </Card>

      <form onSubmit={publish} className="space-y-6" data-testid="knowledge-form">
        <Card>
          <CardTitle icon="presentation" tone="me">
            {t('topicsTitle')}
          </CardTitle>
          {form.topics.length === 0 ? (
            <p className="text-muted mt-3 text-sm">{t('topicsNone')}</p>
          ) : (
            <ol className="mt-4 space-y-4">
              {form.topics.map((topic, index) => (
                <li key={index} className="surface-card space-y-2 rounded-xl p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="accent">{t('weight', { weight: topic.weight })}</Badge>
                    <span className="text-muted text-xs">
                      {t('topicQuestions', { count: topic.questionIds.length })}
                    </span>
                  </div>
                  <Input
                    aria-label={t('topicTitle')}
                    value={topic.title}
                    onChange={(event) => setTopic(index, { title: event.target.value })}
                  />
                  <Textarea
                    aria-label={t('topicSummary')}
                    rows={2}
                    value={topic.summary}
                    onChange={(event) => setTopic(index, { summary: event.target.value })}
                  />
                  <Button
                    variant="ghost"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        topics: current.topics.filter((_, at) => at !== index),
                      }))
                    }
                  >
                    {t('remove')}
                  </Button>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card>
          <div className="grid gap-5 lg:grid-cols-2">
            {LISTS.map((key) => (
              <Field key={key} label={t(`lists.${key}`)} htmlFor={key} hint={t('oneLine')}>
                <Textarea
                  id={key}
                  rows={6}
                  value={form.lists[key]}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      lists: { ...current.lists, [key]: event.target.value },
                    }))
                  }
                />
              </Field>
            ))}
          </div>
        </Card>

        <Card>
          <CardTitle icon="chat" tone="class">
            {t('faqTitle')}
          </CardTitle>
          <p className="text-muted mt-2 text-sm">{t('faqHint')}</p>
          <ol className="mt-4 space-y-4">
            {form.faq.map((item, index) => (
              <li key={index} className="surface-card space-y-2 rounded-xl p-4">
                <Input
                  aria-label={t('faqQuestion')}
                  value={item.question}
                  onChange={(event) => setFaq(index, { question: event.target.value })}
                />
                <Textarea
                  aria-label={t('faqAnswer')}
                  rows={3}
                  value={item.answer}
                  onChange={(event) => setFaq(index, { answer: event.target.value })}
                />
                <Button
                  variant="ghost"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      faq: current.faq.filter((_, at) => at !== index),
                    }))
                  }
                >
                  {t('remove')}
                </Button>
              </li>
            ))}
          </ol>
          <div className="mt-3">
            <Button
              variant="ghost"
              onClick={() =>
                setForm((current) => ({
                  ...current,
                  faq: [...current.faq, { question: '', answer: '' }],
                }))
              }
            >
              {t('faqAdd')}
            </Button>
          </div>
        </Card>

        <Card tint="project">
          <CardTitle icon="upload" tone="project">
            {t('publishTitle')}
          </CardTitle>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={t('cohortLabel')} htmlFor="cohortLabel" hint={t('cohortHint')}>
              <Input
                id="cohortLabel"
                required
                value={form.cohortLabel}
                onChange={(event) =>
                  setForm((current) => ({ ...current, cohortLabel: event.target.value }))
                }
              />
            </Field>
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm">
            <Input
              id="shareWithStudents"
              type="checkbox"
              checked={form.shareWithStudents}
              onChange={(event) =>
                setForm((current) => ({ ...current, shareWithStudents: event.target.checked }))
              }
            />
            {t('share')}
          </label>
          <p className="text-muted mt-2 text-xs">{t('publishHint')}</p>
          <div className="mt-4">
            <Button type="submit" disabled={busy !== null}>
              {t('publish', { version: (latest?.version ?? 0) + 1 })}
            </Button>
          </div>
        </Card>
      </form>

      <Card testId="knowledge-versions">
        <CardTitle icon="folder" tone="class">
          {t('versionsTitle')}
        </CardTitle>
        {versions.length === 0 ? (
          <p className="text-muted mt-3 text-sm">{t('versionsNone')}</p>
        ) : (
          <ul className="mt-4 space-y-2 text-sm">
            {versions.map((version) => (
              <li key={version.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Badge tone="brand">v{version.version}</Badge>
                <span className="font-medium">{version.cohortLabel}</span>
                <span className="text-muted">
                  {version.publishedByName} · {version.publishedAt.slice(0, 10)}
                </span>
                {version.shareWithStudents ? <Badge tone="info">{t('shared')}</Badge> : null}
                <a
                  className="text-brand-600 dark:text-brand-300 font-medium underline"
                  href={`/api/cases/${caseId}/insights/export?format=docx&version=${version.version}&locale=${locale}`}
                >
                  {t('exportDocx')}
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

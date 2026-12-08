'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';

/**
 * "Quan tâm" on a question in a case's bank. A later cohort's mark is how a
 * question asked years ago keeps rising when it still matters.
 */
export function InterestButton({
  caseId,
  questionId,
  count,
  marked,
  disabled = false,
}: {
  caseId: string;
  questionId: string;
  count: number;
  marked: boolean;
  /** One's own question, or a viewer who may not mark. */
  disabled?: boolean;
}) {
  const t = useTranslations('questions');
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState({ count, marked });

  async function toggle() {
    setBusy(true);
    try {
      const response = await fetch(`/api/cases/${caseId}/interest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionId }),
      });
      if (!response.ok) return;
      const { interest } = (await response.json()) as { interest: number };
      setState((current) => ({ count: interest, marked: !current.marked }));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy || disabled}
      onClick={() => void toggle()}
      aria-pressed={state.marked}
      aria-label={t('interestLabel', { count: state.count })}
      title={t('interestHint')}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium tabular-nums transition-colors disabled:opacity-50 ${
        state.marked
          ? 'bg-accent-500 border-transparent text-white'
          : 'surface-card hover:border-accent-400'
      }`}
    >
      <span aria-hidden="true">{state.marked ? '★' : '☆'}</span>
      {t('interest')} · {state.count}
    </button>
  );
}

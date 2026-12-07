'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PeerReview, Rubric } from '@casestudyhub/shared';
import { Alert, Button, Field, Input, Textarea } from '@/components/ui/form';

/**
 * The class scores the group that has just presented.
 *
 * The same rubric the lecturer marks against, one number per criterion, on a
 * phone in a lecture theatre. Submitting again replaces the earlier score
 * rather than adding a second one, and the note under the form says plainly
 * what the score is for: it is evidence the lecturer reads, never arithmetic
 * that moves a mark.
 */
export function PeerReviewForm({
  sessionId,
  own,
  rubric,
  mode = 'rubric',
  presenters = [],
  open,
  onChanged,
}: {
  sessionId: string;
  /** Handed down by the room, so the class scores the session's own rubric. */
  rubric: Rubric;
  /** The rubric form, or the short one: the group and each presenter, 1-10. */
  mode?: 'rubric' | 'quick';
  presenters?: { uid: string; fullName: string }[];
  own: PeerReview | null;
  open: boolean;
  /** Asks the room to poll again, so every panel sees the same state. */
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations('peerReview');
  const tRubric = useTranslations('rubric');
  const tError = useTranslations();

  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) {
    return <p className="text-muted text-sm">{own ? t('closedWithScore') : t('closed')}</p>;
  }

  if (mode === 'quick') {
    return (
      <QuickReviewForm
        sessionId={sessionId}
        own={own}
        presenters={presenters}
        onChanged={onChanged}
      />
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setErrorKey(null);
    setNotice(null);

    try {
      const scores = Object.fromEntries(
        rubric.criteria.map((criterion) => [criterion.id, Number(form.get(criterion.id))]),
      );
      const response = await fetch(`/api/sessions/${sessionId}/peer-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scores, comment: String(form.get('comment') ?? '') || undefined }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      const payload = await response.json();
      setNotice(t('saved', { total: payload.review.total }));
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {errorKey ? <Alert tone="error">{tError(errorKey)}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <p className="text-muted text-sm">{own ? t('editHint') : t('hint')}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        {rubric.criteria.map((criterion) => (
          <Field
            key={criterion.id}
            label={`${tRubric(criterion.key.replace(/^rubric\./, ''))} · ${criterion.maxPoints}`}
            htmlFor={criterion.id}
          >
            <Input
              id={criterion.id}
              name={criterion.id}
              type="number"
              inputMode="numeric"
              min={0}
              max={criterion.maxPoints}
              step={1}
              required
              defaultValue={own?.scores[criterion.id] ?? ''}
            />
          </Field>
        ))}
      </div>

      <Field label={t('comment')} htmlFor="comment" hint={t('commentHint')}>
        <Textarea
          id="comment"
          name="comment"
          rows={3}
          maxLength={2000}
          defaultValue={own?.comment ?? ''}
        />
      </Field>

      <p className="text-muted text-xs">{t('evidenceOnly')}</p>

      <Button type="submit" disabled={busy}>
        {own ? t('update') : t('submit')}
      </Button>
    </form>
  );
}

const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/**
 * One row of ten buttons: a score a thumb can give in a second. Radio inputs
 * underneath, so the form still reads with a keyboard or a screen reader.
 */
function ScaleRow({
  name,
  label,
  value,
  onChange,
  optional,
  skipLabel,
}: {
  name: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  optional: boolean;
  skipLabel: string;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {SCALE.map((score) => (
          <label
            key={score}
            className={`relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 ${
              value === score ? 'bg-brand-600 text-white' : 'surface-card hover:border-brand-400'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={score}
              checked={value === score}
              onChange={() => onChange(score)}
              // Covers the whole button, invisible: the full 40px is the target.
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {score}
          </label>
        ))}
        {optional ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            className={`h-10 rounded-lg px-3 text-xs ${value === null ? 'bg-[var(--border-subtle)] font-medium' : 'text-muted'}`}
          >
            {skipLabel}
          </button>
        ) : null}
      </div>
    </fieldset>
  );
}

/**
 * The short form (plan 06/12/2026, D2): the group out of ten and, for each
 * presenter the student could judge, that presenter out of ten. One to two
 * minutes on a phone, where the full rubric took ten.
 */
function QuickReviewForm({
  sessionId,
  own,
  presenters,
  onChanged,
}: {
  sessionId: string;
  own: PeerReview | null;
  presenters: { uid: string; fullName: string }[];
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations('peerReview');
  const tError = useTranslations();
  const [groupScore, setGroupScore] = useState<number | null>(
    own?.mode === 'quick' ? own.total : null,
  );
  const [members, setMembers] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(presenters.map((row) => [row.uid, own?.memberScores?.[row.uid] ?? null])),
  );
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (groupScore === null) {
      setErrorKey('errors.peerScoreRequired');
      return;
    }
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setErrorKey(null);
    setNotice(null);
    try {
      const memberScores = Object.fromEntries(
        Object.entries(members).filter((entry): entry is [string, number] => entry[1] !== null),
      );
      const response = await fetch(`/api/sessions/${sessionId}/peer-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupScore,
          memberScores,
          comment: String(form.get('comment') ?? '') || undefined,
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      setNotice(t('quickSaved', { score: groupScore }));
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" data-testid="quick-review">
      {errorKey ? <Alert tone="error">{tError(errorKey)}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <p className="text-muted text-sm">{own ? t('editHint') : t('quickHint')}</p>

      <ScaleRow
        name="groupScore"
        label={t('quickGroup')}
        value={groupScore}
        onChange={setGroupScore}
        optional={false}
        skipLabel={t('quickSkip')}
      />

      {presenters.map((row) => (
        <ScaleRow
          key={row.uid}
          name={`member-${row.uid}`}
          label={row.fullName}
          value={members[row.uid] ?? null}
          onChange={(value) => setMembers((current) => ({ ...current, [row.uid]: value }))}
          optional
          skipLabel={t('quickSkip')}
        />
      ))}

      <Field label={t('comment')} htmlFor="comment" hint={t('commentHint')}>
        <Textarea
          id="comment"
          name="comment"
          rows={2}
          maxLength={2000}
          defaultValue={own?.comment ?? ''}
        />
      </Field>

      <p className="text-muted text-xs">{t('evidenceOnly')}</p>

      <Button type="submit" disabled={busy}>
        {own ? t('update') : t('submit')}
      </Button>
    </form>
  );
}

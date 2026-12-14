'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { CallOutcome, RatedOutcome } from '@casestudyhub/shared';
import type { RoomCalls } from '@casestudyhub/core';
import { Badge, Card, CardTitle } from '@/components/ui/card';
import { Alert, Button, Field, Input } from '@/components/ui/form';

/**
 * Calling on a student of the class to answer one of its questions (plan
 * 14/12/2026).
 *
 * The lecturer's side draws the student and the question - on the server -
 * shows them large enough for the projector, and records how the student
 * did. The class's side is the same open call on every phone in the room,
 * carried by the room's ten-second poll: anyone may be next, which is the
 * point.
 */

const RATINGS: readonly RatedOutcome[] = ['good', 'ok', 'not_answered'];

function outcomeTone(outcome: CallOutcome | null): 'success' | 'info' | 'warning' | 'neutral' {
  if (outcome === 'good') return 'success';
  if (outcome === 'ok') return 'info';
  if (outcome === 'not_answered' || outcome === 'absent') return 'warning';
  return 'neutral';
}

async function post(url: string, body: unknown): Promise<{ ok: boolean; payload: unknown }> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { ok: response.ok, payload: await response.json().catch(() => null) };
}

function errorKeyOf(payload: unknown): string {
  return (
    (payload as { error?: { messageKey?: string } } | null)?.error?.messageKey ??
    'errors.unexpected'
  );
}

/** The lecturer's panel: draw, show, record. */
export function AnswerCallControls({
  sessionId,
  calls,
  running,
  onChanged,
}: {
  sessionId: string;
  calls: RoomCalls;
  /** The group is presenting, taking questions or being scored. */
  running: boolean;
  onChanged: () => Promise<void> | void;
}) {
  const t = useTranslations('answerCall');
  const tAll = useTranslations();
  const resultRef = useRef<HTMLDivElement>(null);

  const [onlyUnanswered, setOnlyUnanswered] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');

  const open = calls.open;
  const history = [...(calls.all ?? [])].reverse();

  async function act(key: string, url: string, body: unknown, done?: (payload: unknown) => void) {
    setBusy(key);
    setErrorKey(null);
    setNotice(null);
    try {
      const { ok, payload } = await post(url, body);
      if (!ok) {
        setErrorKey(errorKeyOf(payload));
        return;
      }
      done?.(payload);
      await onChanged();
    } finally {
      setBusy(null);
    }
  }

  const draw = () =>
    act('draw', `/api/sessions/${sessionId}/calls`, { onlyUnanswered }, () => {
      setNote('');
      setChanging(false);
    });

  const callUrl = open ? `/api/sessions/${sessionId}/calls/${open.id}` : '';

  const rate = (outcome: RatedOutcome) =>
    act(`rate-${outcome}`, callUrl, { action: 'rate', outcome, note: note.trim() }, () => {
      setNote('');
      setNotice(t('rated', { outcome: t(`outcome.${outcome}`) }));
    });

  const absent = () =>
    act('absent', callUrl, { action: 'absent' }, (payload) => {
      setNote('');
      const next = (payload as { next?: unknown } | null)?.next;
      setNotice(next ? t('absentNext') : t('absentNoneLeft'));
    });

  const changeQuestion = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return act(
      'change',
      callUrl,
      { action: 'changeQuestion', ...(reason.trim() ? { reason: reason.trim() } : {}) },
      () => {
        setChanging(false);
        setReason('');
      },
    );
  };

  const cancel = () =>
    act('cancel', callUrl, { action: 'cancel' }, () => {
      setNote('');
      setNotice(t('cancelled'));
    });

  return (
    <Card testId="answer-call-panel">
      <CardTitle icon="user" tone="class">
        {t('title')}
      </CardTitle>
      <p className="text-muted mt-2 text-sm">{t('hint')}</p>

      <div className="mt-4 space-y-4">
        {errorKey ? <Alert tone="error">{tAll(errorKey)}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}

        {open ? (
          <div className="space-y-4">
            <div
              ref={resultRef}
              data-testid="call-result"
              className="surface-card space-y-5 rounded-2xl p-6 [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:justify-center [&:fullscreen]:bg-[var(--surface)] [&:fullscreen]:p-16"
            >
              <div className="space-y-1">
                <p className="text-muted text-sm font-medium">{t('calledLabel')}</p>
                <p className="text-4xl font-bold tracking-tight sm:text-5xl">{open.studentName}</p>
                {open.studentId ? (
                  <p className="text-muted font-mono text-sm">{open.studentId}</p>
                ) : null}
              </div>
              <div className="space-y-2">
                <p className="text-muted text-sm font-medium">{t('questionLabel')}</p>
                <p className="text-xl leading-relaxed sm:text-2xl">{open.questionText}</p>
                {open.questionSource === 'bank' ? <Badge tone="info">{t('fromBank')}</Badge> : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" onClick={() => void resultRef.current?.requestFullscreen?.()}>
                {t('fullscreen')}
              </Button>
            </div>

            <Field label={t('noteLabel')} htmlFor="callNote">
              <Input
                id="callNote"
                value={note}
                maxLength={300}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('notePlaceholder')}
                className="w-full max-w-xl"
              />
            </Field>

            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label={t('rateGroup')}
            >
              {RATINGS.map((outcome) => (
                <Button
                  key={outcome}
                  variant={outcome === 'good' ? 'primary' : 'ghost'}
                  onClick={() => void rate(outcome)}
                  disabled={busy !== null}
                >
                  {t(`rate.${outcome}`)}
                </Button>
              ))}
              <Button variant="ghost" onClick={() => void absent()} disabled={busy !== null}>
                {t('absent')}
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                onClick={() => setChanging((value) => !value)}
                disabled={busy !== null}
              >
                {t('changeQuestion')}
              </Button>
              <Button variant="ghost" onClick={() => void cancel()} disabled={busy !== null}>
                {t('cancel')}
              </Button>
            </div>

            {changing ? (
              <form
                onSubmit={(event) => void changeQuestion(event)}
                className="flex flex-wrap items-end gap-3"
              >
                <Field label={t('reasonLabel')} htmlFor="callChangeReason">
                  <Input
                    id="callChangeReason"
                    value={reason}
                    maxLength={300}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder={t('reasonPlaceholder')}
                    className="w-72 max-w-full"
                  />
                </Field>
                <Button type="submit" disabled={busy !== null}>
                  {t('changeConfirm')}
                </Button>
              </form>
            ) : null}
          </div>
        ) : running ? (
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                id="callOnlyUnanswered"
                type="checkbox"
                checked={onlyUnanswered}
                onChange={(event) => setOnlyUnanswered(event.target.checked)}
                className="h-6 w-6 shrink-0"
              />
              {t('onlyUnanswered')}
            </label>
            <Button onClick={() => void draw()} disabled={busy !== null}>
              {t('drawButton')}
            </Button>
          </div>
        ) : (
          <p className="text-muted text-sm">{t('notRunning')}</p>
        )}

        <p className="text-muted text-xs">{t('fairness')}</p>

        {history.length > 0 ? (
          <div className="space-y-2" data-testid="call-history">
            <p className="text-sm font-medium">{t('historyTitle', { count: history.length })}</p>
            <ol className="space-y-2 text-sm">
              {history.map((call) => (
                <li key={call.id} className="flex flex-wrap items-baseline gap-2">
                  <span className="text-muted tabular-nums">{call.seq}.</span>
                  <span className="font-medium">{call.studentName}</span>
                  <span className="text-muted font-mono text-xs">{call.studentId}</span>
                  <Badge tone={outcomeTone(call.outcome ?? null)}>
                    {call.outcome ? t(`outcome.${call.outcome}`) : t('answering')}
                  </Badge>
                  <span className="text-muted basis-full text-xs">
                    {call.questionText}
                    {call.questionSource === 'bank' ? ` · ${t('fromBank')}` : ''}
                    {call.note ? ` · ${t('noteShown', { note: call.note })}` : ''}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

/** The class's side: who is called now, and the viewer's own calls. */
export function AnswerCallNotice({ calls }: { calls: RoomCalls }) {
  const t = useTranslations('answerCall');
  const open = calls.open;
  if (!open && calls.mine.length === 0) return null;

  return (
    <div className="space-y-3">
      {open ? (
        <div
          role="status"
          data-testid="call-now"
          className={`rounded-xl border p-4 text-sm ${
            open.isMe
              ? 'border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-600 dark:bg-amber-950 dark:text-amber-50'
              : 'surface-card border-[var(--border-subtle)]'
          }`}
        >
          <p className="font-semibold">
            {open.isMe ? t('youAreCalled') : t('nowCalling', { name: open.studentName })}
          </p>
          <p className="mt-2 text-base leading-relaxed">{open.questionText}</p>
          {open.questionSource === 'bank' ? (
            <p className="mt-1 text-xs opacity-80">{t('fromBank')}</p>
          ) : null}
        </div>
      ) : null}

      {calls.mine.length > 0 ? (
        <Card tint="me" testId="own-calls">
          <CardTitle>{t('ownTitle')}</CardTitle>
          <ul className="mt-2 space-y-2 text-sm">
            {calls.mine.map((call) => (
              <li key={call.id} className="flex flex-wrap items-baseline gap-2">
                <Badge tone={outcomeTone(call.outcome)}>
                  {call.outcome ? t(`outcome.${call.outcome}`) : t('answering')}
                </Badge>
                <span>{call.questionText}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

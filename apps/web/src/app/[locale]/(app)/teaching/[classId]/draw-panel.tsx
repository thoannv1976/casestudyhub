'use client';

import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { DrawState } from '@casestudyhub/core';
import { Link, useRouter } from '@/i18n/navigation';
import { Alert, Button, Field, Input } from '@/components/ui/form';
import { Badge } from '@/components/ui/card';

const WHEN = { dateStyle: 'short', timeStyle: 'short' } as const;

async function send(url: string, body: unknown): Promise<{ ok: boolean; payload: unknown }> {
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

/**
 * Drawing the groups that present today, and where the class stands.
 *
 * The lot itself is drawn on the server; this only asks for it and shows the
 * result large enough to put on the classroom projector. The first group
 * drawn starts first, the second follows from the room once the first is done.
 */
export function DrawPanel({
  classId,
  state,
  groupNames,
  caseTitles,
}: {
  classId: string;
  state: DrawState;
  groupNames: Record<string, string>;
  /** The case each group presents, by assignment id. */
  caseTitles: Record<string, string>;
}) {
  const t = useTranslations('draw');
  const tAll = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const resultRef = useRef<HTMLDivElement>(null);

  const [count, setCount] = useState(2);
  const [includeIncomplete, setIncludeIncomplete] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [redrawing, setRedrawing] = useState<string | null>(null);

  const nameOf = (groupId: string | null) => (groupId ? (groupNames[groupId] ?? groupId) : '');
  const sessionOf = new Map(state.presented.map((row) => [row.assignmentId, row]));
  const waiting = state.candidates.filter((row) => !row.presented);
  const waitingComplete = waiting.filter((row) => row.complete).length;
  const current = state.current;

  async function draw() {
    setBusy('draw');
    setErrorKey(null);
    try {
      const { ok, payload } = await send(`/api/classes/${classId}/draws`, {
        count,
        includeIncomplete,
      });
      if (!ok) {
        setErrorKey(errorKeyOf(payload));
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function redraw(event: React.FormEvent<HTMLFormElement>, assignmentId: string) {
    event.preventDefault();
    if (!current) return;
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '');
    setBusy(`redraw-${assignmentId}`);
    setErrorKey(null);
    try {
      const { ok, payload } = await send(`/api/classes/${classId}/draws/${current.id}/redraw`, {
        assignmentId,
        reason,
      });
      if (!ok) {
        setErrorKey(errorKeyOf(payload));
        return;
      }
      setRedrawing(null);
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function start(assignmentId: string) {
    setBusy(`start-${assignmentId}`);
    setErrorKey(null);
    try {
      const response = await fetch(`/api/assignments/${assignmentId}/session`, { method: 'POST' });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setErrorKey(errorKeyOf(payload));
        return;
      }
      router.push(`/sessions/${payload.session.id}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6" data-testid="draw-panel">
      {errorKey ? <Alert tone="error">{tAll(errorKey)}</Alert> : null}

      <p className="text-sm">
        {t('waitingCount', { waiting: waiting.length, complete: waitingComplete })}
      </p>

      <div className="flex flex-wrap items-end gap-4">
        <fieldset className="flex items-center gap-4 text-sm">
          <legend className="sr-only">{t('howMany')}</legend>
          {[1, 2].map((value) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name="drawCount"
                value={value}
                checked={count === value}
                onChange={() => setCount(value)}
                className="h-6 w-6 shrink-0"
              />
              {t('groups', { count: value })}
            </label>
          ))}
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input
            id="drawIncludeIncomplete"
            type="checkbox"
            checked={includeIncomplete}
            onChange={(event) => setIncludeIncomplete(event.target.checked)}
            className="h-6 w-6 shrink-0"
          />
          {t('includeIncomplete')}
        </label>
        <Button onClick={() => void draw()} disabled={busy !== null || waiting.length === 0}>
          {t('drawButton')}
        </Button>
      </div>
      <p className="text-muted text-xs">{t('fairness')}</p>

      {current ? (
        <div className="space-y-4">
          <div
            ref={resultRef}
            data-testid="draw-result"
            className="surface-card space-y-6 rounded-2xl p-6 [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:justify-center [&:fullscreen]:bg-[var(--surface)] [&:fullscreen]:p-16"
          >
            <p className="text-muted text-sm">
              {t('drawnAt', {
                when: format.dateTime(new Date(current.drawnAt), WHEN),
                pool: current.poolSize,
              })}
            </p>
            {current.picks.length === 0 ? (
              <p className="text-muted text-sm">{t('nothingLeft')}</p>
            ) : (
              <ol className="space-y-6">
                {current.picks.map((pick, index) => {
                  const started = sessionOf.get(pick.assignmentId);
                  return (
                    <li key={pick.assignmentId} className="space-y-2">
                      <p className="text-muted text-sm font-medium">
                        {t('order', { number: index + 1 })}
                      </p>
                      <p className="text-4xl font-bold tracking-tight sm:text-5xl">
                        {nameOf(pick.groupId)}
                      </p>
                      <p className="text-lg">{caseTitles[pick.assignmentId] ?? ''}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        {started ? (
                          <>
                            <Badge tone="info">{t('started')}</Badge>
                            <Link
                              href={`/sessions/${started.sessionId}`}
                              className="text-brand-600 dark:text-brand-300 text-sm font-medium underline"
                            >
                              {t('openRoom')}
                            </Link>
                          </>
                        ) : (
                          <>
                            <Button
                              onClick={() => void start(pick.assignmentId)}
                              disabled={busy !== null}
                            >
                              {t('start')}
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() =>
                                setRedrawing(
                                  redrawing === pick.assignmentId ? null : pick.assignmentId,
                                )
                              }
                              disabled={busy !== null}
                            >
                              {t('redraw')}
                            </Button>
                          </>
                        )}
                      </div>
                      {redrawing === pick.assignmentId ? (
                        <form
                          onSubmit={(event) => void redraw(event, pick.assignmentId)}
                          className="flex flex-wrap items-end gap-3"
                        >
                          <Field label={t('reason')} htmlFor={`reason-${pick.assignmentId}`}>
                            <Input
                              id={`reason-${pick.assignmentId}`}
                              name="reason"
                              required
                              maxLength={300}
                              placeholder={t('reasonPlaceholder')}
                              className="w-72 max-w-full"
                            />
                          </Field>
                          <Button type="submit" disabled={busy !== null}>
                            {t('redrawConfirm')}
                          </Button>
                        </form>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            )}
            {current.picks.length < current.requested ? (
              <p className="text-muted text-sm">{t('fewerThanAsked')}</p>
            ) : null}
          </div>
          <Button variant="ghost" onClick={() => void resultRef.current?.requestFullscreen?.()}>
            {t('fullscreen')}
          </Button>

          {current.redraws.length > 0 ? (
            <div className="space-y-1 text-sm">
              <p className="font-medium">{t('redrawsTitle')}</p>
              <ul className="text-muted space-y-1">
                {current.redraws.map((row) => (
                  <li key={`${row.replacedAssignmentId}-${row.at}`}>
                    {row.newGroupId
                      ? t('redrawLine', {
                          from: nameOf(row.replacedGroupId),
                          to: nameOf(row.newGroupId),
                          reason: row.reason,
                        })
                      : t('withdrawLine', {
                          from: nameOf(row.replacedGroupId),
                          reason: row.reason,
                        })}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-6 sm:grid-cols-2" data-testid="draw-progress">
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">
            {t('presentedTitle', { count: state.presented.length })}
          </h3>
          {state.presented.length === 0 ? (
            <p className="text-muted text-sm">{t('noneYet')}</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {state.presented.map((row) => (
                <li key={row.assignmentId}>
                  <Link href={`/sessions/${row.sessionId}`} className="underline">
                    {nameOf(row.groupId)}
                  </Link>
                  <span className="text-muted ml-2 text-xs">
                    {row.startedAt ? format.dateTime(new Date(row.startedAt), WHEN) : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t('waitingTitle', { count: waiting.length })}</h3>
          {waiting.length === 0 ? (
            <p className="text-muted text-sm">{t('allPresented')}</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {waiting.map((row) => (
                <li key={row.assignmentId} className="flex flex-wrap items-center gap-2">
                  <span>{nameOf(row.groupId)}</span>
                  {row.complete ? (
                    <Badge tone="success">{t('complete')}</Badge>
                  ) : (
                    <Badge tone="warning">
                      {t('incomplete', { count: row.missingIds.length })}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

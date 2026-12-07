'use client';

import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  acceptsFile,
  acceptsLink,
  isPowerPoint,
  type Deliverable,
  type Submission,
} from '@casestudyhub/shared';
import { useRouter } from '@/i18n/navigation';
import { Alert, Button, Input } from '@/components/ui/form';
import { Badge } from '@/components/ui/card';

/** Deadlines are read to the minute, so they are shown to the minute. */
const WHEN = { dateStyle: 'short', timeStyle: 'short' } as const;

/**
 * What a link field suggests, per deliverable: a video, an app and a code
 * repository are three different kinds of address, and showing a slides link
 * as the example for all three told students the wrong thing.
 */
const LINK_PLACEHOLDER_KEYS: Readonly<Record<string, string>> = {
  'project-video': 'placeholders.video',
  'project-app-url': 'placeholders.appUrl',
  'project-source-code': 'placeholders.sourceCode',
};

/**
 * The group's own work area (SRS 7.3): what has to be handed in, what has been
 * handed in, and the whole version history. The history is shown rather than
 * hidden because a lecturer and a group both need to see what was in place at
 * the deadline, not only the newest file.
 *
 * Used for both kinds of work a group owes - a case study assignment and the
 * class group project - because from here they are the same thing: a deadline
 * and a list of what is still missing. Only the case study has a presentation
 * date, so that line appears only when there is one.
 */
export function GroupWorkspace({
  targetId,
  deliverables,
  submissions,
  subjectLabel,
  subject,
  presentationDate,
  submissionDeadline,
  canSubmit,
  overdue,
}: {
  /** The assignment, or the class project's target for this group. */
  targetId: string;
  deliverables: Deliverable[];
  submissions: Submission[];
  subjectLabel: string;
  subject: string;
  presentationDate?: string | null;
  submissionDeadline: string;
  canSubmit: boolean;
  /**
   * Decided on the server. Whether the deadline has passed must never depend
   * on the clock of the device a student is holding (SRS Module 08), and the
   * same answer has to hold for every viewer of this page.
   */
  overdue: boolean;
}) {
  const t = useTranslations('workspace');
  const format = useFormatter();
  const tDeliverables = useTranslations('deliverables');
  const tError = useTranslations();
  const router = useRouter();
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const deadline = new Date(submissionDeadline);

  /**
   * A link and a file take the same road: one endpoint, one version counter,
   * one late flag. Only what is in the body differs.
   */
  async function send(deliverableId: string, body: FormData) {
    setBusy(true);
    setErrorKey(null);
    setErrorDetail(null);
    setNotice(null);
    try {
      body.set('deliverableId', deliverableId);

      const response = await fetch(`/api/assignments/${targetId}/submissions`, {
        method: 'POST',
        body,
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const error = payload?.error;
        setErrorKey(error?.messageKey ?? 'errors.unexpected');
        setErrorDetail(
          error?.details ? Object.values(error.details).filter(Boolean).join(' · ') : null,
        );
        return;
      }

      const version = payload?.submission?.versionNumber ?? 1;
      setNotice(
        payload?.submission?.isLate ? t('submittedLate', { version }) : t('submitted', { version }),
      );
      const input = inputs.current[deliverableId];
      if (input) input.value = '';
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function upload(deliverableId: string, file: File) {
    const body = new FormData();
    body.set('file', file);
    await send(deliverableId, body);
  }

  async function submitUrl(deliverableId: string, url: string) {
    const body = new FormData();
    body.set('url', url);
    await send(deliverableId, body);
  }

  const placeholderOf = (deliverable: Deliverable) => {
    const key = LINK_PLACEHOLDER_KEYS[deliverable.id];
    if (key) return t(key);
    return deliverable.formats.includes('LINK')
      ? t('linkPlaceholder')
      : 'https://www.youtube.com/watch?v=…';
  };

  const required = deliverables.filter((deliverable) => deliverable.required);
  const handedInIds = new Set(submissions.map((submission) => submission.deliverableId));
  const requiredDone = required.filter((deliverable) => handedInIds.has(deliverable.id)).length;
  const percent = required.length === 0 ? 100 : Math.round((requiredDone / required.length) * 100);

  const versionsOf = (deliverableId: string) =>
    submissions
      .filter((submission) => submission.deliverableId === deliverableId)
      .sort((a, b) => b.versionNumber - a.versionNumber);

  return (
    <div className="space-y-6">
      {errorKey ? (
        <Alert tone="error">
          {tError(errorKey)}
          {errorDetail ? ` (${errorDetail})` : ''}
        </Alert>
      ) : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted">{subjectLabel}</dt>
          <dd className="font-medium">{subject}</dd>
        </div>
        {presentationDate ? (
          <div>
            <dt className="text-muted">{t('presentation')}</dt>
            <dd className="font-medium">{format.dateTime(new Date(presentationDate), WHEN)}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-muted">{t('deadline')}</dt>
          <dd className={`font-medium ${overdue ? 'text-red-600 dark:text-red-400' : ''}`}>
            {format.dateTime(deadline, WHEN)}
            {overdue ? ` · ${t('closed')}` : ''}
          </dd>
        </div>
      </dl>

      <div data-testid="workspace-progress">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-medium">
            {t('requiredProgress', { done: requiredDone, total: required.length })}
          </span>
          <span className="text-muted tabular-nums">{percent}%</span>
        </div>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-muted)]"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t('requiredProgress', { done: requiredDone, total: required.length })}
        >
          <div
            className={`h-full rounded-full ${percent === 100 ? 'bg-brand-500' : 'bg-accent-500'}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <ul className="space-y-3">
        {deliverables.map((deliverable) => {
          const versions = versionsOf(deliverable.id);
          const current = versions[0];

          return (
            <li
              key={deliverable.id}
              className={`surface-card rounded-xl p-4 ${current ? 'deliverable-done' : ''}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">
                    {tDeliverables(deliverable.key.replace('deliverables.', ''))}
                    {deliverable.required ? (
                      <span className="ml-1 text-red-600 dark:text-red-400" aria-hidden="true">
                        *
                      </span>
                    ) : null}
                  </h3>
                  <p className="text-muted mt-1 text-xs">
                    {deliverable.formats.map((item) => t(`formatNames.${item}`)).join(' / ')}
                  </p>
                  {/* Said where the choice is made, not afterwards: a .pptx is
                      stored fine, but only its words can be read back. */}
                  {isPowerPoint(current?.contentType) ? (
                    <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                      {t('powerPointNote')}
                    </p>
                  ) : null}
                </div>
                {current ? (
                  <Badge tone={current.isLate ? 'danger' : 'success'}>
                    {current.isLate
                      ? t('versionLate', { version: current.versionNumber })
                      : t('version', { version: current.versionNumber })}
                  </Badge>
                ) : deliverable.required ? (
                  <Badge>{t('missing')}</Badge>
                ) : null}
              </div>

              {versions.length > 0 ? (
                <ul className="mt-3 space-y-1 text-sm">
                  {versions.map((submission) => (
                    <li key={submission.id} className="flex flex-wrap items-center gap-2">
                      {/* A link leaves this platform, so it says where it goes
                          and opens in its own tab; a file is served by us. */}
                      <a
                        href={submission.externalUrl ?? `/api/submissions/${submission.id}/file`}
                        target={submission.externalUrl ? '_blank' : undefined}
                        rel={submission.externalUrl ? 'noreferrer' : undefined}
                        className="text-brand-600 dark:text-brand-300 underline"
                      >
                        v{submission.versionNumber} · {submission.fileName}
                      </a>
                      {submission.externalUrl ? (
                        <span className="text-muted text-xs">{t('externalLink')}</span>
                      ) : null}
                      <span className="text-muted text-xs">
                        {format.dateTime(new Date(submission.submittedAt), WHEN)}
                      </span>
                      {submission.isLate ? (
                        <span className="text-xs text-red-600 dark:text-red-400">{t('late')}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}

              {/* A deliverable that takes a file or a link offers both: the
                  presentation can be a .pptx or a Google Slides address. */}
              {canSubmit && acceptsLink(deliverable.formats) ? (
                <form
                  className="mt-3 flex flex-wrap gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const field = new FormData(event.currentTarget).get('url');
                    if (typeof field === 'string' && field.trim()) {
                      void submitUrl(deliverable.id, field.trim());
                      event.currentTarget.reset();
                    }
                  }}
                >
                  <Input
                    name="url"
                    type="url"
                    required
                    placeholder={placeholderOf(deliverable)}
                    aria-label={t('linkFor', {
                      deliverable: tDeliverables(deliverable.key.replace('deliverables.', '')),
                    })}
                    className="flex-1"
                  />
                  <Button type="submit" disabled={busy}>
                    {t('submitLink')}
                  </Button>
                </form>
              ) : null}
              {canSubmit && acceptsLink(deliverable.formats) && acceptsFile(deliverable.formats) ? (
                <p className="text-muted mt-2 text-xs">{t('orUploadFile')}</p>
              ) : null}
              {/* The browser's own file button speaks the browser's language,
                  not the page's: a class taught in English saw "Chọn tệp".
                  The input stays, for the keyboard and for screen readers,
                  and the label in the page's language is what is drawn. */}
              {canSubmit && acceptsFile(deliverable.formats) ? (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <input
                    ref={(element) => {
                      inputs.current[deliverable.id] = element;
                    }}
                    id={`submit-${deliverable.id}`}
                    type="file"
                    disabled={busy}
                    aria-label={t('uploadFor', {
                      deliverable: tDeliverables(deliverable.key.replace('deliverables.', '')),
                    })}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void upload(deliverable.id, file);
                    }}
                    className="peer sr-only"
                  />
                  <label
                    htmlFor={`submit-${deliverable.id}`}
                    aria-hidden="true"
                    className="bg-brand-600 hover:bg-brand-700 peer-focus-visible:outline-accent-500 inline-flex cursor-pointer items-center rounded-lg px-3 py-1.5 text-sm font-medium text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
                  >
                    {current ? t('chooseNewFile') : t('chooseFile')}
                  </label>
                  <span className="text-muted text-xs">
                    {busy ? t('uploading') : t('fileHint')}
                  </span>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {canSubmit && overdue ? <p className="text-muted text-xs">{t('lateWarning')}</p> : null}
    </div>
  );
}

'use client';

import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  acceptAttribute,
  acceptsFile,
  acceptsLink,
  areSiblings,
  extensionOf,
  isPowerPoint,
  itemForExtension,
  pdfPageCount,
  precheckUpload,
  slidesLookWrong,
  SLIDES_DELIVERABLE_ID,
  uploadExtensions,
  type Deliverable,
  type Submission,
} from '@casestudyhub/shared';
import { useRouter } from '@/i18n/navigation';
import { Alert, Button, Input } from '@/components/ui/form';
import { Badge } from '@/components/ui/card';

/** A file's SHA-256, as the server records it, to recognise the same file. */
async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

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
  slidesRange = null,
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
  /** How many slides the framework asks for, to warn about a PDF that is not the deck. */
  slidesRange?: { min: number; max: number } | null;
}) {
  const t = useTranslations('workspace');
  const format = useFormatter();
  const tDeliverables = useTranslations('deliverables');
  const tError = useTranslations();
  const tHints = useTranslations('deliverableHints');
  const router = useRouter();
  // Everything a hand-in says is said inside the item it is about: which item
  // refused a file was the one thing a student could not tell before.
  const [itemError, setItemError] = useState<{ deliverableId: string; text: string } | null>(null);
  const [notice, setNotice] = useState<{ deliverableId: string; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const busy = busyId !== null;
  // A file chosen and not yet sent: the student confirms which item it is for.
  const [pending, setPending] = useState<{
    deliverableId: string;
    file: File;
    warnings: string[];
  } | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const choiceSeq = useRef(0);
  // Unique per work area: a group with two cases has two "slides" items on one
  // page, and a label must open the input of its own.
  const inputIdOf = (deliverableId: string) => `submit-${targetId}-${deliverableId}`;

  const deadline = new Date(submissionDeadline);

  const hintKeyOf = (deliverable: Pick<Deliverable, 'key'>) =>
    deliverable.key.replace('deliverables.', '');
  const labelOf = (deliverable: Pick<Deliverable, 'key'>) => tDeliverables(hintKeyOf(deliverable));

  /** What an item takes, in the words a student checks a file name against. */
  const acceptsText = (deliverable: Deliverable) => {
    const extensions = uploadExtensions(deliverable.formats).join(', ');
    if (!acceptsLink(deliverable.formats)) return extensions;
    return extensions ? t('acceptsOrLink', { extensions }) : t('acceptsLinkOnly');
  };

  /**
   * The sentence for a file this item does not take, and where it would go.
   * Only the item's own other form ("slides-pdf" for "slides-source") is named
   * as *the* place: anything else is a list of where such a file is taken,
   * because the extension alone cannot say which of those the student meant.
   */
  const wrongTypeText = (deliverable: Deliverable, extension: string) => {
    const sibling = extension ? itemForExtension(deliverables, extension, deliverable.id) : null;
    const elsewhere = extension
      ? deliverables.filter(
          (other) =>
            other.id !== deliverable.id && uploadExtensions(other.formats).includes(extension),
        )
      : [];
    return [
      t('wrongType', {
        item: labelOf(deliverable),
        accepts: acceptsText(deliverable),
        extension: extension || 'none',
      }),
      sibling && areSiblings(sibling.id, deliverable.id)
        ? t('wrongTypeTry', { extension, other: labelOf(sibling) })
        : elsewhere.length > 0
          ? t('wrongTypeWhere', {
              extension,
              items: elsewhere
                .slice(0, 3)
                .map((other) => `“${labelOf(other)}”`)
                .join(', '),
            })
          : '',
    ]
      .filter(Boolean)
      .join(' ');
  };

  /**
   * A link and a file take the same road: one endpoint, one version counter,
   * one late flag. Only what is in the body differs.
   */
  async function send(deliverable: Deliverable, body: FormData, fileName?: string) {
    setBusyId(deliverable.id);
    setItemError(null);
    setNotice(null);
    // Whatever was waiting to be confirmed is settled by this hand-in - a link
    // sent for the item must not leave a file behind ready to replace it.
    setPending(null);
    try {
      body.set('deliverableId', deliverable.id);

      const response = await fetch(`/api/assignments/${targetId}/submissions`, {
        method: 'POST',
        body,
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const error = payload?.error;
        const key: string =
          error?.messageKey ??
          (response.status === 413 ? 'errors.fileTooLarge' : 'errors.unexpected');
        const extension = fileName ? extensionOf(fileName) : '';
        setItemError({
          deliverableId: deliverable.id,
          text:
            key !== 'errors.fileFormatRejected'
              ? tError(key, error?.details ?? {})
              : uploadExtensions(deliverable.formats).includes(extension)
                ? // The name is right and the server still said no: the
                  // browser called it something else, and the bytes did not
                  // say otherwise. Not "you chose the wrong kind of file".
                  t('typeNotRecognised', { extension })
                : wrongTypeText(deliverable, extension),
        });
        return;
      }

      const version = payload?.submission?.versionNumber ?? 1;
      setNotice({
        deliverableId: deliverable.id,
        text: payload?.submission?.isLate
          ? t('submittedLate', { version })
          : t('submitted', { version }),
      });
      router.refresh();
    } catch {
      // The network failed: said under the item, so the student knows to try
      // again rather than wondering whether it went.
      setItemError({ deliverableId: deliverable.id, text: tError('errors.unexpected') });
    } finally {
      setBusyId(null);
    }
  }

  /**
   * A file was chosen. Checked here first - a file this item cannot take never
   * leaves the device - then held for the student to confirm, with anything
   * that suggests it is the wrong file said before it is sent, not after.
   */
  async function choose(deliverable: Deliverable, file: File) {
    // Only the latest choice may finish: reading a large PDF takes a moment,
    // and a file the student has already replaced must not come back.
    const mine = ++choiceSeq.current;
    setItemError(null);
    setNotice(null);
    setPending(null);

    const problem = precheckUpload(file, deliverable);
    if (problem) {
      setItemError({
        deliverableId: deliverable.id,
        text:
          problem.reason === 'wrongType'
            ? wrongTypeText(deliverable, problem.extension)
            : problem.reason === 'tooLarge'
              ? t('tooLarge', { item: labelOf(deliverable), maxMb: problem.maxMb })
              : tError('errors.fileEmpty'),
      });
      return;
    }

    const warnings: string[] = [];
    // Both checks below only add a warning; if reading the file fails, the
    // file is still offered for confirmation without them.
    try {
      const bytes = file.size <= 30 * 1024 * 1024 ? new Uint8Array(await file.arrayBuffer()) : null;
      const fingerprint = bytes ? await sha256Hex(bytes) : null;

      // The same file is already the current version of another item: the
      // same fingerprint, or - for a file handed in before fingerprints were
      // kept - the same extension and the same size to the byte.
      for (const other of deliverables) {
        if (other.id === deliverable.id) continue;
        const held = versionsOf(other.id)[0];
        if (!held || held.externalUrl) continue;
        const same =
          held.sha256 && fingerprint
            ? held.sha256 === fingerprint
            : held.sizeBytes === file.size && extensionOf(held.fileName) === extensionOf(file.name);
        if (same) warnings.push(t('sameFileAs', { other: labelOf(other) }));
      }

      // A "slides" PDF with the page count of something else.
      if (bytes && deliverable.id === SLIDES_DELIVERABLE_ID && extensionOf(file.name) === '.pdf') {
        const pages = pdfPageCount(bytes);
        if (slidesRange && slidesLookWrong(pages, slidesRange)) {
          warnings.push(t('slidesPages', { pages, min: slidesRange.min, max: slidesRange.max }));
        }
      }
    } catch {
      // A warning is a courtesy; its absence never blocks a hand-in.
    }

    if (mine !== choiceSeq.current) return;
    setPending({ deliverableId: deliverable.id, file, warnings });
  }

  async function submitUrl(deliverable: Deliverable, url: string) {
    const body = new FormData();
    body.set('url', url);
    await send(deliverable, body);
  }

  const sizeText = (bytes: number) =>
    bytes >= 1024 * 1024
      ? `${format.number(bytes / (1024 * 1024), { maximumFractionDigits: 1 })} MB`
      : `${format.number(Math.max(1, Math.round(bytes / 1024)))} KB`;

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
                    {labelOf(deliverable)}
                    {deliverable.required ? (
                      <span className="ml-1 text-red-600 dark:text-red-400" aria-hidden="true">
                        *
                      </span>
                    ) : null}
                  </h3>
                  {/* By the item's label, not its id: the draw framework reuses
                      "slides-pdf" for a deck that may be a PPTX or a link. */}
                  {tHints.has(hintKeyOf(deliverable)) ? (
                    <p className="mt-1 text-sm">{tHints(hintKeyOf(deliverable))}</p>
                  ) : null}
                  <p className="text-muted mt-1 text-xs" data-testid="accepts">
                    {t('accepts', { list: acceptsText(deliverable) })}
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
                      void submitUrl(deliverable, field.trim());
                      event.currentTarget.reset();
                    }
                  }}
                >
                  <Input
                    name="url"
                    type="url"
                    required
                    placeholder={placeholderOf(deliverable)}
                    aria-label={t('linkFor', { deliverable: labelOf(deliverable) })}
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
                    id={inputIdOf(deliverable.id)}
                    type="file"
                    accept={acceptAttribute(deliverable.formats)}
                    disabled={busy}
                    aria-label={t('uploadFor', { deliverable: labelOf(deliverable) })}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      // Emptied at once, so choosing the same file again -
                      // after a refusal, or after "choose another" - still
                      // counts as a choice.
                      event.target.value = '';
                      if (file) void choose(deliverable, file);
                    }}
                    className="peer sr-only"
                  />
                  <label
                    htmlFor={inputIdOf(deliverable.id)}
                    aria-hidden="true"
                    className="bg-brand-600 hover:bg-brand-700 peer-focus-visible:outline-accent-500 inline-flex cursor-pointer items-center rounded-lg px-3 py-1.5 text-sm font-medium text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
                  >
                    {current ? t('chooseNewFile') : t('chooseFile')}
                  </label>
                  <span className="text-muted text-xs">
                    {busyId === deliverable.id ? t('uploading') : t('fileHint')}
                  </span>
                </div>
              ) : null}

              {pending?.deliverableId === deliverable.id ? (
                <div
                  className="mt-3 rounded-lg border-2 border-[var(--tint-case-edge)] bg-[var(--tint-case-bg)] p-3"
                  data-testid="confirm-upload"
                >
                  <p className="text-sm">
                    {t.rich('confirm', {
                      file: pending.file.name,
                      size: sizeText(pending.file.size),
                      item: labelOf(deliverable),
                      strong: (chunks) => <strong>{chunks}</strong>,
                    })}
                  </p>
                  {pending.warnings.map((warning) => (
                    <p
                      key={warning}
                      className="mt-2 rounded-md bg-[var(--tone-warning-bg)] px-2 py-1 text-sm text-[var(--tone-warning-fg)]"
                      data-testid="upload-warning"
                    >
                      {warning}
                    </p>
                  ))}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      disabled={busy}
                      onClick={() => {
                        const file = pending.file;
                        setPending(null);
                        const body = new FormData();
                        body.set('file', file);
                        void send(deliverable, body, file.name);
                      }}
                    >
                      {t('confirmSend')}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        setPending(null);
                        inputs.current[deliverable.id]?.click();
                      }}
                    >
                      {t('confirmOther')}
                    </Button>
                  </div>
                </div>
              ) : null}

              {itemError?.deliverableId === deliverable.id ? (
                <div className="mt-3">
                  <Alert tone="error">{itemError.text}</Alert>
                </div>
              ) : null}
              {notice?.deliverableId === deliverable.id ? (
                <div className="mt-3">
                  <Alert tone="success">{notice.text}</Alert>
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

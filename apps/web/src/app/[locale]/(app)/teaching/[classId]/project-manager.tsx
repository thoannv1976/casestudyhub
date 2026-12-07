'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  PROJECT_TEMPLATES,
  fromZonedInput,
  toZonedInput,
  type Deliverable,
  type ProjectTemplate,
} from '@casestudyhub/shared';
import { Link, useRouter } from '@/i18n/navigation';
import { Alert, Button, Field, Input, Select } from '@/components/ui/form';

/**
 * The class group project, from the lecturer's side: one deadline for the
 * whole class, and who has handed in what against it.
 *
 * Deliberately one deadline rather than one per group. The project is the same
 * piece of work for everybody, handed in in the final week; per-group dates
 * would be a fairness question nobody asked for.
 */

export interface ProjectRow {
  groupId: string;
  groupName: string;
  /** Whether the lecturer has marked this group's project yet. */
  marked: boolean;
  /** Which place in the queue this group volunteered for, if it did. */
  slot: number | null;
  /** The open session for this group's presentation, if there is one. */
  sessionId: string | null;
  /** What submissions, marks and the session are all recorded against. */
  targetId: string;
  /** Deliverable id → what the group has handed in, if anything. */
  handedIn: Record<string, { fileName: string; isLate: boolean; versionNumber: number }>;
}

export function ProjectManager({
  classId,
  deadline,
  template,
  templateLocked,
  deliverables,
  rows,
  slots,
  volunteerCount,
}: {
  classId: string;
  /** Null until the lecturer has set one; the project does not exist before. */
  deadline: string | null;
  /** Which brief the project follows; the suggested one before it is set. */
  template: ProjectTemplate;
  /** True once any group has handed something in: the brief is then fixed. */
  templateLocked: boolean;
  deliverables: Deliverable[];
  rows: ProjectRow[];
  /** How many groups may present. Zero means the floor is not open yet. */
  slots: number;
  volunteerCount: number;
}) {
  const t = useTranslations('project');
  const tDeliverables = useTranslations('deliverables');
  const tError = useTranslations();
  const router = useRouter();

  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Once the project is set, its deadline form folds into one line. */
  const [changing, setChanging] = useState(false);
  const format = useFormatter();

  /** How many groups may present, and by when they must put a hand up. */
  async function saveSlots(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setErrorKey(null);
    setNotice(null);
    try {
      const deadlineValue = String(form.get('volunteerDeadline') ?? '');
      const response = await fetch(`/api/classes/${classId}/project`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slots: Number(form.get('slots')),
          ...(deadlineValue ? { volunteerDeadline: fromZonedInput(deadlineValue) } : {}),
        }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: { messageKey?: string };
        } | null;
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      setNotice(t('slotsSaved'));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  /** Opens the room. The same endpoint a case study presentation uses. */
  async function startSession(targetId: string) {
    setBusy(true);
    setErrorKey(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/assignments/${targetId}/session`, { method: 'POST' });
      const payload = (await response.json().catch(() => null)) as {
        session?: { id: string };
        error?: { messageKey?: string };
      } | null;
      if (!response.ok || !payload?.session) {
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      router.push(`/sessions/${payload.session.id}`);
    } finally {
      setBusy(false);
    }
  }

  async function withdraw(groupId: string) {
    setBusy(true);
    setErrorKey(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/classes/${classId}/project`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'withdraw', groupId }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: { messageKey?: string };
        } | null;
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      setNotice(t('volunteerWithdrawn'));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setErrorKey(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/classes/${classId}/project`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deadline: fromZonedInput(String(form.get('projectDeadline') ?? '')),
          reason: String(form.get('reason') ?? ''),
          ...(templateLocked ? {} : { template: String(form.get('template') ?? '') }),
        }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: { messageKey?: string };
        } | null;
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      setNotice(deadline ? t('deadlineMoved') : t('scheduled'));
      setChanging(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const name = (deliverable: Deliverable) =>
    tDeliverables(deliverable.key.replace('deliverables.', ''));

  return (
    <div className="space-y-6" data-testid="project-manager">
      {errorKey ? <Alert tone="error">{tError(errorKey)}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {deadline ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium" data-testid="project-summary">
            {t('summary', {
              when: format.dateTime(new Date(deadline), {
                dateStyle: 'medium',
                timeStyle: 'short',
              }),
              template: t(`template.${template}`),
            })}
          </p>
          <Button
            variant="ghost"
            aria-expanded={changing}
            onClick={() => setChanging((open) => !open)}
          >
            {changing ? t('closeChange') : t('change')}
          </Button>
        </div>
      ) : null}

      {deadline === null || changing ? (
        <form onSubmit={save} className="space-y-4">
          <Field
            label={t('templateLabel')}
            htmlFor="projectTemplate"
            hint={templateLocked ? t('templateLocked') : t('templateHint')}
          >
            <Select
              id="projectTemplate"
              name="template"
              defaultValue={template}
              disabled={templateLocked}
            >
              {PROJECT_TEMPLATES.map((option) => (
                <option key={option} value={option}>
                  {t(`template.${option}`)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('deadlineLabel')} htmlFor="projectDeadline" hint={t('deadlineHint')}>
              <Input
                id="projectDeadline"
                name="projectDeadline"
                type="datetime-local"
                defaultValue={toZonedInput(deadline)}
                required
              />
            </Field>
            <Field label={t('reason')} htmlFor="projectReason" hint={t('reasonHint')}>
              <Input id="projectReason" name="reason" minLength={10} required />
            </Field>
          </div>
          <Button type="submit" disabled={busy}>
            {deadline ? t('saveDeadline') : t('schedule')}
          </Button>
        </form>
      ) : null}

      {deadline === null ? null : (
        <form onSubmit={saveSlots} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('slotsLabel')} htmlFor="slots" hint={t('slotsHint')}>
              <Input
                id="slots"
                name="slots"
                type="number"
                min={0}
                max={20}
                defaultValue={slots}
                required
              />
            </Field>
            <Field
              label={t('volunteerDeadlineLabel')}
              htmlFor="volunteerDeadline"
              hint={t('volunteerDeadlineHint')}
            >
              <Input id="volunteerDeadline" name="volunteerDeadline" type="datetime-local" />
            </Field>
          </div>
          <Button type="submit" disabled={busy}>
            {t('saveSlots')}
          </Button>
          <p className="text-muted text-sm">
            {t('volunteerCount', { taken: volunteerCount, slots })}
          </p>
        </form>
      )}

      {deadline === null ? (
        <p className="text-muted text-sm">{t('notSetYet')}</p>
      ) : rows.length === 0 ? (
        <p className="text-muted text-sm">{t('noGroups')}</p>
      ) : (
        <div className="surface-card relative overflow-x-auto rounded-xl">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)]">
                <th scope="col" className="px-4 py-3 font-semibold">
                  {t('group')}
                </th>
                {deliverables.map((deliverable) => (
                  <th key={deliverable.id} scope="col" className="px-4 py-3 font-semibold">
                    {name(deliverable)}
                  </th>
                ))}
                <th scope="col" className="px-4 py-3 font-semibold">
                  {t('presenting')}
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  <span className="sr-only">{t('grade')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.groupId} className="border-b border-[var(--border-subtle)]">
                  <td className="px-4 py-3">{row.groupName}</td>
                  {deliverables.map((deliverable) => {
                    const held = row.handedIn[deliverable.id];
                    return (
                      <td key={deliverable.id} className="px-4 py-3">
                        {held ? (
                          <span>
                            v{held.versionNumber} · {held.fileName}
                            {held.isLate ? (
                              <span className="ml-2 text-red-600 dark:text-red-400">
                                {t('late')}
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-muted">{t('missing')}</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-4 py-3">
                    {row.slot === null ? (
                      <span className="text-muted">{t('notVolunteered')}</span>
                    ) : (
                      <span className="flex flex-wrap items-center gap-2">
                        <span>{t('slotNumber', { slot: row.slot })}</span>
                        {row.sessionId ? (
                          <Link
                            href={`/teaching/${classId}/project/${row.groupId}/questions`}
                            className="text-brand-600 dark:text-brand-300 underline"
                          >
                            {t('openQuestions')}
                          </Link>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void startSession(row.targetId)}
                              className="text-brand-600 dark:text-brand-300 text-xs underline disabled:opacity-40"
                            >
                              {t('startSession')}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void withdraw(row.groupId)}
                              className="text-muted text-xs underline hover:text-red-600 disabled:opacity-40"
                            >
                              {t('withdraw')}
                            </button>
                          </>
                        )}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/teaching/${classId}/project/${row.groupId}`}
                      className="text-brand-600 dark:text-brand-300 font-medium underline"
                    >
                      {row.marked ? t('marked') : t('grade')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { fromZonedInput, toZonedInput } from '@casestudyhub/shared';
import { useRouter } from '@/i18n/navigation';
import { Alert, Button, Field, Input, Select } from '@/components/ui/form';

const WHEN = { dateStyle: 'short', timeStyle: 'short' } as const;

export interface FrameworkOption {
  policyId: string;
  version: string;
  nameKey: string;
}

interface Outcome {
  submissionDeadline: string;
  created: string[];
  deadlineMoved: string[];
  unchanged: string[];
  skipped: { groupId: string; reasonKey: string }[];
  withoutCase: string[];
}

/**
 * For a class that draws its presenting groups by lot: which framework the
 * class runs under - which is what decides what every group must hand in -
 * and one deadline for the whole class, set from the cases the groups chose.
 */
export function ClassDeadlinePanel({
  classId,
  frameworks,
  current,
  locked,
  currentDeadline,
  required,
  claimedGroups,
  groupCount,
  groupNames,
}: {
  classId: string;
  frameworks: FrameworkOption[];
  current: { policyId: string; version: string };
  /** A case is already set, so the framework is frozen. */
  locked: boolean;
  /** The class-wide deadline already set, if any. */
  currentDeadline: string | null;
  /** Message keys of what every group must hand in under the current framework. */
  required: string[];
  claimedGroups: number;
  groupCount: number;
  groupNames: Record<string, string>;
}) {
  const t = useTranslations('classDeadline');
  const tAll = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const labelOf = (option: { nameKey?: string; policyId: string; version: string }) => {
    const name =
      option.nameKey && tAll.has(option.nameKey) ? tAll(option.nameKey) : option.policyId;
    return `${name} · ${option.version}`;
  };
  const currentOption = frameworks.find(
    (option) => option.policyId === current.policyId && option.version === current.version,
  );
  const nameOf = (groupId: string) => groupNames[groupId] ?? groupId;

  async function changeFramework(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const [policyId, version] = String(
      new FormData(event.currentTarget).get('framework') ?? '',
    ).split('@@');
    setBusy(true);
    setErrorKey(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/classes/${classId}/policy`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ policyId, version }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      setNotice(t('frameworkChanged'));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function assignAll(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const deadline = fromZonedInput(
      String(new FormData(event.currentTarget).get('deadline') ?? ''),
    );
    setBusy(true);
    setErrorKey(null);
    setNotice(null);
    setOutcome(null);
    try {
      const response = await fetch(`/api/classes/${classId}/assignments/from-claims`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deadline }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      setOutcome(payload as Outcome);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6" data-testid="class-deadline-panel">
      {errorKey ? <Alert tone="error">{tAll(errorKey)}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">{t('frameworkTitle')}</h3>
        <p className="text-sm">
          {t('frameworkNow')}{' '}
          <span className="font-medium">
            {labelOf(currentOption ?? { ...current, nameKey: '' })}
          </span>
        </p>
        <p className="text-muted text-sm">
          {t('requiredNow', {
            items: required.map((key) => tAll(key as Parameters<typeof tAll>[0])).join(', '),
          })}
        </p>
        {locked ? (
          <p className="text-muted text-sm">{t('frameworkLocked')}</p>
        ) : (
          <form onSubmit={changeFramework} className="flex flex-wrap items-end gap-3">
            <Field label={t('frameworkPick')} htmlFor="classFramework" hint={t('frameworkHint')}>
              <Select
                id="classFramework"
                name="framework"
                defaultValue={`${current.policyId}@@${current.version}`}
              >
                {frameworks.map((option) => (
                  <option
                    key={`${option.policyId}@@${option.version}`}
                    value={`${option.policyId}@@${option.version}`}
                  >
                    {labelOf(option)}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" variant="ghost" disabled={busy}>
              {t('frameworkSave')}
            </Button>
          </form>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">{t('deadlineTitle')}</h3>
        <p className="text-muted text-sm">{t('deadlineBody')}</p>
        <p className="text-sm">
          {t('claimedCount', { claimed: claimedGroups, total: groupCount })}
          {currentDeadline
            ? ` · ${t('deadlineNow', { when: format.dateTime(new Date(currentDeadline), WHEN) })}`
            : ''}
        </p>
        <form onSubmit={assignAll} className="flex flex-wrap items-end gap-3">
          <Field label={t('deadlineLabel')} htmlFor="classDeadline">
            <Input
              id="classDeadline"
              name="deadline"
              type="datetime-local"
              required
              defaultValue={currentDeadline ? toZonedInput(currentDeadline) : undefined}
            />
          </Field>
          <Button type="submit" disabled={busy || claimedGroups === 0}>
            {currentDeadline ? t('assignAgain') : t('assignAll')}
          </Button>
        </form>
      </section>

      {outcome ? (
        <Alert tone="success">
          <p>
            {t('resultCreated', { count: outcome.created.length })}
            {outcome.created.length > 0 ? `: ${outcome.created.map(nameOf).join(', ')}` : ''}
          </p>
          {outcome.deadlineMoved.length > 0 ? (
            <p>{t('resultMoved', { count: outcome.deadlineMoved.length })}</p>
          ) : null}
          {outcome.unchanged.length > 0 ? (
            <p>{t('resultUnchanged', { count: outcome.unchanged.length })}</p>
          ) : null}
          {outcome.skipped.map((item) => (
            <p key={item.groupId}>
              {nameOf(item.groupId)}: {tAll(item.reasonKey as Parameters<typeof tAll>[0])}
            </p>
          ))}
          {outcome.withoutCase.length > 0 ? (
            <p>
              {t('resultWithoutCase', { count: outcome.withoutCase.length })}:{' '}
              {outcome.withoutCase.map(nameOf).join(', ')}
            </p>
          ) : null}
        </Alert>
      ) : null}
    </div>
  );
}

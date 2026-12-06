'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Alert, Button, Textarea } from '@/components/ui/form';

interface Note {
  messageKey: string;
  value?: string;
}

interface Row {
  line: number;
  studentId: string;
  fullName: string;
  email: string;
  account: 'created' | 'existing' | 'none';
  temporaryPassword?: string;
  enrolment: 'added' | 'already' | 'pending';
  group?: string;
  groupChange?: 'placed' | 'moved' | 'unchanged';
  caseCode?: string;
  caseChange?: 'claimed' | 'unchanged';
  notes: Note[];
}

interface Outcome {
  dryRun: boolean;
  rows: Row[];
  problems: { line: number; studentId?: string; messageKey: string; value?: string }[];
  groupsCreated: string[];
  groupsResized: { group: string; from: number; to: number }[];
  hasGroupColumn: boolean;
  hasCaseColumn: boolean;
}

/**
 * The class list in one step: accounts, class, groups, cases.
 *
 * Pasting straight from Excel works - a copied range arrives tab-separated,
 * which the parser reads like a CSV. Always previewed first; the temporary
 * passwords appear once, after the real run, with a file to keep them in.
 */
export function ClassListImport({ classId }: { classId: string }) {
  const t = useTranslations('classImport');
  const tAny = useTranslations();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  const [content, setContent] = useState('');
  const [createAccounts, setCreateAccounts] = useState(true);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(dryRun: boolean) {
    if (!content.trim()) return;
    setBusy(true);
    setErrorKey(null);
    try {
      const query = new URLSearchParams();
      if (dryRun) query.set('dryRun', '1');
      if (!createAccounts) query.set('createAccounts', '0');
      const response = await fetch(`/api/classes/${classId}/class-list?${query.toString()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/csv' },
        body: content,
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setErrorKey(body?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      setOutcome(body as Outcome);
      if (!dryRun) {
        setContent('');
        if (fileInput.current) fileInput.current.value = '';
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  /** The one chance to keep the passwords, as a file to hand out. */
  function downloadPasswords() {
    if (!outcome) return;
    const created = outcome.rows.filter((row) => row.temporaryPassword);
    const rows = [
      ['MSSV', 'Họ tên', 'Email', 'Nhóm', 'Mật khẩu tạm'],
      ...created.map((row) => [
        row.studentId,
        row.fullName,
        row.email,
        row.group ?? '',
        row.temporaryPassword ?? '',
      ]),
    ];
    const csv = `﻿${rows
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mat-khau-tam.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  const count = (predicate: (row: Row) => boolean) => outcome?.rows.filter(predicate).length ?? 0;
  const withPasswords = outcome?.rows.filter((row) => row.temporaryPassword) ?? [];

  return (
    <div className="space-y-4" data-testid="class-list-import">
      <div>
        <h3 className="text-sm font-semibold">{t('title')}</h3>
        <p className="text-muted mt-1 text-xs">{t('hint')}</p>
      </div>

      {errorKey ? <Alert tone="error">{tAny(errorKey)}</Alert> : null}

      <Textarea
        aria-label={t('pasteLabel')}
        placeholder={t('pastePlaceholder')}
        rows={6}
        value={content}
        disabled={busy}
        onChange={(event) => {
          setContent(event.target.value);
          setOutcome(null);
        }}
        // No smaller text here: below 16px, iOS zooms the page into the field.
        className="font-mono"
      />

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileInput}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          aria-label={t('fileLabel')}
          disabled={busy}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            setOutcome(null);
            setContent(file ? await file.text() : '');
          }}
          className="text-sm"
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            // A fingertip's worth: 24px is the floor for a target on a phone.
            className="h-6 w-6 shrink-0"
            checked={createAccounts}
            disabled={busy}
            onChange={(event) => {
              setCreateAccounts(event.target.checked);
              setOutcome(null);
            }}
          />
          {t('createAccounts')}
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" disabled={!content.trim() || busy} onClick={() => void send(true)}>
          {busy ? t('working') : t('preview')}
        </Button>
        {outcome?.dryRun && outcome.rows.length > 0 ? (
          <Button disabled={busy} onClick={() => void send(false)}>
            {t('confirm', { count: outcome.rows.length })}
          </Button>
        ) : null}
      </div>

      {outcome ? (
        <div
          className="surface-card space-y-3 rounded-xl p-4 text-sm"
          data-testid="class-list-outcome"
        >
          <p className="font-medium">{outcome.dryRun ? t('previewHeading') : t('doneHeading')}</p>
          <ul className="space-y-1">
            <li>
              {t('sumAccounts', {
                created: count((row) => row.account === 'created'),
                existing: count((row) => row.account === 'existing'),
              })}
            </li>
            <li>
              {t('sumEnrolled', {
                added: count((row) => row.enrolment === 'added'),
                already: count((row) => row.enrolment === 'already'),
                pending: count((row) => row.enrolment === 'pending'),
              })}
            </li>
            {outcome.hasGroupColumn ? (
              <li>
                {t('sumGroups', {
                  placed: count((row) => row.groupChange === 'placed'),
                  moved: count((row) => row.groupChange === 'moved'),
                  unchanged: count((row) => row.groupChange === 'unchanged'),
                })}
              </li>
            ) : null}
            {outcome.groupsCreated.length > 0 ? (
              <li>{t('groupsCreated', { groups: outcome.groupsCreated.join(', ') })}</li>
            ) : null}
            {outcome.groupsResized.map((resize) => (
              <li key={resize.group}>{t('groupResized', resize)}</li>
            ))}
            {outcome.hasCaseColumn ? (
              <li>
                {t('sumCases', {
                  claimed: new Set(
                    outcome.rows
                      .filter((row) => row.caseChange === 'claimed')
                      .map((row) => row.group),
                  ).size,
                })}
              </li>
            ) : null}
          </ul>

          {outcome.problems.length > 0 ? (
            <div>
              <p className="font-medium text-red-600 dark:text-red-400">
                {t('problems', { count: outcome.problems.length })}
              </p>
              <ul className="text-muted mt-1 space-y-1" data-testid="class-list-problems">
                {outcome.problems.map((problem, index) => (
                  <li key={`${problem.line}-${index}`}>
                    {t('line', { line: problem.line })}
                    {problem.studentId ? ` (${problem.studentId})` : ''}: {tAny(problem.messageKey)}
                    {problem.value ? ` — ${problem.value}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {!outcome.dryRun && withPasswords.length > 0 ? (
            <div className="space-y-2 rounded-lg border border-amber-300 p-3 dark:border-amber-700">
              <p className="font-medium">{t('passwordsOnce', { count: withPasswords.length })}</p>
              <Button onClick={downloadPasswords}>{t('downloadPasswords')}</Button>
            </div>
          ) : null}

          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)]">
                  <th scope="col" className="px-2 py-2">
                    {t('colLine')}
                  </th>
                  <th scope="col" className="px-2 py-2">
                    {t('colStudent')}
                  </th>
                  <th scope="col" className="px-2 py-2">
                    {t('colAccount')}
                  </th>
                  <th scope="col" className="px-2 py-2">
                    {t('colGroup')}
                  </th>
                  <th scope="col" className="px-2 py-2">
                    {t('colCase')}
                  </th>
                  {!outcome.dryRun && withPasswords.length > 0 ? (
                    <th scope="col" className="px-2 py-2">
                      {t('colPassword')}
                    </th>
                  ) : null}
                  <th scope="col" className="px-2 py-2">
                    {t('colNotes')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {outcome.rows.map((row) => (
                  <tr key={row.line} className="border-b border-[var(--border-subtle)]">
                    <td className="px-2 py-1.5">{row.line}</td>
                    <td className="px-2 py-1.5">
                      <span className="font-mono">{row.studentId}</span> — {row.fullName}
                    </td>
                    <td className="px-2 py-1.5">{t(`account.${row.account}`)}</td>
                    <td className="px-2 py-1.5">
                      {row.group ?? '—'}
                      {row.groupChange ? ` (${t(`groupChange.${row.groupChange}`)})` : ''}
                    </td>
                    <td className="px-2 py-1.5">
                      {row.caseCode ?? '—'}
                      {row.caseChange ? ` (${t(`caseChange.${row.caseChange}`)})` : ''}
                    </td>
                    {!outcome.dryRun && withPasswords.length > 0 ? (
                      <td className="px-2 py-1.5 font-mono">{row.temporaryPassword ?? ''}</td>
                    ) : null}
                    <td className="text-muted px-2 py-1.5">
                      {row.notes
                        .map(
                          (note) =>
                            `${tAny(note.messageKey)}${note.value ? `: ${note.value}` : ''}`,
                        )
                        .join('; ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}

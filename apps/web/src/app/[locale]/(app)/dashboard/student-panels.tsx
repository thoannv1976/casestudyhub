import { useFormatter, useTranslations } from 'next-intl';
import type { StudentClassPanel, StudentDone, StudentTodo } from '@casestudyhub/core';
import { Badge, Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon';
import { Link } from '@/i18n/navigation';

/**
 * A student's dashboard, one panel per class: what is left to do, what is
 * done, and how the class is getting on. Three blocks in three colours so the
 * eye goes to "still to do" first.
 */

const WHEN = { dateStyle: 'medium', timeStyle: 'short' } as const;

export function StudentPanels({ panels }: { panels: StudentClassPanel[] }) {
  return (
    <div className="space-y-10">
      {panels.map((panel) => (
        <StudentPanel key={panel.classId} panel={panel} />
      ))}
    </div>
  );
}

function StudentPanel({ panel }: { panel: StudentClassPanel }) {
  const t = useTranslations('studentBoard');

  return (
    <section aria-labelledby={`panel-${panel.classId}`} data-testid="student-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2
          id={`panel-${panel.classId}`}
          className="flex items-center gap-3 text-2xl font-bold tracking-tight"
        >
          <IconTile name="school" tone="class" />
          <Link href={`/classes/${panel.classId}`} className="hover:underline">
            {panel.className}
          </Link>
        </h2>
        <p className="text-muted text-sm">
          <span className="font-mono">{panel.classCode}</span>
          {panel.groupName ? (
            <span className="ml-3">{t('yourGroup', { group: panel.groupName })}</span>
          ) : null}
        </p>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card tint="todo" testId="student-todo">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <IconTile name="check" tone="todo" size="sm" />
            {t('todoTitle')}
            <Badge tone={panel.todo.length === 0 ? 'success' : 'danger'}>{panel.todo.length}</Badge>
          </h3>
          {panel.todo.length === 0 ? (
            <p className="text-muted mt-3 text-sm">{t('todoNone')}</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {panel.todo.map((item, index) => (
                <TodoItem key={index} item={item} classId={panel.classId} />
              ))}
            </ul>
          )}
        </Card>

        <Card tint="class" testId="student-done">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <IconTile name="star" tone="class" size="sm" />
            {t('doneTitle')}
            <Badge tone="success">{panel.done.length}</Badge>
          </h3>
          {panel.done.length === 0 ? (
            <p className="text-muted mt-3 text-sm">{t('doneNone')}</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {panel.done.map((item, index) => (
                <DoneItem key={index} item={item} />
              ))}
            </ul>
          )}
        </Card>

        <Card tint="me" testId="student-stats">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <IconTile name="chart" tone="me" size="sm" />
            {t('statsTitle')}
          </h3>
          <Stats panel={panel} />
        </Card>
      </div>
    </section>
  );
}

function WorkTag({ work }: { work: 'case_study' | 'group_project' }) {
  const t = useTranslations('studentBoard');
  return (
    <span
      className={`mr-2 inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold text-white ${
        work === 'case_study' ? 'bg-[var(--tint-case-edge)]' : 'bg-[var(--tint-project-edge)]'
      }`}
    >
      {work === 'case_study' ? t('tagCase') : t('tagProject')}
    </span>
  );
}

function TodoItem({ item, classId }: { item: StudentTodo; classId: string }) {
  const t = useTranslations('studentBoard');
  const tDeliverables = useTranslations('deliverables');
  const format = useFormatter();
  const classLink = (text: string, anchor = '') => (
    <Link
      href={`/classes/${classId}${anchor}`}
      className="text-brand-600 dark:text-brand-300 font-medium underline"
    >
      {text}
    </Link>
  );

  switch (item.kind) {
    case 'joinGroup':
      return <li>{classLink(t('todo.joinGroup'))}</li>;
    case 'chooseCase':
      return (
        <li>
          {classLink(t('todo.chooseCase'), '#case-study')}
          {item.deadline ? (
            <span className="text-muted ml-2 text-xs">
              {t('by', { when: format.dateTime(new Date(item.deadline), WHEN) })}
            </span>
          ) : null}
        </li>
      );
    case 'waitCase':
      return <li className="text-muted">{t('todo.waitCase')}</li>;
    case 'handIn':
      return (
        <li>
          <WorkTag work={item.work} />
          <Link
            href={`/classes/${classId}#${item.work === 'case_study' ? 'case-study' : 'group-project'}`}
            className="font-medium underline"
          >
            {t('todo.handIn', {
              item: tDeliverables(item.deliverableKey.replace('deliverables.', '')),
            })}
          </Link>
          <span
            className={`ml-2 text-xs ${item.overdue ? 'font-semibold text-[var(--tone-danger-fg)]' : 'text-muted'}`}
          >
            {item.overdue
              ? t('overdue')
              : t('by', { when: format.dateTime(new Date(item.deadline), WHEN) })}
          </span>
        </li>
      );
    case 'ask':
      return (
        <li>
          <Link
            href={`/sessions/${item.sessionId}`}
            className="text-brand-600 dark:text-brand-300 font-medium underline"
          >
            {t('todo.ask', { group: item.groupName })}
          </Link>
        </li>
      );
    case 'score':
      return (
        <li>
          <Link
            href={`/sessions/${item.sessionId}`}
            className="text-brand-600 dark:text-brand-300 font-medium underline"
          >
            {t('todo.score', { group: item.groupName })}
          </Link>
        </li>
      );
    case 'volunteer':
      return <li>{classLink(t('todo.volunteer'), '#group-project')}</li>;
  }
}

function DoneItem({ item }: { item: StudentDone }) {
  const t = useTranslations('studentBoard');
  const tDeliverables = useTranslations('deliverables');
  const format = useFormatter();

  switch (item.kind) {
    case 'handedIn':
      return (
        <li>
          <WorkTag work={item.work} />
          <span className="font-medium">
            {tDeliverables(item.deliverableKey.replace('deliverables.', ''))}
          </span>
          <span className="text-muted ml-2 text-xs">
            v{item.version} · {format.dateTime(new Date(item.at), WHEN)}
          </span>
          {item.late ? (
            <span className="ml-2 text-xs text-[var(--tone-danger-fg)]">{t('late')}</span>
          ) : null}
        </li>
      );
    case 'asked':
      return <li>{t('done.asked', { count: item.count, sessions: item.sessions })}</li>;
    case 'scored':
      return <li>{t('done.scored', { count: item.count, sessions: item.sessions })}</li>;
    case 'presented':
      return (
        <li>
          <WorkTag work={item.work} />
          {t('done.presented')}
        </li>
      );
  }
}

function Meter({ label, value, total }: { label: string; value: number; total: number }) {
  const percent = total === 0 ? 0 : Math.round((value / total) * 100);
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">
          {value}/{total}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface-raised)]">
        <div
          className="h-full rounded-full bg-[var(--tint-me-edge)]"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function Stats({ panel }: { panel: StudentClassPanel }) {
  const t = useTranslations('studentBoard');
  const { stats } = panel;

  return (
    <div className="mt-3 space-y-4">
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="min-w-0 rounded-lg bg-[var(--surface-raised)] px-1 py-2">
          <dt className="text-muted text-xs [overflow-wrap:anywhere] hyphens-auto">
            {t('stats.students')}
          </dt>
          <dd className="text-xl font-semibold tabular-nums">{stats.students}</dd>
        </div>
        <div className="min-w-0 rounded-lg bg-[var(--surface-raised)] px-1 py-2">
          <dt className="text-muted text-xs [overflow-wrap:anywhere] hyphens-auto">
            {t('stats.groups')}
          </dt>
          <dd className="text-xl font-semibold tabular-nums">{stats.groups}</dd>
        </div>
        <div className="min-w-0 rounded-lg bg-[var(--surface-raised)] px-1 py-2">
          <dt className="text-muted text-xs [overflow-wrap:anywhere] hyphens-auto">
            {t('stats.presentations')}
          </dt>
          <dd className="text-xl font-semibold tabular-nums">{stats.presentationsHeld}</dd>
        </div>
      </dl>

      {stats.caseGroups > 0 ? (
        <Meter
          label={t('stats.caseComplete')}
          value={stats.caseComplete}
          total={stats.caseGroups}
        />
      ) : null}
      {stats.projectGroups !== null && stats.projectComplete !== null ? (
        <Meter
          label={t('stats.projectComplete')}
          value={stats.projectComplete}
          total={stats.projectGroups}
        />
      ) : null}

      <table className="w-full text-sm">
        <thead>
          <tr className="text-muted text-xs">
            <th scope="col" className="py-1 text-left font-medium">
              <span className="sr-only">{t('stats.measure')}</span>
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              {t('stats.you')}
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              {t('stats.classAverage')}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className="py-1 text-left font-normal">
              {t('stats.questions')}
            </th>
            <td className="py-1 text-right font-semibold tabular-nums">{stats.ownQuestions}</td>
            <td className="py-1 text-right tabular-nums">{stats.questionsMean ?? '–'}</td>
          </tr>
          <tr>
            <th scope="row" className="py-1 text-left font-normal">
              {t('stats.attendance')}
            </th>
            <td className="py-1 text-right font-semibold tabular-nums">
              {stats.ownAttendance ?? '–'}
            </td>
            <td className="py-1 text-right tabular-nums">{stats.attendanceMean ?? '–'}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

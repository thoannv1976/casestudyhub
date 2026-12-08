import { notFound } from 'next/navigation';
import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';
import { classDesk, type ClassMenuSection, type ClassTask } from '@casestudyhub/core';
import { Card } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { openClassAsStaff } from './class-gate';
import { SECTION_PATH } from './class-sections';
import { IconTile } from '@/components/ui/icon';

export const dynamic = 'force-dynamic';

const WHEN = { dateStyle: 'medium', timeStyle: 'short' } as const;

/**
 * The page a class opens on: four figures, what is waiting on the lecturer,
 * and what falls due in the next fortnight. Every line links to the page
 * where it is dealt with.
 */
export default async function ClassHomePage({
  params,
}: {
  params: Promise<{ locale: string; classId: string }>;
}) {
  const { locale, classId } = await params;
  setRequestLocale(locale);

  const access = await openClassAsStaff(classId);
  if ('denied' in access) return access.denied;

  const desk = await classDesk(classId);
  if (!desk) notFound();

  const t = await getTranslations('classHome');
  const tDeliverables = await getTranslations('deliverables');
  const format = await getFormatter();
  const base = `/teaching/${classId}`;
  const href = (section: ClassMenuSection) => `${base}${SECTION_PATH[section]}`;

  const taskText = (task: ClassTask) => {
    switch (task.kind) {
      case 'importRoster':
      case 'createGroups':
      case 'openProject':
        return t(`task.${task.kind}`);
      default:
        return t(`task.${task.kind}`, { count: task.count });
    }
  };

  const tiles = [
    {
      section: 'students' as const,
      tint: 'class' as const,
      icon: 'users' as const,
      label: t('tile.students'),
      value: `${desk.students.joined}/${desk.students.expected}`,
      note:
        desk.students.waiting > 0
          ? t('tile.studentsWaiting', { count: desk.students.waiting })
          : t('tile.studentsNote'),
    },
    {
      section: 'students' as const,
      tint: 'class' as const,
      icon: 'grid' as const,
      label: t('tile.groups'),
      value: String(desk.groups),
      note: t('tile.groupsNote', { count: desk.students.ungrouped }),
    },
    {
      section: 'cases' as const,
      tint: 'case' as const,
      icon: 'briefcase' as const,
      label: t('tile.cases'),
      value: `${desk.cases.complete}/${desk.cases.groups}`,
      note: t('tile.casesNote', { presented: desk.cases.presented }),
    },
    {
      section: 'project' as const,
      tint: 'project' as const,
      icon: 'rocket' as const,
      label: t('tile.project'),
      value: desk.project ? `${desk.project.complete}/${desk.project.groups}` : '–',
      note: desk.project
        ? t('tile.projectDue', { when: format.dateTime(new Date(desk.project.deadline), WHEN) })
        : t('tile.projectNotOpen'),
    },
  ];

  return (
    <div className="space-y-8">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="class-figures">
        {tiles.map((tile) => (
          <li key={tile.label}>
            <Link href={href(tile.section)} className="block h-full">
              <Card tint={tile.tint} className="h-full transition-shadow hover:shadow-md">
                <div className="flex items-center gap-3">
                  <IconTile name={tile.icon} tone={tile.tint} size="sm" />
                  <p className="text-muted text-sm font-medium">{tile.label}</p>
                </div>
                <p className="mt-3 text-3xl font-bold tabular-nums">{tile.value}</p>
                <p className="text-muted mt-1 text-xs">{tile.note}</p>
              </Card>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card tint="todo" testId="class-tasks">
          <h2 className="flex items-center gap-3 text-xl font-semibold">
            <IconTile name="check" tone="todo" />
            {t('tasksTitle')}
          </h2>
          {desk.tasks.length === 0 ? (
            <p className="text-muted mt-3 text-sm">{t('tasksNone')}</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {desk.tasks.map((task) => (
                <li key={task.kind}>
                  <Link
                    href={
                      task.kind === 'checkFiles'
                        ? `${href('home')}#wrong-files`
                        : href(task.section)
                    }
                    className="text-brand-600 dark:text-brand-300 font-medium underline"
                  >
                    {taskText(task)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card testId="class-upcoming">
          <h2 className="flex items-center gap-3 text-xl font-semibold">
            <IconTile name="calendar" tone="project" />
            {t('upcomingTitle')}
          </h2>
          {desk.upcoming.length === 0 ? (
            <p className="text-muted mt-3 text-sm">{t('upcomingNone')}</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {desk.upcoming.map((item, index) => (
                <li key={index} className="flex flex-wrap items-baseline gap-x-3">
                  <span className="text-muted w-40 shrink-0 tabular-nums">
                    {format.dateTime(new Date(item.at), WHEN)}
                  </span>
                  <Link href={href(item.section)} className="underline">
                    {t(`upcoming.${item.kind}`, {
                      group: item.groupName ?? '',
                      count: item.groups ?? 0,
                    })}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {desk.wrongFiles.length > 0 ? (
        <Card tint="todo" id="wrong-files" testId="wrong-files">
          <h2 className="flex items-center gap-3 text-xl font-semibold">
            <IconTile name="upload" tone="todo" />
            {t('wrongFiles.title')}
          </h2>
          <p className="text-muted mt-2 text-sm">{t('wrongFiles.hint')}</p>
          <ul className="mt-4 space-y-2 text-sm">
            {desk.wrongFiles.map((flag) => (
              <li
                key={`${flag.targetId}|${flag.deliverableId}|${flag.reason}`}
                className="flex flex-wrap gap-x-2"
              >
                <span className="font-semibold">{flag.groupName}</span>
                <span>· {tDeliverables(flag.deliverableKey.replace('deliverables.', ''))}:</span>
                <span className="text-muted">
                  {flag.reason === 'sameFileTwoItems'
                    ? t('wrongFiles.sameFileTwoItems', {
                        other: tDeliverables((flag.otherKey ?? '').replace('deliverables.', '')),
                      })
                    : flag.reason === 'sameAsOtherGroup'
                      ? t('wrongFiles.sameAsOtherGroup', { group: flag.other ?? '' })
                      : t('wrongFiles.slidesPageCount', { pages: flag.pages ?? 0 })}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

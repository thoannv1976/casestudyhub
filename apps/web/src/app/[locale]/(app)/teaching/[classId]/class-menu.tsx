'use client';

import { useTranslations } from 'next-intl';
import type { ClassMenuCounts, ClassMenuSection } from '@casestudyhub/core';
import { Link, usePathname } from '@/i18n/navigation';
import { Icon, type IconName } from '@/components/ui/icon';
import { SECTION_PATH, sectionOfPath } from './class-sections';

/**
 * The menu of one class, the same on every page of it. Each entry is a page
 * of its own, so the browser's Back button, a bookmark and a link sent to a
 * teaching assistant all land in the right place.
 *
 * The symbol in an entry is drawn in the colour of its blocks: green for
 * students and groups, blue for the case study, orange for the group project.
 */

interface Entry {
  id: ClassMenuSection;
  /** Path after `/teaching/<class>`. */
  path: string;
  /** Colour of the entry's symbol: the colour of its blocks. */
  edge: string;
  icon: IconName;
  /** Pages one level down, shown under the menu while the entry is open. */
  sub?: { id: string; path: string }[];
}

const ENTRIES: Entry[] = [
  { id: 'home', path: SECTION_PATH.home, edge: 'var(--color-brand-500)', icon: 'home' },
  { id: 'students', path: SECTION_PATH.students, edge: 'var(--tint-class-edge)', icon: 'users' },
  { id: 'cases', path: SECTION_PATH.cases, edge: 'var(--tint-case-edge)', icon: 'briefcase' },
  {
    id: 'presentations',
    path: SECTION_PATH.presentations,
    edge: 'var(--tint-case-edge)',
    icon: 'presentation',
    sub: [
      { id: 'board', path: '/presentations' },
      { id: 'questions', path: '/questions' },
    ],
  },
  { id: 'project', path: SECTION_PATH.project, edge: 'var(--tint-project-edge)', icon: 'rocket' },
  {
    id: 'tracking',
    path: SECTION_PATH.tracking,
    edge: 'var(--color-brand-500)',
    icon: 'chart',
    sub: [
      { id: 'overview', path: '/overview' },
      { id: 'report', path: '/report' },
      { id: 'participation', path: '/participation' },
    ],
  },
  { id: 'settings', path: SECTION_PATH.settings, edge: 'var(--text-muted)', icon: 'settings' },
];

export function ClassMenu({ classId, counts }: { classId: string; counts: ClassMenuCounts }) {
  const t = useTranslations('classMenu');
  const pathname = usePathname();
  const base = `/teaching/${classId}`;
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : '';
  const open = sectionOfPath(rest);
  const openEntry = ENTRIES.find((entry) => entry.id === open);
  const waiting: Partial<Record<ClassMenuSection, number>> = {
    students: counts.students,
    cases: counts.cases,
  };

  return (
    <nav aria-label={t('label')} data-testid="class-menu">
      {/* Pills that wrap rather than tabs that scroll: with a symbol in each,
          seven entries no longer fit one line beside the sidebar, and a tab
          cut off at the edge is a tab nobody knows is there. */}
      <ul className="flex flex-wrap gap-2">
        {ENTRIES.map((entry) => {
          const active = entry.id === open;
          const count = waiting[entry.id] ?? 0;
          return (
            <li key={entry.id} className="shrink-0">
              <Link
                href={`${base}${entry.path}`}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-brand-700 border-transparent font-semibold text-white shadow-sm'
                    : 'hover:border-brand-400 border-[var(--border-subtle)] bg-[var(--surface-raised)] hover:text-[var(--text-strong)]'
                }`}
              >
                <span style={active ? undefined : { color: entry.edge }}>
                  <Icon name={entry.icon} className="h-[18px] w-[18px] shrink-0" />
                </span>
                {t(entry.id)}
                {count > 0 ? (
                  <span
                    className="bg-accent-500 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold text-white"
                    aria-label={t('waiting', { count })}
                  >
                    {count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>

      {openEntry?.sub ? (
        <ul
          className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3"
          aria-label={t(openEntry.id)}
        >
          {openEntry.sub.map((item) => {
            const here = rest === item.path || rest.startsWith(`${item.path}/`);
            return (
              <li key={item.id}>
                <Link
                  href={`${base}${item.path}`}
                  aria-current={here ? 'page' : undefined}
                  className={`inline-flex rounded-full px-3 py-1 text-sm ${
                    here
                      ? 'bg-brand-700 font-semibold text-white'
                      : 'text-muted hover:text-[var(--text-strong)]'
                  }`}
                >
                  {t(`sub.${item.id}`)}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </nav>
  );
}

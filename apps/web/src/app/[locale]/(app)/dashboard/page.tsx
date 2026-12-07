import type { Metadata } from 'next';
import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';
import { PROGRESS_TONE } from '@casestudyhub/shared';
import { dashboardFor, getUserProfile, studentOverview } from '@casestudyhub/core';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import { EmptyState, HeroBanner } from '@/components/ui/banner';
import { Badge, Card, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { StudentPanels } from './student-panels';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'nav' });
  return { title: t('dashboard') };
}

const ROLE_LABEL_KEY = {
  admin: 'roleAdmin',
  lecturer: 'roleLecturer',
  student: 'roleStudent',
} as const;

/** The tone of a state, so the eye finds the overdue row before reading it. */
/**
 * What this person has to do next.
 *
 * Until now this page told everybody "Phase 1 is being built", which was
 * useless on the first day and untrue by the fourth phase. Nothing here is new
 * information - it is the same assignments, sessions and marks the other pages
 * read, sorted by what is still outstanding, which is the one thing a person
 * opening the app actually wants.
 */
export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await requireSessionUser();
  const t = await getTranslations('dashboard');
  const tProgress = await getTranslations('progress');
  const tProject = await getTranslations('project');
  const format = await getFormatter();

  const isStaff = user.role === 'admin' || user.role === 'lecturer';
  const [profile, board, panels] = await Promise.all([
    getUserProfile(user.uid),
    dashboardFor(user),
    // A student's own board: done, still to do, and the class's figures.
    isStaff ? Promise.resolve([]) : studentOverview(user),
  ]);

  return (
    <div className="space-y-8">
      <HeroBanner
        testId="dashboard-banner"
        eyebrow={t(ROLE_LABEL_KEY[user.role])}
        title={t('welcome', { name: profile?.fullName ?? user.email })}
        image={isStaff ? 'lecturer' : 'teamwork'}
      >
        <p>{isStaff ? t('bannerStaff') : t('bannerStudent')}</p>
      </HeroBanner>

      {board.live.length > 0 ? (
        <Card>
          <CardTitle icon="presentation" tone="todo">
            {t('liveNow')}
          </CardTitle>
          <ul className="mt-4 space-y-2 text-sm" data-testid="dashboard-live">
            {board.live.map((session) => (
              <li key={session.sessionId}>
                <Link
                  href={`/sessions/${session.sessionId}`}
                  className="text-brand-600 dark:text-brand-300 font-medium underline"
                >
                  {session.kind === 'group_project' ? tProject('subject') : session.caseTitle}
                </Link>
                <span className="text-muted ml-2">
                  {session.groupName} · {session.className}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {!isStaff && panels.length > 0 ? <StudentPanels panels={panels} /> : null}

      {/* Somebody with no class owes nothing by definition, and saying so in
          two cards says it twice. The class card below carries that message.
          A student's work is in the panels above, so this is staff only. */}
      {isStaff && board.classes.length > 0 ? (
        <Card>
          <CardTitle icon="check" tone="todo">
            {isStaff ? t('waitingOnYou') : t('yourWork')}
          </CardTitle>
          {!isStaff && board.withoutGroup.length > 0 ? (
            <ul className="mt-3 space-y-2 text-sm" data-testid="dashboard-no-group">
              {board.withoutGroup.map((row) => (
                <li key={row.classId}>
                  {t('noGroupYet', { className: row.className })}{' '}
                  <Link
                    href={`/classes/${row.classId}`}
                    className="text-brand-600 dark:text-brand-300 font-medium underline"
                  >
                    {t('chooseGroup')}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {board.outstanding.length === 0 ? (
            !isStaff && board.withoutGroup.length === board.classes.length ? null : (
              <p className="text-muted mt-3 text-sm">
                {isStaff ? t('nothingWaiting') : t('nothingDue')}
              </p>
            )
          ) : (
            <ul className="mt-4 space-y-3 text-sm" data-testid="dashboard-outstanding">
              {board.outstanding.map((row) => (
                <li
                  key={row.assignmentId}
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-1"
                >
                  <Badge tone={PROGRESS_TONE[row.progress.state]}>
                    {tProgress(row.progress.state)}
                  </Badge>
                  <Link
                    href={
                      isStaff
                        ? `/teaching/${row.classId}/grade/${row.assignmentId}`
                        : `/classes/${row.classId}`
                    }
                    className="font-medium underline"
                  >
                    {row.caseTitle}
                  </Link>
                  <span className="text-muted">
                    {isStaff ? `${row.groupName} · ${row.className}` : row.className}
                  </span>
                  {row.progress.missing > 0 ? (
                    <span className="text-muted">
                      {tProgress('missing', { count: row.progress.missing })}
                    </span>
                  ) : null}
                  <span className="text-muted ml-auto tabular-nums">
                    {format.dateTime(new Date(row.submissionDeadline), { dateStyle: 'short' })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {!isStaff && board.published.length > 0 ? (
        <Card>
          <CardTitle icon="star" tone="me">
            {t('yourMarks')}
          </CardTitle>
          <ul className="mt-4 space-y-2 text-sm" data-testid="dashboard-marks">
            {board.published.map((row) => (
              <li key={row.assignmentId}>
                <Link href={`/classes/${row.classId}`} className="font-medium underline">
                  {row.caseTitle}
                </Link>
                <span className="text-muted ml-2">{row.className}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card>
        <CardTitle icon="school" tone="class">
          {isStaff ? t('yourClasses') : t('enrolledOn')}
        </CardTitle>
        {board.classes.length === 0 ? (
          <EmptyState>{isStaff ? t('noClassesStaff') : t('noClassesStudent')}</EmptyState>
        ) : (
          <ul className="mt-4 flex flex-wrap gap-2 text-sm">
            {board.classes.map((row) => (
              <li key={row.classId}>
                <Link
                  href={isStaff ? `/teaching/${row.classId}` : `/classes/${row.classId}`}
                  className="surface-card hover:border-brand-400 block rounded-lg px-3 py-2 transition-colors"
                >
                  <span className="font-medium">{row.className}</span>
                  <span className="text-muted ml-2 font-mono text-xs">{row.classCode}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

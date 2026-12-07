import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  isLtiEnabled,
  listAllClasses,
  listClassLecturers,
  listClassesOfLecturer,
  listGroups,
  ltiLinksOfClass,
} from '@casestudyhub/core';
import { Card, CardTitle } from '@/components/ui/card';
import { openClassAsStaff } from '../class-gate';
import { CloneClassForm } from '../clone-class-form';
import { MoodlePanel } from '../moodle-panel';
import { StaffManager } from '../staff-manager';

export const dynamic = 'force-dynamic';

/** What is set once a term: who teaches, the Moodle link, the next cohort. */
export default async function ClassSettingsPage({
  params,
}: {
  params: Promise<{ locale: string; classId: string }>;
}) {
  const { locale, classId } = await params;
  setRequestLocale(locale);

  const access = await openClassAsStaff(classId);
  if ('denied' in access) return access.denied;
  const { user, details } = access;

  const [tTeaching, tLti] = await Promise.all([
    getTranslations('teaching'),
    getTranslations('lti'),
  ]);
  const [lecturers, groups, teachable] = await Promise.all([
    listClassLecturers(classId),
    listGroups(classId),
    user.role === 'admin' ? listAllClasses() : listClassesOfLecturer(user.uid),
  ]);
  // Only when the class is reachable from Moodle: a panel about a connection
  // that does not exist would only raise questions.
  const moodle = isLtiEnabled() ? await ltiLinksOfClass(classId) : null;

  return (
    <div className="space-y-8">
      <Card testId="block-staff">
        <CardTitle>{tTeaching('staffTitle')}</CardTitle>
        <p className="text-muted mt-2 text-sm">{tTeaching('staffHint')}</p>
        <div className="mt-4">
          <StaffManager classId={classId} lecturers={lecturers} />
        </div>
      </Card>

      {moodle && moodle.courses.length > 0 ? (
        <Card testId="block-moodle">
          <CardTitle>{tLti('panelTitle')}</CardTitle>
          <div className="mt-4">
            <MoodlePanel
              classId={classId}
              courses={moodle.courses}
              activities={moodle.activities}
              roster={moodle.roster}
              otherClasses={teachable
                .filter((item) => item.id !== classId && item.status === 'active')
                .map((item) => ({ id: item.id, label: `${item.className} (${item.classCode})` }))}
            />
          </div>
        </Card>
      ) : null}

      <Card testId="block-clone">
        <CardTitle>{tTeaching('cloneTitle')}</CardTitle>
        <div className="mt-4">
          <CloneClassForm
            classId={classId}
            groupsChoose={details.caseSelection === 'groups_choose'}
            defaultGroups={Math.max(groups.length, 1)}
            defaultMaxMembers={groups[0]?.maxMembers ?? 8}
          />
        </div>
      </Card>
    </div>
  );
}

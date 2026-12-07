import { getTranslations, setRequestLocale } from 'next-intl/server';
import { listGroups, listMembers, listRoster } from '@casestudyhub/core';
import { Card, CardTitle } from '@/components/ui/card';
import { openClassAsStaff } from '../class-gate';
import { GroupManager } from '../group-manager';
import { GroupTools } from '../group-tools';
import { RosterManager } from '../roster-manager';

export const dynamic = 'force-dynamic';

/** Students and groups: who is in the class, and who is with whom. */
export default async function ClassStudentsPage({
  params,
}: {
  params: Promise<{ locale: string; classId: string }>;
}) {
  const { locale, classId } = await params;
  setRequestLocale(locale);

  const access = await openClassAsStaff(classId);
  if ('denied' in access) return access.denied;
  const { details } = access;

  const [t, tGroups, tTeaching] = await Promise.all([
    getTranslations('roster'),
    getTranslations('groups'),
    getTranslations('teaching'),
  ]);
  const [roster, groups, members] = await Promise.all([
    listRoster(classId),
    listGroups(classId),
    listMembers(classId),
  ]);

  const ungrouped = roster.filter(
    (row) =>
      row.status === 'active' &&
      row.studentUid &&
      !members.some((member) => member.studentUid === row.studentUid),
  ).length;

  return (
    <div className="space-y-8">
      <Card tint="class" testId="block-roster">
        <CardTitle>{t('title')}</CardTitle>
        <p className="text-muted mt-2 text-sm">
          {tTeaching('joinMode')}:{' '}
          {details.joinMode === 'code'
            ? tTeaching('joinModeCode')
            : details.joinMode === 'approval'
              ? tTeaching('joinModeApproval')
              : tTeaching('joinModeClosed')}
        </p>
        <div className="mt-4">
          <RosterManager classId={classId} roster={roster} />
        </div>
      </Card>

      <Card tint="class" testId="block-groups">
        <CardTitle>{tGroups('title')}</CardTitle>
        <div className="mt-4">
          <GroupTools classId={classId} ungrouped={ungrouped} />
          <GroupManager classId={classId} groups={groups} members={members} roster={roster} />
        </div>
      </Card>
    </div>
  );
}

import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  drawState,
  listAssignments,
  listCases,
  listGroups,
  listSessions,
} from '@casestudyhub/core';
import { Card, CardTitle } from '@/components/ui/card';
import { openClassAsStaff } from '../class-gate';
import { DrawPanel } from '../draw-panel';
import { SessionBoard } from '../session-board';

export const dynamic = 'force-dynamic';

/** The day of the presentations: who presents next, and the rooms to open. */
export default async function ClassPresentationsPage({
  params,
}: {
  params: Promise<{ locale: string; classId: string }>;
}) {
  const { locale, classId } = await params;
  setRequestLocale(locale);

  const access = await openClassAsStaff(classId);
  if ('denied' in access) return access.denied;
  const { user } = access;

  const [tSession, tDraw] = await Promise.all([
    getTranslations('session'),
    getTranslations('draw'),
  ]);
  const [groups, assignments, cases, sessions, draws] = await Promise.all([
    listGroups(classId),
    listAssignments(classId),
    listCases(),
    listSessions(classId),
    drawState(classId),
  ]);

  const caseTitles = Object.fromEntries(
    assignments.map((assignment) => [
      assignment.id,
      cases.find((study) => study.id === assignment.caseStudyId)?.title ?? '',
    ]),
  );

  return (
    <div className="space-y-8">
      {assignments.length > 0 ? (
        <Card tint="case" testId="block-draw">
          <CardTitle>{tDraw('title')}</CardTitle>
          <p className="text-muted mt-2 text-sm">{tDraw('hint')}</p>
          <div className="mt-4">
            <DrawPanel
              classId={classId}
              state={draws}
              groupNames={Object.fromEntries(groups.map((group) => [group.id, group.groupName]))}
              caseTitles={caseTitles}
            />
          </div>
        </Card>
      ) : null}

      <Card tint="case" testId="block-sessions">
        <CardTitle>{tSession('boardTitle')}</CardTitle>
        <p className="text-muted mt-2 text-sm">{tSession('boardHint')}</p>
        <div className="mt-4">
          <SessionBoard
            assignments={assignments}
            groups={groups}
            cases={cases}
            sessions={sessions}
            classId={classId}
            canGrade={user.role === 'lecturer' || user.role === 'admin'}
          />
        </div>
      </Card>
    </div>
  );
}

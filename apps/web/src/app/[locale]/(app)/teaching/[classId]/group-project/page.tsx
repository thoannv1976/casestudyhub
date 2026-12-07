import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  currentVersions,
  findSessionForAssignment,
  getClassProject,
  getLecturerAssessment,
  listGroups,
  listProjectVolunteers,
  listSubmissions,
  projectDeliverables,
  projectTarget,
} from '@casestudyhub/core';
import { Card, CardTitle } from '@/components/ui/card';
import { openClassAsStaff } from '../class-gate';
import { ProjectManager, type ProjectRow } from '../project-manager';

export const dynamic = 'force-dynamic';

/**
 * The class group project: one deadline for everybody, and what each group
 * has handed in against it. Read per group because the submissions are stored
 * per group, exactly as they are for a case study.
 */
export default async function ClassGroupProjectPage({
  params,
}: {
  params: Promise<{ locale: string; classId: string }>;
}) {
  const { locale, classId } = await params;
  setRequestLocale(locale);

  const access = await openClassAsStaff(classId);
  if ('denied' in access) return access.denied;

  const tProject = await getTranslations('project');
  const [groups, project] = await Promise.all([listGroups(classId), getClassProject(classId)]);
  const projectItems = project ? await projectDeliverables(project) : [];
  const volunteers = project ? await listProjectVolunteers(classId) : [];
  const projectRows: ProjectRow[] = project
    ? await Promise.all(
        groups.map(async (group) => {
          const target = await projectTarget(classId, group.id);
          const [current, assessment, session] = target
            ? await Promise.all([
                listSubmissions(target.id).then(currentVersions),
                getLecturerAssessment(target.id),
                findSessionForAssignment(target.id),
              ])
            : [[], null, null];
          return {
            groupId: group.id,
            groupName: group.groupName,
            marked: assessment !== null,
            slot: volunteers.find((row) => row.groupId === group.id)?.slot ?? null,
            sessionId: session?.id ?? null,
            targetId: target?.id ?? '',
            handedIn: Object.fromEntries(
              current.map((submission) => [
                submission.deliverableId,
                {
                  fileName: submission.fileName,
                  isLate: submission.isLate,
                  versionNumber: submission.versionNumber,
                },
              ]),
            ),
          };
        }),
      )
    : [];

  return (
    <Card tint="project" testId="block-project">
      <CardTitle>{tProject('title')}</CardTitle>
      <p className="text-muted mt-2 text-sm">{tProject('lecturerHint')}</p>
      <div className="mt-4">
        <ProjectManager
          classId={classId}
          deadline={project?.deadline ?? null}
          template={project?.template ?? 'ecom-app'}
          // The brief is fixed once any group has handed something in.
          templateLocked={projectRows.some((row) => Object.keys(row.handedIn).length > 0)}
          deliverables={projectItems}
          rows={projectRows}
          slots={project?.presentationSlots ?? 0}
          volunteerCount={volunteers.length}
        />
      </div>
    </Card>
  );
}

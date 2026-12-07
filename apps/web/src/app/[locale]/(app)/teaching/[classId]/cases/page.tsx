import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  caseSetOfClass,
  drawState,
  listAllClasses,
  listAssignments,
  listCases,
  listClaims,
  listClassesOfLecturer,
  listCourses,
  listGroups,
  listPolicies,
  listSubmissions,
  policyOfClass,
  progressOfAssignments,
} from '@casestudyhub/core';
import { Card, CardTitle } from '@/components/ui/card';
import { AssignmentManager } from '../assignment-manager';
import { CaseSelectionBoard } from '../case-selection-board';
import { CaseSetManager } from '../case-set-manager';
import { ClassDeadlinePanel } from '../class-deadline-panel';
import { openClassAsStaff } from '../class-gate';

export const dynamic = 'force-dynamic';

/**
 * The case study, in the order a lecturer sets it up: the framework and the
 * shared deadline, the class's cases, how groups get one, and the cases each
 * group was given.
 */
export default async function ClassCasesPage({
  params,
}: {
  params: Promise<{ locale: string; classId: string }>;
}) {
  const { locale, classId } = await params;
  setRequestLocale(locale);

  const access = await openClassAsStaff(classId);
  if ('denied' in access) return access.denied;
  const { user, details } = access;

  const [tAssignments, tCaseSelection] = await Promise.all([
    getTranslations('assignments'),
    getTranslations('caseSelection'),
  ]);

  const [groups, assignments, cases, claims, caseSet, courses, teachable] = await Promise.all([
    listGroups(classId),
    listAssignments(classId),
    listCases(),
    listClaims(classId),
    caseSetOfClass(classId),
    listCourses(),
    user.role === 'admin' ? listAllClasses() : listClassesOfLecturer(user.uid),
  ]);

  const submissionsByAssignment = Object.fromEntries(
    await Promise.all(
      assignments.map(
        async (assignment) => [assignment.id, await listSubmissions(assignment.id)] as const,
      ),
    ),
  );
  // Worked out on the server: it needs the policy each assignment froze, the
  // draft marks and the published grades, none of which the browser may read.
  const [progressByAssignment, frameworks, classPolicy, draws] = await Promise.all([
    progressOfAssignments(assignments),
    listPolicies(),
    policyOfClass(classId),
    drawState(classId),
  ]);

  const classDeadlines = assignments
    .filter((assignment) => assignment.fixedDeadline)
    .map((assignment) => assignment.submissionDeadline)
    .sort();
  const claimedGroups = new Set(
    claims
      .filter((claim) => groups.some((group) => group.id === claim.groupId))
      .map((claim) => claim.groupId),
  ).size;
  const presentedAt = Object.fromEntries(
    draws.presented.map((row) => [row.assignmentId, row.startedAt ?? '']),
  );
  const groupNames = Object.fromEntries(groups.map((group) => [group.id, group.groupName]));

  return (
    <div className="space-y-8">
      <Card tint="case" testId="block-class-deadline">
        <CardTitle>{tAssignments('classDeadlineTitle')}</CardTitle>
        <div className="mt-4">
          <ClassDeadlinePanel
            classId={classId}
            frameworks={frameworks.map((policy) => ({
              policyId: policy.id,
              version: policy.version,
              nameKey: policy.nameKey,
            }))}
            current={{ policyId: classPolicy.id, version: classPolicy.version }}
            locked={assignments.length > 0}
            currentDeadline={classDeadlines.at(-1) ?? null}
            required={classPolicy.deliverables
              .filter((item) => item.required)
              .map((item) => item.key)}
            claimedGroups={claimedGroups}
            groupCount={groups.length}
            groupNames={groupNames}
          />
        </div>
      </Card>

      <Card tint="case" testId="block-case-set">
        <CardTitle>{tCaseSelection('setTitle')}</CardTitle>
        <p className="text-muted mt-2 text-sm">{tCaseSelection('setBody')}</p>
        <div className="mt-4">
          <CaseSetManager
            classId={classId}
            courseId={details.courseId}
            cases={cases.map((study) => ({
              id: study.id,
              caseCode: study.caseCode,
              title: study.title,
              company: study.company,
              courseId: study.courseId,
              status: study.status,
            }))}
            courses={courses.map((course) => ({ id: course.id, name: course.name }))}
            explicit={caseSet.explicit}
            caseIds={caseSet.caseIds}
            groupsPerCase={caseSet.groupsPerCase}
            claimedCaseIds={caseSet.claimedCaseIds}
            otherClasses={teachable
              .filter((row) => row.id !== classId)
              .map((row) => ({ id: row.id, label: `${row.classCode} · ${row.className}` }))}
          />
        </div>
      </Card>

      <CaseSelectionBoard
        classId={classId}
        mode={details.caseSelection}
        deadline={details.caseSelectionDeadline ?? null}
        groupCount={groups.length}
        claims={claims.map((claim) => ({
          id: claim.id,
          groupId: claim.groupId,
          caseStudyId: claim.caseStudyId,
          caseTitle:
            cases.find((study) => study.id === claim.caseStudyId)?.title ?? claim.caseStudyId,
          caseCode: cases.find((study) => study.id === claim.caseStudyId)?.caseCode ?? '',
          groupName: groupNames[claim.groupId] ?? claim.groupId,
          claimedByName: claim.claimedByName,
          claimedAt: claim.claimedAt,
          scheduled: Boolean(claim.assignmentId),
        }))}
      />

      <Card tint="case" testId="block-assignments">
        <CardTitle>{tAssignments('title')}</CardTitle>
        <div className="mt-4">
          <AssignmentManager
            classId={classId}
            groups={groups}
            cases={cases}
            classCaseIds={caseSet.caseIds}
            assignments={assignments}
            submissionsByAssignment={submissionsByAssignment}
            progressByAssignment={progressByAssignment}
            presentedAt={presentedAt}
            deliverableKeys={Object.fromEntries(
              frameworks.map((policy) => [
                `${policy.id}@@${policy.version}`,
                Object.fromEntries(policy.deliverables.map((item) => [item.id, item.key])),
              ]),
            )}
          />
        </div>
      </Card>
    </div>
  );
}

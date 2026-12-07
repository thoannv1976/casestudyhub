import type { GradedWorkKind } from '@casestudyhub/shared';
import { listClassesOfStudent } from '../academic/enrollment';
import { getClassById } from '../academic/structure';
import { listAssignmentsOfGroup } from '../assignments/assignments';
import { choosableCases } from '../case-selection/case-selection';
import { findMembership, listGroups } from '../groups/groups';
import { listSubmissions, currentVersions } from '../submissions/submissions';
import { policyOfAssignment } from '../policy/policy-store';
import { projectTarget, volunteering } from '../projects/projects';
import { classOverview } from './class-overview';
import { classParticipation } from '../analytics/participation';
import type { SessionUser } from '../auth/types';

/**
 * A student's own dashboard, one panel per class: what they have done, what is
 * still left, and how the class as a whole is getting on.
 *
 * Built from the reads every other page already makes - the class overview,
 * the attendance table, the group's own submissions - so there is still one
 * definition of "handed in" and one of "asked a question". The class figures
 * are counts and averages only: no other group's name or any other student's
 * number leaves the server.
 */

export type StudentTodo =
  | { kind: 'joinGroup' }
  | { kind: 'chooseCase'; deadline: string | null }
  | { kind: 'waitCase' }
  | {
      kind: 'handIn';
      work: GradedWorkKind;
      /** Message key of the deliverable, under `deliverables`. */
      deliverableKey: string;
      deadline: string;
      overdue: boolean;
    }
  | { kind: 'ask'; groupName: string; sessionId: string }
  | { kind: 'score'; groupName: string; sessionId: string }
  | { kind: 'volunteer' };

export type StudentDone =
  | {
      kind: 'handedIn';
      work: GradedWorkKind;
      deliverableKey: string;
      at: string;
      late: boolean;
      version: number;
    }
  | { kind: 'asked'; count: number; sessions: number }
  | { kind: 'scored'; count: number; sessions: number }
  | { kind: 'presented'; work: GradedWorkKind };

export interface ClassStats {
  groups: number;
  students: number;
  /** Groups with a case set, and how many of them have every required item in. */
  caseGroups: number;
  caseComplete: number;
  /** Null when no project has been set for the class. */
  projectGroups: number | null;
  projectComplete: number | null;
  presentationsHeld: number;
  /** Class mean of the attendance score, out of ten; null before any session. */
  attendanceMean: number | null;
  ownAttendance: number | null;
  /** Questions asked per student, class mean and own count. */
  questionsMean: number | null;
  ownQuestions: number;
}

export interface StudentClassPanel {
  classId: string;
  className: string;
  classCode: string;
  groupName: string | null;
  todo: StudentTodo[];
  done: StudentDone[];
  stats: ClassStats;
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

async function panelFor(
  user: SessionUser,
  classId: string,
  now: number,
): Promise<StudentClassPanel | null> {
  const details = await getClassById(classId);
  if (!details) return null;

  const [membership, groups, overview, participation, floor] = await Promise.all([
    findMembership(classId, user.uid),
    listGroups(classId),
    classOverview(classId, { now }),
    classParticipation(classId),
    volunteering(classId),
  ]);

  const groupName = membership
    ? (groups.find((group) => group.id === membership.groupId)?.groupName ?? null)
    : null;
  const todo: StudentTodo[] = [];
  const done: StudentDone[] = [];

  if (!membership) {
    todo.push({ kind: 'joinGroup' });
  } else {
    const assignments = await listAssignmentsOfGroup(membership.groupId);
    const own = assignments.filter((assignment) => assignment.classId === classId);
    if (own.length === 0) {
      // A group that has already chosen waits on the lecturer; only a group
      // with no choice yet still owes one.
      const chosen =
        details.caseSelection === 'groups_choose' &&
        (await choosableCases(classId)).cases.some((row) =>
          row.claims.some((claim) => claim.groupId === membership.groupId),
        );
      todo.push(
        details.caseSelection === 'groups_choose' && !chosen
          ? { kind: 'chooseCase', deadline: details.caseSelectionDeadline ?? null }
          : { kind: 'waitCase' },
      );
    }

    // Both kinds of work, read the same way: what is owed, what is in.
    const targets: {
      work: GradedWorkKind;
      id: string;
      deadline: string;
      deliverables: { id: string; key: string; required: boolean }[];
    }[] = [];
    for (const assignment of own) {
      const policy = await policyOfAssignment(assignment);
      targets.push({
        work: 'case_study',
        id: assignment.id,
        deadline: assignment.submissionDeadline,
        deliverables: [...policy.deliverables],
      });
    }
    const project = await projectTarget(classId, membership.groupId);
    if (project) {
      targets.push({
        work: 'group_project',
        id: project.id,
        deadline: project.submissionDeadline,
        deliverables: project.deliverables,
      });
    }

    for (const target of targets) {
      const current = currentVersions(await listSubmissions(target.id));
      const overdue = now > Date.parse(target.deadline);
      for (const deliverable of target.deliverables) {
        const held = current.find((submission) => submission.deliverableId === deliverable.id);
        if (held) {
          done.push({
            kind: 'handedIn',
            work: target.work,
            deliverableKey: deliverable.key,
            at: held.submittedAt,
            late: held.isLate,
            version: held.versionNumber,
          });
        } else if (deliverable.required) {
          todo.push({
            kind: 'handIn',
            work: target.work,
            deliverableKey: deliverable.key,
            deadline: target.deadline,
            overdue,
          });
        }
      }
    }

    // The group's own presentations, once held.
    for (const session of participation.sessions) {
      if (session.groupId === membership.groupId && session.status === 'completed') {
        done.push({
          kind: 'presented',
          work: session.caseStudyId ? 'case_study' : 'group_project',
        });
      }
    }

    if (floor.open && !floor.volunteers.some((row) => row.groupId === membership.groupId)) {
      todo.push({ kind: 'volunteer' });
    }
  }

  // Questions and scores: owed for every presentation still running that the
  // student is in the audience of.
  const ownRow = participation.rows.find((row) => row.studentUid === user.uid) ?? null;
  if (ownRow) {
    participation.sessions.forEach((session, index) => {
      const mine = ownRow.perSession[index];
      if (!mine?.eligible || session.status === 'completed') return;
      if (!mine.asked) {
        todo.push({ kind: 'ask', groupName: session.groupName, sessionId: session.id });
      }
      if (!mine.reviewed) {
        todo.push({ kind: 'score', groupName: session.groupName, sessionId: session.id });
      }
    });
    if (ownRow.eligibleSessions > 0) {
      done.push({
        kind: 'asked',
        count: ownRow.sessionsAsked,
        sessions: ownRow.eligibleSessions,
      });
      done.push({
        kind: 'scored',
        count: ownRow.sessionsReviewed,
        sessions: ownRow.eligibleSessions,
      });
    }
  }

  // Newest first: what was just handed in is what a student checks.
  done.sort((a, b) => ('at' in b ? b.at : '').localeCompare('at' in a ? a.at : ''));
  // Overdue first, then soonest deadline.
  todo.sort((a, b) => {
    const rank = (item: StudentTodo) =>
      item.kind === 'handIn' ? (item.overdue ? 0 : 2) : item.kind === 'joinGroup' ? 1 : 3;
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    const deadline = (item: StudentTodo) => (item.kind === 'handIn' ? item.deadline : '');
    return deadline(a).localeCompare(deadline(b));
  });

  const caseRows = overview.rows.filter((row) => row.kind === 'case_study');
  const caseGroupIds = new Set(caseRows.map((row) => row.groupId));
  const caseIncomplete = new Set(
    caseRows.filter((row) => row.handedInCount < row.requiredCount).map((row) => row.groupId),
  );
  const projectRows = overview.rows.filter((row) => row.kind === 'group_project');
  const hasProject = floor.project !== null;

  const stats: ClassStats = {
    groups: groups.length,
    students: participation.rows.length,
    caseGroups: caseGroupIds.size,
    caseComplete: [...caseGroupIds].filter((id) => !caseIncomplete.has(id)).length,
    projectGroups: hasProject ? projectRows.length : null,
    projectComplete: hasProject
      ? projectRows.filter((row) => row.handedInCount >= row.requiredCount).length
      : null,
    presentationsHeld: participation.sessions.filter((session) => session.status === 'completed')
      .length,
    attendanceMean: mean(
      participation.rows
        .map((row) => row.attendance)
        .filter((value): value is number => value !== null),
    ),
    ownAttendance: ownRow?.attendance ?? null,
    questionsMean: participation.rows.length
      ? mean(participation.rows.map((row) => row.questions))
      : null,
    ownQuestions: ownRow?.questions ?? 0,
  };

  return {
    classId,
    className: details.className,
    classCode: details.classCode,
    groupName,
    todo,
    done,
    stats,
  };
}

/** One panel per class the student is actively enrolled on. */
export async function studentOverview(
  user: SessionUser,
  now = Date.now(),
): Promise<StudentClassPanel[]> {
  const enrollments = (await listClassesOfStudent(user.uid)).filter(
    (enrollment) => enrollment.status === 'active',
  );
  const panels = await Promise.all(
    enrollments.map((enrollment) => panelFor(user, enrollment.classId, now)),
  );
  return panels.filter((panel): panel is StudentClassPanel => panel !== null);
}

import { listRoster } from '../academic/enrollment';
import { getClassById } from '../academic/structure';
import { listAssignments } from '../assignments/assignments';
import { listClaims } from '../case-selection/case-selection';
import { listGroups, listMembers } from '../groups/groups';
import { getClassProject, projectDeliverables } from '../projects/projects';
import { listSessions } from '../sessions/sessions';
import { classOverview } from './class-overview';
import { getDb } from '../firebase/admin';
import { policyOfAssignment } from '../policy/policy-store';
import {
  COLLECTIONS,
  projectTargetId,
  submissionSchema,
  wrongFileFlags,
  type Submission,
  type WrongFileFlag,
} from '@casestudyhub/shared';

/**
 * The lecturer's front page of one class: where the class stands, what is
 * waiting on the lecturer, and what falls due soon.
 *
 * Built from the same reads the class's own pages make, so a number here and
 * the table it links to can never disagree. Nothing here writes.
 */

/** Which page of the class menu a task or a count belongs to. */
export type ClassMenuSection =
  'home' | 'students' | 'cases' | 'presentations' | 'project' | 'tracking' | 'settings';

export type ClassTask =
  /** Nobody is on the class list yet. */
  | { kind: 'importRoster'; section: 'students' }
  /** Students who asked to join and wait for a decision. */
  | { kind: 'approveJoin'; section: 'students'; count: number }
  /** Students in the class but in no group, once there are groups to place them in. */
  | { kind: 'placeStudents'; section: 'students'; count: number }
  /** Students have joined, but there are no groups yet. */
  | { kind: 'createGroups'; section: 'students' }
  /** Groups that chose a case the lecturer has not confirmed with a deadline. */
  | { kind: 'confirmClaims'; section: 'cases'; count: number }
  /** Groups still to choose, in a class where groups choose their case. */
  | { kind: 'groupsToChoose'; section: 'cases'; count: number }
  /** Groups with no case, in a class where the lecturer hands them out. */
  | { kind: 'casesToAssign'; section: 'cases'; count: number }
  /** Work handed in in full that nobody has marked yet. */
  | { kind: 'toMark'; section: 'tracking'; count: number }
  /** There are groups, but no group project has been set. */
  | { kind: 'openProject'; section: 'project' }
  /** Files that may have been handed in to the wrong item, or copied. */
  | { kind: 'checkFiles'; section: 'home'; count: number };

export type UpcomingKind =
  'presentation' | 'caseDeadline' | 'caseChoiceDeadline' | 'projectDeadline';

export interface UpcomingItem {
  kind: UpcomingKind;
  at: string;
  /** The group presenting, for a presentation. */
  groupName?: string;
  /** How many groups share the deadline, for a case deadline. */
  groups?: number;
  section: ClassMenuSection;
}

/** The small numbers beside the class menu: what is waiting in each place. */
export interface ClassMenuCounts {
  joined: number;
  expected: number;
  /** Join requests plus students with no group, when there are groups. */
  students: number;
  /** Chosen cases the lecturer has not confirmed yet. */
  cases: number;
}

export interface ClassDesk {
  students: { joined: number; expected: number; waiting: number; ungrouped: number };
  groups: number;
  /** Groups with a case, with every required item in, and that have presented. */
  cases: { groups: number; complete: number; presented: number };
  /** Null until a project has been set. */
  project: { deadline: string; groups: number; complete: number } | null;
  tasks: ClassTask[];
  upcoming: UpcomingItem[];
  /** Handed-in files that look like the wrong file; for the lecturer to look at. */
  wrongFiles: (WrongFileFlag & { deliverableKey: string; otherKey?: string })[];
}

const DAY = 86_400_000;
/** How far ahead "coming up" looks. */
export const UPCOMING_DAYS = 14;

interface RosterFigures {
  joined: number;
  expected: number;
  waiting: number;
  ungrouped: number;
  groups: number;
  unconfirmedClaims: number;
}

async function rosterFigures(classId: string): Promise<RosterFigures & { claimed: Set<string> }> {
  const [roster, groups, members, claims] = await Promise.all([
    listRoster(classId),
    listGroups(classId),
    listMembers(classId),
    listClaims(classId),
  ]);
  const grouped = new Set(members.map((member) => member.studentUid));
  const groupIds = new Set(groups.map((group) => group.id));
  const active = roster.filter((row) => row.status === 'active' && row.studentUid);
  const liveClaims = claims.filter((claim) => groupIds.has(claim.groupId));
  return {
    joined: active.length,
    expected: roster.filter((row) => row.status !== 'removed').length,
    waiting: roster.filter((row) => row.status === 'pending' && row.studentUid).length,
    ungrouped: active.filter((row) => !grouped.has(row.studentUid as string)).length,
    groups: groups.length,
    // One per group: a group holds one claim at a time.
    unconfirmedClaims: new Set(
      liveClaims.filter((claim) => !claim.assignmentId).map((claim) => claim.groupId),
    ).size,
    claimed: new Set(liveClaims.map((claim) => claim.groupId)),
  };
}

/** The counts shown beside the menu. Cheap: four reads, no submissions. */
export async function classMenuCounts(classId: string): Promise<ClassMenuCounts> {
  const figures = await rosterFigures(classId);
  return {
    joined: figures.joined,
    expected: figures.expected,
    students: figures.waiting + (figures.groups > 0 ? figures.ungrouped : 0),
    cases: figures.unconfirmedClaims,
  };
}

/**
 * Every file handed in to these pieces of work, in as few reads as Firestore
 * allows: thirty ids to a query, not one query per group.
 */
async function submissionsOfTargets(targetIds: readonly string[]): Promise<Submission[]> {
  const db = getDb();
  const batches: string[][] = [];
  for (let at = 0; at < targetIds.length; at += 30) batches.push(targetIds.slice(at, at + 30));
  const snapshots = await Promise.all(
    batches.map((ids) =>
      db.collection(COLLECTIONS.submissions).where('assignmentId', 'in', ids).get(),
    ),
  );
  return snapshots.flatMap((snapshot) =>
    snapshot.docs
      .map((doc) => submissionSchema.safeParse(doc.data()))
      .filter((parsed) => parsed.success)
      .map((parsed) => parsed.data),
  );
}

export async function classDesk(classId: string, now = Date.now()): Promise<ClassDesk | null> {
  const details = await getClassById(classId);
  if (!details) return null;

  const [figures, groups, assignments, sessions, project, overview] = await Promise.all([
    rosterFigures(classId),
    listGroups(classId),
    listAssignments(classId),
    listSessions(classId),
    getClassProject(classId),
    classOverview(classId, { now }),
  ]);

  // Where the case study stands, group by group.
  const caseRows = overview.rows.filter((row) => row.kind === 'case_study');
  const caseGroups = new Set(assignments.map((assignment) => assignment.groupId));
  const incomplete = new Set(
    caseRows.filter((row) => row.handedInCount < row.requiredCount).map((row) => row.groupId),
  );
  const presented = new Set(
    sessions
      .filter((session) => session.kind === 'case_study' && session.status === 'completed')
      .map((session) => session.groupId),
  );
  const projectRows = overview.rows.filter((row) => row.kind === 'group_project');

  const tasks: ClassTask[] = [];
  if (figures.expected === 0) tasks.push({ kind: 'importRoster', section: 'students' });
  if (figures.waiting > 0) {
    tasks.push({ kind: 'approveJoin', section: 'students', count: figures.waiting });
  }
  if (figures.groups === 0 && figures.joined > 0) {
    tasks.push({ kind: 'createGroups', section: 'students' });
  } else if (figures.groups > 0 && figures.ungrouped > 0) {
    tasks.push({ kind: 'placeStudents', section: 'students', count: figures.ungrouped });
  }
  if (figures.unconfirmedClaims > 0) {
    tasks.push({ kind: 'confirmClaims', section: 'cases', count: figures.unconfirmedClaims });
  }
  // Groups with members and nothing to present yet.
  const withoutCase = groups.filter(
    (group) => group.memberCount > 0 && !caseGroups.has(group.id) && !figures.claimed.has(group.id),
  ).length;
  if (withoutCase > 0) {
    tasks.push(
      details.caseSelection === 'groups_choose'
        ? { kind: 'groupsToChoose', section: 'cases', count: withoutCase }
        : { kind: 'casesToAssign', section: 'cases', count: withoutCase },
    );
  }
  const toMark = overview.rows.filter(
    (row) => row.handedInCount >= row.requiredCount && row.marking === 'unmarked',
  ).length;
  if (toMark > 0) tasks.push({ kind: 'toMark', section: 'tracking', count: toMark });
  if (!project && figures.groups > 0) tasks.push({ kind: 'openProject', section: 'project' });

  // Files that may be the wrong file. Read from every piece of work a group
  // owes - each case assignment and, once set, the project - each against the
  // framework it froze, since one class can hold assignments on two.
  const nameOf = new Map(groups.map((group) => [group.id, group.groupName]));
  const policies = new Map<string, Awaited<ReturnType<typeof policyOfAssignment>>>();
  for (const assignment of assignments) {
    const key = `${assignment.policyId}@${assignment.policyVersion}`;
    if (!policies.has(key)) policies.set(key, await policyOfAssignment(assignment));
  }
  const policyOf = (assignment: (typeof assignments)[number]) =>
    policies.get(`${assignment.policyId}@${assignment.policyVersion}`)!;
  const projectItems = project ? await projectDeliverables(project) : [];

  const targets = [
    ...assignments.map((assignment) => ({
      targetId: assignment.id,
      groupId: assignment.groupId,
      groupName: nameOf.get(assignment.groupId) ?? '',
      slidesRange: policyOf(assignment).slides,
      items: policyOf(assignment).deliverables,
    })),
    ...(project
      ? groups.map((group) => ({
          targetId: projectTargetId(classId, group.id),
          groupId: group.id,
          groupName: group.groupName,
          slidesRange: null,
          items: projectItems,
        }))
      : []),
  ];
  const keyOf = new Map(
    targets.map((target) => [
      target.targetId,
      new Map(target.items.map((item) => [item.id, item.key])),
    ]),
  );
  const label = (targetId: string, deliverableId: string) =>
    keyOf.get(targetId)?.get(deliverableId) ?? 'deliverables.unknownItem';

  const wrongFiles = wrongFileFlags({
    targets,
    submissions: await submissionsOfTargets(targets.map((target) => target.targetId)),
  }).map((flag) => ({
    ...flag,
    deliverableKey: label(flag.targetId, flag.deliverableId),
    ...(flag.reason === 'sameFileTwoItems' && flag.other
      ? { otherKey: label(flag.targetId, flag.other) }
      : {}),
  }));
  const flaggedItems = new Set(wrongFiles.map((flag) => `${flag.targetId}|${flag.deliverableId}`));
  if (flaggedItems.size > 0) {
    tasks.push({ kind: 'checkFiles', section: 'home', count: flaggedItems.size });
  }

  // What falls due in the next fortnight, soonest first.
  const soon = (at: string | null | undefined): at is string => {
    if (!at) return false;
    const time = Date.parse(at);
    return time >= now && time <= now + UPCOMING_DAYS * DAY;
  };
  const upcoming: UpcomingItem[] = [];
  for (const assignment of assignments) {
    if (soon(assignment.presentationDate) && assignment.status !== 'completed') {
      upcoming.push({
        kind: 'presentation',
        at: assignment.presentationDate,
        groupName: nameOf.get(assignment.groupId) ?? '',
        section: 'presentations',
      });
    }
  }
  // Case deadlines are usually shared: one line per moment, with how many groups.
  const deadlines = new Map<string, number>();
  for (const assignment of assignments) {
    if (soon(assignment.submissionDeadline)) {
      deadlines.set(
        assignment.submissionDeadline,
        (deadlines.get(assignment.submissionDeadline) ?? 0) + 1,
      );
    }
  }
  for (const [at, count] of deadlines) {
    upcoming.push({ kind: 'caseDeadline', at, groups: count, section: 'cases' });
  }
  if (details.caseSelection === 'groups_choose' && soon(details.caseSelectionDeadline)) {
    upcoming.push({
      kind: 'caseChoiceDeadline',
      at: details.caseSelectionDeadline as string,
      section: 'cases',
    });
  }
  if (project && soon(project.deadline)) {
    upcoming.push({ kind: 'projectDeadline', at: project.deadline, section: 'project' });
  }
  upcoming.sort((a, b) => a.at.localeCompare(b.at));

  return {
    students: {
      joined: figures.joined,
      expected: figures.expected,
      waiting: figures.waiting,
      ungrouped: figures.ungrouped,
    },
    groups: figures.groups,
    cases: {
      groups: caseGroups.size,
      complete: [...caseGroups].filter((id) => !incomplete.has(id)).length,
      presented: presented.size,
    },
    project: project
      ? {
          deadline: project.deadline,
          groups: projectRows.length,
          complete: projectRows.filter((row) => row.handedInCount >= row.requiredCount).length,
        }
      : null,
    tasks,
    upcoming,
    wrongFiles,
  };
}

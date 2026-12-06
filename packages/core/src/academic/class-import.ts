import { FieldValue } from 'firebase-admin/firestore';
import { FirebaseAuthError } from 'firebase-admin/auth';
import {
  COLLECTIONS,
  groupLabelKey,
  type CaseStudy,
  type Group,
  type ImportedClassRow,
} from '@casestudyhub/shared';
import { getAdminAuth, getDb } from '../firebase/admin';
import { writeAuditLog } from '../audit/audit-log';
import { AppError } from '../errors';
import { studentIdKey } from '../users/registration';
import { createImportedStudentAccount } from '../users/staff';
import {
  MAX_GROUP_CAPACITY,
  assignMember,
  listGroups,
  listMembers,
  moveMember,
} from '../groups/groups';
import { listClaims, offeredCases, placeClaimForGroup } from '../case-selection/case-selection';
import { enrollmentId } from './enrollment';
import type { SessionUser } from '../auth/types';

/**
 * The class list, imported in one go (plan 2026-12-06, part A).
 *
 * A lecturer arrives with a spreadsheet that already says who is in the class,
 * which group each student is in, and which case each group took. Before this
 * that took three tools - an administrator to make accounts, a roster import
 * that made none, and one click per student to place them in a group - and
 * the case had no way in at all.
 *
 * What it will not do is decide anything the file does not say, or repair an
 * account behind somebody's back:
 *
 * - An existing account is used as it is. No new password, no new name.
 * - A student code and an e-mail that belong to two different accounts are a
 *   problem for a person to look at, not something to merge.
 * - A student the lecturer removed from the class stays removed.
 * - A group that already holds a different case keeps it; the line is noted.
 *
 * With `dryRun` nothing is written and the outcome says what would happen.
 */

export interface ClassImportOptions {
  dryRun?: boolean;
  /** Make accounts, with temporary passwords, for students who have none. */
  createAccounts?: boolean;
}

export interface ImportNote {
  messageKey: string;
  value?: string;
}

export interface ClassImportRowOutcome {
  line: number;
  studentId: string;
  fullName: string;
  email: string;
  /** `none`: no account and none made - the row holds a place until they sign up. */
  account: 'created' | 'existing' | 'none';
  /** Only on the real run, only for an account made by it. Shown once. */
  temporaryPassword?: string;
  enrolment: 'added' | 'already' | 'pending';
  group?: string;
  groupChange?: 'placed' | 'moved' | 'unchanged';
  caseCode?: string;
  caseChange?: 'claimed' | 'unchanged';
  notes: ImportNote[];
}

export interface ClassImportProblem {
  line: number;
  studentId?: string;
  messageKey: string;
  value?: string;
}

export interface ClassImportOutcome {
  dryRun: boolean;
  rows: ClassImportRowOutcome[];
  problems: ClassImportProblem[];
  groupsCreated: string[];
  groupsResized: { group: string; from: number; to: number }[];
}

interface ImportLine {
  line: number;
  row: ImportedClassRow;
}

/** A group the file names: one that exists, or one the import will make. */
interface TargetGroup {
  id: string | null;
  groupCode: string;
  groupName: string;
  maxMembers: number;
  memberCount: number;
}

function groupCode(index: number): string {
  return `G${String(index).padStart(2, '0')}`;
}

/** Which group a label means, among the class's groups. */
function findGroup(groups: readonly Group[], label: string): Group | undefined {
  const wanted = groupLabelKey(label);
  if (wanted.number !== null) {
    const byNumber = groups.find(
      (group) =>
        groupLabelKey(group.groupCode).number === wanted.number ||
        groupLabelKey(group.groupName).number === wanted.number,
    );
    if (byNumber) return byNumber;
  }
  return groups.find((group) => groupLabelKey(group.groupName).name === wanted.name);
}

async function uidOfEmail(email: string): Promise<string | null> {
  try {
    return (await getAdminAuth().getUserByEmail(email)).uid;
  } catch (error) {
    if (error instanceof FirebaseAuthError && error.code === 'auth/user-not-found') return null;
    throw error;
  }
}

type ResolvedAccount =
  | { kind: 'existing'; uid: string; fullName: string; email: string }
  | { kind: 'missing' }
  | { kind: 'problem'; messageKey: string; value?: string };

/**
 * Which account a line is: found by its student code, or by its e-mail.
 *
 * Both are unique, so when both find somebody they must find the same person.
 * When they do not, two accounts are claiming one student, and joining them up
 * would hand one person's work to the other.
 */
async function resolveAccount(row: ImportedClassRow): Promise<ResolvedAccount> {
  const db = getDb();
  const index = await db
    .collection(COLLECTIONS.studentIdIndex)
    .doc(studentIdKey(row.studentId))
    .get();
  const byCode = index.exists ? (index.get('uid') as string) : null;
  const byEmail = await uidOfEmail(row.email);

  if (byCode && byEmail && byCode !== byEmail) {
    return {
      kind: 'problem',
      messageKey: 'errors.importCodeAndEmailTwoAccounts',
      value: row.email,
    };
  }

  if (!byCode && byEmail) {
    // The address is in use, but not by the account holding this code - for
    // example an account made from Moodle with the Moodle username as its
    // code. The lecturer decides which code is right.
    const profile = await db.collection(COLLECTIONS.users).doc(byEmail).get();
    if (profile.get('globalRole') !== 'student') {
      return { kind: 'problem', messageKey: 'errors.importEmailNotStudent', value: row.email };
    }
    return {
      kind: 'problem',
      messageKey: 'errors.importEmailHasOtherStudentId',
      value: (profile.get('studentId') as string | undefined) ?? '—',
    };
  }

  if (!byCode) return { kind: 'missing' };

  const profile = await db.collection(COLLECTIONS.users).doc(byCode).get();
  if (!profile.exists || profile.get('globalRole') !== 'student') {
    return { kind: 'problem', messageKey: 'errors.importEmailNotStudent', value: row.studentId };
  }
  return {
    kind: 'existing',
    uid: byCode,
    fullName: (profile.get('fullName') as string | undefined) ?? row.fullName,
    email: (profile.get('email') as string | undefined) ?? row.email,
  };
}

type EnrolmentResult =
  { kind: 'added' | 'already' | 'pending' } | { kind: 'problem'; messageKey: string };

/**
 * Puts one student into the class. With an account the row becomes active at
 * once - the lecturer listing them is the approval. Without one the row holds
 * a place, exactly as the roster import always did.
 */
async function enrol(
  classId: string,
  row: ImportedClassRow,
  account: { uid: string; fullName: string; email: string } | null,
  dryRun: boolean,
): Promise<EnrolmentResult> {
  const db = getDb();
  const classRef = db.collection(COLLECTIONS.classes).doc(classId);
  const ref = db.collection(COLLECTIONS.classEnrollments).doc(enrollmentId(classId, row.studentId));

  return db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    const status = existing.exists ? (existing.get('status') as string) : null;
    const holderUid = existing.exists
      ? (existing.get('studentUid') as string | undefined)
      : undefined;

    if (status === 'removed') {
      return { kind: 'problem', messageKey: 'errors.importSkippedRemoved' } as const;
    }
    if (holderUid && holderUid !== account?.uid) {
      return { kind: 'problem', messageKey: 'errors.studentIdClaimed' } as const;
    }

    if (!account) {
      if (dryRun) return { kind: 'pending' } as const;
      if (existing.exists) {
        tx.update(ref, {
          fullName: row.fullName,
          email: row.email,
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else {
        tx.create(ref, {
          id: ref.id,
          classId,
          studentId: row.studentId,
          fullName: row.fullName,
          email: row.email,
          status: 'pending',
          joinedVia: 'import',
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      return { kind: 'pending' } as const;
    }

    if (holderUid === account.uid && status === 'active') return { kind: 'already' } as const;
    if (dryRun) return { kind: 'added' } as const;

    const fields = {
      studentUid: account.uid,
      fullName: account.fullName,
      email: account.email,
      status: 'active',
      joinedVia: 'lecturer_added',
      joinedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (existing.exists) tx.update(ref, fields);
    else {
      tx.create(ref, {
        id: ref.id,
        classId,
        studentId: row.studentId,
        createdAt: FieldValue.serverTimestamp(),
        ...fields,
      });
    }
    tx.update(classRef, { studentCount: FieldValue.increment(1) });
    return { kind: 'added' } as const;
  });
}

export async function importClassList(
  actor: SessionUser,
  classId: string,
  lines: readonly ImportLine[],
  options: ClassImportOptions = {},
): Promise<ClassImportOutcome> {
  const dryRun = options.dryRun === true;
  const createAccounts = options.createAccounts !== false;
  const db = getDb();

  const classSnapshot = await db.collection(COLLECTIONS.classes).doc(classId).get();
  if (!classSnapshot.exists) throw new AppError('NOT_FOUND', 'errors.classNotFound');
  if (classSnapshot.get('status') !== 'active') {
    throw new AppError('POLICY_VIOLATION', 'errors.classNotActive');
  }

  const [groups, members, cases, claims] = await Promise.all([
    listGroups(classId),
    listMembers(classId),
    offeredCases(classId),
    listClaims(classId),
  ]);

  const outcome: ClassImportOutcome = {
    dryRun,
    rows: [],
    problems: [],
    groupsCreated: [],
    groupsResized: [],
  };

  // ---- Groups the file names ------------------------------------------------
  // Resolved once per label, before any student, so that "3", "Nhóm 3" and
  // "G03" in three different lines are one group and not three new ones.
  const targets = new Map<string, TargetGroup>();
  const labelKey = (label: string) => {
    const key = groupLabelKey(label);
    return key.number !== null ? `#${key.number}` : `@${key.name}`;
  };
  let nextNumber =
    Math.max(
      0,
      ...groups.map((group) => groupLabelKey(group.groupCode).number ?? 0),
      ...lines.map((entry) => (entry.row.group ? (groupLabelKey(entry.row.group).number ?? 0) : 0)),
    ) + 1;

  for (const { row } of lines) {
    if (!row.group) continue;
    const key = labelKey(row.group);
    if (targets.has(key)) continue;

    const found = findGroup(groups, row.group);
    if (found) {
      targets.set(key, {
        id: found.id,
        groupCode: found.groupCode,
        groupName: found.groupName,
        maxMembers: found.maxMembers,
        memberCount: found.memberCount,
      });
      continue;
    }
    const number = groupLabelKey(row.group).number;
    const index = number ?? nextNumber++;
    targets.set(key, {
      id: null,
      groupCode: groupCode(index),
      groupName: number !== null ? `Group ${number}` : row.group.trim(),
      maxMembers: 0,
      memberCount: 0,
    });
  }

  // How many each group must hold. Counted as everyone already in it plus
  // everyone the file adds, without subtracting who leaves: moves happen one
  // at a time, and a group must have room at every step, not only at the end.
  // Somebody already in the group they are listed for is not arriving: a list
  // imported twice must not make every group look twice as big.
  const currentGroupOf = new Map(members.map((member) => [member.studentUid, member.groupId]));
  const groupOfCode = new Map(
    members.map((member) => [studentIdKey(member.studentId), member.groupId]),
  );
  const incoming = new Map<string, number>();
  for (const { row } of lines) {
    if (!row.group) continue;
    const key = labelKey(row.group);
    const target = targets.get(key);
    if (target?.id && groupOfCode.get(studentIdKey(row.studentId)) === target.id) continue;
    incoming.set(key, (incoming.get(key) ?? 0) + 1);
  }
  const oversized = new Set<string>();
  for (const [key, target] of targets) {
    const needed = Math.min(target.memberCount + (incoming.get(key) ?? 0), MAX_GROUP_CAPACITY);
    if ((incoming.get(key) ?? 0) > MAX_GROUP_CAPACITY) {
      oversized.add(key);
      continue;
    }
    if (target.id === null) {
      target.maxMembers = Math.max(needed, 2);
      outcome.groupsCreated.push(target.groupName);
      if (!dryRun) {
        const ref = db.collection(COLLECTIONS.groups).doc();
        await ref.create({
          id: ref.id,
          groupCode: target.groupCode,
          groupName: target.groupName,
          classId,
          maxMembers: target.maxMembers,
          memberCount: 0,
          formationMode: 'lecturer_assignment',
          locked: false,
          status: 'forming',
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
          createdBy: actor.uid,
        });
        target.id = ref.id;
      }
    } else if (needed > target.maxMembers) {
      outcome.groupsResized.push({ group: target.groupName, from: target.maxMembers, to: needed });
      if (!dryRun) {
        await db.collection(COLLECTIONS.groups).doc(target.id).update({
          maxMembers: needed,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      target.maxMembers = needed;
    }
  }

  // ---- Students -------------------------------------------------------------
  for (const { line, row } of lines) {
    const problem = (messageKey: string, value?: string) =>
      outcome.problems.push({ line, studentId: row.studentId, messageKey, value });

    const resolved = await resolveAccount(row);
    if (resolved.kind === 'problem') {
      problem(resolved.messageKey, resolved.value);
      continue;
    }

    const notes: ImportNote[] = [];
    let account: { uid: string; fullName: string; email: string } | null = null;
    let accountKind: ClassImportRowOutcome['account'] = 'none';
    let temporaryPassword: string | undefined;

    if (resolved.kind === 'existing') {
      account = resolved;
      accountKind = 'existing';
      if (resolved.email.toLowerCase() !== row.email) {
        // Moodle finds people by e-mail. An account under another address
        // will not be the one a Moodle launch lands on.
        notes.push({ messageKey: 'importNotes.emailDiffers', value: resolved.email });
      }
    } else if (createAccounts) {
      accountKind = 'created';
      // Refused before the account exists: a removed student must not end
      // up with an account whose password nobody was ever shown.
      const held = await db
        .collection(COLLECTIONS.classEnrollments)
        .doc(enrollmentId(classId, row.studentId))
        .get();
      if (held.get('status') === 'removed') {
        problem('errors.importSkippedRemoved');
        continue;
      }
      if (held.get('studentUid')) {
        problem('errors.studentIdClaimed');
        continue;
      }
      if (!dryRun) {
        try {
          const made = await createImportedStudentAccount(row);
          account = { uid: made.uid, fullName: row.fullName, email: row.email };
          temporaryPassword = made.temporaryPassword;
        } catch (error) {
          problem(error instanceof AppError ? error.messageKey : 'errors.unexpected');
          continue;
        }
      } else {
        // The preview has no uid to place; it is enough to know there will be one.
        account = { uid: `preview:${row.studentId}`, fullName: row.fullName, email: row.email };
      }
    }

    const enrolment = await enrol(
      classId,
      row,
      account && !account.uid.startsWith('preview:') ? account : null,
      dryRun,
    );
    if (enrolment.kind === 'problem') {
      problem(enrolment.messageKey);
      continue;
    }

    const result: ClassImportRowOutcome = {
      line,
      studentId: row.studentId,
      fullName: row.fullName,
      email: row.email,
      account: accountKind,
      ...(temporaryPassword ? { temporaryPassword } : {}),
      // A preview of an account still to be made reads as a held place; the
      // real run makes the account and lets them in.
      enrolment: accountKind === 'created' ? 'added' : enrolment.kind,
      notes,
    };

    if (row.group) {
      const key = labelKey(row.group);
      const target = targets.get(key)!;
      result.group = target.groupName;

      if (oversized.has(key)) {
        problem('errors.importGroupTooLarge', target.groupName);
      } else if (!account) {
        notes.push({ messageKey: 'importNotes.noAccountNoGroup' });
      } else {
        const current = account.uid.startsWith('preview:')
          ? undefined
          : currentGroupOf.get(account.uid);
        const change: ClassImportRowOutcome['groupChange'] =
          current === undefined ? 'placed' : current === target.id ? 'unchanged' : 'moved';
        try {
          if (!dryRun && change === 'placed') {
            await assignMember(actor, classId, target.id!, account.uid, {
              studentId: row.studentId,
              fullName: account.fullName,
            });
          } else if (!dryRun && change === 'moved') {
            await moveMember(actor, classId, account.uid, target.id!);
          }
          result.groupChange = change;
          if (change === 'moved') notes.push({ messageKey: 'importNotes.movedRolesCleared' });
        } catch (error) {
          problem(error instanceof AppError ? error.messageKey : 'errors.unexpected');
        }
      }
    } else if (row.caseCode) {
      notes.push({ messageKey: 'importNotes.caseNeedsGroup' });
    }

    outcome.rows.push(result);
  }

  // ---- Cases ----------------------------------------------------------------
  // Decided per group, after everyone is placed: the case belongs to the
  // group, and the lines only report it.
  const caseByCode = new Map<string, CaseStudy>(
    cases.map((study) => [study.caseCode.trim().toUpperCase(), study]),
  );
  const codeOfCase = new Map<string, string>(
    cases.map((study) => [study.id, study.caseCode] as const),
  );
  const rowsByLine = new Map(outcome.rows.map((row) => [row.line, row]));

  for (const [key, target] of targets) {
    if (oversized.has(key)) continue;
    const groupLines = lines.filter(
      (entry) => entry.row.group && labelKey(entry.row.group) === key,
    );
    const codes = [
      ...new Set(
        groupLines
          .map((entry) => entry.row.caseCode?.trim().toUpperCase())
          .filter((code): code is string => Boolean(code)),
      ),
    ];
    if (codes.length === 0) continue;

    const first = groupLines.find((entry) => entry.row.caseCode)!;
    const markRows = (caseCode: string, caseChange: 'claimed' | 'unchanged') => {
      for (const entry of groupLines) {
        const row = rowsByLine.get(entry.line);
        if (row) Object.assign(row, { caseCode, caseChange });
      }
    };

    if (codes.length > 1) {
      outcome.problems.push({
        line: first.line,
        messageKey: 'errors.importGroupCaseConflict',
        value: `${target.groupName}: ${codes.join(', ')}`,
      });
      continue;
    }

    const study = caseByCode.get(codes[0]!);
    if (!study) {
      outcome.problems.push({
        line: first.line,
        messageKey: 'errors.importCaseNotFound',
        value: codes[0],
      });
      continue;
    }

    const held = target.id ? claims.find((claim) => claim.groupId === target.id) : undefined;
    if (held) {
      if (held.caseStudyId === study.id) {
        markRows(study.caseCode, 'unchanged');
      } else {
        const heldCode = codeOfCase.get(held.caseStudyId) ?? held.caseStudyId;
        for (const entry of groupLines) {
          rowsByLine.get(entry.line)?.notes.push({
            messageKey: 'importNotes.groupHasOtherCase',
            value: heldCode,
          });
        }
      }
      continue;
    }

    if (dryRun || !target.id) {
      const taken = claims.filter((claim) => claim.caseStudyId === study.id).length;
      const places = (classSnapshot.get('groupsPerCase') as number | undefined) ?? 1;
      if (taken >= places) {
        outcome.problems.push({
          line: first.line,
          messageKey: 'errors.caseAlreadyTaken',
          value: study.caseCode,
        });
        continue;
      }
      markRows(study.caseCode, 'claimed');
      continue;
    }

    try {
      const claim = await placeClaimForGroup(actor, classId, target.id, study.id);
      claims.push(claim);
      markRows(study.caseCode, 'claimed');
    } catch (error) {
      outcome.problems.push({
        line: first.line,
        messageKey: error instanceof AppError ? error.messageKey : 'errors.unexpected',
        value: study.caseCode,
      });
    }
  }

  if (!dryRun) {
    const count = (predicate: (row: ClassImportRowOutcome) => boolean) =>
      outcome.rows.filter(predicate).length;
    await writeAuditLog({
      action: 'class.list_imported',
      actorUid: actor.uid,
      actorRole: actor.role,
      target: `${COLLECTIONS.classes}/${classId}`,
      classId,
      // Never the passwords.
      after: {
        rows: outcome.rows.length,
        accountsCreated: count((row) => row.account === 'created'),
        enrolled: count((row) => row.enrolment === 'added'),
        grouped: count((row) => row.groupChange === 'placed' || row.groupChange === 'moved'),
        casesClaimed: new Set(
          outcome.rows.filter((row) => row.caseChange === 'claimed').map((row) => row.group),
        ).size,
        groupsCreated: outcome.groupsCreated.length,
        problems: outcome.problems.length,
      },
    });
  }

  return outcome;
}

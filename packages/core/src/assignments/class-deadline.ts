import { FieldValue } from 'firebase-admin/firestore';
import { COLLECTIONS } from '@casestudyhub/shared';
import { getDb } from '../firebase/admin';
import { writeAuditLog } from '../audit/audit-log';
import { groupMemberUids, notify } from '../notifications/notifications';
import { getPolicy, policyOfClass } from '../policy/policy-store';
import { listClaims } from '../case-selection/case-selection';
import { listGroups } from '../groups/groups';
import { AppError } from '../errors';
import { listAssignments } from './assignments';
import type { SessionUser } from '../auth/types';

/**
 * A class that draws its presenting groups by lot (plan 06/12/2026, part B).
 *
 * Every group has chosen its case and must be ready on any day it could be
 * drawn, so there is no presentation date to derive a deadline from. The
 * lecturer sets one deadline for the whole class instead, and each group's
 * case is set from the case that group chose - in one press, not twenty.
 */

export interface ClaimedCasesOutcome {
  submissionDeadline: string;
  /** Groups whose chosen case was set now. */
  created: string[];
  /** Groups already set, whose class-wide deadline moved to the new one. */
  deadlineMoved: string[];
  /** Groups already set and left as they were. */
  unchanged: string[];
  /** Groups that could not be set, with the reason as a message key. */
  skipped: { groupId: string; reasonKey: string }[];
  /** Groups with no case chosen and nothing set: the lecturer's to chase. */
  withoutCase: string[];
}

/**
 * Sets each group's chosen case, all with one deadline. Safe to press again:
 * a group already set is not set twice, so a group that chooses late is
 * picked up by the next press, and a new deadline reaches every case set this
 * way that has no published mark yet.
 */
export async function assignClaimedCases(
  actor: SessionUser,
  classId: string,
  deadlineIso: string,
  now = Date.now(),
): Promise<ClaimedCasesOutcome> {
  const deadlineMs = Date.parse(deadlineIso);
  if (Number.isNaN(deadlineMs)) throw new AppError('VALIDATION_FAILED', 'errors.dateInvalid');
  // A deadline already gone would make every first submission late.
  if (deadlineMs <= now) throw new AppError('VALIDATION_FAILED', 'errors.deadlineInPast');
  const submissionDeadline = new Date(deadlineMs).toISOString();

  const db = getDb();
  const policy = await policyOfClass(classId);
  const [claims, groups, assignments] = await Promise.all([
    listClaims(classId),
    listGroups(classId),
    listAssignments(classId),
  ]);
  const groupIds = new Set(groups.map((group) => group.id));

  const outcome: ClaimedCasesOutcome = {
    submissionDeadline,
    created: [],
    deadlineMoved: [],
    unchanged: [],
    skipped: [],
    withoutCase: [],
  };

  const caseStatus = new Map<string, string | undefined>();
  const caseVersion = new Map<string, string>();

  for (const claim of claims) {
    if (!groupIds.has(claim.groupId)) continue;

    const existing = assignments.find(
      (assignment) =>
        assignment.groupId === claim.groupId && assignment.caseStudyId === claim.caseStudyId,
    );

    if (existing) {
      // Only a deadline this function set itself follows the class's one. A
      // case set for a dated presentation keeps the deadline of that date.
      if (!existing.fixedDeadline || existing.submissionDeadline === submissionDeadline) {
        outcome.unchanged.push(claim.groupId);
        continue;
      }
      const graded = await db
        .collection(COLLECTIONS.grades)
        .where('assignmentId', '==', existing.id)
        .limit(1)
        .get();
      // Marks are out: the deadline they were computed against is part of a
      // published result.
      if (!graded.empty) {
        outcome.unchanged.push(claim.groupId);
        continue;
      }
      await db.collection(COLLECTIONS.assignments).doc(existing.id).update({
        submissionDeadline,
        updatedAt: FieldValue.serverTimestamp(),
      });
      await writeAuditLog({
        action: 'assignment.deadline_changed',
        actorUid: actor.uid,
        actorRole: actor.role,
        target: `${COLLECTIONS.assignments}/${existing.id}`,
        classId,
        before: { submissionDeadline: existing.submissionDeadline },
        after: { submissionDeadline },
        reason: 'Class-wide submission deadline changed by the lecturer',
      });
      await notify({
        recipientUids: await groupMemberUids(classId, claim.groupId),
        kind: 'assignment.deadlineChanged',
        params: { deadline: submissionDeadline },
        href: `/classes/${classId}`,
      });
      outcome.deadlineMoved.push(claim.groupId);
      continue;
    }

    if (!caseStatus.has(claim.caseStudyId)) {
      const study = await db.collection(COLLECTIONS.caseStudies).doc(claim.caseStudyId).get();
      caseStatus.set(claim.caseStudyId, study.exists ? (study.get('status') as string) : undefined);
      caseVersion.set(
        claim.caseStudyId,
        (study.get('currentVersionId') as string | undefined) ?? 'v1',
      );
    }
    if (caseStatus.get(claim.caseStudyId) !== 'published') {
      outcome.skipped.push({ groupId: claim.groupId, reasonKey: 'errors.caseNotPublished' });
      continue;
    }

    // Checked again inside the transaction: two presses at once must not set
    // one group's case twice.
    const ref = db.collection(COLLECTIONS.assignments).doc();
    const created = await db.runTransaction(async (tx) => {
      const clash = await tx.get(
        db
          .collection(COLLECTIONS.assignments)
          .where('groupId', '==', claim.groupId)
          .where('caseStudyId', '==', claim.caseStudyId)
          .limit(1),
      );
      if (!clash.empty) return false;

      tx.create(ref, {
        id: ref.id,
        classId,
        groupId: claim.groupId,
        caseStudyId: claim.caseStudyId,
        caseVersionId: caseVersion.get(claim.caseStudyId) ?? 'v1',
        policyId: policy.id,
        policyVersion: policy.version,
        rubricVersion: policy.rubric.version,
        submissionDeadline,
        fixedDeadline: true,
        status: 'submission_open',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: actor.uid,
      });
      tx.update(db.collection(COLLECTIONS.caseClaims).doc(claim.id), { assignmentId: ref.id });
      return true;
    });

    if (!created) {
      outcome.unchanged.push(claim.groupId);
      continue;
    }

    await notify({
      recipientUids: await groupMemberUids(classId, claim.groupId),
      kind: 'assignment.created',
      params: { deadline: submissionDeadline },
      href: `/classes/${classId}`,
    });
    await writeAuditLog({
      action: 'assignment.created',
      actorUid: actor.uid,
      actorRole: actor.role,
      target: `${COLLECTIONS.assignments}/${ref.id}`,
      classId,
      after: {
        groupId: claim.groupId,
        caseStudyId: claim.caseStudyId,
        submissionDeadline,
        fixedDeadline: true,
      },
    });
    outcome.created.push(claim.groupId);
  }

  const handled = new Set([
    ...claims.map((claim) => claim.groupId),
    ...assignments.map((assignment) => assignment.groupId),
  ]);
  outcome.withoutCase = groups.filter((group) => !handled.has(group.id)).map((group) => group.id);

  return outcome;
}

/**
 * Moves a class onto another framework version.
 *
 * Only before any case is set: an assignment freezes the framework it was set
 * under, so a class with work already set would end up with two sets of rules
 * at once - and the group that was set first would be marked differently from
 * the group set after.
 */
export async function setClassPolicy(
  actor: SessionUser,
  classId: string,
  policyId: string,
  version: string,
): Promise<void> {
  const db = getDb();
  const classRef = db.collection(COLLECTIONS.classes).doc(classId);
  const snapshot = await classRef.get();
  if (!snapshot.exists) throw new AppError('NOT_FOUND', 'errors.classNotFound');

  // Throws NOT_FOUND for a version that does not exist.
  await getPolicy(policyId, version);

  const set = await db
    .collection(COLLECTIONS.assignments)
    .where('classId', '==', classId)
    .limit(1)
    .get();
  if (!set.empty) throw new AppError('CONFLICT', 'errors.policyLockedByAssignments');

  const before = {
    policyId: snapshot.get('presentationPolicyId') as string | undefined,
    version: snapshot.get('presentationPolicyVersion') as string | undefined,
  };
  if (before.policyId === policyId && before.version === version) return;

  await classRef.update({
    presentationPolicyId: policyId,
    presentationPolicyVersion: version,
    updatedAt: FieldValue.serverTimestamp(),
  });

  await writeAuditLog({
    action: 'class.policy_changed',
    actorUid: actor.uid,
    actorRole: actor.role,
    target: `${COLLECTIONS.classes}/${classId}`,
    classId,
    before,
    after: { policyId, version },
  });
}

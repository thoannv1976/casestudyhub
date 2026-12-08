import { createHash } from 'node:crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import {
  COLLECTIONS,
  currentVersionsOf,
  safeFileName,
  submissionSchema,
  hostOfLink,
  validateLink,
  validateUpload,
  type Submission,
  extensionOf,
  pdfPageCount,
  bytesMatchExtension,
  canonicalContentType,
  contentTypeUnknown,
  SLIDES_DELIVERABLE_ID,
} from '@casestudyhub/shared';
import { getAdminStorage, getDb } from '../firebase/admin';
import { getServerEnv } from '../env';
import { writeAuditLog } from '../audit/audit-log';
import { policyOfAssignment } from '../policy/policy-store';
import { AppError } from '../errors';
import { getAssignment, lateAtServerTime } from '../assignments/assignments';
import { projectTargetOf, type SubmissionTarget } from '../projects/projects';
import type { SessionUser } from '../auth/types';

/**
 * Submissions (SRS Module 09).
 *
 * Every upload is a new version. Nothing is ever overwritten, because a
 * lecturer must be able to see what a group actually handed in at the
 * deadline, not only the last thing they uploaded afterwards.
 */

export interface SubmitInput {
  assignmentId: string;
  deliverableId: string;
  fileName: string;
  contentType: string;
  body: Buffer;
}

/**
 * What a piece of work is being handed in against.
 *
 * Two kinds of thing can be: a case study assignment, and the class group
 * project. They differ in everything a lecturer cares about and in nothing
 * this module cares about - a deadline, a group, and a list of what is owed -
 * so they are resolved to one shape here and the rest of the file never asks
 * which it got.
 */
async function submissionTarget(id: string): Promise<SubmissionTarget> {
  const project = await projectTargetOf(id);
  if (project) return project;

  const assignment = await getAssignment(id);
  if (!assignment) throw new AppError('NOT_FOUND', 'errors.assignmentNotFound');

  return {
    id: assignment.id,
    classId: assignment.classId,
    groupId: assignment.groupId,
    submissionDeadline: assignment.submissionDeadline,
    deliverables: [...(await policyOfAssignment(assignment)).deliverables],
    policyId: assignment.policyId,
    policyVersion: assignment.policyVersion,
  };
}

interface VersionSlot {
  versionNumber: number;
  submittedAt: string;
  isLate: boolean;
  ref: FirebaseFirestore.DocumentReference;
  previous: FirebaseFirestore.DocumentReference | null;
}

/**
 * The next version of one deliverable, worked out inside a transaction.
 *
 * Two group members submitting at the same moment must not both become
 * version 3, and the older one must be marked superseded by whichever wins.
 * Shared by the file and the link paths so the two cannot drift.
 */
async function nextVersion(
  tx: FirebaseFirestore.Transaction,
  target: SubmissionTarget,
  deliverableId: string,
): Promise<VersionSlot> {
  const db = getDb();
  const previous = await tx.get(
    db
      .collection(COLLECTIONS.submissions)
      .where('assignmentId', '==', target.id)
      .where('deliverableId', '==', deliverableId)
      .orderBy('versionNumber', 'desc')
      .limit(1),
  );

  const latest = previous.docs[0];
  const submittedAt = Timestamp.now();
  return {
    versionNumber: ((latest?.get('versionNumber') as number | undefined) ?? 0) + 1,
    submittedAt: submittedAt.toDate().toISOString(),
    isLate: lateAtServerTime(target, submittedAt),
    ref: db.collection(COLLECTIONS.submissions).doc(),
    previous: latest?.ref ?? null,
  };
}

/**
 * A deliverable satisfied by a link rather than a file.
 *
 * Versioned exactly like an upload: a group that re-records its video submits
 * again and the earlier link stays readable. Nothing is fetched from the
 * address - this platform does not hold those bytes and does not pretend to.
 */
export async function submitLink(
  actor: SessionUser,
  groupId: string,
  input: { assignmentId: string; deliverableId: string; url: string },
): Promise<Submission> {
  const target = await submissionTarget(input.assignmentId);
  if (target.groupId !== groupId) throw new AppError('FORBIDDEN', 'errors.notYourAssignment');

  const deliverable = target.deliverables.find((item) => item.id === input.deliverableId);
  if (!deliverable) throw new AppError('NOT_FOUND', 'errors.deliverableNotFound');

  const url = input.url.trim();
  const problem = validateLink(url, deliverable.formats);
  if (problem) throw new AppError('VALIDATION_FAILED', problem.messageKey);

  const db = getDb();
  const submission = await db.runTransaction(async (tx) => {
    const slot = await nextVersion(tx, target, input.deliverableId);

    const record = {
      id: slot.ref.id,
      assignmentId: input.assignmentId,
      groupId,
      deliverableId: input.deliverableId,
      submittedByUid: actor.uid,
      submittedAt: slot.submittedAt,
      // The host, because that is what a lecturer needs to see before they
      // follow a link a student chose.
      fileName: hostOfLink(url) ?? url,
      sizeBytes: 0,
      externalUrl: url,
      versionNumber: slot.versionNumber,
      isLate: slot.isLate,
      status: 'ready' as const,
    };

    if (slot.previous) tx.update(slot.previous, { status: 'superseded' });
    tx.create(slot.ref, { ...record, createdAt: FieldValue.serverTimestamp() });
    return record;
  });

  await writeAuditLog({
    action: 'submission.created',
    actorUid: actor.uid,
    actorRole: actor.role,
    target: `${COLLECTIONS.submissions}/${submission.id}`,
    classId: target.classId,
    after: {
      deliverableId: input.deliverableId,
      versionNumber: submission.versionNumber,
      isLate: submission.isLate,
      // The address itself, so a link swapped after the deadline is visible.
      externalUrl: submission.externalUrl,
    },
  });

  return submission;
}

export async function submitDeliverable(
  actor: SessionUser,
  groupId: string,
  input: SubmitInput,
): Promise<Submission> {
  const target = await submissionTarget(input.assignmentId);
  if (target.groupId !== groupId) throw new AppError('FORBIDDEN', 'errors.notYourAssignment');

  const deliverable = target.deliverables.find((candidate) => candidate.id === input.deliverableId);
  if (!deliverable) throw new AppError('NOT_FOUND', 'errors.deliverableNotFound');

  // A browser that does not know a file's type sends none (or a generic one):
  // some machines do this for a perfectly good .pptx. Then the bytes decide,
  // and the file is stored with the type its extension stands for.
  const extension = extensionOf(input.fileName);
  const canonical = canonicalContentType(extension);
  const contentType =
    contentTypeUnknown(input.contentType) && canonical && bytesMatchExtension(input.body, extension)
      ? canonical
      : input.contentType;

  const problem = validateUpload(
    { fileName: input.fileName, contentType, sizeBytes: input.body.byteLength },
    deliverable.formats,
    deliverable.maxFileSizeMb,
  );
  if (problem) {
    // Recorded without the student's name: what was refused and why, so the
    // next "I cannot hand in" can be read off the log instead of guessed at
    // from request sizes.
    console.warn(
      JSON.stringify({
        event: 'upload_rejected',
        reason: problem.messageKey,
        assignmentId: input.assignmentId,
        deliverableId: input.deliverableId,
        // Only a plain extension: anything longer is part of a file name.
        extension: /^\.[a-z0-9]{1,10}$/.test(extension) ? extension : '(other)',
        contentType: input.contentType || '(none)',
        sizeBytes: input.body.byteLength,
        allowed: deliverable.formats,
      }),
    );
    throw new AppError('VALIDATION_FAILED', problem.messageKey, { details: problem.details });
  }

  const db = getDb();
  const fileName = safeFileName(input.fileName);
  const sha256 = createHash('sha256').update(input.body).digest('hex');
  // Only the slides are checked for length, so only their pages are counted.
  const pageCount =
    input.deliverableId === SLIDES_DELIVERABLE_ID && extension === '.pdf'
      ? pdfPageCount(input.body)
      : undefined;

  // The version number and the "supersede the previous one" step have to agree
  // even when two group members upload at the same moment.
  const submission = await db.runTransaction(async (tx) => {
    const previous = await tx.get(
      db
        .collection(COLLECTIONS.submissions)
        .where('assignmentId', '==', input.assignmentId)
        .where('deliverableId', '==', input.deliverableId)
        .orderBy('versionNumber', 'desc')
        .limit(1),
    );

    const latest = previous.docs[0];
    const versionNumber = ((latest?.get('versionNumber') as number | undefined) ?? 0) + 1;
    const submittedAt = Timestamp.now();
    const isLate = lateAtServerTime(target, submittedAt);

    const ref = db.collection(COLLECTIONS.submissions).doc();
    const record = {
      id: ref.id,
      assignmentId: input.assignmentId,
      groupId,
      deliverableId: input.deliverableId,
      submittedByUid: actor.uid,
      submittedAt: submittedAt.toDate().toISOString(),
      fileName,
      contentType,
      sizeBytes: input.body.byteLength,
      sha256,
      ...(pageCount ? { pageCount } : {}),
      storagePath: `submissions/${input.assignmentId}/${input.deliverableId}/v${versionNumber}-${fileName}`,
      versionNumber,
      isLate,
      status: 'uploaded' as const,
    };

    if (latest) {
      // The older version stays readable; it is simply no longer the one that
      // counts.
      tx.update(latest.ref, { status: 'superseded' });
    }
    tx.create(ref, { ...record, createdAt: FieldValue.serverTimestamp() });

    return record;
  });

  const bucket = getAdminStorage().bucket(getServerEnv().FIREBASE_STORAGE_BUCKET);
  await bucket.file(submission.storagePath).save(input.body, {
    contentType,
    metadata: { cacheControl: 'private, max-age=0, no-store' },
  });

  await db.collection(COLLECTIONS.submissions).doc(submission.id).update({ status: 'ready' });

  await writeAuditLog({
    action: 'submission.created',
    actorUid: actor.uid,
    actorRole: actor.role,
    target: `${COLLECTIONS.submissions}/${submission.id}`,
    classId: target.classId,
    after: {
      deliverableId: input.deliverableId,
      versionNumber: submission.versionNumber,
      isLate: submission.isLate,
    },
  });

  return { ...submission, status: 'ready' };
}

export async function listSubmissions(assignmentId: string): Promise<Submission[]> {
  const snapshot = await getDb()
    .collection(COLLECTIONS.submissions)
    .where('assignmentId', '==', assignmentId)
    .get();

  return snapshot.docs
    .map((doc) => submissionSchema.safeParse(doc.data()))
    .filter((parsed) => parsed.success)
    .map((parsed) => parsed.data)
    .sort((a, b) =>
      a.deliverableId === b.deliverableId
        ? b.versionNumber - a.versionNumber
        : a.deliverableId.localeCompare(b.deliverableId),
    );
}

/** The version that counts for each deliverable: the most recent one. */
export function currentVersions(submissions: readonly Submission[]): Submission[] {
  return currentVersionsOf(submissions);
}

export async function readSubmissionFile(
  submissionId: string,
): Promise<{ submission: Submission; body: Buffer }> {
  const snapshot = await getDb().collection(COLLECTIONS.submissions).doc(submissionId).get();
  if (!snapshot.exists) throw new AppError('NOT_FOUND', 'errors.submissionNotFound');

  const parsed = submissionSchema.safeParse(snapshot.data());
  if (!parsed.success) throw new AppError('INTERNAL', 'errors.unexpected');

  // A link has no bytes of ours. Saying so is better than handing back an
  // empty buffer that a caller would treat as a readable file.
  if (!parsed.data.storagePath) {
    throw new AppError('POLICY_VIOLATION', 'errors.submissionIsALink');
  }

  const bucket = getAdminStorage().bucket(getServerEnv().FIREBASE_STORAGE_BUCKET);
  const [body] = await bucket.file(parsed.data.storagePath).download();

  return { submission: parsed.data, body };
}

import { z } from 'zod';
import { classCodeSchema, localeSchema } from './identity';
import { presentationRoleIdSchema } from './roles';
import { afterClassQaSchema, attendancePolicySchema } from './questions';

/** University -> Academic year -> Semester -> Course -> Class (SRS 3.2). */

export const academicYearSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(32),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  status: z.enum(['active', 'archived']),
});
export type AcademicYear = z.infer<typeof academicYearSchema>;

export const semesterSchema = z.object({
  id: z.string().min(1),
  academicYearId: z.string().min(1),
  name: z.string().trim().min(1).max(32),
  status: z.enum(['planned', 'active', 'closed']),
});
export type Semester = z.infer<typeof semesterSchema>;

export const courseSchema = z.object({
  id: z.string().min(1),
  code: z.string().trim().min(2).max(32),
  name: z.string().trim().min(1).max(160),
  description: z.string().max(2000).optional(),
  /** Course Learning Outcomes the rubric criteria may be mapped to. */
  cloIds: z.array(z.string().min(1)).default([]),
  defaultLanguage: localeSchema,
  status: z.enum(['draft', 'active', 'archived']),
});
export type Course = z.infer<typeof courseSchema>;

/** A class picks at most this many cases from the library. */
export const MAX_CASE_SET = 100;
/** The most groups of one class that may share a case. */
export const MAX_GROUPS_PER_CASE = 6;

export const classSchema = z.object({
  id: z.string().min(1),
  classCode: classCodeSchema,
  className: z.string().trim().min(1).max(160),
  courseId: z.string().min(1),
  semesterId: z.string().min(1),
  lecturerIds: z.array(z.string().min(1)).min(1),
  language: localeSchema,
  expectedStudents: z.number().int().positive().max(1000).optional(),
  /** Policy version governing this class. */
  presentationPolicyId: z.string().min(1),
  presentationPolicyVersion: z.string().min(1),
  joinMode: z.enum(['code', 'approval', 'closed']),
  /**
   * Who decides which case a group works on. `lecturer_assigns` is how this
   * platform began and stays the default; `groups_choose` lets each group
   * claim a published case for itself, first come first served.
   */
  caseSelection: z.enum(['lecturer_assigns', 'groups_choose']).default('lecturer_assigns'),
  /** ISO timestamp after which no group may claim a case. */
  caseSelectionDeadline: z.string().optional(),
  /**
   * The cases this class works from, picked out of the shared library. Absent
   * on a class whose lecturer never picked: such a class is offered the
   * published cases of its own course, which is what every class was offered
   * before a class could have a set of its own.
   */
  caseSetIds: z.array(z.string().min(1)).max(MAX_CASE_SET).optional(),
  /** How many groups of this class may hold the same case at once. */
  groupsPerCase: z.number().int().min(1).max(MAX_GROUPS_PER_CASE).default(1),
  /** Asking and answering after the presentation; off unless the lecturer sets days. */
  afterClassQa: afterClassQaSchema.default({ askDays: 0, answerDays: 0, groupAiHelp: 20 }),
  /** How attendance (chuyên cần) is scored in this class. */
  attendancePolicy: attendancePolicySchema.default({
    questionWeight: 0.5,
    reviewWeight: 0.5,
    featuredBonus: 0.5,
    calledGoodBonus: 0.5,
  }),
  /**
   * Where the class asks questions during class, when that happens in another
   * app (ClassInteract). Shown as a button in the presentation room.
   */
  liveQaUrl: z.string().max(500).optional(),
  /** The class this one was opened from, for a new cohort. */
  clonedFromClassId: z.string().optional(),
  status: z.enum(['draft', 'active', 'archived']),
});
export type Class = z.infer<typeof classSchema>;

/**
 * One group's claim on one case study, in one class (SRS Module 07).
 *
 * The document id names the class, the case and the place taken (see
 * `caseClaimId`), and that is the whole mechanism: two groups pressing the
 * button at the same instant for the same place do not race, because the
 * second write is refused by the database rather than by a check that read
 * before it wrote. The same shape as a peer review and a question - a rule
 * expressed as a name instead of as code.
 *
 * Scoped to the class: two classes may both study Amazon. Within a class a
 * case has as many places as the lecturer allows (`groupsPerCase`, one unless
 * changed). In `lecturer_assigns` mode there are no claims at all, and a
 * lecturer may deliberately set one case to two groups so that the second
 * challenges the first.
 */
export const caseClaimSchema = z.object({
  id: z.string().min(1),
  classId: z.string().min(1),
  caseStudyId: z.string().min(1),
  groupId: z.string().min(1),
  /** Who in the group pressed it, so a dispute has a name attached. */
  claimedByUid: z.string().min(1),
  claimedByName: z.string().min(1),
  claimedAt: z.string().min(1),
  /** Set once the lecturer has turned the claim into a scheduled assignment. */
  assignmentId: z.string().optional(),
  /**
   * Which of the case's places in this class the claim holds, from 1. A claim
   * written before a case could be shared has no slot and holds the first.
   */
  slot: z.number().int().min(1).max(MAX_GROUPS_PER_CASE).default(1),
});
export type CaseClaim = z.infer<typeof caseClaimSchema>;

/**
 * One document per place, so the database refuses a second claim on the same
 * place however the two arrive. The first place keeps the id claims always
 * had: every claim written before places existed is still the first place.
 */
export function caseClaimId(classId: string, caseStudyId: string, slot = 1): string {
  return slot <= 1 ? `${classId}__${caseStudyId}` : `${classId}__${caseStudyId}__${slot}`;
}

/** The lowest place still free on a case, or null when every place is taken. */
export function freeClaimSlot(takenSlots: readonly number[], groupsPerCase: number): number | null {
  const taken = new Set(takenSlots);
  for (let slot = 1; slot <= groupsPerCase; slot += 1) {
    if (!taken.has(slot)) return slot;
  }
  return null;
}

/** Whether a group may still claim a case in this class, and why not. */
export function caseClaimWindow(
  details: Pick<Class, 'caseSelection' | 'caseSelectionDeadline'>,
  nowMs: number,
): { open: true } | { open: false; messageKey: string } {
  if (details.caseSelection !== 'groups_choose') {
    return { open: false, messageKey: 'errors.caseSelectionNotOpen' };
  }
  if (!details.caseSelectionDeadline) return { open: true };

  const deadlineMs = Date.parse(details.caseSelectionDeadline);
  if (Number.isNaN(deadlineMs)) return { open: true };
  return nowMs <= deadlineMs
    ? { open: true }
    : { open: false, messageKey: 'errors.caseSelectionClosed' };
}

export const ENROLLMENT_STATUSES = ['active', 'pending', 'removed'] as const;
export const enrollmentStatusSchema = z.enum(ENROLLMENT_STATUSES);
export type EnrollmentStatus = z.infer<typeof enrollmentStatusSchema>;

/**
 * One student in one class. Kept as its own document rather than an array on
 * the class: a class holds sixty students, and a student belongs to several
 * classes with separate results in each (SRS 1.2).
 */
export const classEnrollmentSchema = z.object({
  id: z.string().min(1),
  classId: z.string().min(1),
  /** The student code is the key: one row per student per class. */
  studentId: z.string().min(1),
  /**
   * Empty while the row comes from an imported list and the student has not
   * signed up yet. An imported row and the student's own join therefore meet
   * in one document instead of becoming two competing records.
   */
  studentUid: z.string().min(1).optional(),
  fullName: z.string().min(1),
  email: z.email(),
  /** `pending` = on the faculty list, not signed in yet. */
  status: enrollmentStatusSchema,
  joinedVia: z.enum(['class_code', 'lecturer_added', 'import', 'lti']),
  removedReason: z.string().max(500).optional(),
});
export type ClassEnrollment = z.infer<typeof classEnrollmentSchema>;

export const GROUP_FORMATION_MODES = [
  'lecturer_assignment',
  'student_self_join',
  'random',
] as const;
export const groupFormationModeSchema = z.enum(GROUP_FORMATION_MODES);
export type GroupFormationMode = z.infer<typeof groupFormationModeSchema>;

/**
 * One student in one group. The document id is `classId__studentUid`, which is
 * what enforces the rule that a student belongs to at most one group per class
 * (SRS 7.2): two simultaneous joins cannot both create it.
 */
export const groupMemberSchema = z.object({
  id: z.string().min(1),
  groupId: z.string().min(1),
  classId: z.string().min(1),
  studentUid: z.string().min(1),
  studentId: z.string().min(1),
  fullName: z.string().min(1),
  /** Presentation roles this member owns; a small group may own two. */
  roleIds: z.array(presentationRoleIdSchema).default([]),
  isLeader: z.boolean().default(false),
});
export type GroupMember = z.infer<typeof groupMemberSchema>;

export const groupSchema = z.object({
  id: z.string().min(1),
  groupCode: z.string().trim().min(1).max(16),
  groupName: z.string().trim().min(1).max(120),
  classId: z.string().min(1),
  maxMembers: z.number().int().positive(),
  memberCount: z.number().int().nonnegative(),
  leaderId: z.string().min(1).optional(),
  formationMode: groupFormationModeSchema,
  /** A locked group may only be changed by a lecturer (SRS 7.2). */
  locked: z.boolean(),
  status: z.enum(['forming', 'active', 'archived']),
});
export type Group = z.infer<typeof groupSchema>;

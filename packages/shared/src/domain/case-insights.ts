import { z } from 'zod';

/**
 * What a case has taught its classes, kept for the classes after them.
 *
 * Every cohort that presents a case asks it fifty questions, marks the ones it
 * cares about, answers some aloud and leaves the lecturer comments on what the
 * groups got wrong. Read together, that says where the case is hard, where it
 * is thin, and what next year's class should be asked to think about. A model
 * reads it and drafts; the lecturer edits and publishes.
 *
 * A published reading is a *version*, written once with `create` and never
 * overwritten - like the assessment framework. Next year's reading is a new
 * version beside this one, so what one cohort concluded is never lost under
 * what the next concluded.
 *
 * The prose inside is content in the language it was written in, like a
 * question or a case's own text. Every label around it is a message key.
 */

const line = z.string().trim().min(1).max(600);
const list = z.array(line).max(20).default([]);

export const caseInsightTopicSchema = z.object({
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().max(800).default(''),
  /** How much the class cared: the summed importance of the questions in it. */
  weight: z.number().int().nonnegative().default(0),
  questionIds: z.array(z.string().min(1)).max(200).default([]),
});
export type CaseInsightTopic = z.infer<typeof caseInsightTopicSchema>;

export const caseFaqSchema = z.object({
  question: z.string().trim().min(5).max(600),
  answer: z.string().trim().min(5).max(2000),
});
export type CaseFaq = z.infer<typeof caseFaqSchema>;

/** The sections a reading has, the same in a draft and in a published version. */
export const caseInsightBodySchema = z.object({
  /** What the classes asked about most, heaviest first. */
  topics: z.array(caseInsightTopicSchema).max(12).default([]),
  /** Where students went wrong, as the questions and comments show it. */
  misconceptions: list,
  /** What the case does not say that students needed: the material to add. */
  caseGaps: list,
  /** Questions to set the next class before it presents. */
  discussionQuestions: list,
  /** Additions to the case or its teaching note. */
  caseAdditions: list,
  /** Questions every class asks, with the answer to give. */
  faq: z.array(caseFaqSchema).max(30).default([]),
});
export type CaseInsightBody = z.infer<typeof caseInsightBodySchema>;

/** What the reading was made from, so a reader knows how much it rests on. */
export const caseInsightBasisSchema = z.object({
  questions: z.number().int().nonnegative(),
  classes: z.number().int().nonnegative(),
  comments: z.number().int().nonnegative(),
  /** Questions the model could not answer from the case: its thin places. */
  notInCase: z.number().int().nonnegative(),
});
export type CaseInsightBasis = z.infer<typeof caseInsightBasisSchema>;

/** The model's proposal, one per case, replaced each time it is asked again. */
export const caseInsightDraftSchema = caseInsightBodySchema.extend({
  caseStudyId: z.string().min(1),
  basis: caseInsightBasisSchema,
  model: z.string().min(1),
  createdAt: z.string().min(1),
  requestedByUid: z.string().min(1),
});
export type CaseInsightDraft = z.infer<typeof caseInsightDraftSchema>;

export const caseInsightSchema = caseInsightBodySchema.extend({
  /** `${caseStudyId}__v${version}`. */
  id: z.string().min(1),
  caseStudyId: z.string().min(1),
  version: z.number().int().positive(),
  /** Which cohort this reading is of, in the lecturer's words: "ECOM OCT 2026". */
  cohortLabel: z.string().trim().min(1).max(120),
  /** Whether a later class sees the FAQ and the discussion questions. */
  shareWithStudents: z.boolean().default(true),
  basis: caseInsightBasisSchema,
  /** The model the draft came from, when there was one. */
  model: z.string().optional(),
  publishedByUid: z.string().min(1),
  publishedByName: z.string().min(1),
  publishedAt: z.string().min(1),
});
export type CaseInsight = z.infer<typeof caseInsightSchema>;

/** What the lecturer sends to publish: the body as edited, and who it is about. */
export const publishCaseInsightSchema = caseInsightBodySchema.extend({
  cohortLabel: z
    .string({ error: 'errors.cohortLabelRequired' })
    .trim()
    .min(1, 'errors.cohortLabelRequired')
    .max(120),
  shareWithStudents: z.boolean().default(true),
});
export type PublishCaseInsightRequest = z.input<typeof publishCaseInsightSchema>;

export function caseInsightId(caseStudyId: string, version: number): string {
  return `${caseStudyId}__v${version}`;
}

/** The part of a reading a later class may read, when the lecturer shared it. */
export function studentView(
  insight: CaseInsight,
): Pick<CaseInsight, 'faq' | 'discussionQuestions' | 'cohortLabel' | 'version'> | null {
  if (!insight.shareWithStudents) return null;
  if (insight.faq.length === 0 && insight.discussionQuestions.length === 0) return null;
  return {
    faq: insight.faq,
    discussionQuestions: insight.discussionQuestions,
    cohortLabel: insight.cohortLabel,
    version: insight.version,
  };
}

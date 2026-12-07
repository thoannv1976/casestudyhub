import { z } from 'zod';
import {
  DEFAULT_PRESENTATION_ROLES,
  presentationRoleIdSchema,
  presentationRoleSchema,
} from '../domain/roles';
import { DEFAULT_PROJECT_RUBRIC, DEFAULT_RUBRIC, rubricSchema } from '../domain/rubric';

/**
 * Academic Assessment Policy (SRS 13.2).
 *
 * Every academic rule of the Presentation Guide lives here as data, never as a
 * hard-coded constant inside a feature. A policy is immutable once used for a
 * published grade: changing a rule creates a new `version`, so grades already
 * published keep the rules they were computed with.
 */

/**
 * `LINK` is any https address. `YOUTUBE` is a link too, but only to one YouTube
 * video: a class that plays the group's video in the room needs an address a
 * player can embed, and a Drive folder or a channel page is not one.
 */
export const deliverableFormatSchema = z.enum([
  'PDF',
  'PPTX',
  'DOCX',
  'IMAGE',
  'LINK',
  'FORM',
  'YOUTUBE',
]);
export type DeliverableFormat = z.infer<typeof deliverableFormatSchema>;

export const deliverableSchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1),
  formats: z.array(deliverableFormatSchema).min(1),
  required: z.boolean(),
  /** Zero for a deliverable that is a link: there is no file to size. */
  maxFileSizeMb: z.number().nonnegative(),
});
export type Deliverable = z.infer<typeof deliverableSchema>;

/**
 * What a group hands in for the class group project, from the E-commerce 2026
 * Group Project Guide: a pitch deck, a written report and a link to the team's
 * video.
 *
 * Deliberately not the case study checklist above. The two are different
 * pieces of work with different deadlines, and merging them would mean a group
 * that had handed in its case study slides looked as if it had started the
 * project.
 *
 * A defaulted field rather than a new framework version: no published mark was
 * ever computed from a project deliverable, because until now there were none.
 * Adding them changes nothing a stored version already decided, and every
 * class - including the ones already stamped with version 1.0 - gets them
 * without being migrated onto a framework its marks did not use.
 */
export const DEFAULT_PROJECT_DELIVERABLES: Deliverable[] = [
  {
    // PDF or the PowerPoint file itself. PDF is worth asking for: a .pptx is a
    // file this platform can store but neither the model nor the class viewer
    // can read, and the interface says so rather than failing quietly.
    id: 'project-pitch-deck',
    key: 'deliverables.projectPitchDeck',
    formats: ['PDF', 'PPTX'],
    required: true,
    maxFileSizeMb: 100,
  },
  {
    id: 'project-report',
    key: 'deliverables.projectReport',
    formats: ['PDF', 'DOCX'],
    required: true,
    maxFileSizeMb: 50,
  },
  {
    // Recorded on a phone and put on YouTube. Asking a group to push a
    // gigabyte through this platform as well would be asking for the same work
    // twice, so this one is satisfied by a link.
    id: 'project-video',
    key: 'deliverables.projectVideo',
    formats: ['LINK'],
    required: true,
    maxFileSizeMb: 0,
  },
];

/**
 * What a group hands in for the ECOM OCT 2026 project, where the group builds a
 * working e-commerce app (Group Project - ECOM OCT 2026, sections 6 and 7).
 *
 * A different brief from the one above, not a revision of it: a class still on
 * that brief keeps its list. The deck and the report in PDF keep the ids the
 * presentation room and the model already read as "the deck" and "the
 * report", so neither has to learn a second name for the same thing.
 *
 * The video and the source code are links, never uploads. The brief allows a
 * link, a three-minutes-per-member video is easily a gigabyte, and a ZIP of
 * somebody's source code is not a file this platform should be holding.
 */
export const ECOM_APP_PROJECT_DELIVERABLES: Deliverable[] = [
  {
    id: 'project-report-source',
    key: 'deliverables.appReportWord',
    formats: ['DOCX'],
    required: true,
    maxFileSizeMb: 50,
  },
  {
    id: 'project-report',
    key: 'deliverables.appReportPdf',
    formats: ['PDF'],
    required: true,
    maxFileSizeMb: 50,
  },
  {
    id: 'project-pitch-deck-source',
    key: 'deliverables.appDeckPptx',
    formats: ['PPTX'],
    required: true,
    maxFileSizeMb: 100,
  },
  {
    id: 'project-pitch-deck',
    key: 'deliverables.appDeckPdf',
    formats: ['PDF'],
    required: true,
    maxFileSizeMb: 100,
  },
  {
    id: 'project-video',
    key: 'deliverables.appVideo',
    formats: ['LINK'],
    required: true,
    maxFileSizeMb: 0,
  },
  {
    id: 'project-video-timing',
    key: 'deliverables.appVideoTiming',
    formats: ['PDF', 'DOCX', 'IMAGE'],
    required: true,
    maxFileSizeMb: 20,
  },
  {
    id: 'project-app-url',
    key: 'deliverables.appUrl',
    formats: ['LINK'],
    required: true,
    maxFileSizeMb: 0,
  },
  {
    id: 'project-source-code',
    key: 'deliverables.appSourceCode',
    formats: ['LINK'],
    required: true,
    maxFileSizeMb: 0,
  },
  {
    id: 'project-handover',
    key: 'deliverables.appHandover',
    formats: ['PDF'],
    required: true,
    maxFileSizeMb: 50,
  },
  {
    id: 'project-ai-log',
    key: 'deliverables.appAiLog',
    formats: ['PDF', 'DOCX'],
    required: false,
    maxFileSizeMb: 50,
  },
];

/**
 * Which brief a class project follows.
 *
 * `standard` is the framework's own list - the one every project set before
 * this existed was handed in against, so it stays the default. `ecom-app` is
 * the ECOM OCT 2026 brief.
 */
export const PROJECT_TEMPLATES = ['standard', 'ecom-app'] as const;
export const projectTemplateSchema = z.enum(PROJECT_TEMPLATES);
export type ProjectTemplate = z.infer<typeof projectTemplateSchema>;

/** What a project with this template asks for, given the framework it froze. */
export function deliverablesOfProjectTemplate(
  template: ProjectTemplate,
  policy: Pick<PresentationPolicy, 'projectDeliverables'>,
): Deliverable[] {
  return template === 'ecom-app'
    ? [...ECOM_APP_PROJECT_DELIVERABLES]
    : [...policy.projectDeliverables];
}

export const slideSkeletonEntrySchema = z.object({
  slide: z.number().int().positive(),
  key: z.string().min(1),
  roleId: presentationRoleIdSchema.nullable(),
});
export type SlideSkeletonEntry = z.infer<typeof slideSkeletonEntrySchema>;

/**
 * A course learning outcome, as the faculty writes it.
 *
 * The name is stored as text, not as a message key - unlike every other string
 * in this system. A CLO is the faculty's own wording from their syllabus, the
 * same kind of content as a class name or a case title, not interface text
 * this project translates. Writing it as a key would mean no faculty could add
 * one without a developer, which is exactly what this whole module exists to
 * avoid.
 */
export const courseOutcomeSchema = z.object({
  id: z.string().trim().min(1).max(16),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).optional(),
});
export type CourseOutcome = z.infer<typeof courseOutcomeSchema>;

export const presentationPolicySchema = z
  .object({
    id: z.string().min(1),
    version: z.string().min(1),
    nameKey: z.string().min(1),
    /** Locked policies may not be edited; a change must create a new version. */
    locked: z.boolean().default(false),

    groupSize: z
      .object({ min: z.number().int().positive(), max: z.number().int().positive() })
      .refine((v) => v.min <= v.max, { message: 'groupSize.min must not exceed groupSize.max' }),

    presentation: z.object({
      minMinutes: z.number().positive(),
      maxMinutes: z.number().positive(),
      /** Presentations running beyond this are stopped (Guide, thresholds). */
      hardStopMinutes: z.number().positive(),
    }),

    qa: z.object({
      minMinutes: z.number().positive(),
      maxMinutes: z.number().positive(),
      minClassQuestions: z.number().int().nonnegative(),
      minPairedGroupChallenges: z.number().int().nonnegative(),
      everyMemberMustAnswer: z.boolean(),
    }),

    slides: z.object({
      min: z.number().int().positive(),
      max: z.number().int().positive(),
      excludeCoverAndSources: z.boolean(),
    }),

    submission: z.object({
      deadlineHoursBeforeSession: z.number().nonnegative(),
      allowResubmission: z.boolean(),
      keepAllVersions: z.literal(true),
    }),

    grading: z.object({
      maxScore: z.number().positive(),
      teamWeight: z.number().min(0).max(1),
      individualWeight: z.number().min(0).max(1),
      /** Points deducted from the 100-point scale for a late submission. */
      lateSubmissionPenaltyPoints: z.number().nonnegative(),
      /** Decimal places kept in a published score. */
      decimals: z.number().int().min(0).max(3),
      /** A student who does not present forfeits the whole individual share. */
      forfeitIndividualIfAbsent: z.boolean(),
      /** ... likewise if they cannot answer a question owned by their role. */
      forfeitIndividualIfUnansweredOwnRole: z.boolean(),
      /** Peer assessment is feedback by default, never an automatic grade. */
      peerAssessmentWeight: z.number().min(0).max(1),
      /** AI scores are drafts; only a lecturer may publish a grade. */
      aiScoreIsAdvisoryOnly: z.literal(true),
    }),

    /**
     * What the faculty calls each outcome the rubric claims to measure. The
     * mapping itself lives on each rubric criterion, so it is frozen with the
     * framework and a report from March stays reproducible in June.
     */
    clos: z.array(courseOutcomeSchema).default([]),

    /**
     * The share of an outcome's points a piece of work must reach to count as
     * having met it. A faculty decision, which is why it is stored rather than
     * defaulted somewhere in the reporting code.
     */
    cloThreshold: z.number().min(0).max(1).default(0.5),

    /**
     * True once the faculty has checked the criterion-to-outcome mapping
     * against the syllabus. Until then every report says so on its face: a
     * number nobody has confirmed should not be quoted as if it were.
     */
    cloMappingConfirmed: z.boolean().default(false),

    roles: z.array(presentationRoleSchema).min(1),
    rubric: rubricSchema,
    slideSkeleton: z.array(slideSkeletonEntrySchema),
    deliverables: z.array(deliverableSchema),
    /**
     * The class group project's deliverables. Defaulted, so a framework
     * version stored before this existed still parses - and still asks for the
     * three things the course guide asks for.
     */
    projectDeliverables: z
      .array(deliverableSchema)
      .default(() => [...DEFAULT_PROJECT_DELIVERABLES]),

    /**
     * The instrument the class group project is marked with. A different one
     * from `rubric` above on purpose: a six-week venture with a report and a
     * deck is not twenty minutes in a room, and marking both with one rubric
     * would mean one of them was being marked with the wrong instrument.
     */
    projectRubric: rubricSchema.default(() => DEFAULT_PROJECT_RUBRIC),

    /**
     * What the two optional pieces of the project are worth, on the same
     * hundred-point scale (Guide, section 7). Data rather than a constant: a
     * faculty that does not run the bonus sets them to zero.
     */
    projectBonus: z
      .object({
        /** A working MVP, not a mock-up. */
        mvpPoints: z.number().min(0).max(100).default(10),
        /** A three-to-five minute team video. */
        videoPoints: z.number().min(0).max(100).default(5),
      })
      .default({ mvpPoints: 10, videoPoints: 5 }),
  })
  .refine((p) => Math.abs(p.grading.teamWeight + p.grading.individualWeight - 1) < 1e-9, {
    message: 'teamWeight + individualWeight must equal 1',
    path: ['grading'],
  })
  .refine((p) => p.presentation.hardStopMinutes >= p.presentation.maxMinutes, {
    message: 'hardStopMinutes must not be smaller than maxMinutes',
    path: ['presentation', 'hardStopMinutes'],
  })
  .refine((p) => p.slides.min <= p.slides.max, {
    message: 'slides.min must not exceed slides.max',
    path: ['slides'],
  });

export type PresentationPolicy = z.infer<typeof presentationPolicySchema>;

/**
 * "E-Commerce 2026 - Standard Case Study Presentation Framework" (SRS Module 06).
 * Values come from the Case Study Presentation Guide, section 1 (Format overview),
 * section 6 (Marking rubric) and its attainment thresholds. Lecturers may clone
 * this policy and change any value for another course.
 */
export const DEFAULT_PRESENTATION_POLICY: PresentationPolicy = {
  id: 'ecom-2026-standard',
  version: '2026.1',
  nameKey: 'policy.ecom2026Standard',
  locked: false,
  groupSize: { min: 4, max: 6 },
  presentation: { minMinutes: 18, maxMinutes: 20, hardStopMinutes: 22 },

  /**
   * The outcomes the shipped rubric claims to measure, named as the Guide
   * names them. `cloMappingConfirmed` stays false until a faculty has checked
   * this against their own syllabus - which is a different document from the
   * Guide this default came from.
   */
  clos: [
    { id: 'CLO1', name: 'Analyse a business case and identify the decision at stake' },
    { id: 'CLO2', name: 'Support an argument with evidence and figures' },
    { id: 'CLO4', name: 'Communicate a recommendation to a business audience' },
    { id: 'CLO6', name: 'Evaluate alternatives and justify a choice' },
  ],
  cloThreshold: 0.5,
  cloMappingConfirmed: false,
  qa: {
    minMinutes: 8,
    maxMinutes: 10,
    minClassQuestions: 2,
    minPairedGroupChallenges: 1,
    everyMemberMustAnswer: true,
  },
  slides: { min: 14, max: 18, excludeCoverAndSources: true },
  submission: {
    deadlineHoursBeforeSession: 24,
    allowResubmission: true,
    keepAllVersions: true,
  },
  grading: {
    maxScore: 100,
    teamWeight: 0.8,
    individualWeight: 0.2,
    lateSubmissionPenaltyPoints: 10,
    decimals: 0,
    forfeitIndividualIfAbsent: true,
    forfeitIndividualIfUnansweredOwnRole: true,
    peerAssessmentWeight: 0,
    aiScoreIsAdvisoryOnly: true,
  },
  roles: [...DEFAULT_PRESENTATION_ROLES],
  rubric: DEFAULT_RUBRIC,
  slideSkeleton: [
    { slide: 1, key: 'slides.cover', roleId: null },
    { slide: 2, key: 'slides.centralProblem', roleId: 'R1' },
    { slide: 3, key: 'slides.companyContext', roleId: 'R1' },
    { slide: 4, key: 'slides.chapterLink', roleId: 'R1' },
    { slide: 5, key: 'slides.businessModel', roleId: 'R2' },
    { slide: 6, key: 'slides.operatingMechanism', roleId: 'R2' },
    { slide: 7, key: 'slides.competitiveAdvantage', roleId: 'R2' },
    { slide: 8, key: 'slides.keyIndicators', roleId: 'R3' },
    { slide: 9, key: 'slides.calculation', roleId: 'R3' },
    { slide: 10, key: 'slides.numbersLimits', roleId: 'R3' },
    { slide: 11, key: 'slides.risks', roleId: 'R4' },
    { slide: 12, key: 'slides.weakestAssumption', roleId: 'R4' },
    { slide: 13, key: 'slides.transferConditions', roleId: 'R5' },
    { slide: 14, key: 'slides.appliesOrNot', roleId: 'R5' },
    { slide: 15, key: 'slides.threeLessons', roleId: 'R6' },
    { slide: 16, key: 'slides.managementDecision', roleId: 'R6' },
  ],
  deliverables: [
    {
      id: 'slides-pdf',
      key: 'deliverables.slidesPdf',
      formats: ['PDF'],
      required: true,
      maxFileSizeMb: 50,
    },
    {
      id: 'slides-source',
      key: 'deliverables.slidesSource',
      formats: ['PPTX', 'LINK'],
      required: true,
      maxFileSizeMb: 100,
    },
    {
      id: 'role-allocation-sheet',
      key: 'deliverables.roleAllocationSheet',
      formats: ['PDF', 'IMAGE'],
      required: true,
      maxFileSizeMb: 10,
    },
    {
      id: 'reference-list',
      key: 'deliverables.referenceList',
      formats: ['PDF', 'DOCX', 'LINK'],
      required: true,
      maxFileSizeMb: 10,
    },
    {
      id: 'ai-usage-disclosure',
      key: 'deliverables.aiUsageDisclosure',
      formats: ['PDF', 'DOCX', 'FORM'],
      required: true,
      maxFileSizeMb: 10,
    },
    {
      // Recorded on a phone and put on YouTube. Asking a group to push a
      // gigabyte through this platform as well would be asking them to do the
      // same work twice, so this one is satisfied by a link.
      id: 'presentation-video',
      key: 'deliverables.presentationVideo',
      formats: ['LINK'],
      required: false,
      maxFileSizeMb: 0,
    },
    {
      id: 'case-analysis-report',
      key: 'deliverables.caseAnalysisReport',
      formats: ['PDF', 'DOCX'],
      required: false,
      maxFileSizeMb: 50,
    },
  ],
  projectDeliverables: DEFAULT_PROJECT_DELIVERABLES,
  projectRubric: DEFAULT_PROJECT_RUBRIC,
  projectBonus: { mvpPoints: 10, videoPoints: 5 },
};

/**
 * The framework for a class that draws its presenting groups by lot
 * (plan 06/12/2026, part B).
 *
 * The same rules and rubric as the standard framework. Only what a group hands
 * in differs: the presentation itself - a file, or a link to Google Slides,
 * Canva or OneDrive - and the YouTube video are required; the four supporting
 * documents are optional. A group drawn on the day must already have both.
 *
 * Built in rather than stored, like the standard one: a deployment has it
 * without anybody writing it, and no stored copy can drift from it.
 *
 * The deck keeps the id `slides-pdf` on purpose. That id is what the
 * presentation room shows the class and what the AI reads as "the slides";
 * giving the same thing a new id here would mean teaching both of them a
 * second name for it.
 */
export const DRAW_PRESENTATION_POLICY: PresentationPolicy = {
  ...DEFAULT_PRESENTATION_POLICY,
  id: 'ecom-2026-draw',
  version: '2026.1',
  nameKey: 'policy.ecom2026Draw',
  deliverables: [
    {
      id: 'slides-pdf',
      key: 'deliverables.presentationDeck',
      formats: ['PDF', 'PPTX', 'LINK'],
      required: true,
      maxFileSizeMb: 100,
    },
    {
      id: 'presentation-video',
      key: 'deliverables.presentationVideo',
      formats: ['YOUTUBE'],
      required: true,
      maxFileSizeMb: 0,
    },
    ...DEFAULT_PRESENTATION_POLICY.deliverables
      .filter((item) =>
        [
          'role-allocation-sheet',
          'reference-list',
          'ai-usage-disclosure',
          'case-analysis-report',
        ].includes(item.id),
      )
      .map((item) => ({ ...item, required: false })),
  ],
};

/** Frameworks every deployment has without a database write. */
export const BUILT_IN_POLICIES: readonly PresentationPolicy[] = [
  DEFAULT_PRESENTATION_POLICY,
  DRAW_PRESENTATION_POLICY,
];

/** The built-in framework with this id and version, if it is one. */
export function builtInPolicy(policyId: string, version: string): PresentationPolicy | null {
  return (
    BUILT_IN_POLICIES.find((policy) => policy.id === policyId && policy.version === version) ?? null
  );
}

/** Validates a policy and returns it typed, throwing on any broken academic rule. */
export function parsePresentationPolicy(input: unknown): PresentationPolicy {
  return presentationPolicySchema.parse(input);
}

/**
 * What a request to publish a new version carries.
 *
 * The whole framework, not a patch: the schema's own refinements - weights
 * summing to one, a hard stop no earlier than the maximum - only hold when
 * they are checked against the complete object.
 */
export const savePolicySchema = z.object({
  policy: presentationPolicySchema,
  reason: z.string().trim().min(10, 'errors.policyReasonTooShort').max(500),
});
export type SavePolicyRequest = z.infer<typeof savePolicySchema>;

/**
 * The next version number after `current`, when it ends in a number. A faculty
 * numbering versions 2026.1, 2026.2 should not have to count.
 */
export function nextVersionAfter(current: string): string {
  const match = /^(.*?)(\d+)$/.exec(current);
  if (!match) return `${current}.1`;
  return `${match[1]}${Number(match[2]) + 1}`;
}

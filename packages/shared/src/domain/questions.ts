import { z } from 'zod';
import { presentationRoleIdSchema } from './roles';
import { contentWords, duplicateCounts, questionImportance } from './question-similarity';

/**
 * Class questions (SRS Module 10.3).
 *
 * A question belongs to the *case study*, not only to the session it was asked
 * in. One presentation gathers fifty to seventy of them, the group answers two
 * or three aloud, and the rest are the point: they accumulate into what the
 * class collectively wanted to know about that case, ready to be answered and
 * handed to the cohorts that follow.
 */

export const QUESTION_CATEGORIES = [
  'clarification',
  'evidence',
  'critical',
  'application',
  'decision',
] as const;
export const questionCategorySchema = z.enum(QUESTION_CATEGORIES, {
  error: 'errors.questionCategoryInvalid',
});
export type QuestionCategory = z.infer<typeof questionCategorySchema>;

export const QUESTION_STATUSES = ['submitted', 'selected', 'answered', 'closed'] as const;
export const questionStatusSchema = z.enum(QUESTION_STATUSES);
export type QuestionStatus = z.infer<typeof questionStatusSchema>;

/** Where the presenting group answered: aloud in the room, or in writing afterwards. */
export const ANSWER_CHANNELS = ['class', 'app'] as const;
export const answerChannelSchema = z.enum(ANSWER_CHANNELS);
export type AnswerChannel = z.infer<typeof answerChannelSchema>;

/**
 * What a model proposed as the answer. Kept beside the question, never in its
 * answer: whoever answers reads it, edits it if needed, and decides.
 *
 * The lecturer sees it, and so does the presenting group (plan 08/12/2026,
 * decision 2): they may draft from it, or send it as it stands, and either way
 * their answer says so. The asker and the rest of the class never receive an
 * unsent suggestion - only what was actually answered.
 */
export const aiSuggestionSchema = z.object({
  text: z.string().max(4000),
  groundedInCase: z.boolean().default(true),
  provider: z.string().min(1),
  model: z.string().min(1),
  createdAt: z.string().min(1),
  /** Who asked for it: the lecturer, or the presenting group. Absent on older ones. */
  requestedBy: z.enum(['lecturer', 'group']).optional(),
});
export type AiSuggestion = z.infer<typeof aiSuggestionSchema>;

/**
 * How much of the group's answer came from the model, as the server judged it
 * against the suggestion the group was shown: none, drafted from it and
 * reworded, or sent as it stood.
 */
export const ANSWER_AI_USES = ['none', 'edited', 'verbatim'] as const;
export const answerAiUseSchema = z.enum(ANSWER_AI_USES);
export type AnswerAiUse = z.infer<typeof answerAiUseSchema>;

/** Where a settled answer came from, recorded when the lecturer settles it. */
export const FINAL_ANSWER_SOURCES = ['group', 'ai', 'lecturer'] as const;

export const classQuestionSchema = z.object({
  id: z.string().min(1),
  /**
   * Which piece of work was being presented when this was asked. Defaulted, so
   * questions asked before the class group project existed still read as what
   * they are.
   */
  kind: z.enum(['case_study', 'group_project']).default('case_study'),
  /**
   * The key that makes the bank outlive the session - a case study accumulates
   * the questions of every cohort that studies it.
   *
   * Absent for the class group project: a project belongs to one group in one
   * class, so there is no bank for a later cohort to inherit, and its questions
   * must not leak into a case study's.
   */
  caseStudyId: z.string().min(1).optional(),
  sessionId: z.string().min(1),
  classId: z.string().min(1),
  /** The group being asked. */
  groupId: z.string().min(1),
  askedByUid: z.string().min(1),
  askedByName: z.string().min(1),
  askedByStudentId: z.string().min(1),
  /** True hides the name from classmates; the lecturer still sees it. */
  anonymousToClass: z.boolean().default(true),
  roleId: presentationRoleIdSchema.nullable().default(null),
  category: questionCategorySchema,
  text: z.string().trim().min(10, 'errors.questionTooShort').max(1000, 'errors.questionTooLong'),
  /** "Quan tâm" from the class that asked it. */
  upvotes: z.number().int().nonnegative().default(0),
  /**
   * "Quan tâm" from later cohorts reading the case's bank, kept apart so the
   * class that asked keeps its own count and the case keeps the running one.
   */
  interestLater: z.number().int().nonnegative().default(0),
  /**
   * Sent although it looked like this other question: the asker was shown it
   * and chose to send their own. The lecturer sees the link; nothing else
   * changes - it still counts as the student's question.
   */
  similarToId: z.string().min(1).optional(),
  /** Whether that other question was asked in this session or by an earlier cohort. */
  similarSource: z.enum(['session', 'bank']).optional(),
  /** What judged them alike: a model reading the meaning, or the words alone. */
  similarCheckedBy: z.enum(['ai', 'words']).optional(),
  status: questionStatusSchema,
  answerText: z.string().max(4000).optional(),
  answeredByUid: z.string().optional(),
  answeredByName: z.string().optional(),
  answeredAt: z.string().optional(),
  /** Set when the answer came from the AI pass rather than from the room. */
  answeredByAi: z.boolean().default(false),
  /**
   * False when the AI said the case material does not contain the answer.
   * Kept and shown rather than hidden: "the case does not say" is itself
   * worth knowing, and it warns a reader not to treat the answer as sourced.
   */
  aiGroundedInCase: z.boolean().optional(),
  /** Aloud in the room or written in the app afterwards; absent means the room. */
  answerChannel: answerChannelSchema.optional(),
  /** How much of the group's answer came from the model; absent means none. */
  answerAiUse: answerAiUseSchema.optional(),
  aiSuggestion: aiSuggestionSchema.optional(),
  /** The answer the lecturer settled on: what the class and later cohorts read. */
  finalAnswer: z.string().max(4000).optional(),
  finalSource: z.enum(FINAL_ANSWER_SOURCES).optional(),
  finalizedByUid: z.string().optional(),
  finalizedByName: z.string().optional(),
  finalizedAt: z.string().optional(),
  /** Marked by the lecturer: a question worth reading again. */
  featuredQuestion: z.boolean().default(false),
  /** Marked by the lecturer: an answer worth reading again. */
  featuredAnswer: z.boolean().default(false),
});
export type ClassQuestion = z.infer<typeof classQuestionSchema>;

/** The lecturer settles an answer, and may mark the question or the answer. */
export const reviewQuestionSchema = z.object({
  questionId: z.string().min(1),
  /** The settled text; null takes a settled answer back. Absent leaves it alone. */
  finalAnswer: z
    .string({ error: 'errors.answerTooShort' })
    .trim()
    .min(10, 'errors.answerTooShort')
    .max(4000)
    .nullable()
    .optional(),
  featuredQuestion: z.boolean().optional(),
  featuredAnswer: z.boolean().optional(),
});
export type ReviewQuestionRequest = z.infer<typeof reviewQuestionSchema>;

/**
 * The answer a reader is given, and whose it is.
 *
 * The lecturer's settled answer wins; until there is one, the group's own
 * answer stands; an answer the model wrote before answers needed settling is
 * shown as the model's. An unsettled AI suggestion is never an answer.
 */
export function officialAnswer(
  question: ClassQuestion,
): { text: string; source: 'final' | 'group' | 'ai'; channel?: AnswerChannel } | null {
  if (question.finalAnswer) return { text: question.finalAnswer, source: 'final' };
  if (question.answerText && !question.answeredByAi) {
    return {
      text: question.answerText,
      source: 'group',
      channel: question.answerChannel ?? 'class',
    };
  }
  if (question.answerText) return { text: question.answerText, source: 'ai' };
  return null;
}

/**
 * A question as a student may receive it: the model's unsettled draft removed,
 * and the lecturer's note that it repeats another question - that note is for
 * the lecturer reading the wall, not for the class to judge a classmate by.
 */
export function withoutAiSuggestion(question: ClassQuestion): ClassQuestion {
  if (!question.aiSuggestion && !question.similarToId) return question;
  const {
    aiSuggestion: _dropped,
    similarToId: _similar,
    similarSource: _source,
    similarCheckedBy: _checked,
    ...rest
  } = question;
  return rest as ClassQuestion;
}

export const askQuestionSchema = z.object({
  category: questionCategorySchema,
  roleId: presentationRoleIdSchema.nullable().default(null),
  text: z
    .string({ error: 'errors.questionTooShort' })
    .trim()
    .min(10, 'errors.questionTooShort')
    .max(1000, 'errors.questionTooLong'),
  anonymousToClass: z.boolean().default(true),
  /** Set when the asker was shown a similar question and sent theirs anyway. */
  similarToId: z.string().min(1).max(200).optional(),
  similarSource: z.enum(['session', 'bank']).optional(),
  similarCheckedBy: z.enum(['ai', 'words']).optional(),
});
export type AskQuestionRequest = z.input<typeof askQuestionSchema>;

/** "Has this been asked already?" - asked before sending, never stored. */
export const checkQuestionSchema = z.object({
  text: z
    .string({ error: 'errors.questionTooShort' })
    .trim()
    .min(10, 'errors.questionTooShort')
    .max(1000, 'errors.questionTooLong'),
});

/** One question that looks like the one about to be sent, as the asker may see it. */
export interface SimilarQuestion {
  id: string;
  text: string;
  /** Asked in this presentation, or by an earlier cohort about the same case. */
  source: 'session' | 'bank';
  /** Interest so far, every cohort counted. */
  interest: number;
  /** The answer a reader is given, if there is one; never an unsettled AI draft. */
  answer: string | null;
  /** Whether this viewer has already marked it. */
  interested: boolean;
}

export interface SimilarityCheck {
  matches: SimilarQuestion[];
  /** One sentence suggesting a deeper angle, when a model was asked; else null. */
  deeperAngle: string | null;
  checkedBy: 'ai' | 'words';
}

export const answerQuestionSchema = z.object({
  questionId: z.string().min(1),
  answerText: z
    .string({ error: 'errors.answerTooShort' })
    .trim()
    .min(10, 'errors.answerTooShort')
    .max(4000),
  /**
   * The answering form says it put the model's suggestion in the box. A claim
   * only: the server compares the answer with the suggestion itself, so leaving
   * this out does not hide that the answer came from the model.
   */
  fromSuggestion: z.boolean().optional(),
});

/** Asking the model for one question's suggestion. */
export const suggestAnswerSchema = z.object({
  questionId: z.string().min(1),
});

/**
 * At or above this share of the answer's own word pairs found in the
 * suggestion, in the same order, the answer is the suggestion reworded.
 */
export const AI_EDITED_THRESHOLD = 0.6;
/** Below this many meaningful words an answer is too short to judge by its wording. */
export const AI_EDITED_MIN_WORDS = 8;

function wordPairs(words: readonly string[]): string[] {
  return words.slice(1).map((word, index) => `${words[index]} ${word}`);
}

/**
 * How much of an answer came from the suggestion the group was shown.
 *
 * Judged on the server from the texts themselves. The same text, spacing
 * aside, is the suggestion sent as it stood. A form that says it started from
 * the suggestion is believed. Otherwise the answer is read from its own side:
 * the share of its word pairs that the suggestion has in the same order. That
 * way a short answer in the group's own words, about the same case and so
 * naturally sharing the case's vocabulary, is not branded as the model's -
 * the label is read by the whole class beside a named student's answer.
 *
 * Only a suggestion the group was actually given counts; the caller passes
 * none otherwise.
 */
export function aiUseOf(
  answer: string,
  suggestion: string | null | undefined,
  fromSuggestion = false,
): AnswerAiUse {
  if (!suggestion) return 'none';
  const plain = (text: string) => text.replace(/\s+/g, ' ').trim();
  if (plain(answer) === plain(suggestion)) return 'verbatim';
  if (fromSuggestion) return 'edited';

  const words = contentWords(answer);
  if (words.length < AI_EDITED_MIN_WORDS) return 'none';
  const theirs = new Set(wordPairs(contentWords(suggestion)));
  const mine = wordPairs(words);
  const shared = mine.filter((pair) => theirs.has(pair)).length;
  return shared / mine.length >= AI_EDITED_THRESHOLD ? 'edited' : 'none';
}

/**
 * Whether the group was given this suggestion: one it asked for itself,
 * while the class allows the group to ask. The lecturer's suggestions - the
 * whole-session pass, or one drafted for settling - stay the lecturer's.
 */
export function suggestionForGroup(
  question: Pick<ClassQuestion, 'aiSuggestion'>,
  aiHelpOn: boolean,
): boolean {
  return aiHelpOn && question.aiSuggestion?.requestedBy === 'group';
}

/** How many questions a group answers aloud; the rest go to the bank. */
export const MAX_SELECTED_QUESTIONS = 3;

/**
 * Strips the asker's identity for reuse by a later cohort. A student of 2026
 * should not have their name read off a question by a class in 2030, but the
 * question itself is worth keeping.
 */
export function anonymiseForReuse(question: ClassQuestion): ClassQuestion {
  return {
    ...withoutAiSuggestion(question),
    askedByUid: 'anonymous',
    askedByName: 'Anonymous',
    askedByStudentId: 'anonymous',
    anonymousToClass: true,
  };
}

/** What a classmate is allowed to see of who asked. */
export function displayAsker(question: ClassQuestion, viewerIsStaff: boolean): string | null {
  if (viewerIsStaff) return question.askedByName;
  return question.anonymousToClass ? null : question.askedByName;
}

/**
 * What one viewer is allowed to receive of a question.
 *
 * Hiding the asker's name in the markup is not hiding it: the whole question
 * object reaches the browser. So the identity is removed on the server before
 * it is sent. The lecturer still sees who asked - the questions are part of
 * the individual mark - and a student always sees their own question, which is
 * how the form knows there is one to edit.
 */
export function redactForViewer(
  question: ClassQuestion,
  viewer: {
    uid: string;
    isStaff: boolean;
    /** A member of the group being asked: they answer, so they may draft from the model. */
    isPresenter?: boolean;
    /** The class lets the presenting group ask the model (its cap is above zero). */
    aiHelpOn?: boolean;
  },
): ClassQuestion {
  if (viewer.isStaff) return question;
  const redacted =
    question.askedByUid === viewer.uid
      ? withoutAiSuggestion(question)
      : !question.anonymousToClass
        ? { ...withoutAiSuggestion(question), askedByStudentId: 'hidden' }
        : anonymiseForReuse(question);
  // The presenting group keeps a suggestion it asked for itself - and nothing
  // else it was not already entitled to: the asker stays hidden, the
  // lecturer's note stays off, the lecturer's own drafts stay the lecturer's.
  return viewer.isPresenter && suggestionForGroup(question, viewer.aiHelpOn === true)
    ? { ...redacted, aiSuggestion: question.aiSuggestion }
    : redacted;
}

/** How many questions a "top" list holds: the session's, the class's, the case's. */
export const TOP_QUESTIONS = 10;

/**
 * Most important first: interest from every cohort, the questions found to ask
 * the same thing, the lecturer's mark. Ties keep a stable order.
 *
 * Ranked on the full questions, before any viewer's redaction: the links that
 * say "this repeats that" are taken off for students, and they still count.
 */
export function rankByImportance<T extends ClassQuestion>(questions: readonly T[]): T[] {
  const duplicates = duplicateCounts(questions);
  const weight = (question: ClassQuestion) =>
    questionImportance({
      upvotes: question.upvotes,
      interestLater: question.interestLater,
      duplicates: duplicates.get(question.id) ?? 0,
      featured: question.featuredQuestion,
    });
  return [...questions].sort((a, b) => weight(b) - weight(a) || a.id.localeCompare(b.id));
}

/** The ids of the most important questions, at most `TOP_QUESTIONS`. */
export function topQuestionIds(questions: readonly ClassQuestion[]): string[] {
  return rankByImportance(questions)
    .slice(0, TOP_QUESTIONS)
    .map((question) => question.id);
}

/**
 * The model's reading of a question wall, grouped into themes.
 *
 * A class of sixty asks sixty questions and half of them are the same question
 * in different words. Grouping them is what turns a wall into an agenda the
 * group can answer in ten minutes.
 *
 * The theme titles are written by the model, in the language the questions were
 * asked in, and stored as written. That is deliberate and it is not the thing
 * the bilingual rule forbids: a title here is *content*, of the same kind as a
 * student's question or a course learning outcome's name. Every label around it
 * - the headings, the counts, the buttons - stays a message key.
 */
export const questionClusterSchema = z.object({
  title: z.string().trim().min(1).max(120),
  questionIds: z.array(z.string().min(1)).min(1),
});
export type QuestionCluster = z.infer<typeof questionClusterSchema>;

export const questionClusterSetSchema = z.object({
  /** One per session, so the session id is the document id. */
  sessionId: z.string().min(1),
  classId: z.string().min(1),
  clusters: z.array(questionClusterSchema).max(10),
  /** Questions the model did not place anywhere, kept rather than hidden. */
  unclustered: z.array(z.string().min(1)).default([]),
  model: z.string().min(1),
  createdAt: z.string().min(1),
  requestedByUid: z.string().min(1),
});
export type QuestionClusterSet = z.infer<typeof questionClusterSetSchema>;

/**
 * Brings the model's grouping back inside the questions that actually exist.
 *
 * A model asked to group forty questions will now and then return an id it
 * invented, place one question in two themes, or quietly drop three. None of
 * that reaches the lecturer's screen: unknown ids are dropped, a question is
 * kept in the first theme that claims it, and whatever was left out is listed
 * as left out rather than disappearing.
 */
export function reconcileClusters(
  proposed: readonly { title: string; questionIds: readonly string[] }[],
  questionIds: readonly string[],
): { clusters: QuestionCluster[]; unclustered: string[] } {
  const known = new Set(questionIds);
  const placed = new Set<string>();
  const clusters: QuestionCluster[] = [];

  for (const cluster of proposed) {
    const title = cluster.title.trim().slice(0, 120);
    const ids = cluster.questionIds.filter((id) => known.has(id) && !placed.has(id));
    if (title.length === 0 || ids.length === 0) continue;

    for (const id of ids) placed.add(id);
    clusters.push({ title, questionIds: ids });
  }

  return {
    clusters: clusters.slice(0, 10),
    unclustered: questionIds.filter((id) => !placed.has(id)),
  };
}

const DAY_MS = 24 * 3600_000;

/**
 * How long a class keeps asking, and a group keeps answering, after the
 * presentation ends. Zero keeps the room's rule: questions close when the
 * session ends, and answers are not held to a date.
 */
export const afterClassQaSchema = z.object({
  askDays: z.number().int().min(0).max(14).default(0),
  answerDays: z.number().int().min(0).max(30).default(0),
  /**
   * How many suggestions the presenting group may ask the model for, per
   * presentation. Each costs a call against the month's budget; zero turns the
   * button off.
   */
  groupAiHelp: z.number().int().min(0).max(50).default(20),
});
export type AfterClassQa = z.infer<typeof afterClassQaSchema>;

interface SessionTimes {
  status: string;
  questionsOpen: boolean;
  endedAt?: string;
}

/** When asking closes after the session, if the class allows asking afterwards. */
export function questionsCloseAt(
  session: SessionTimes,
  policy: Pick<AfterClassQa, 'askDays' | 'answerDays'>,
): string | null {
  if (session.status !== 'completed' || !session.endedAt || policy.askDays <= 0) return null;
  const ended = Date.parse(session.endedAt);
  return Number.isNaN(ended) ? null : new Date(ended + policy.askDays * DAY_MS).toISOString();
}

/** Whether a student may ask (or edit) their question now, by the server clock. */
export function questionWindowOpen(
  session: SessionTimes,
  policy: Pick<AfterClassQa, 'askDays' | 'answerDays'>,
  nowMs: number,
): boolean {
  if (session.questionsOpen) return true;
  const closes = questionsCloseAt(session, policy);
  return closes !== null && nowMs <= Date.parse(closes);
}

/** When the presenting group's written answers are due, if the class set a date. */
export function answersDueAt(
  session: SessionTimes,
  policy: Pick<AfterClassQa, 'askDays' | 'answerDays'>,
): string | null {
  if (!session.endedAt || policy.answerDays <= 0) return null;
  const ended = Date.parse(session.endedAt);
  return Number.isNaN(ended) ? null : new Date(ended + policy.answerDays * DAY_MS).toISOString();
}

/** Whether the presenting group may still answer, by the server clock. */
export function answerWindowOpen(
  session: SessionTimes,
  policy: Pick<AfterClassQa, 'askDays' | 'answerDays'>,
  nowMs: number,
): boolean {
  if (session.status !== 'completed') return true;
  const due = answersDueAt(session, policy);
  return due === null || nowMs <= Date.parse(due);
}

/**
 * Where an answer was given. Once the session has ended, in the app. During
 * it, a question the group chose to answer aloud was answered in the room;
 * any other was typed into the app while the room went on.
 */
export function answerChannelFor(
  session: { status: string },
  question?: { status: string },
): AnswerChannel {
  if (session.status === 'completed') return 'app';
  return !question || question.status === 'selected' ? 'class' : 'app';
}

/**
 * What attendance is worth (điểm chuyên cần), set per class.
 *
 * For every presentation a student sat in the audience of, asking a question
 * earns `questionWeight` and scoring the group earns `reviewWeight`; the
 * share of what was possible, times ten, is the score. A question the lecturer
 * marked as worth reading again adds `featuredBonus`; being called on in
 * class and answering well adds `calledGoodBonus` (plan 14/12/2026). Both
 * only ever add: a student who could not answer, or was absent, loses
 * nothing beyond what the absence already cost. Never above ten.
 */
export const attendancePolicySchema = z.object({
  questionWeight: z.number().min(0).max(1).default(0.5),
  reviewWeight: z.number().min(0).max(1).default(0.5),
  featuredBonus: z.number().min(0).max(2).default(0.5),
  calledGoodBonus: z.number().min(0).max(2).default(0.5),
});
export type AttendancePolicy = z.infer<typeof attendancePolicySchema>;

export interface AttendanceSession {
  /** False for the session the student's own group presented. */
  eligible: boolean;
  asked: boolean;
  reviewed: boolean;
}

/** The attendance score out of ten, or null when there was nothing to attend yet. */
export function attendanceScore(
  sessions: readonly AttendanceSession[],
  featuredQuestions: number,
  policy: AttendancePolicy,
  /** Times the student was called on in class and answered well. */
  goodCalls = 0,
): number | null {
  const eligible = sessions.filter((session) => session.eligible);
  if (eligible.length === 0) return null;

  const weight = policy.questionWeight + policy.reviewWeight;
  const earned = eligible.reduce(
    (sum, session) =>
      sum +
      (session.asked ? policy.questionWeight : 0) +
      (session.reviewed ? policy.reviewWeight : 0),
    0,
  );
  const base = weight === 0 ? 0 : (10 * earned) / (weight * eligible.length);
  const score = Math.min(
    10,
    base + policy.featuredBonus * featuredQuestions + policy.calledGoodBonus * goodCalls,
  );
  return Math.round(score * 10) / 10;
}

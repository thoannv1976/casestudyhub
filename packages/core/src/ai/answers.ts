import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import {
  COLLECTIONS,
  currentAttachments,
  type AiProviderName,
  type ClassQuestion,
} from '@casestudyhub/shared';
import { getDb } from '../firebase/admin';
import { writeAuditLog } from '../audit/audit-log';
import { AppError } from '../errors';
import { getCase, readAttachment } from '../cases/cases';
import { getQuestion, listCaseQuestions, listSessionQuestions } from '../questions/questions';
import { getSession } from '../sessions/sessions';
import { gatherEvaluationSources } from './evaluation';
import { getAiProvider } from './gateway';
import type { SessionUser } from '../auth/types';
import type { AiFilePart } from './provider';

/**
 * Answering the whole question bank (SRS Module 12.5).
 *
 * This is the point of the question wall. A class of sixty asks sixty
 * questions about one case; the group answers two or three aloud and the rest
 * would otherwise be lost. Here they are answered against the case material
 * and kept with the case, so next year's class - and the year after - inherits
 * what this class wanted to know.
 *
 * The model *suggests*. Its answer is stored beside the question as a
 * suggestion, never as the answer: the lecturer reads it next to the group's
 * own answer, edits whichever is closer, and settles one (`reviewQuestion`).
 * What a student said stands untouched. The presenting group may ask for a
 * suggestion of its own, one question at a time and within a cap per
 * presentation (`suggestAnswer`); the rest of the class never receives one.
 */

const INLINE_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const MAX_INLINE_BYTES = 12 * 1024 * 1024;

/** How many questions go to the model at once. */
export const ANSWER_BATCH_SIZE = 10;

const SYSTEM_PROMPT = `You are writing a reference answer key for a university case study, to be read by students in later years.
Answer each question from the attached case material. Write for a student who has read the case but not the discussion.
Two to five sentences each: enough to be useful, short enough to read.
If the case material does not contain the answer, say plainly what is missing and what the reader would need to look up. Never invent a figure.
Answer only in the JSON shape you were given, in the same language as the question.`;

const answerResponseSchema = z.object({
  answers: z.array(
    z.object({
      questionId: z.string(),
      answer: z.string(),
      groundedInCase: z.boolean().default(true),
    }),
  ),
});

const ANSWER_RESPONSE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    answers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionId: { type: 'string' },
          answer: { type: 'string' },
          groundedInCase: { type: 'boolean' },
        },
        required: ['questionId', 'answer', 'groundedInCase'],
      },
    },
  },
  required: ['answers'],
};

export async function caseMaterial(caseStudyId: string): Promise<AiFilePart[]> {
  const caseStudy = await getCase(caseStudyId);
  if (!caseStudy) throw new AppError('NOT_FOUND', 'errors.caseNotFound');

  const files: AiFilePart[] = [];
  for (const attachment of currentAttachments(caseStudy.attachments)) {
    if (!INLINE_MIME_TYPES.has(attachment.contentType)) continue;
    const { body } = await readAttachment(caseStudyId, attachment.id);
    if (body.byteLength > MAX_INLINE_BYTES) continue;
    files.push({ mimeType: attachment.contentType, data: body.toString('base64') });
  }
  return files;
}

export interface AnswerBankResult {
  considered: number;
  /** Questions that received a suggestion in this pass. */
  answered: number;
  ungrounded: number;
  skipped: number;
  model: string;
  promptTokens: number;
  outputTokens: number;
}

/**
 * Questions the model should take on: every one without a settled answer and
 * without a suggestion yet - including those the group answered, so the
 * lecturer has both side by side when settling.
 */
export function questionsAwaitingAnswer(questions: readonly ClassQuestion[]): ClassQuestion[] {
  return questions.filter((question) => !question.finalAnswer && !question.aiSuggestion);
}

/**
 * The writing half, shared by the two things worth answering: a case study's
 * whole bank, and one presentation's questions.
 *
 * Kept as one implementation because the part that can go wrong - matching an
 * answer back to the question it was for, never overwriting what a student said
 * aloud, committing a batch that half failed - is the same either way.
 */
async function answerAll(
  actor: SessionUser,
  input: {
    all: readonly ClassQuestion[];
    files: AiFilePart[];
    limit?: number;
    auditTarget: string;
    classId?: string;
    provider?: AiProviderName;
  },
): Promise<AnswerBankResult> {
  const all = input.all;
  const pending = questionsAwaitingAnswer(all).slice(0, input.limit ?? all.length);

  if (pending.length === 0) {
    return {
      considered: all.length,
      answered: 0,
      ungrounded: 0,
      skipped: 0,
      model: '-',
      promptTokens: 0,
      outputTokens: 0,
    };
  }

  const files = input.files;
  if (files.length === 0) throw new AppError('POLICY_VIOLATION', 'errors.nothingToEvaluate');

  const provider = await getAiProvider(input.provider);
  const db = getDb();

  let answered = 0;
  let ungrounded = 0;
  let promptTokens = 0;
  let outputTokens = 0;

  // In batches, so one very large class does not become one very large prompt
  // and so a failure halfway through still leaves the earlier answers written.
  for (let start = 0; start < pending.length; start += ANSWER_BATCH_SIZE) {
    const batch = pending.slice(start, start + ANSWER_BATCH_SIZE);

    const result = await provider.generate({
      system: SYSTEM_PROMPT,
      prompt: [
        'Answer each of these questions about the attached case material.',
        'Return the same questionId you were given for each answer.',
        '',
        ...batch.map((question) => `${question.id} [${question.category}]: ${question.text}`),
      ].join('\n'),
      files,
      schema: answerResponseSchema,
      responseSchema: ANSWER_RESPONSE_JSON_SCHEMA,
      temperature: 0.3,
    });

    promptTokens += result.promptTokens;
    outputTokens += result.outputTokens;

    const byId = new Map(batch.map((question) => [question.id, question]));
    const writes = db.batch();
    let queued = 0;

    for (const entry of result.value.answers) {
      const question = byId.get(entry.questionId);
      if (!question) continue;
      const text = entry.answer.trim();
      if (text.length < 10) continue;

      // A suggestion only: the answer, the status and the checklist that
      // reads them are the group's and the lecturer's.
      writes.update(db.collection(COLLECTIONS.questions).doc(question.id), {
        aiSuggestion: {
          text: text.slice(0, 4000),
          groundedInCase: entry.groundedInCase,
          provider: provider.name,
          model: result.model,
          createdAt: new Date().toISOString(),
        },
        updatedAt: FieldValue.serverTimestamp(),
      });
      queued += 1;
      answered += 1;
      if (!entry.groundedInCase) ungrounded += 1;
    }

    if (queued > 0) await writes.commit();
  }

  await writeAuditLog({
    action: 'ai.answers_generated',
    actorUid: actor.uid,
    actorRole: actor.role,
    target: input.auditTarget,
    ...(input.classId ? { classId: input.classId } : {}),
    after: { suggested: answered, ungrounded, promptTokens, outputTokens, model: provider.model },
  });

  return {
    considered: all.length,
    answered,
    ungrounded,
    skipped: pending.length - answered,
    model: provider.model,
    promptTokens,
    outputTokens,
  };
}

/** Everything a class has ever asked about one case study. */
export async function answerQuestionBank(
  actor: SessionUser,
  caseStudyId: string,
  options: { limit?: number; provider?: AiProviderName } = {},
): Promise<AnswerBankResult> {
  return answerAll(actor, {
    all: await listCaseQuestions(caseStudyId),
    files: await caseMaterial(caseStudyId),
    limit: options.limit,
    auditTarget: `${COLLECTIONS.caseStudies}/${caseStudyId}`,
    provider: options.provider,
  });
}

/**
 * The questions of one presentation, answered from what that group handed in.
 *
 * This is the class group project's version of the bank. A project belongs to
 * one group, so there is nothing for a later cohort to inherit and nothing to
 * answer it from except the group's own deck and report - which is exactly what
 * `gatherEvaluationSources` collects for the marking screen.
 */
export async function answerSessionQuestions(
  actor: SessionUser,
  sessionId: string,
  options: { limit?: number; provider?: AiProviderName } = {},
): Promise<AnswerBankResult> {
  const session = await getSession(sessionId);
  if (!session) throw new AppError('NOT_FOUND', 'errors.sessionNotFound');

  return answerAll(actor, {
    all: await listSessionQuestions(sessionId),
    files: await sessionMaterial(session),
    limit: options.limit,
    auditTarget: `${COLLECTIONS.presentationSessions}/${sessionId}`,
    classId: session.classId,
    provider: options.provider,
  });
}

/**
 * What a presentation's questions are answered from. A case study is answered
 * from the case itself and from what the group made of it; the class project
 * only from what the group handed in.
 *
 * The evaluation sources already carry the case for a case study, so a file
 * read twice is sent once: every suggestion a group asks for is paid by the
 * size of what goes with it.
 */
async function sessionMaterial(session: {
  assignmentId: string;
  caseStudyId?: string | null;
}): Promise<AiFilePart[]> {
  const sources = await gatherEvaluationSources(session.assignmentId);
  const caseFiles = session.caseStudyId ? await caseMaterial(session.caseStudyId) : [];
  const seen = new Set<string>();
  return [...caseFiles, ...sources.files].filter((file) => {
    if (seen.has(file.data)) return false;
    seen.add(file.data);
    return true;
  });
}

function helpId(sessionId: string, groupId: string): string {
  return `${sessionId}__${groupId}`;
}

/** How many suggestions a presenting group has asked for in one presentation. */
export async function aiHelpUsed(sessionId: string, groupId: string): Promise<number> {
  const snapshot = await getDb()
    .collection(COLLECTIONS.aiAnswerHelp)
    .doc(helpId(sessionId, groupId))
    .get();
  const count = snapshot.get('count');
  return typeof count === 'number' ? count : 0;
}

export interface SuggestedAnswer {
  text: string;
  groundedInCase: boolean;
  model: string;
  /** The group's suggestions left in this presentation; null for the lecturer. */
  left: number | null;
}

/**
 * One question's suggestion, asked for by the lecturer or by the presenting
 * group. Stored beside the question like the whole-session pass, replacing
 * an earlier one: the newest is what both of them draft from.
 *
 * The group's requests are counted against the class's cap before the model
 * is called - in a transaction, so two members pressing at once cannot both
 * take the last one - and handed back if the call fails.
 */
export async function suggestAnswer(
  actor: SessionUser,
  questionIdValue: string,
  options: {
    provider?: AiProviderName;
    /** Set when the presenting group asks: its id and the class's cap. */
    group?: { groupId: string; limit: number };
  } = {},
): Promise<SuggestedAnswer> {
  const question = await getQuestion(questionIdValue);
  if (!question) throw new AppError('NOT_FOUND', 'errors.questionNotFound');
  const session = await getSession(question.sessionId);
  if (!session) throw new AppError('NOT_FOUND', 'errors.sessionNotFound');

  const db = getDb();
  const group = options.group;
  const counter = group
    ? db.collection(COLLECTIONS.aiAnswerHelp).doc(helpId(session.id, group.groupId))
    : null;

  let used = 0;
  if (group && counter) {
    used = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(counter);
      const count =
        typeof snapshot.get('count') === 'number' ? (snapshot.get('count') as number) : 0;
      if (count >= group.limit) {
        throw new AppError('POLICY_VIOLATION', 'errors.aiHelpUsedUp', {
          details: { limit: group.limit },
        });
      }
      transaction.set(
        counter,
        {
          sessionId: session.id,
          classId: session.classId,
          groupId: group.groupId,
          count: count + 1,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      return count + 1;
    });
  }

  try {
    // The provider first: a deployment with no model says so before any file
    // is read.
    const provider = await getAiProvider(options.provider);
    const files = await sessionMaterial(session);
    if (files.length === 0) throw new AppError('POLICY_VIOLATION', 'errors.nothingToEvaluate');

    const result = await provider.generate({
      system: SYSTEM_PROMPT,
      prompt: [
        'Answer this question about the attached case material.',
        'Return the same questionId you were given.',
        '',
        `${question.id} [${question.category}]: ${question.text}`,
      ].join('\n'),
      files,
      schema: answerResponseSchema,
      responseSchema: ANSWER_RESPONSE_JSON_SCHEMA,
      temperature: 0.3,
    });

    const entry =
      result.value.answers.find((answer) => answer.questionId === question.id) ??
      result.value.answers[0];
    const text = entry?.answer.trim() ?? '';
    if (!entry || text.length < 10) throw new AppError('INTERNAL', 'errors.aiNoSuggestion');

    const suggestion = {
      text: text.slice(0, 4000),
      groundedInCase: entry.groundedInCase,
      provider: provider.name,
      model: result.model,
      createdAt: new Date().toISOString(),
      requestedBy: group ? ('group' as const) : ('lecturer' as const),
    };
    await db.collection(COLLECTIONS.questions).doc(question.id).update({
      aiSuggestion: suggestion,
      updatedAt: FieldValue.serverTimestamp(),
    });

    await writeAuditLog({
      action: 'ai.answer_suggested',
      actorUid: actor.uid,
      actorRole: actor.role,
      target: `${COLLECTIONS.questions}/${question.id}`,
      classId: session.classId,
      after: {
        requestedBy: suggestion.requestedBy,
        grounded: entry.groundedInCase,
        model: result.model,
        promptTokens: result.promptTokens,
        outputTokens: result.outputTokens,
      },
    });

    return {
      text: suggestion.text,
      groundedInCase: suggestion.groundedInCase,
      model: suggestion.model,
      left: group ? Math.max(0, group.limit - used) : null,
    };
  } catch (error) {
    // A call that produced nothing is not one the group spent.
    if (counter) {
      await counter.update({ count: FieldValue.increment(-1) }).catch(() => undefined);
    }
    throw error;
  }
}

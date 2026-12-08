import { NextResponse, type NextRequest } from 'next/server';
import {
  AppError,
  assertCanReadCase,
  getCase,
  getQuestion,
  toggleUpvote,
} from '@casestudyhub/core';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

/**
 * "Quan tâm" on a question in a case's bank, from anyone who may read the
 * case - most often a student of a later cohort. Marking it again takes the
 * mark back. Whether it counts for the class that asked or for a later cohort
 * is decided by `toggleUpvote`, from the roster.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ caseId: string }> }) {
  try {
    const caller = await requireSessionUser();
    const { caseId } = await context.params;

    const caseStudy = await getCase(caseId);
    if (!caseStudy) throw new AppError('NOT_FOUND', 'errors.caseNotFound');
    await assertCanReadCase(caller, caseStudy);

    const body = (await request.json()) as Record<string, unknown>;
    const questionId = String(body.questionId ?? '');
    const question = await getQuestion(questionId);
    // A question id from another case is not a way into that case's bank.
    if (!question || question.caseStudyId !== caseId) {
      throw new AppError('NOT_FOUND', 'errors.questionNotFound');
    }

    return NextResponse.json({ interest: await toggleUpvote(caller, questionId, { via: 'bank' }) });
  } catch (error) {
    return respondWithError(error);
  }
}

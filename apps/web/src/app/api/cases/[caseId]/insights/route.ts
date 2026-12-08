import { NextResponse, type NextRequest } from 'next/server';
import { publishCaseInsightSchema } from '@casestudyhub/shared';
import {
  AiBudgetSpentError,
  AiNotConfiguredError,
  AiResponseError,
  AppError,
  assertCanReadCase,
  draftCaseInsight,
  getCase,
  getCaseInsightDraft,
  getUserProfile,
  listCaseInsights,
  publishCaseInsight,
  sharedCaseInsight,
} from '@casestudyhub/core';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import { requirePermission } from '@casestudyhub/core/auth/authorize';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';
// One read of the case and a hundred and fifty questions.
export const maxDuration = 300;

/**
 * A case's knowledge across cohorts. Staff read the draft and every version;
 * a student reads only what the newest shared version lets a later class see.
 */
export async function GET(_request: NextRequest, context: { params: Promise<{ caseId: string }> }) {
  try {
    const caller = await requireSessionUser();
    const { caseId } = await context.params;
    const caseStudy = await getCase(caseId);
    if (!caseStudy) throw new AppError('NOT_FOUND', 'errors.caseNotFound');
    await assertCanReadCase(caller, caseStudy);

    if (caller.role === 'admin' || caller.role === 'lecturer') {
      const [draft, versions] = await Promise.all([
        getCaseInsightDraft(caseId),
        listCaseInsights(caseId),
      ]);
      return NextResponse.json({ draft, versions });
    }
    return NextResponse.json({ shared: await sharedCaseInsight(caseId) });
  } catch (error) {
    return respondWithError(error);
  }
}

/** `draft`: the model reads and proposes. `publish`: the lecturer's version. */
export async function POST(request: NextRequest, context: { params: Promise<{ caseId: string }> }) {
  try {
    const actor = await requirePermission('case.upload');
    const { caseId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    if (body.action === 'draft') {
      return NextResponse.json({ draft: await draftCaseInsight(actor, caseId) });
    }
    if (body.action === 'publish') {
      const input = publishCaseInsightSchema.parse(body);
      const profile = await getUserProfile(actor.uid);
      const insight = await publishCaseInsight(
        actor,
        profile?.fullName ?? actor.email,
        caseId,
        input,
      );
      return NextResponse.json({ insight }, { status: 201 });
    }
    throw new AppError('VALIDATION_FAILED', 'errors.unknownKind');
  } catch (error) {
    if (error instanceof AiNotConfiguredError || error instanceof AiBudgetSpentError) {
      return respondWithError(new AppError('POLICY_VIOLATION', error.messageKey));
    }
    if (error instanceof AiResponseError) {
      console.error('AI response unusable:', error.message);
      return respondWithError(new AppError('INTERNAL', error.messageKey));
    }
    return respondWithError(error);
  }
}

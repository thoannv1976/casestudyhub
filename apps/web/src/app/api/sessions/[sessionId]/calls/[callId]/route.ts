import { NextResponse, type NextRequest } from 'next/server';
import { callActionSchema } from '@casestudyhub/shared';
import { AppError, actOnCall, assertCanManageClass, getSession } from '@casestudyhub/core';
import { requirePermission } from '@casestudyhub/core/auth/authorize';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

/**
 * What became of one call: how the student answered, absent (the next student
 * takes the same question), another question, or the call withdrawn.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string; callId: string }> },
) {
  try {
    const actor = await requirePermission('presentation.control');
    const { sessionId, callId } = await context.params;

    const session = await getSession(sessionId);
    if (!session) throw new AppError('NOT_FOUND', 'errors.sessionNotFound');
    await assertCanManageClass(actor, session.classId);

    const parsed = callActionSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      const key = parsed.error.issues[0]?.message;
      throw new AppError(
        'VALIDATION_FAILED',
        key?.startsWith('errors.') ? key : 'errors.validationFailed',
      );
    }
    const result = await actOnCall(actor, sessionId, callId, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return respondWithError(error);
  }
}

import { NextResponse, type NextRequest } from 'next/server';
import { drawCallRequestSchema } from '@casestudyhub/shared';
import { AppError, assertCanManageClass, drawCall, getSession } from '@casestudyhub/core';
import { requirePermission } from '@casestudyhub/core/auth/authorize';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

/**
 * Calls on a student of the class to answer one of its questions (plan
 * 14/12/2026). Drawn on the server and recorded, so the page that pressed the
 * button cannot steer who is called.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const actor = await requirePermission('presentation.control');
    const { sessionId } = await context.params;

    const session = await getSession(sessionId);
    if (!session) throw new AppError('NOT_FOUND', 'errors.sessionNotFound');
    await assertCanManageClass(actor, session.classId);

    const input = drawCallRequestSchema.parse(await request.json().catch(() => ({})));
    const call = await drawCall(actor, sessionId, input);
    return NextResponse.json({ call }, { status: 201 });
  } catch (error) {
    return respondWithError(error);
  }
}

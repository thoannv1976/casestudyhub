import { NextResponse, type NextRequest } from 'next/server';
import { AppError, assertCanManageClass, redrawPick } from '@casestudyhub/core';
import { requirePermission } from '@casestudyhub/core/auth/authorize';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

/**
 * Sends one drawn group back to the lot and draws another in its place. The
 * lecturer must say why; the reason is kept with the draw.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ classId: string; drawId: string }> },
) {
  try {
    const actor = await requirePermission('presentation.control');
    const { classId, drawId } = await context.params;
    await assertCanManageClass(actor, classId);

    const body = (await request.json().catch(() => null)) as {
      assignmentId?: unknown;
      reason?: unknown;
    } | null;
    if (typeof body?.assignmentId !== 'string' || !body.assignmentId) {
      throw new AppError('VALIDATION_FAILED', 'errors.drawPickNotFound');
    }
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!reason) throw new AppError('VALIDATION_FAILED', 'errors.redrawReasonRequired');
    if (reason.length > 300) throw new AppError('VALIDATION_FAILED', 'errors.redrawReasonTooLong');

    const draw = await redrawPick(actor, classId, drawId, body.assignmentId, reason);
    return NextResponse.json({ draw });
  } catch (error) {
    return respondWithError(error);
  }
}

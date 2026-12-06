import { NextResponse, type NextRequest } from 'next/server';
import { AppError, assertCanManageClass, assignClaimedCases } from '@casestudyhub/core';
import { requirePermission } from '@casestudyhub/core/auth/authorize';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

/**
 * Sets every group's chosen case with one class-wide deadline, for a class
 * that draws its presenting groups by lot. Pressing it again picks up groups
 * that chose since, and moves the deadline of the cases it set before.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ classId: string }> },
) {
  try {
    const actor = await requirePermission('assignment.manage');
    const { classId } = await context.params;
    await assertCanManageClass(actor, classId);

    const body = (await request.json().catch(() => null)) as { deadline?: unknown } | null;
    if (typeof body?.deadline !== 'string' || !body.deadline) {
      throw new AppError('VALIDATION_FAILED', 'errors.dateInvalid');
    }

    return NextResponse.json(await assignClaimedCases(actor, classId, body.deadline));
  } catch (error) {
    return respondWithError(error);
  }
}

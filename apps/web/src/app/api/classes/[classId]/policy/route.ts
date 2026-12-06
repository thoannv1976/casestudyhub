import { NextResponse, type NextRequest } from 'next/server';
import { AppError, assertCanManageClass, setClassPolicy } from '@casestudyhub/core';
import { requirePermission } from '@casestudyhub/core/auth/authorize';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

/** Moves the class onto another framework version, while no case is set yet. */
export async function PUT(request: NextRequest, context: { params: Promise<{ classId: string }> }) {
  try {
    const actor = await requirePermission('assignment.manage');
    const { classId } = await context.params;
    await assertCanManageClass(actor, classId);

    const body = (await request.json().catch(() => null)) as {
      policyId?: unknown;
      version?: unknown;
    } | null;
    if (
      typeof body?.policyId !== 'string' ||
      typeof body.version !== 'string' ||
      !body.policyId ||
      !body.version
    ) {
      throw new AppError('VALIDATION_FAILED', 'errors.validationFailed');
    }

    await setClassPolicy(actor, classId, body.policyId, body.version);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respondWithError(error);
  }
}

import { NextResponse, type NextRequest } from 'next/server';
import { drawRequestSchema } from '@casestudyhub/shared';
import { assertCanManageClass, drawPresenters, drawState } from '@casestudyhub/core';
import { requirePermission } from '@casestudyhub/core/auth/authorize';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

/** Where the class stands: the last draw, who has presented, who waits. */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ classId: string }> },
) {
  try {
    const actor = await requirePermission('presentation.control');
    const { classId } = await context.params;
    await assertCanManageClass(actor, classId);
    return NextResponse.json(await drawState(classId));
  } catch (error) {
    return respondWithError(error);
  }
}

/**
 * Draws the next one or two groups to present. The lot is drawn on the server
 * and recorded, so the page that pressed the button cannot steer it.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ classId: string }> },
) {
  try {
    const actor = await requirePermission('presentation.control');
    const { classId } = await context.params;
    await assertCanManageClass(actor, classId);

    const input = drawRequestSchema.parse(await request.json().catch(() => ({})));
    const draw = await drawPresenters(actor, classId, input);
    return NextResponse.json({ draw }, { status: 201 });
  } catch (error) {
    return respondWithError(error);
  }
}

import { NextResponse, type NextRequest } from 'next/server';
import { readSubmissionFile } from '@casestudyhub/core';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import { assertCanReadSubmission } from '@/lib/api/assignment-access';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

/**
 * Serves a submitted file to the group that handed it in, or to the staff
 * marking it. Nobody else, and no link that escapes the page.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ submissionId: string }> },
) {
  try {
    const caller = await requireSessionUser();
    const { submissionId } = await context.params;

    const { submission, body } = await readSubmissionFile(submissionId);
    await assertCanReadSubmission(caller, submission);

    // A PDF may be shown in the page - the presentation room shows the deck
    // to the class - and only a PDF: anything else still downloads.
    const inline =
      request.nextUrl.searchParams.get('inline') === '1' &&
      submission.contentType === 'application/pdf';

    return new NextResponse(new Uint8Array(body), {
      headers: {
        // A link never reaches here: \`readSubmissionFile\` refuses it first.
        'Content-Type': submission.contentType ?? 'application/octet-stream',
        'Content-Length': String(submission.sizeBytes),
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="v${submission.versionNumber}-${submission.fileName}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return respondWithError(error);
  }
}

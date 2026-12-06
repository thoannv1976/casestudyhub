import { NextResponse, type NextRequest } from 'next/server';
import { parseClassList } from '@casestudyhub/shared';
import {
  AppError,
  assertCanManageClass,
  getSystemSettings,
  importClassList,
} from '@casestudyhub/core';
import { requirePermission } from '@casestudyhub/core/auth/authorize';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';
// Ninety students means ninety accounts made one after another.
export const maxDuration = 300;

/**
 * Imports a class list: accounts, class membership, groups and cases.
 *
 * `?dryRun=1` writes nothing and says what would happen, line by line.
 * `?createAccounts=0` leaves students without an account as held places, the
 * way the roster import always worked. Temporary passwords come back only on
 * the real run, once.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ classId: string }> },
) {
  try {
    const actor = await requirePermission('class.manage');
    const { classId } = await context.params;
    await assertCanManageClass(actor, classId);

    const content = await request.text();
    const maxImportBytes = (await getSystemSettings()).maxImportKb * 1024;
    if (content.length > maxImportBytes) {
      throw new AppError('VALIDATION_FAILED', 'errors.importFileTooLarge');
    }

    const parsed = parseClassList(content);
    const dryRun = request.nextUrl.searchParams.get('dryRun') === '1';
    const createAccounts = request.nextUrl.searchParams.get('createAccounts') !== '0';

    if (parsed.rows.length === 0) {
      return NextResponse.json({
        dryRun: true,
        rows: [],
        problems: parsed.problems,
        groupsCreated: [],
        groupsResized: [],
        hasGroupColumn: parsed.hasGroupColumn,
        hasCaseColumn: parsed.hasCaseColumn,
      });
    }

    const outcome = await importClassList(actor, classId, parsed.rows, {
      dryRun,
      createAccounts,
    });

    return NextResponse.json({
      ...outcome,
      // Lines the file itself could not give, before any account was looked at.
      problems: [...parsed.problems, ...outcome.problems].sort((a, b) => a.line - b.line),
      hasGroupColumn: parsed.hasGroupColumn,
      hasCaseColumn: parsed.hasCaseColumn,
    });
  } catch (error) {
    return respondWithError(error);
  }
}

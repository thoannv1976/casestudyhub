import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  AppError,
  clientAddress,
  enforceRateLimit,
  requestPasswordReset,
} from '@casestudyhub/core';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

const requestSchema = z.object({
  identifier: z.string().trim().min(1, 'errors.validationFailed').max(254),
});

/**
 * "Forgot password": e-mails a reset link for a student code or an address.
 *
 * The answer is the same whether or not an account exists, so the form cannot
 * be used to find out who studies here.
 */
export async function POST(request: NextRequest) {
  try {
    const { identifier } = requestSchema.parse(await request.json());

    await enforceRateLimit({
      key: `password-reset:${clientAddress(request.headers)}`,
      max: 60,
      windowMs: 60 * 60 * 1000,
    });
    // Three a hour for one account: enough for a lost e-mail, too few to
    // flood somebody's inbox.
    await enforceRateLimit({
      key: `password-reset-for:${identifier.toLowerCase()}`,
      max: 3,
      windowMs: 60 * 60 * 1000,
    });

    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    if (!apiKey) throw new AppError('INTERNAL', 'errors.unexpected');

    await requestPasswordReset(identifier, apiKey);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respondWithError(error);
  }
}

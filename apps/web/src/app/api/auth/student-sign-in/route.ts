import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  AppError,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_MS,
  clientAddress,
  createSessionCookie,
  enforceRateLimit,
  signInWithStudentId,
} from '@casestudyhub/core';
import { secureCookieFlag } from '@/lib/api/cookies';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

const requestSchema = z.object({
  studentId: z.string().trim().min(1).max(32),
  password: z.string().min(1).max(256),
});

/**
 * Sign in with a student code instead of an e-mail address.
 *
 * Two limits, because a classroom shares one address: a whole class signing in
 * at nine o'clock comes from a single IP, so that limit is generous, and the
 * tight one is per student code - which is what somebody guessing passwords
 * would have to spend.
 */
export async function POST(request: NextRequest) {
  try {
    const input = requestSchema.parse(await request.json());

    await enforceRateLimit({
      key: `student-sign-in:${clientAddress(request.headers)}`,
      max: 300,
      windowMs: 15 * 60 * 1000,
    });
    await enforceRateLimit({
      key: `student-sign-in-code:${input.studentId.toUpperCase()}`,
      max: 10,
      windowMs: 15 * 60 * 1000,
    });

    // Written out in full so Next.js inlines the value at build time.
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    if (!apiKey) throw new AppError('INTERNAL', 'errors.unexpected');

    const idToken = await signInWithStudentId(input.studentId, input.password, apiKey);
    const cookie = await createSessionCookie(idToken);

    const response = NextResponse.json({ ok: true });
    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: cookie,
      httpOnly: true,
      secure: secureCookieFlag(),
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_MS / 1000,
    });
    return response;
  } catch (error) {
    if (error instanceof z.ZodError) {
      return respondWithError(new AppError('UNAUTHENTICATED', 'errors.wrongCredentials'));
    }
    return respondWithError(error);
  }
}

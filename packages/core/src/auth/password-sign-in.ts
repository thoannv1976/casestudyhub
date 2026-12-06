import { COLLECTIONS } from '@casestudyhub/shared';
import { getAdminAuth, getDb } from '../firebase/admin';
import { writeAuditLog } from '../audit/audit-log';
import { AppError } from '../errors';
import { studentIdKey } from '../users/registration';

/**
 * Signing in with a student code, and asking for a password-reset e-mail.
 *
 * A student given an account from the class list knows their student code
 * better than whichever address the faculty list holds for them. Firebase
 * signs in by e-mail only, so the code is turned into the address here, on
 * the server - never in the browser, where it would let anyone collect the
 * e-mail address behind every student code.
 *
 * That puts the password through this server, once, on its way to Firebase.
 * It is not logged, not stored and not kept in memory past the call. Signing
 * in with an e-mail address still goes straight from the browser to Firebase,
 * as before.
 */

const PUBLIC_ENDPOINT = 'https://identitytoolkit.googleapis.com/v1';

function identityToolkit(): string {
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  return emulator ? `http://${emulator}/identitytoolkit.googleapis.com/v1` : PUBLIC_ENDPOINT;
}

/** Addresses given to Moodle accounts that shared none: nothing to send to. */
function isUndeliverable(email: string): boolean {
  return email.endsWith('.invalid');
}

/** The e-mail address of the account holding a student code, if any. */
export async function emailOfStudentId(studentId: string): Promise<string | null> {
  const trimmed = studentId.trim();
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(trimmed)) return null;

  const index = await getDb()
    .collection(COLLECTIONS.studentIdIndex)
    .doc(studentIdKey(trimmed))
    .get();
  const uid = index.exists ? (index.get('uid') as string | undefined) : undefined;
  if (!uid) return null;

  try {
    return (await getAdminAuth().getUser(uid)).email ?? null;
  } catch {
    return null;
  }
}

/** The one refusal a wrong code and a wrong password share. */
const wrongCredentials = () => new AppError('UNAUTHENTICATED', 'errors.wrongCredentials');

/**
 * Checks a student code and password with Firebase and returns a fresh ID
 * token, which the caller exchanges for the session cookie exactly as a
 * browser sign-in does.
 */
export async function signInWithStudentId(
  studentId: string,
  password: string,
  apiKey: string,
): Promise<string> {
  const email = await emailOfStudentId(studentId);
  // Same answer as a wrong password: telling them apart would say which
  // student codes have accounts.
  if (!email || isUndeliverable(email) || !password) throw wrongCredentials();

  const response = await fetch(
    `${identityToolkit()}/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const body = (await response.json().catch(() => null)) as {
    idToken?: string;
    error?: { message?: string };
  } | null;

  if (response.ok && body?.idToken) return body.idToken;

  const reason = body?.error?.message ?? '';
  if (/USER_DISABLED/.test(reason)) throw new AppError('FORBIDDEN', 'errors.accountSuspended');
  if (/TOO_MANY_ATTEMPTS/.test(reason)) {
    throw new AppError('RATE_LIMITED', 'errors.tooManyAttempts');
  }
  if (/EMAIL_NOT_FOUND|INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS|INVALID_EMAIL/.test(reason)) {
    throw wrongCredentials();
  }
  console.error('Sign-in with a student code failed unexpectedly', {
    status: response.status,
    reason,
  });
  throw new AppError('INTERNAL', 'errors.unexpected');
}

/**
 * Asks Firebase to e-mail a password-reset link, for a student code or an
 * e-mail address.
 *
 * Says nothing about whether the account exists: the caller always answers
 * "if there is an account, a message is on its way". Accounts made from
 * Moodle without an address get nothing, quietly - there is nowhere to send it.
 *
 * Resetting this way also gives a Moodle-made account a password, so a
 * student who only ever came in through Moodle can sign in directly as well.
 */
export async function requestPasswordReset(identifier: string, apiKey: string): Promise<void> {
  const trimmed = identifier.trim();
  if (!trimmed) return;

  const email = trimmed.includes('@') ? trimmed.toLowerCase() : await emailOfStudentId(trimmed);
  if (!email || isUndeliverable(email)) return;

  let uid: string;
  let role: string | undefined;
  try {
    const user = await getAdminAuth().getUserByEmail(email);
    uid = user.uid;
    role = user.customClaims?.role as string | undefined;
  } catch {
    return;
  }

  const response = await fetch(
    `${identityToolkit()}/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestType: 'PASSWORD_RESET', email }),
    },
  );
  if (!response.ok) {
    const reason = await response.text().catch(() => '');
    console.error('Password reset e-mail was not sent', { status: response.status, reason });
    throw new AppError('INTERNAL', 'errors.unexpected');
  }

  await writeAuditLog({
    action: 'user.password_reset_requested',
    actorUid: uid,
    actorRole: role === 'admin' || role === 'lecturer' ? role : 'student',
    target: `${COLLECTIONS.users}/${uid}`,
  });
}

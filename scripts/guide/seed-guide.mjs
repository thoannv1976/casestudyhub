/**
 * Seeds the Firebase Emulator for the user guides: the first administrator
 * only. Everything else (the course, the lecturer, the cases, the class and
 * its students) is created through the interface by the guide flow, so the
 * guides photograph the same steps a real user takes.
 *
 * The password is a test value for the emulator, never a real account.
 */
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Refusing to seed: no emulator host set. This must never touch a real project.');
  process.exit(1);
}

const app = initializeApp({ projectId: 'demo-casestudyhub' }, 'guide-seed');
const auth = getAuth(app);
const db = getFirestore(app);

const ADMIN = { email: 'admin@demo.test', password: 'DemoAdmin2026', fullName: 'Platform Admin' };

const existing = await auth.getUserByEmail(ADMIN.email).catch(() => null);
if (existing) {
  console.log(`Administrator already seeded (${existing.uid})`);
  process.exit(0);
}

const record = await auth.createUser({
  email: ADMIN.email,
  password: ADMIN.password,
  displayName: ADMIN.fullName,
});
await auth.setCustomUserClaims(record.uid, { role: 'admin', preferredLanguage: 'en' });
await db.collection('users').doc(record.uid).set({
  uid: record.uid,
  fullName: ADMIN.fullName,
  email: ADMIN.email,
  globalRole: 'admin',
  preferredLanguage: 'en',
  status: 'active',
  createdAt: FieldValue.serverTimestamp(),
  updatedAt: FieldValue.serverTimestamp(),
});
console.log(`Seeded administrator ${ADMIN.email} (${record.uid})`);

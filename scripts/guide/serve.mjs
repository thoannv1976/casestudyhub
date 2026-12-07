/**
 * Runs the production build against the local Firebase Emulator, for the
 * guide walkthrough. The emulators must already be running
 * (firebase/firebase.local-test.json: Firestore on 8181).
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

const port = process.env.GUIDE_PORT ?? '3399';
const child = spawn(process.execPath, ['apps/web/.next/standalone/apps/web/server.js'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: port,
    HOSTNAME: '127.0.0.1',
    GOOGLE_CLOUD_PROJECT: 'demo-casestudyhub',
    FIREBASE_STORAGE_BUCKET: 'demo-casestudyhub.appspot.com',
    FIRESTORE_EMULATOR_HOST: '127.0.0.1:8181',
    FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
    STORAGE_EMULATOR_HOST: 'http://127.0.0.1:9199',
  },
});
child.on('exit', (code) => process.exit(code ?? 0));

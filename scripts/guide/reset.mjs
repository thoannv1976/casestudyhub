/**
 * Empties the local emulator (Firestore and Auth) so the guide flow can start
 * again from nothing. Refuses anything but the local emulator.
 */
const firestore = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8181';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
for (const host of [firestore, authHost]) {
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) {
    console.error(`Refusing to reset ${host}: not a local emulator.`);
    process.exit(1);
  }
}
const project = 'demo-casestudyhub';
const calls = [
  `http://${firestore}/emulator/v1/projects/${project}/databases/(default)/documents`,
  `http://${authHost}/emulator/v1/projects/${project}/accounts`,
];
for (const url of calls) {
  const response = await fetch(url, { method: 'DELETE' });
  console.log(`${response.status} DELETE ${url}`);
  if (!response.ok) process.exit(1);
}

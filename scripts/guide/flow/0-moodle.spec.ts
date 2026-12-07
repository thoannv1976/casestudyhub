import { test } from '@playwright/test';
import { shot } from './helpers';

/**
 * The university Moodle's public sign-in page, for the student guide. Only
 * looks: nothing is typed, nobody signs in.
 */
test('moodle sign-in page', async ({ page }) => {
  await page.goto('https://aiedu2026.com/login/index.php?lang=en', { waitUntil: 'networkidle' });
  await shot(page, 'm01-moodle-login', [
    {
      target: page.locator('#username'),
      note: 'Your Moodle username (the account your university gave you).',
    },
    { target: page.locator('#password'), note: 'Your Moodle password.' },
    { target: page.locator('#loginbtn'), note: 'Log in.' },
  ]);
});

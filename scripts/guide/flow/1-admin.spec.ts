import { expect, test } from '@playwright/test';
import { ADMIN, LECTURER, caption, expectSuccess, shot, signIn } from './helpers';

/** Admin: sign in, build the academic structure, create the lecturer, set the platform up. */
test('admin', async ({ page }) => {
  await page.goto('/en/login');
  await caption(page, 'Sign in as the administrator');
  await page.locator('#identifier').fill(ADMIN.email);
  await page.locator('#password').fill(ADMIN.password);
  await shot(page, 'a01-login', [
    { target: page.locator('#identifier'), note: 'Your e-mail address.' },
    { target: page.locator('#password'), note: 'Your password.' },
    { target: page.getByRole('button', { name: 'Sign in' }), note: 'Sign in.' },
  ]);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/dashboard');

  await caption(page, 'The Administration menu');
  await page.getByRole('link', { name: 'Administration' }).click();
  await page.waitForURL('**/admin');
  await shot(page, 'a02-admin-home', [
    {
      target: page.getByRole('link', { name: 'Administration' }),
      note: 'Administration menu: only administrators see it.',
    },
    {
      target: page.getByRole('link', { name: /^Users/ }),
      note: 'Users: lecturer, admin and student accounts.',
    },
    {
      target: page.getByRole('link', { name: /^Academic structure/ }),
      note: 'Academic structure: years, semesters, courses.',
    },
    {
      target: page.getByRole('link', { name: /^System/ }),
      note: 'System: figures, AI model and platform settings.',
    },
  ]);

  // --- Academic structure ---
  await caption(page, 'Academic structure: year, semester, course');
  await page.goto('/en/admin/academic');
  await page.locator('#yearName').fill('2026–2027');
  await page.locator('#startDate').fill('2026-09-01');
  await page.locator('#endDate').fill('2027-06-30');
  await shot(page, 'a03-academic-year', [
    { target: page.locator('#yearName'), note: 'Name of the academic year.' },
    { target: page.locator('#startDate'), note: 'First and last day of the year.' },
    { target: page.getByRole('button', { name: 'Add year' }), note: 'Add year.' },
  ]);
  await page.getByRole('button', { name: 'Add year' }).click();
  await expectSuccess(page, 'Academic year created');

  await page.locator('#semesterName').fill('Semester 1');
  await page.getByRole('button', { name: 'Add semester' }).click();
  await expectSuccess(page, 'Semester created');

  await page.locator('#courseCode').fill('ECOM');
  await page.locator('#courseName').fill('E-Commerce');
  await page.locator('#cloIds').fill('CLO1, CLO2, CLO3, CLO4');
  const courseLanguage = page
    .locator('form')
    .filter({ has: page.locator('#courseCode') })
    .locator('select')
    .last();
  await courseLanguage.selectOption('en');
  await shot(page, 'a04-academic-course', [
    { target: page.locator('#semesterName'), note: 'Semesters belong to the year above.' },
    { target: page.locator('#courseCode'), note: 'Course code and name.' },
    {
      target: page.locator('#cloIds'),
      note: 'Course learning outcomes (CLOs), separated by commas.',
    },
    { target: courseLanguage, note: 'Language the course is taught in.' },
    { target: page.getByRole('button', { name: 'Add course' }), note: 'Add course.' },
  ]);
  await page.getByRole('button', { name: 'Add course' }).click();
  await expectSuccess(page, 'Course created');
  await shot(page, 'a05-academic-done', [], { fullPage: true });

  // --- The lecturer's account ---
  await caption(page, 'Create the lecturer account');
  await page.goto('/en/admin/users');
  await page.locator('#staffName').fill(LECTURER.fullName);
  await page.locator('#staffEmail').fill(LECTURER.email);
  await page.locator('#staffRole').selectOption('lecturer');
  const staffLanguage = page
    .locator('form')
    .filter({ has: page.locator('#staffEmail') })
    .locator('select')
    .last();
  await staffLanguage.selectOption('en');
  await page.locator('#tempPassword').fill(LECTURER.temporaryPassword);
  await shot(page, 'a06-create-lecturer', [
    { target: page.locator('#staffName'), note: 'Full name.' },
    { target: page.locator('#staffEmail'), note: 'E-mail: this is what they sign in with.' },
    { target: page.locator('#staffRole'), note: 'Role: Lecturer, Administrator or Student.' },
    {
      target: staffLanguage,
      note: 'Language the person sees the app in (they can switch any time).',
    },
    {
      target: page.locator('#tempPassword'),
      note: 'A temporary password. They must change it at first sign-in.',
    },
    { target: page.getByRole('button', { name: 'Create account' }), note: 'Create account.' },
  ]);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expectSuccess(page, LECTURER.email);
  await expect(page.getByRole('cell', { name: LECTURER.email })).toBeVisible();
  await shot(page, 'a07-user-table', [
    {
      target: page.getByRole('row').filter({ hasText: LECTURER.email }),
      note: 'The new account in the user table: change role, reset password or suspend from here.',
    },
  ]);

  await caption(page, 'Create many accounts from a list');
  await shot(page, 'a08-bulk-accounts', [
    {
      target: page.locator('input[type="file"]').first(),
      note: 'Choose a CSV list (studentId, fullName, email).',
    },
    {
      target: page.getByRole('button', { name: 'Preview' }),
      note: 'Preview first: nothing is created yet.',
    },
    {
      target: page.getByRole('button', { name: 'Create these accounts' }),
      note: 'Then create. Each temporary password is shown once.',
    },
  ]);

  // --- System ---
  await caption(page, 'System: figures, AI model and settings');
  await page.goto('/en/admin/system');
  await shot(page, 'a09-system-figures', [
    {
      target: page.getByText('What the platform holds'),
      note: 'What the platform holds right now.',
    },
    {
      target: page.getByText('What the model has cost'),
      note: 'AI calls used this month, against the monthly limit.',
    },
  ]);
  await shot(page, 'a10-system-provider', [
    {
      target: page.getByText('Model provider', { exact: true }),
      note: 'Choose the AI provider: Gemini, OpenAI or Claude.',
    },
    {
      target: page.getByText('Model name', { exact: true }),
      note: 'The model name from that provider.',
    },
    {
      target: page.getByRole('button', { name: 'Save provider' }),
      note: 'Write a reason, then save.',
    },
  ]);
  await shot(page, 'a11-system-model', [
    { target: page.getByText('Not configured', { exact: true }), note: 'Whether the model is on.' },
    {
      target: page.getByRole('button', { name: 'Turn the model on' }),
      note: 'Turn the model on or off for everybody.',
    },
    {
      target: page.getByRole('button', { name: 'Test the model' }),
      note: 'Send one test question to check the key works.',
    },
  ]);
  await shot(page, 'a12-system-settings', [
    {
      target: page.getByText('Students may create their own account'),
      note: 'Open or close student self-registration.',
    },
    {
      target: page.getByText('Model calls per month'),
      note: 'Monthly AI call limit (0 stops all AI features).',
    },
    {
      target: page.getByRole('button', { name: 'Save settings' }),
      note: 'Every change needs a reason and is logged.',
    },
  ]);

  // --- Assessment framework ---
  await caption(page, 'The assessment frameworks');
  await page.goto('/en/framework');
  await shot(page, 'a13-framework', []);
});

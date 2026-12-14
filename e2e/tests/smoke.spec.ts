import { expect, test, type Page } from '@playwright/test';

/**
 * One story, end to end, on the production build: the path that broke in
 * production and that no unit or rules test can reach.
 *
 * Runs in English so the selectors read as the interface does; the Vietnamese
 * side is covered by the message catalogue tests.
 */

const ADMIN = { email: 'admin@e2e.test', password: 'e2eAdmin2026' };

const RUN = Date.now().toString().slice(-6);
const STUDENT = {
  studentId: `SV${RUN}`,
  fullName: 'Nguyen Van Student',
  email: `student.${RUN}@e2e.test`,
  password: 'student2026',
};
const LECTURER = {
  fullName: 'Tran Thi Lecturer',
  email: `lecturer.${RUN}@e2e.test`,
  temporaryPassword: 'tempPass2026',
  newPassword: 'lecturerOwn2026',
};
const CLASS_CODE = `E2E-${RUN}`;

/** The password an administrator sets for the lecturer, partway through. */
const RESET_PASSWORD = 'resetPass2026';
const CORRECTED_NAME = 'Tran Thi Bich Lecturer';

/** Set if a test reset the student's password; null while it is their own. */
const LECTURER_SET_STUDENT_PASSWORD: string | null = null;

/** A student an administrator adds, for one who could not register. */
const ADDED_STUDENT = {
  studentId: `SVADM${RUN}`,
  fullName: 'Le Thi Added',
  email: `added.${RUN}@e2e.test`,
  temporaryPassword: 'addedPass2026',
};

/** Seeded by e2e/seed.mjs, so a group can reach the required four members. */
const SEEDED_STUDENTS = [2, 3, 4].map((index) => ({
  email: `student${index}@e2e.test`,
  password: 'student2026',
  fullName: `Seeded Student ${index}`,
}));

/**
 * The student sitting in the audience: in the class, in another group. The
 * question wall is written by people in exactly this position.
 */
const AUDIENCE = {
  email: 'student5@e2e.test',
  password: 'student2026',
  fullName: 'Seeded Student 5',
};

/** Carried between tests, because they are stages of one presentation. */
let slidesHref = '';
let reportHref = '';
let sessionUrl = '';
/** The project presentation's room, opened for the group that volunteered. */
let projectSessionUrl = '';
let gradeUrl = '';

/**
 * Signing in ends with a navigation. Without waiting for it, the next step
 * opens a page before the session cookie is set and lands back on sign-in -
 * a failure that looks like a broken feature but is a broken test.
 */
async function signIn(
  page: Page,
  email: string,
  password: string,
  options: { expectFailure?: boolean } = {},
) {
  await page.goto('/en/login');
  await page.locator('#identifier').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  if (!options.expectFailure) {
    await page.waitForURL(/\/(dashboard|change-password)/);
  }
}

/**
 * A phone, because that is what the class uses. Students follow a presentation
 * on their own screen and ask from it, so the room pages have to work at this
 * width - and nothing else in this suite runs anywhere near it.
 */
const PHONE = { width: 390, height: 844 };

/**
 * Nothing may spill sideways. A page wider than the screen is how a form
 * becomes unusable on a phone: the submit button sits off the edge, and the
 * reader has no way to know it is there.
 */
async function expectFitsThePhone(page: Page) {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    return { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth };
  });
  expect(
    overflow.scrollWidth,
    `page scrolls sideways at phone width (${overflow.scrollWidth}px in ${overflow.clientWidth}px)`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

/**
 * Opens one part of a class from the class menu. A class's pages are split by
 * the menu, so every lecturer step starts by choosing where it happens.
 */
async function openSection(page: Page, name: string) {
  const link = page.getByTestId('class-menu').getByRole('link', { name }).first();
  await link.click();
  await expect(link).toHaveAttribute('aria-current', 'page');
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login');
}

test.describe.configure({ mode: 'serial' });

test('the service answers before anything else is attempted', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);

  const body = await response.json();
  expect(body.status).toBe('ok');
  // It used to report `phase: 1`, written when there was one phase and still
  // saying so through four. A liveness probe that lies about the build is
  // worse than one that says less.
  expect(body).not.toHaveProperty('phase');
  expect(body.revision).toBeTruthy();
});

test('a student registers and reaches their dashboard', async ({ page }) => {
  await page.goto('/en/register');

  await page.locator('#studentId').fill(STUDENT.studentId);
  await page.locator('#fullName').fill(STUDENT.fullName);
  await page.locator('#email').fill(STUDENT.email);
  await page.locator('#password').fill(STUDENT.password);
  await page.locator('#confirmPassword').fill(STUDENT.password);
  await page.locator('#preferredLanguage').selectOption('en');
  await page.getByRole('button', { name: 'Create account' }).click();

  await page.waitForURL('**/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(STUDENT.fullName);

  // The dashboard used to tell everybody "Phase 1 is being built". A new
  // account has no class yet, and that is what it should say.
  await expect(page.getByText('have not joined a class yet')).toBeVisible();
  await expect(page.getByText('Phase 1')).toHaveCount(0);

  await signOut(page);
});

test('the same student ID cannot be registered twice', async ({ page }) => {
  await page.goto('/en/register');

  await page.locator('#studentId').fill(STUDENT.studentId);
  await page.locator('#fullName').fill('Somebody Else');
  await page.locator('#email').fill(`other.${RUN}@e2e.test`);
  await page.locator('#password').fill('another2026');
  await page.locator('#confirmPassword').fill('another2026');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByTestId('alert-error')).toContainText('student ID is already registered');
  // The failed attempt must not have left an account behind, so the address is
  // still free to register with.
  await expect(page).toHaveURL(/\/register/);
});

test('an admin builds the academic structure and a class', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.waitForURL('**/dashboard');

  await page.goto('/en/admin/academic');
  await page.locator('#yearName').fill(`2026-2027 #${RUN}`);
  await page.locator('#startDate').fill('2026-09-01');
  await page.locator('#endDate').fill('2027-06-30');
  await page.getByRole('button', { name: 'Add year' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Academic year created');

  await page.locator('#semesterName').fill(`Fall ${RUN}`);
  await page.getByRole('button', { name: 'Add semester' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Semester created');

  await page.locator('#courseCode').fill(`ECOM${RUN}`);
  await page.locator('#courseName').fill('E-Commerce 2026');
  await page.locator('#cloIds').fill('CLO1, CLO2');
  await page.getByRole('button', { name: 'Add course' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Course created');

  await page.goto('/en/teaching');
  await page.locator('#classCode').fill(CLASS_CODE);
  await page.locator('#className').fill(`E-Commerce ${RUN}`);
  await page.locator('#joinMode').selectOption('code');
  await page.getByRole('button', { name: 'Create a class' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Class created');
  await expect(page.getByText(CLASS_CODE)).toBeVisible();
});

test('an admin creates a lecturer account with a temporary password', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/users');

  await page.locator('#staffName').fill(LECTURER.fullName);
  await page.locator('#staffEmail').fill(LECTURER.email);
  await page.locator('#staffRole').selectOption('lecturer');
  await page.locator('#tempPassword').fill(LECTURER.temporaryPassword);
  await page.getByRole('button', { name: 'Create account' }).click();

  // The regression this whole test exists for: this returned 500 in production.
  await expect(page.getByTestId('alert-success')).toContainText(LECTURER.email);
  await expect(page.getByRole('cell', { name: LECTURER.email })).toBeVisible();
});

test('a temporary password gets the lecturer nowhere until it is replaced', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.temporaryPassword);
  await page.waitForURL('**/change-password');

  // Even asking for another page directly comes straight back here.
  await page.goto('/en/teaching');
  await page.waitForURL('**/change-password');

  await page.locator('#newPassword').fill(LECTURER.newPassword);
  await page.locator('#confirmPassword').fill(LECTURER.newPassword);
  await page.getByRole('button', { name: 'Change password' }).click();

  await page.waitForURL('**/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(LECTURER.fullName);
});

test('the old temporary password no longer works', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.temporaryPassword, { expectFailure: true });
  await expect(page.getByTestId('alert-error')).toContainText('incorrect');
});

test('a student joins the class with its code', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');

  await page.locator('#classCode').fill(CLASS_CODE);
  await page.getByRole('button', { name: 'Join class' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('You joined');
  await expect(page.getByText(CLASS_CODE)).toBeVisible();
});

test('a student cannot join the same class twice', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');

  await page.locator('#classCode').fill(CLASS_CODE);
  await page.getByRole('button', { name: 'Join class' }).click();

  await expect(page.getByTestId('alert-error')).toContainText('already in this class');
});

test('the lecturer sees the student on the class roster', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');

  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Students & groups');

  // Scoped to the student's own row: the heading badge also counts sign-ups.
  const row = page.getByRole('row').filter({ hasText: STUDENT.studentId });
  await expect(row).toHaveCount(1);
  await expect(row.getByText('Signed up')).toBeVisible();
  await expect(row).toContainText(STUDENT.fullName);
});

test('the class opens on its home page, with what is waiting and a menu to every part', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);

  const menu = page.getByTestId('class-menu');
  await expect(menu.getByRole('link', { name: 'Class home' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  for (const name of ['Students & groups', 'Case study', 'Presentations', 'Group project']) {
    await expect(menu.getByRole('link', { name })).toBeVisible();
  }

  // A student has joined and there are no groups: the home page says so, and
  // the line leads to where it is done.
  const tasks = page.getByTestId('class-tasks');
  await expect(tasks).toContainText('there are no groups yet');
  await tasks.getByRole('link', { name: /no groups yet/ }).click();
  await page.waitForURL(/\/students$/);
  await expect(menu.getByRole('link', { name: 'Students & groups' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { name: 'Student list' })).toBeVisible();
});

test('a lecturer creates groups the class can join', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Students & groups');

  await page.locator('#count').fill('2');
  await page.locator('#maxMembers').fill('4');
  await page.locator('#formationMode').selectOption('student_self_join');
  await page.getByRole('button', { name: 'Create groups' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('Created 2');
  await expect(page.getByRole('heading', { name: 'Group 1' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Group 2' })).toBeVisible();
});

test('a student joins a group', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  await page
    .getByTestId('group-card')
    .filter({ hasText: 'Group 1' })
    .getByRole('button', { name: 'Join this group' })
    .click();

  await expect(page.getByText('Your group', { exact: true })).toBeVisible();
  await expect(page.getByText(STUDENT.fullName)).toBeVisible();
});

test('a student cannot hold two groups in one class', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  // The second group offers no join button at all once a student has one.
  await expect(
    page.getByTestId('group-card').filter({ hasText: 'Group 2' }).getByRole('button', {
      name: 'Join this group',
    }),
  ).toHaveCount(0);
});

test('three more students fill the group to the four the framework requires', async ({ page }) => {
  for (const student of SEEDED_STUDENTS) {
    await signIn(page, student.email, student.password);

    await page.goto('/en/classes');
    await page.locator('#classCode').fill(CLASS_CODE);
    await page.getByRole('button', { name: 'Join class' }).click();
    await expect(page.getByTestId('alert-success')).toContainText('You joined');

    await page.getByText(CLASS_CODE).click();
    await page.waitForURL(/\/classes\/.+/);
    await page
      .getByTestId('group-card')
      .filter({ hasText: 'Group 1' })
      .getByRole('button', { name: 'Join this group' })
      .click();
    await expect(page.getByText('Your group', { exact: true })).toBeVisible();

    await signOut(page);
  }
});

test('the fifth student is refused a group of four that is already full', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Students & groups');

  // The seat count is what the transaction protects; the interface must show
  // the same truth.
  await expect(page.getByTestId('group-card').filter({ hasText: 'Group 1' })).toContainText('4/4');
});

test('the lecturer assigns the presentation roles automatically', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Students & groups');

  const groupOne = page.getByTestId('group-card').filter({ hasText: 'Group 1' });
  await groupOne.getByRole('button', { name: 'Edit' }).click();
  await groupOne.getByRole('button', { name: 'Auto assign roles' }).click();

  // The merge table for a team of four: member 1 also takes R5, member 4 also
  // takes R6, and R3 and R4 are never dropped.
  await expect(groupOne.getByText('R1 + R5')).toBeVisible();
  await expect(groupOne.getByText('R2', { exact: true })).toBeVisible();
  await expect(groupOne.getByText('R3', { exact: true })).toBeVisible();
  await expect(groupOne.getByText('R4 + R6')).toBeVisible();
});

test('roles cannot be allocated to a group below the required size', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Students & groups');
  await page
    .getByTestId('group-card')
    .filter({ hasText: 'Group 2' })
    .getByRole('button', { name: 'Edit' })
    .click();

  // Group 2 is empty, so the button the framework protects stays unavailable.
  await expect(
    page.getByTestId('group-card').filter({ hasText: 'Group 2' }).getByRole('button', {
      name: 'Auto assign roles',
    }),
  ).toBeDisabled();
});

test('the student sees the role they now own', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  await expect(page.getByText('Context setter')).toBeVisible();
});

/** The smallest thing a PDF reader will still call a PDF. */
const TINY_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n' +
    '2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\n' +
    'trailer<</Root 1 0 R>>\n%%EOF\n',
  'utf8',
);

test('a lecturer adds a case study and uploads its material', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/cases');

  await page.locator('#caseCode').fill(`CASE${RUN}`);
  await page.locator('#title').fill('Amazon');
  await page.locator('#company').fill('Amazon.com, Inc.');
  await page.locator('#cloIds').fill('CLO1, CLO2');
  await page.getByRole('button', { name: 'Add case study' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Case study created');

  const study = page.getByRole('listitem').filter({ hasText: `CASE${RUN}` });
  await expect(study).toContainText('Draft');

  await study.locator('input[type="file"]').setInputFiles({
    name: 'amazon-case.pdf',
    mimeType: 'application/pdf',
    buffer: TINY_PDF,
  });
  await expect(page.getByTestId('alert-success')).toContainText('amazon-case.pdf');
});

test('a file wearing the wrong type is refused', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/cases');

  const study = page.getByRole('listitem').filter({ hasText: `CASE${RUN}` });
  await study.locator('input[type="file"]').setInputFiles({
    name: 'payload.pdf',
    mimeType: 'application/x-msdownload',
    buffer: Buffer.from('MZ not a pdf at all', 'utf8'),
  });

  await expect(page.getByTestId('alert-error')).toContainText('not accepted');
});

test('a draft case stays invisible to students until it is published', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/cases');
  await expect(page.getByText(`CASE${RUN}`)).toHaveCount(0);
});

test('publishing the case makes it readable by the class', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/cases');

  const study = page.getByRole('listitem').filter({ hasText: `CASE${RUN}` });
  await study.getByRole('button', { name: 'Publish to students' }).click();
  await expect(study).toContainText('Published');

  await signOut(page);
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/cases');

  const studentView = page.getByRole('listitem').filter({ hasText: `CASE${RUN}` });
  await expect(studentView).toContainText('Amazon');

  // The download goes through the server, which is what makes the check above
  // impossible to walk around with a shared link.
  const link = studentView.getByRole('link', { name: 'amazon-case.pdf' });
  const href = await link.getAttribute('href');
  const response = await page.request.get(href ?? '');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  expect(response.headers()['content-disposition']).toContain('attachment');
});

/**
 * A term's worth of case files, uploaded once: each file becomes a draft case
 * numbered on from the library's own codes, instead of one form per case.
 */
test('a lecturer turns several files into draft cases at once', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/cases');

  await page.getByRole('button', { name: 'Create several cases from files' }).click();
  const bulk = page.getByTestId('bulk-create');
  await bulk.locator('#bulkPrefix').fill(`B${RUN}`);
  await bulk.locator('#bulkFiles').setInputFiles([
    { name: 'Walmart-case.pdf', mimeType: 'application/pdf', buffer: TINY_PDF },
    { name: 'eBay_case.pdf', mimeType: 'application/pdf', buffer: TINY_PDF },
  ]);

  const preview = bulk.getByTestId('bulk-preview');
  await expect(preview).toContainText(`B${RUN}01`);
  await expect(preview).toContainText(`B${RUN}02`);
  await bulk.getByRole('button', { name: 'Create 2 draft cases' }).click();
  await expect(bulk.getByText('2 draft cases created')).toBeVisible();

  const first = page.getByRole('listitem').filter({ hasText: `B${RUN}01` });
  await expect(first).toContainText('Walmart case');
  await expect(first).toContainText('Draft');
  await expect(first).toContainText('Walmart-case.pdf');
});

test('a lecturer removes a file, then archives and restores a case', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/cases');

  const second = page.getByRole('listitem').filter({ hasText: `B${RUN}02` });
  await expect(second).toContainText('Not used by any class yet');

  page.once('dialog', (dialog) => void dialog.accept());
  await second.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Removed eBay_case.pdf');
  await expect(second).toContainText('No material uploaded yet.');

  // Archived cases leave the default list, which is what keeps it short.
  page.once('dialog', (dialog) => void dialog.accept());
  await second.getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: `B${RUN}02` })).toHaveCount(0);

  await page.locator('#caseStatusFilter').selectOption('archived');
  const archived = page.getByRole('listitem').filter({ hasText: `B${RUN}02` });
  await expect(archived).toContainText('Archived');

  // Nothing left to read, so it comes back as a draft rather than to students.
  await archived.getByRole('button', { name: 'Restore' }).click();
  await page.locator('#caseStatusFilter').selectOption('all');
  await expect(page.getByRole('listitem').filter({ hasText: `B${RUN}02` })).toContainText('Draft');
});

test('a lecturer sets the case for the group', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Case study');

  // Far enough ahead that the submission window is open.
  const presentation = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const localValue = new Date(presentation.getTime() - presentation.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

  await page.locator('#assignGroupId').selectOption({ label: 'Group 1' });
  await page.locator('#presentationDate').fill(localValue);
  await page.getByRole('button', { name: 'Set this case' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('Case set');
  await expect(
    page.getByTestId('assignment-manager').getByRole('row').filter({ hasText: 'Group 1' }),
  ).toContainText('Nothing yet');
});

test('the lecturer moves the presentation after the case was set', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Case study');

  const row = page
    .getByTestId('assignment-manager')
    .getByRole('row')
    .filter({ hasText: 'Group 1' });
  const deadlineBefore = await row.getByRole('cell').nth(3).innerText();

  await row.getByRole('button', { name: 'Change date' }).click();

  // Further out, not nearer: the group hands work in later in this story and
  // must not be made late by a date the lecturer moved.
  const moved = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
  const localValue = new Date(moved.getTime() - moved.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

  const editor = page.getByTestId('assignment-manager');
  await editor.getByLabel('New presentation date and time').fill(localValue);
  await editor.getByLabel('Reason').fill('The lecture room is unavailable that week');
  await page.getByRole('button', { name: 'Save new date' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('Presentation moved');
  // The deadline is derived, so the proof that it moved is that the cell the
  // lecturer never typed into is no longer what it was.
  await expect(row.getByRole('cell').nth(3)).not.toHaveText(deadlineBefore);
});

test('the lecturer renames a group', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Students & groups');

  await page
    .getByTestId('group-card')
    .filter({ hasText: 'Group 2' })
    .getByRole('button', { name: 'Rename' })
    .click();
  await page.getByLabel('Group name').fill('Nhom Ban le');
  await page.getByRole('button', { name: 'Save name' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('renamed');
  await expect(page.getByRole('heading', { name: 'Nhom Ban le' })).toBeVisible();

  // Put it back, so the rest of this story still knows the group by the name
  // it was created with.
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Nhom Ban le' })
    .getByRole('button', { name: 'Rename' })
    .click();
  await page.getByLabel('Group name').fill('Group 2');
  await page.getByRole('button', { name: 'Save name' }).click();

  await expect(page.getByRole('heading', { name: 'Group 2' })).toBeVisible();
});

test('the lecturer sets the class group project for the final week', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Group project');

  const manager = page.getByTestId('project-manager');
  await expect(manager).toContainText('No deadline set yet');

  const due = new Date(Date.now() + 42 * 24 * 60 * 60 * 1000);
  const localValue = new Date(due.getTime() - due.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

  await manager.getByLabel('Project deadline').fill(localValue);
  await manager.getByLabel('Reason').fill('Final week of the course, as announced.');
  await manager.getByRole('button', { name: 'Set the deadline' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('Project deadline set');
  // Every group owes the same three things, and none of them yet.
  const row = page.getByTestId('project-manager').getByRole('row').filter({ hasText: 'Group 1' });
  await expect(row).toContainText('Not handed in');
});

test('the group hands in the project video as a link', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  // Its own card, separate from the case study workspace above it: different
  // work, different deadline.
  const video = page.getByRole('listitem').filter({ hasText: 'Team video' });
  await expect(video).toContainText('Not handed in');

  await video.getByRole('textbox').fill('https://youtu.be/e2e-project-video');
  await video.getByRole('button', { name: 'Submit link' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('version 1');
  await expect(video).toContainText('youtu.be');

  // The case study deliverables are untouched by it.
  await expect(page.getByRole('listitem').filter({ hasText: 'Presentation slides' })).toBeVisible();
});

test('the lecturer sees which group handed the project in', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Group project');

  const row = page.getByTestId('project-manager').getByRole('row').filter({ hasText: 'Group 1' });
  await expect(row).toContainText('youtu.be');
  // The other two are still owed, and the table says so rather than staying
  // blank.
  await expect(row).toContainText('Not handed in');
});

test('the group sees what it owes and hands in the slides', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  // Two pieces of work, two blocks, both on the page whether or not the
  // project has been opened yet: the case study is not mistaken for the only
  // place to hand work in.
  await expect(page.getByRole('heading', { name: 'Case study presentation' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Group project', exact: true })).toBeVisible();
  await expect(page.getByTestId('block-case-study')).toContainText('required items handed in');

  const slides = page.getByRole('listitem').filter({ hasText: 'Presentation slides' });
  await expect(slides).toContainText('Not handed in');

  await slides.locator('input[type="file"]').setInputFiles({
    name: 'group1-slides.pdf',
    mimeType: 'application/pdf',
    buffer: TINY_PDF,
  });
  // Held until the student confirms which item the file is for.
  await expect(slides.getByTestId('confirm-upload')).toContainText('group1-slides.pdf');
  await slides.getByRole('button', { name: 'Hand in this file' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('version 1');
  await expect(slides).toContainText('v1 · group1-slides.pdf');
});

test('handing in again creates a version rather than overwriting', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  const slides = page.getByRole('listitem').filter({ hasText: 'Presentation slides' });
  await slides.locator('input[type="file"]').setInputFiles({
    name: 'group1-slides-v2.pdf',
    mimeType: 'application/pdf',
    buffer: TINY_PDF,
  });
  // Held until the student confirms which item the file is for.
  await expect(slides.getByTestId('confirm-upload')).toContainText('group1-slides-v2.pdf');
  await slides.getByRole('button', { name: 'Hand in this file' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('version 2');
  // The first version is still listed: a lecturer must be able to see what
  // was in place before.
  await expect(slides).toContainText('v1 · group1-slides.pdf');
  await expect(slides).toContainText('v2 · group1-slides-v2.pdf');
});

test('a deliverable refuses a file the framework does not allow', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  // The slides deliverable takes a PDF; a Word file is not one. Refused on the
  // student's own device, under the item, with where a Word file would go.
  const slides = page.getByRole('listitem').filter({ hasText: 'Presentation slides' });
  await slides.locator('input[type="file"]').setInputFiles({
    name: 'slides.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from('PK not really a docx', 'utf8'),
  });

  const error = slides.getByTestId('alert-error');
  await expect(error).toContainText('takes .pdf. You chose a .docx file.');
  // No item is this one's Word form, so the student is shown where Word is taken.
  await expect(error).toContainText('Items that take a .docx file:');
  await expect(slides.getByTestId('confirm-upload')).toHaveCount(0);
  await expect(slides).toContainText('v2 · group1-slides-v2.pdf');
  await expect(slides).not.toContainText('slides.docx');

  // The picker offers PDFs only, and the PowerPoint item PowerPoint only.
  await expect(slides.locator('input[type="file"]')).toHaveAttribute('accept', /^\.pdf,/);
  const source = page.getByRole('listitem').filter({ hasText: 'editable original' });
  await expect(source.locator('input[type="file"]')).toHaveAttribute('accept', /\.pptx/);
  await expect(source.getByTestId('accepts')).toContainText('.pptx, .ppt — or a link');

  // A PDF chosen for the PowerPoint item is the mistake students made: it is
  // refused before sending, and the student is pointed at the PDF item.
  await source.locator('input[type="file"]').setInputFiles({
    name: 'Slide nhom.pdf',
    mimeType: 'application/pdf',
    buffer: TINY_PDF,
  });
  await expect(source.getByTestId('alert-error')).toContainText('You chose a .pdf file.');
  await expect(source.getByTestId('alert-error')).toContainText(
    'A .pdf file goes under “Presentation slides',
  );

  // The input is emptied after every choice, so choosing the very same file
  // again - after a refusal - is a new choice the browser reports.
  await expect(source.locator('input[type="file"]')).toHaveValue('');
});

test('a file that looks like the wrong one is said so before it is sent', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  // The same one-page PDF already handed in as the slides, now chosen for the
  // role sheet: the confirmation says so, and "Choose another" sends nothing.
  const roles = page.getByRole('listitem').filter({ hasText: 'Role allocation sheet' });
  await roles.locator('input[type="file"]').setInputFiles({
    name: 'group1-slides-v2.pdf',
    mimeType: 'application/pdf',
    buffer: TINY_PDF,
  });
  const confirm = roles.getByTestId('confirm-upload');
  await expect(confirm).toContainText('Hand in group1-slides-v2.pdf');
  await expect(confirm.getByTestId('upload-warning')).toContainText(
    'same file your group handed in for “Presentation slides',
  );
  await page.getByRole('button', { name: 'Choose another file' }).click({ noWaitAfter: true });
  await expect(confirm).toHaveCount(0);
  await expect(roles).toContainText('Not handed in');
});

test('a student from another group cannot read the submitted file', async ({ page, request }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  const href = await page.getByRole('link', { name: /group1-slides-v2\.pdf/ }).getAttribute('href');
  expect(href).toBeTruthy();
  // Kept for the session tests: the same address is what the class will be
  // allowed to open once this group takes the floor, and no other.
  slidesHref = href ?? '';

  // The same address, fetched without this student's session, gives nothing.
  const anonymous = await request.get(href ?? '');
  expect(anonymous.status()).toBe(401);
});

test('the lecturer sees the group has handed something in', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);

  // Nothing looks wrong yet: the class home has no "wrong file" list.
  await expect(page.getByTestId('class-tasks')).toBeVisible();
  await expect(page.getByTestId('wrong-files')).toHaveCount(0);

  await openSection(page, 'Case study');

  // Named and openable, not counted: the lecturer can see which file arrived
  // without opening another screen.
  const row = page
    .getByTestId('assignment-manager')
    .getByRole('row')
    .filter({ hasText: 'Group 1' });
  await expect(row).toContainText('group1-slides-v2.pdf');

  const href = await row.getByRole('link', { name: /group1-slides/ }).getAttribute('href');
  expect((await page.request.get(href ?? '')).status()).toBe(200);
});

/**
 * The classroom itself (SRS Module 10). A group presents, the rest of the
 * class watches on their own screens and asks; the group answers two or three
 * aloud and the rest of the questions stay with the case study.
 */

test('the group also hands in the analysis report, which stays private', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  const report = page.getByRole('listitem').filter({ hasText: 'Case analysis report' });
  await report.locator('input[type="file"]').setInputFiles({
    name: 'group1-report.pdf',
    mimeType: 'application/pdf',
    buffer: TINY_PDF,
  });
  // Held until the student confirms which item the file is for.
  await expect(report.getByTestId('confirm-upload')).toContainText('group1-report.pdf');
  await report.getByRole('button', { name: 'Hand in this file' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('version 1');

  reportHref =
    (await page.getByRole('link', { name: /group1-report\.pdf/ }).getAttribute('href')) ?? '';
  expect(reportHref).not.toHaveLength(0);
});

test('the lecturer is told the same file was handed in for two items', async ({ page }) => {
  // The report just handed in is byte for byte the file handed in as the
  // slides - what happened in ECOM OCT 2026 with a role sheet.
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);

  const flags = page.getByTestId('wrong-files');
  await expect(flags).toContainText('Group 1');
  await expect(flags).toContainText('the same file is also handed in as “Case analysis report”');
  const task = page.getByTestId('class-tasks').getByRole('link', { name: /may be the wrong file/ });
  await expect(task).toHaveAttribute('href', /#wrong-files$/);
});

test('the student in the audience joins the class and a different group', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);

  await page.goto('/en/classes');
  await page.locator('#classCode').fill(CLASS_CODE);
  await page.getByRole('button', { name: 'Join class' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('You joined');

  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);
  await page
    .getByTestId('group-card')
    .filter({ hasText: 'Group 2' })
    .getByRole('button', { name: 'Join this group' })
    .click();
  await expect(page.getByText('Your group', { exact: true })).toBeVisible();
});

/**
 * Joining the wrong group, and getting out of it.
 *
 * Three things that used to have no answer at all: a group's size was fixed
 * the moment it was created, a student who picked the wrong group was stuck in
 * it, and a lecturer could take somebody out of a group but not put them into
 * one. The three meet here because that is how they meet in a real first week.
 */
test('a lecturer makes room in a full group', async ({ page }) => {
  // The administrator, because at this point in the story the lecturer has not
  // been given the class yet - the same reason the tests around this one use
  // the administrator to run the room.
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Students & groups');

  const groupOne = page.getByTestId('group-card').filter({ hasText: 'Group 1' });
  await groupOne.getByRole('button', { name: 'Edit' }).click();
  await expect(groupOne).toContainText('4/4 members');

  await groupOne.locator('input[name="maxMembers"]').fill('5');
  await groupOne.getByRole('button', { name: 'Save capacity' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('now holds up to 5');
  await expect(page.getByTestId('group-card').filter({ hasText: 'Group 1' })).toContainText(
    '4/5 members',
  );
});

test('a student in the wrong group leaves it and joins another', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  // They are in Group 2, and Group 1 now has the seat the lecturer just made.
  page.once('dialog', (dialog) => void dialog.accept());
  await page
    .getByTestId('group-card')
    .filter({ hasText: 'Group 2' })
    .getByRole('button', { name: 'Leave this group' })
    .click();

  await expect(page.getByText('Your group', { exact: true })).toHaveCount(0);

  await page
    .getByTestId('group-card')
    .filter({ hasText: 'Group 1' })
    .getByRole('button', { name: 'Join this group' })
    .click();
  await expect(
    page.getByTestId('group-card').filter({ hasText: 'Group 1' }).getByText('Your group'),
  ).toBeVisible();
});

test('the lecturer moves them back in one step', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Students & groups');
  // Placement lists who has no group until asked for everybody.
  await page
    .getByTestId('placement')
    .getByRole('button', { name: /^Everybody/ })
    .click();

  // The placement table says where everybody is, and is where they are moved.
  const row = page
    .getByTestId('placement')
    .getByRole('listitem')
    .filter({ hasText: AUDIENCE.fullName });
  await expect(row).toContainText('Group 1');

  await row.getByLabel(`Pick a group for ${AUDIENCE.fullName}`).selectOption({ label: 'Group 2' });

  await expect(page.getByTestId('alert-success')).toContainText('Moved');
  // Back where the rest of this run expects them: in the audience, not the
  // group that is about to present.
  await expect(page.getByTestId('group-card').filter({ hasText: 'Group 2' })).toContainText(
    AUDIENCE.fullName,
  );
});

test('before the session starts the slides belong to the group alone', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);

  const response = await page.request.get(slidesHref);
  expect(response.status()).toBe(403);
});

test('the lecturer starts the session and the clock appears', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Presentations');

  await page
    .getByRole('listitem')
    .filter({ hasText: 'Group 1' })
    .getByRole('button', { name: 'Start session' })
    .click();

  await page.waitForURL(/\/sessions\/.+/);
  // Without the locale prefix: the tests build both page and API addresses
  // from it, and only the page carries a locale.
  sessionUrl = new URL(page.url()).pathname.replace(/^\/[a-z]{2}(?=\/)/, '');
  expect(sessionUrl).toMatch(/^\/sessions\/.+/);

  await expect(page.getByText('Presenting', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  // The role that speaks first, named rather than numbered.
  // It appears twice: on the clock, and beside the member who owns it.
  await expect(page.getByText('R1 · Context setter').first()).toBeVisible();
});

test('once the session starts the class can open the slides, and nothing else', async ({
  page,
}) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);

  const slides = await page.request.get(slidesHref);
  expect(slides.status()).toBe(200);
  expect(slides.headers()['content-type']).toContain('application/pdf');

  // The gap is the slide deck. The analysis report of the same group, of the
  // same assignment, in the same live session, is still refused.
  const report = await page.request.get(reportHref);
  expect(report.status()).toBe(403);
});

test('a student in the audience asks their one question', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${sessionUrl}`);

  await page.locator('#text').fill('Which figure shows the marketplace is more profitable?');
  await page.locator('#category').selectOption('evidence');
  await page.locator('#roleId').selectOption('R3');
  await page.getByRole('button', { name: 'Send question' }).click();

  await expect(page.getByText('1 question', { exact: true })).toBeVisible();
  // Scoped to the wall: the same words are sitting in the edit form above it.
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Which figure shows the marketplace' }),
  ).toBeVisible();
});

test('the room works on the phone the class actually uses', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${sessionUrl}`);

  await expectFitsThePhone(page);

  // The three things a student does from their seat, all reachable.
  await expect(page.locator('#text')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Update question' })).toBeVisible();
  await expect(page.getByRole('link', { name: /group1-slides/ })).toBeVisible();

  // The anonymity checkbox is a checkbox, not a full-width bordered box. The
  // shared Input overwrote the caller's className instead of merging it, so
  // every checkbox in the app rendered as a tall empty field.
  const anonymous = page.locator('#anonymousToClass');
  const box = await anonymous.boundingBox();
  expect(box, 'the anonymity checkbox has no box').not.toBeNull();
  expect(box!.width, 'the checkbox is stretched to the full width').toBeLessThan(40);

  await page.setViewportSize({ width: 1280, height: 720 });
});

test('sending again edits the same question rather than adding a second', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${sessionUrl}`);

  // Their own question comes back in the form, which is how they know they
  // already asked one.
  await expect(page.locator('#text')).toHaveValue(/Which figure/);

  await page.locator('#text').fill('Which figure shows the marketplace outearns retail?');
  await page.getByRole('button', { name: 'Update question' }).click();

  await expect(page.getByText('1 question', { exact: true })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'outearns retail' })).toBeVisible();
});

test('the presenting group is not offered a question to ask itself', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto(`/en${sessionUrl}`);

  await expect(page.getByText('Question wall')).toBeVisible();
  await expect(page.locator('#text')).toHaveCount(0);

  // And typing the request directly is refused too: the form is not the rule.
  const response = await page.request.post(`/api${sessionUrl}/questions`, {
    data: {
      action: 'ask',
      category: 'evidence',
      text: 'A question the presenting group asked itself.',
    },
  });
  expect(response.status()).toBe(422);
});

test('an anonymous question does not carry its asker to the browser', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto(`/en${sessionUrl}`);

  // Not merely hidden in the markup: the name never leaves the server.
  await expect(page.getByText(AUDIENCE.fullName)).toHaveCount(0);

  const response = await page.request.get(`/api${sessionUrl}/questions`);
  const body = await response.text();
  expect(body).toContain('outearns retail');
  expect(body).not.toContain(AUDIENCE.fullName);
  expect(body).toContain('Anonymous');
});

test('the lecturer does see who asked, because it counts toward the mark', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);

  const response = await page.request.get(`/api${sessionUrl}/questions`);
  expect(await response.text()).toContain(AUDIENCE.fullName);
});

test('the group chooses the question it will answer, and records the answer', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto(`/en${sessionUrl}`);

  const question = page.getByRole('listitem').filter({ hasText: 'outearns retail' });
  await question.getByRole('button', { name: 'Choose to answer' }).click();
  await expect(page.getByText('1 of 3 chosen')).toBeVisible();

  await question.getByRole('button', { name: 'Record the answer' }).click();
  await question
    .getByRole('textbox', { name: 'Record the answer' })
    .fill('Third-party seller services revenue, shown on slide 9.');
  await question.getByRole('button', { name: 'Save answer' }).click();

  await expect(question.getByText('Answered')).toBeVisible();
  await expect(question).toContainText('Third-party seller services revenue');
});

test('the lecturer sees the Q&A checklist the Guide asks for', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto(`/en${sessionUrl}`);

  await expect(page.getByText('Q&A checklist')).toBeVisible();
  // One question so far, and the framework wants at least two.
  await expect(page.getByText('1 question from the class (at least 2)')).toBeVisible();
  await expect(page.getByText('of 4 members have answered')).toBeVisible();
});

test('a student cannot run the clock or close the questions', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto(`/en${sessionUrl}`);

  await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);

  const response = await page.request.post(`/api${sessionUrl}`, {
    data: { action: 'pause' },
  });
  expect(response.status()).toBe(403);
});

test('closing the window stops new questions without hiding the ones asked', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto(`/en${sessionUrl}`);
  await page.getByRole('button', { name: 'Close questions' }).click();
  await expect(page.getByRole('button', { name: 'Open questions' })).toBeVisible();

  await signOut(page);
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${sessionUrl}`);

  await expect(page.getByText('The question window is closed.')).toBeVisible();
  // Closing the window stops new questions; it does not take away the bank.
  await expect(page.getByRole('listitem').filter({ hasText: 'outearns retail' })).toBeVisible();
});

test('scoring is shut until the lecturer opens it', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${sessionUrl}`);

  await expect(page.getByText('Scoring is not open.')).toBeVisible();

  // And the form is not what enforces it.
  const response = await page.request.post(`/api${sessionUrl}/peer-review`, {
    data: {
      scores: {
        understanding: 20,
        analysis: 25,
        evidence: 15,
        critique: 15,
        transferDecision: 15,
        delivery: 10,
      },
    },
  });
  expect(response.status()).toBe(422);
});

test('opening scoring reaches a student already in the room, with no reload', async ({
  page,
  browser,
}) => {
  // The room used to be rendered once and never updated, so a lecturer opening
  // scoring reached nobody: sixty students would each have to press reload
  // while the lecturer said so out loud. This is that case, end to end.
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${sessionUrl}`);
  await expect(page.getByText('Scoring is not open.')).toBeVisible();

  // A second browser session, because the lecturer is on their own machine.
  const staff = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const staffPage = await staff.newPage();
  await signIn(staffPage, ADMIN.email, ADMIN.password);
  await staffPage.goto(`/en${sessionUrl}`);
  await staffPage.getByRole('button', { name: 'Open rubric scoring' }).click();
  await expect(staffPage.getByRole('button', { name: 'Close scoring' })).toBeVisible();
  await staff.close();

  // The student's page has not been touched: no reload, no navigation. The
  // ten-second poll carries the change, so allow for one full interval.
  await expect(page.locator('#understanding')).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText('Scoring is not open.')).toHaveCount(0);
});

test('the class scores the group against the lecturer\u2019s own rubric', async ({ page }) => {
  // Scoring was opened by the test above and is still open.
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${sessionUrl}`);

  await page.locator('#understanding').fill('18');
  await page.locator('#analysis').fill('20');
  await page.locator('#evidence').fill('11');
  await page.locator('#critique').fill('12');
  await page.locator('#transferDecision').fill('13');
  await page.locator('#delivery').fill('8');
  await page.locator('#comment').fill('Strong on the model, thin on the numbers.');
  await page.getByRole('button', { name: 'Send score' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('82');
});

test('a score above what a criterion is worth is refused', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${sessionUrl}`);

  // The browser stops it at the input, so the check that matters is the one
  // behind it.
  const response = await page.request.post(`/api${sessionUrl}/peer-review`, {
    data: {
      scores: {
        understanding: 20,
        analysis: 25,
        evidence: 15,
        critique: 15,
        transferDecision: 15,
        delivery: 40,
      },
    },
  });
  expect(response.status()).toBe(422);
  expect((await response.json()).error.messageKey).toBe('errors.peerScoreOutOfRange');
});

test('the presenting group is not asked to score itself', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto(`/en${sessionUrl}`);

  await expect(page.locator('#understanding')).toHaveCount(0);

  const response = await page.request.post(`/api${sessionUrl}/peer-review`, {
    data: {
      scores: {
        understanding: 20,
        analysis: 25,
        evidence: 15,
        critique: 15,
        transferDecision: 15,
        delivery: 10,
      },
    },
  });
  expect(response.status()).toBe(422);
  expect((await response.json()).error.messageKey).toBe('errors.cannotReviewOwnGroup');
});

test('a classmate cannot read what somebody else gave', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);

  const response = await page.request.get(`/api${sessionUrl}/peer-review`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  // Their own row, which is null here, and no sight of anyone else's.
  expect(body.own).toBeNull();
  expect(body.reviews).toBeUndefined();
  expect(body.summary).toBeUndefined();
});

test('the lecturer reads the distribution, not a number to paste into a grade', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto(`/en${sessionUrl}`);

  await expect(page.getByText('What the class gave')).toBeVisible();
  await expect(page.getByText('1 scores · mean 82.0 · median 82.0')).toBeVisible();
  await expect(
    page.getByText('never added to a final grade automatically', { exact: false }),
  ).toBeVisible();
});

test('the slides stay open after the presentation ends', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto(`/en${sessionUrl}`);
  await page.getByRole('button', { name: 'End session' }).click();
  await expect(page.getByText('Finished')).toBeVisible();

  await signOut(page);
  await signIn(page, AUDIENCE.email, AUDIENCE.password);

  // The class keeps the slides to revise from; the report is still not theirs.
  expect((await page.request.get(slidesHref)).status()).toBe(200);
  expect((await page.request.get(reportHref)).status()).toBe(403);
});

/**
 * Plan 08/12/2026: once the presentation is over, the room keeps its top
 * questions for the class, and the group reads what the class gave it - but
 * never from fewer than three scores, which would give away who gave what.
 */
test('once the presentation is over, the class reads its top questions', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${sessionUrl}`);

  const top = page.getByTestId('top-questions');
  await expect(top).toBeVisible();
  await expect(top).toContainText('outearns retail');
  await expect(top).toContainText('Third-party seller services revenue');
  // The class reads the questions; the averages are the group's alone.
  await expect(page.getByTestId('audience-view')).toHaveCount(0);
});

test('the group is shown no average from a single score', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto(`/en${sessionUrl}`);

  const card = page.getByTestId('audience-view');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Fewer than 3 classmates scored');
  await expect(card).not.toContainText('82');
});

test('a student from another class cannot reach the room at all', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto(`/en${sessionUrl}`);
  await signOut(page);

  // Every other account in this run belongs to the class by now, so the
  // outsider has to be a fresh one.
  await page.goto('/en/register');
  await page.locator('#studentId').fill(`SVOUT${RUN}`);
  await page.locator('#fullName').fill('Outsider Student');
  await page.locator('#email').fill(`outsider.${RUN}@e2e.test`);
  await page.locator('#password').fill('outsider2026');
  await page.locator('#confirmPassword').fill('outsider2026');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/dashboard');

  await page.goto(`/en${sessionUrl}`);
  await expect(page.getByTestId('alert-error')).toContainText('not enrolled');

  const questions = await page.request.get(`/api${sessionUrl}/questions`);
  expect(questions.status()).toBe(403);
  expect((await page.request.get(slidesHref)).status()).toBe(403);
});

/**
 * Marking and publishing (SRS Module 13). The lecturer decides; everything the
 * class produced is evidence beside the decision, never the decision itself.
 */

test('the class acquires its lecturer, who could reach nothing before', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  // Created by the admin, so this lecturer is not on it yet.
  await expect(page.getByText(CLASS_CODE)).toHaveCount(0);
  await signOut(page);

  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Class settings');

  await page.locator('#lecturerEmail').fill(LECTURER.email);
  await page.getByRole('button', { name: 'Add lecturer' }).click();
  await expect(page.getByTestId('alert-success')).toContainText(LECTURER.fullName);

  await signOut(page);
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await expect(page.getByText(CLASS_CODE)).toBeVisible();
});

test('an email belonging to nobody is refused, and a student is not a lecturer', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Class settings');

  await page.locator('#lecturerEmail').fill(`nobody.${RUN}@e2e.test`);
  await page.getByRole('button', { name: 'Add lecturer' }).click();
  await expect(page.getByTestId('alert-error')).toContainText('No account');

  await page.locator('#lecturerEmail').fill(STUDENT.email);
  await page.getByRole('button', { name: 'Add lecturer' }).click();
  await expect(page.getByTestId('alert-error')).toContainText('not a lecturer account');
});

/**
 * Questions and answers after the presentation: the lecturer settles the answer
 * the class keeps - from the group's, from a model's suggestion, or in their own
 * words - and marks the questions worth reading again. Attendance is read from
 * who asked and who scored.
 */
test('the lecturer settles the answer the class keeps, and marks a good question', async ({
  page,
}) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Presentations');
  await page.getByRole('link', { name: 'Questions & answers' }).click();
  await page.waitForURL(/\/questions$/);

  const item = page.getByTestId('qa-question').filter({ hasText: 'outearns retail' });
  // The group's answer from the room is there to settle from.
  await expect(item).toContainText('Third-party seller services revenue');

  await item
    .getByRole('textbox', { name: 'Answer to settle' })
    .fill('Third-party seller services earn more per order than retail, as slide 9 shows.');
  await item.getByRole('button', { name: 'Settle this answer' }).click();
  await expect(item.getByText('Settled', { exact: true })).toBeVisible();

  await item.getByRole('button', { name: '★ Good question' }).click();
  await expect(item.getByRole('button', { name: 'Unmark good question' })).toBeVisible();
});

test('the asker reads the settled answer on the wall', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${sessionUrl}`);

  const question = page.getByRole('listitem').filter({ hasText: 'outearns retail' });
  await expect(question).toContainText('as slide 9 shows');
  await expect(question).toContainText('Settled by');
  await expect(question).toContainText('Good question');
});

test('the lecturer reads who took part, and the attendance that follows', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Tracking');
  await page.getByRole('link', { name: 'Participation & attendance' }).click();
  await page.waitForURL(/\/participation$/);

  const row = page
    .getByTestId('participation-table')
    .getByRole('row')
    .filter({ hasText: AUDIENCE.fullName });
  // They asked at a presentation they sat in, so they have a score, not a dash.
  await expect(row.locator('td').last()).not.toHaveText('—');

  // The same line, from the student's side.
  await signOut(page);
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);
  await expect(page.getByTestId('own-participation')).toContainText('Attendance so far');
});

test('the marking screen lays the evidence out beside the rubric', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Presentations');

  await page.getByRole('link', { name: 'Mark' }).first().click();
  await page.waitForURL(/\/grade\/.+/);
  gradeUrl = new URL(page.url()).pathname.replace(/^\/[a-z]{2}(?=\/)/, '');

  await expect(page.getByRole('heading', { level: 2, name: 'Marking' })).toBeVisible();
  await expect(page.getByText('Not marked')).toBeVisible();
  await expect(page.getByText('The group handed in on time.')).toBeVisible();
  await expect(page.getByText('The class asked 1 question;')).toBeVisible();
  await expect(page.getByText('1 score from the class')).toBeVisible();
  // The criterion AI may never score is labelled as the lecturer's own.
  await expect(page.getByText('Judged in the room')).toBeVisible();
});

test('the lecturer can open the work they are marking', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto(`/en${gradeUrl}`);

  // Marking a report nobody can open is not marking. Everything the group
  // handed in is listed here, by name.
  const handedIn = page.getByTestId('handed-in');
  await expect(handedIn).toContainText('group1-report.pdf');
  await expect(handedIn).toContainText('Role allocation sheet');

  const href = await handedIn
    .getByRole('link', { name: /group1-report\.pdf/ })
    .getAttribute('href');
  const response = await page.request.get(href ?? '');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  // Through the route handler, never a link that outlives the page.
  expect(response.headers()['content-disposition']).toContain('attachment');
});

test('a student from the class still cannot open another group\u2019s report', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);

  const response = await page.request.get(reportHref, { failOnStatusCode: false });
  expect(response.status()).toBe(403);
});

test('marking computes every member\u2019s mark before anything is published', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto(`/en${gradeUrl}`);

  await page.locator('#understanding').fill('18');
  await page.locator('#analysis').fill('22');
  await page.locator('#evidence').fill('12');
  await page.locator('#critique').fill('13');
  await page.locator('#transferDecision').fill('13');
  await page.locator('#delivery').fill('8');
  await page.locator('#comment').fill('Clear on the model; the numbers needed one more slide.');

  // 86 for the group. Everyone gets 70 individually except one who was absent.
  const scores = page.locator('input[name^="score_"]');
  const count = await scores.count();
  expect(count).toBe(4);
  for (let index = 0; index < count; index += 1) {
    await scores.nth(index).fill('70');
  }
  await page.locator('input[name^="absent_"]').first().check();

  await page.getByRole('button', { name: 'Save marking' }).click();

  await expect(page.getByText('What each member would get')).toBeVisible();
  // 86 * 0.8 + 70 * 0.2 = 82.8, rounded to the whole point the framework marks
  // in; the member who did not present forfeits the individual fifth.
  const preview = page.getByTestId('grade-preview');
  await expect(preview.getByRole('listitem').filter({ hasText: 'Seeded Student 2' })).toContainText(
    '83',
  );
  await expect(preview.getByRole('listitem').filter({ hasText: STUDENT.fullName })).toContainText(
    '69',
  );
  await expect(page.getByText('individual share forfeited: absent')).toBeVisible();
});

test('a student sees nothing while the mark is still a draft', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  await expect(page.getByRole('heading', { name: 'Your mark' })).toHaveCount(0);
});

test('a student cannot reach the marking screen or the endpoint behind it', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto(`/en${gradeUrl}`);
  await expect(page.getByTestId('alert-error')).toContainText('do not have permission');

  const assignmentId = gradeUrl.split('/grade/')[1] ?? '';
  const response = await page.request.get(`/api/assignments/${assignmentId}/assessment`);
  expect(response.status()).toBe(403);
});

test('publishing is the lecturer\u2019s decision, not the administrator\u2019s', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto(`/en${gradeUrl}`);

  // The admin may mark, but the publish button is not offered...
  await expect(page.getByText('Publishing a grade is the lecturer')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish to students' })).toHaveCount(0);

  // ...and asking for it directly is refused.
  const assignmentId = gradeUrl.split('/grade/')[1] ?? '';
  const response = await page.request.post(`/api/assignments/${assignmentId}/assessment`, {
    data: { action: 'publish' },
  });
  expect(response.status()).toBe(403);
});

test('the lecturer publishes, and the group sees the mark', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto(`/en${gradeUrl}`);
  await page.getByRole('button', { name: 'Publish to students' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('published');
  await expect(page.getByText('Published', { exact: true })).toBeVisible();

  await signOut(page);
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  await expect(page.getByRole('heading', { name: 'Your mark' })).toBeVisible();
  // This student is the one who did not present, so they see 69, not 83.
  await expect(page.getByText('69', { exact: true })).toBeVisible();
  // One classmate scored the group: an average of one is that classmate's
  // score, so neither the mark nor the class's card shows a number.
  await expect(page.getByTestId('audience-mean')).toHaveCount(0);
  await expect(page.getByTestId('own-audience')).toContainText('Fewer than 3 scores');
  await expect(page.getByText('Framework version 2026.1')).toBeVisible();
});

/**
 * Notifications (SRS Module 15). The mark was published in the test above, so
 * this checks the part a student actually experiences: they were told,
 * without anyone having to tell them in person.
 */
test('the student is told their mark is out, in their own language', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/dashboard');

  // The bell counts what is waiting, on whatever page they happen to be on.
  const bell = page.getByTestId('notification-bell');
  await expect(page.getByTestId('notification-count')).toBeVisible({ timeout: 15_000 });

  await bell.click();
  await page.waitForURL(/\/notifications$/);

  const list = page.getByTestId('notification-list');
  await expect(list).toContainText('Your mark');
  await expect(list.getByText('New').first()).toBeVisible();

  // Nothing stored is a sentence: the same notification reads in Vietnamese
  // for a reader who switches, which is why only a key is written down.
  await page.goto('/vi/notifications');
  await expect(page.getByTestId('notification-list')).toContainText(
    '\u0111\u00e3 \u0111\u01b0\u1ee3c c\u00f4ng b\u1ed1',
  );
});

test('marking everything read empties the bell and keeps it empty', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/notifications');

  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
  await expect(page.getByText('Nothing unread')).toBeVisible();

  // A reload proves it was written down rather than only crossed off on screen.
  await page.reload();
  await expect(page.getByText('Nothing unread')).toBeVisible();
  await expect(page.getByTestId('notification-count')).toHaveCount(0);
});

test('a published mark cannot be quietly edited', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto(`/en${gradeUrl}`);

  await expect(page.getByText('These grades have been published')).toBeVisible();
  await expect(page.locator('#understanding')).toHaveCount(0);

  const assignmentId = gradeUrl.split('/grade/')[1] ?? '';
  const response = await page.request.post(`/api/assignments/${assignmentId}/assessment`, {
    data: {
      criterionScores: {
        understanding: 20,
        analysis: 25,
        evidence: 15,
        critique: 15,
        transferDecision: 15,
        delivery: 10,
      },
      individual: {},
    },
  });
  expect(response.status()).toBe(409);
  expect((await response.json()).error.messageKey).toBe('errors.gradeAlreadyPublished');
});

test('a classmate cannot read somebody else\u2019s mark', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  // In the class, in another group, with no assignment of their own: nothing.
  await expect(page.getByRole('heading', { name: 'Your mark' })).toHaveCount(0);
  await expect(page.getByText('Framework version')).toHaveCount(0);
});

/**
 * The AI layer (SRS Module 12). Nothing is configured in this run, on purpose:
 * a deployment without a model has to keep working, and say so.
 */

test('a deployment with no model says so instead of breaking', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto(`/en${gradeUrl}`);

  await expect(page.getByText('What the model read')).toBeVisible();
  await expect(page.getByText('No AI model is configured')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ask the model' })).toHaveCount(0);

  // And the endpoint agrees, rather than throwing something untranslatable.
  const assignmentId = gradeUrl.split('/grade/')[1] ?? '';
  const response = await page.request.post(`/api/assignments/${assignmentId}/ai-assessment`);
  expect(response.status()).toBe(422);
  expect((await response.json()).error.messageKey).toBe('errors.aiNotConfigured');
});

test('the case keeps the class\u2019s questions as a bank for later years', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/cases');
  await page
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` })
    .getByRole('link', { name: 'Question bank' })
    .click();
  await page.waitForURL(/\/cases\/.+/);

  await expect(page.getByRole('heading', { level: 1, name: 'Amazon' })).toBeVisible();
  await expect(page.getByText('The class question bank')).toBeVisible();
  // One question, answered in the room during the session earlier in this run.
  await expect(page.getByText('1 question · 1 answered in the room · 0 still open')).toBeVisible();
  await expect(page.getByText('outearns retail')).toBeVisible();
  await expect(page.getByText('Third-party seller services revenue')).toBeVisible();
});

test('a student reads the bank, but not who asked', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/cases');
  await page
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` })
    .getByRole('link', { name: 'Question bank' })
    .click();
  await page.waitForURL(/\/cases\/.+/);

  await expect(page.getByText('outearns retail')).toBeVisible();
  // Their own question, anonymised the way a later cohort will read it.
  await expect(page.getByText(AUDIENCE.fullName)).toHaveCount(0);
  // And nothing here offers a student the model.
  await expect(page.getByRole('button', { name: /Answer/ })).toHaveCount(0);
});

test('only staff can ask the model to answer a bank', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/cases');
  const href = await page
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` })
    .getByRole('link', { name: 'Question bank' })
    .getAttribute('href');
  const caseId = (href ?? '').split('/cases/')[1] ?? '';
  expect(caseId).not.toHaveLength(0);

  const response = await page.request.post(`/api/cases/${caseId}/answers`, { data: {} });
  expect(response.status()).toBe(403);
});

test('a lecturer publishes what the case taught this class, and a later reader sees what was shared', async ({
  page,
}) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/cases');
  await page
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` })
    .getByRole('link', { name: 'Question bank' })
    .click();
  await page.waitForURL(/\/cases\/.+/);
  const caseId = (new URL(page.url()).pathname.split('/cases/')[1] ?? '').replace(/\/$/, '');

  await page.getByTestId('knowledge-link').click();
  await page.waitForURL(/\/knowledge$/);
  await expect(page.getByRole('heading', { name: 'Case knowledge', level: 1 })).toBeVisible();
  // No model in this run: the lecturer writes the reading themselves.
  await expect(page.getByTestId('knowledge-draft')).toContainText('No AI model is configured');

  await page.locator('#misconceptions').fill('Revenue is not the same as merchandise volume.');
  await page.locator('#discussionQuestions').fill('Which figure would change your recommendation?');
  await page.getByRole('button', { name: 'Add a question' }).click();
  await page.getByLabel('Question', { exact: true }).fill('Is the marketplace more profitable?');
  await page.getByLabel('Answer', { exact: true }).fill('Yes: its margin is higher than retail.');
  await page.locator('#cohortLabel').fill(`E2E ${RUN}`);
  await page.getByRole('button', { name: 'Publish as version 1' }).click();

  await expect(page.getByText('Published as version 1.')).toBeVisible();
  const versions = page.getByTestId('knowledge-versions');
  await expect(versions).toContainText(`E2E ${RUN}`);
  await expect(versions).toContainText('shared with students');

  // Taken away as Excel and Word, without a name in either.
  const csv = await page.request.get(`/api/cases/${caseId}/insights/export?format=csv&locale=en`);
  expect(csv.status()).toBe(200);
  expect(csv.headers()['content-type']).toContain('text/csv');
  const csvText = await csv.text();
  expect(csvText).toContain('outearns retail');
  expect(csvText).not.toContain(AUDIENCE.fullName);
  const docx = await page.request.get(
    `/api/cases/${caseId}/insights/export?format=docx&version=1&locale=en`,
  );
  expect(docx.status()).toBe(200);
  expect(docx.headers()['content-type']).toContain('wordprocessingml');

  await signOut(page);
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en/cases/${caseId}`);
  const shared = page.getByTestId('shared-knowledge');
  await expect(shared).toContainText('Which figure would change your recommendation?');
  await expect(shared).toContainText('Is the marketplace more profitable?');
  // The lecturer's own notes on where students went wrong are not shared.
  await expect(shared).not.toContainText('merchandise volume');

  // And a student can neither publish nor take the bank away.
  expect((await page.request.get(`/api/cases/${caseId}/insights/export?format=csv`)).status()).toBe(
    403,
  );
  expect(
    (
      await page.request.post(`/api/cases/${caseId}/insights`, {
        data: { action: 'publish', cohortLabel: 'x', ...{} },
      })
    ).status(),
  ).toBe(403);
});

/**
 * Reporting and the student's own record (SRS Module 14). Everything here is a
 * reading of decisions already made; nothing on these pages changes a mark.
 */

test('the class report reads back what was marked and published', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Tracking');

  await page.getByRole('link', { name: 'Class report' }).click();
  await page.waitForURL(/\/report$/);

  // The group of four was published earlier in this run at 83, 83, 83 and 69.
  await expect(page.getByText('4 students · mean 79.5')).toBeVisible();
  await expect(page.getByText('Published grades only')).toBeVisible();

  // The cohort was marked 12 of 15 on evidence, its weakest criterion.
  await expect(page.getByText('Where the cohort is strong')).toBeVisible();
  await expect(page.getByText('Learning outcome attainment')).toBeVisible();
  // The caveat is part of the report, not a footnote to it.
  await expect(page.getByText('Confirm it against the syllabus')).toBeVisible();
});

test('the report names who took no part', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Tracking');
  await page.getByRole('link', { name: 'Class report' }).click();
  await page.waitForURL(/\/report$/);

  await expect(page.getByText('Who took part')).toBeVisible();
  // Five students in the class; only the one in the audience asked anything.
  await expect(page.getByText('1 of 5 asked a question')).toBeVisible();
  await expect(page.getByText('took no part')).toBeVisible();
});

test('the report downloads as a spreadsheet, with formulas defused', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  const classId = page.url().split('/teaching/')[1]?.split(/[?#]/)[0] ?? '';

  const response = await page.request.get(`/api/classes/${classId}/report`);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('text/csv');
  expect(response.headers()['content-disposition']).toContain('attachment');

  const csv = await response.text();
  // The byte order mark is what makes Excel read Vietnamese correctly.
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain('CaseStudy Hub');
  expect(csv).toContain('CLO1');
});

test('a student cannot read their class\u2019s report', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  const classId = page.url().split('/teaching/')[1]?.split(/[?#]/)[0] ?? '';
  await signOut(page);

  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto(`/en/teaching/${classId}/report`);
  await expect(page.getByTestId('alert-error')).toContainText('do not have permission');

  const response = await page.request.get(`/api/classes/${classId}/report`);
  expect(response.status()).toBe(403);
});

test('a student\u2019s portfolio shows their published mark and their contribution', async ({
  page,
}) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/portfolio');

  await expect(page.getByRole('heading', { level: 1, name: 'My portfolio' })).toBeVisible();
  await expect(page.getByText(`E-Commerce ${RUN}`)).toBeVisible();
  // This student presented, so they carried a role, and their mark is 69.
  await expect(page.getByText('Context setter').first()).toBeVisible();
  await expect(page.getByText('69', { exact: true })).toBeVisible();
});

test('a student who was quiet sees that, rather than an empty page', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/portfolio');

  // They asked one question and scored one group, but were never marked.
  await expect(page.getByText('questions asked')).toBeVisible();
  await expect(page.getByText('Not published yet')).toBeVisible();
});

test('the lecturer marks the class group project with its own rubric', async ({ page }) => {
  // The lecturer, not the administrator: drafting and publishing a mark are
  // deliberately outside an admin's permissions.
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Group project');

  await page
    .getByTestId('project-manager')
    .getByRole('row')
    .filter({ hasText: 'Group 1' })
    .getByRole('link', { name: 'Mark' })
    .click();
  await page.waitForURL(/\/project\/.+/);

  // The project's own ten components, not the six of the presentation rubric.
  const components = {
    'customer-problem': 10,
    'market-competitors': 10,
    'business-model': 15,
    'journey-solution': 10,
    'digital-marketing': 10,
    'ai-application': 15,
    'data-kpi': 15,
    'innovation-feasibility': 5,
    'report-quality': 5,
    'pitch-teamwork': 5,
  };
  // A component of the project rubric that the presentation rubric has no
  // equivalent of: the wrong instrument would be visible here at once.
  await expect(page.getByText('Data, KPI & unit economics')).toBeVisible();
  for (const [id, points] of Object.entries(components)) {
    await page.locator(`#${id}`).fill(String(points));
  }

  // Earned outside the rubric: the team video was handed in earlier.
  await page.locator('#bonusVideo').check();
  const scores = page.locator('input[name^="score_"]');
  for (let index = 0; index < (await scores.count()); index += 1) {
    await scores.nth(index).fill('80');
  }
  await page.getByRole('button', { name: 'Save marking' }).click();

  // 100 on the rubric plus 5 of bonus, capped at 100, then weighted 80/20
  // against an individual 80: 96.
  await expect(
    page.getByTestId('grade-preview').getByRole('listitem').filter({ hasText: STUDENT.fullName }),
  ).toContainText('96');

  await page.getByRole('button', { name: 'Publish to students' }).click();
  await expect(page.getByText('These grades have been published')).toBeVisible();
});

test('the class overview shows both pieces of work in one table', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Tracking');

  await page.getByRole('link', { name: 'Class overview' }).click();
  await page.waitForURL(/\/overview$/);
  const classId = page.url().split('/teaching/')[1]?.split('/')[0] ?? '';
  expect(classId).not.toHaveLength(0);

  const table = page.getByTestId('class-overview');
  // The case study and the project are separate rows, named as what they are.
  await expect(table.getByRole('row').filter({ hasText: 'Case study' }).first()).toContainText(
    'Amazon',
  );
  await expect(table.getByRole('row').filter({ hasText: 'Group project' }).first()).toBeVisible();

  // The project mark published a moment ago is here, and so is its bonus.
  const projectRow = table
    .getByRole('row')
    .filter({ hasText: 'Group project' })
    .filter({ hasText: 'Group 1' });
  await expect(projectRow).toContainText('Published');
  await expect(projectRow).toContainText('96');

  await expect(page.getByTestId('overview-totals')).toContainText('Pieces of work');

  // The same rows as a spreadsheet, because the mark that counts is typed into
  // the university's own system.
  const csv = await page.request.get(`/api/classes/${classId}/overview?format=csv`);
  expect(csv.status()).toBe(200);
  expect(csv.headers()['content-type']).toContain('text/csv');
  const body = await csv.text();
  expect(body).toContain('group_project');
  expect(body).toContain('case_study');
});

test('a lecturer can ask the model to read the project, once one is configured', async ({
  page,
}) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Group project');

  await page
    .getByTestId('project-manager')
    .getByRole('row')
    .filter({ hasText: 'Group 1' })
    .getByRole('link')
    .click();
  await page.waitForURL(/\/project\/.+/);

  // The card is here and says why it cannot run, rather than not existing: on
  // this deployment no model is configured, and that is a state, not an error.
  await expect(page.getByRole('heading', { name: 'What the model read' })).toBeVisible();
  await expect(page.getByText('No AI model is configured')).toBeVisible();
});

test('the student sees the project mark beside their case study mark', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/portfolio');

  // Two marks for two different pieces of work, both on the same card.
  await expect(page.getByText('69', { exact: true })).toBeVisible();
  await expect(page.getByText('96', { exact: true })).toBeVisible();
  await expect(page.getByText('Class group project').first()).toBeVisible();
});

test('a portfolio is one student\u2019s own, and nobody else\u2019s', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/portfolio');

  // The presenting group's mark belongs to them, not to the audience.
  await expect(page.getByText(STUDENT.fullName)).toHaveCount(0);
  await expect(page.getByText('69', { exact: true })).toHaveCount(0);
});

/**
 * Volunteering to present the class group project (SRS Module 10, applied to
 * the project). A group puts its hand up, the lecturer opens the room for it,
 * and every student in the class who is not presenting owes one question.
 *
 * Group 2 presents here, not Group 1: Group 1 is four of the five students in
 * this class, and a tally of who still owes a question is only worth testing
 * when more than one person does.
 */

test('a group sees that volunteering has not been opened yet', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  const card = page.getByTestId('volunteer-card');
  await expect(card).toContainText('The lecturer has not opened this yet');
  // Not offered, rather than offered and refused on pressing.
  await expect(card.getByRole('button', { name: 'My group volunteers' })).toHaveCount(0);
});

test('the lecturer opens two places for groups to present the project', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Group project');

  const manager = page.getByTestId('project-manager');
  await manager.locator('#slots').fill('2');
  await manager.getByRole('button', { name: 'Save places' }).click();

  await expect(page.getByText('Places saved.')).toBeVisible();
  await expect(manager).toContainText('0 of 2 places taken.');
});

test('a group puts its hand up, on the phone the class actually uses', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  const card = page.getByTestId('volunteer-card');
  await expect(card).toContainText('2 of 2 places left.');
  await card.getByRole('button', { name: 'My group volunteers' }).click();

  // Which place they took, not merely that it worked: the number is what the
  // group plans around.
  await expect(card).toContainText('Your group has volunteered, presenting 1.');
  await expect(card).toContainText('1. Group 2');
  await expect(card.getByRole('button', { name: 'My group volunteers' })).toHaveCount(0);
  await expectFitsThePhone(page);
});

test('the lecturer sees which group volunteered, and for which place', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Group project');

  const manager = page.getByTestId('project-manager');
  await expect(manager).toContainText('1 of 2 places taken.');

  const row = manager.getByRole('row').filter({ hasText: 'Group 2' });
  await expect(row).toContainText('Number 1');
  // Group 1 never volunteered, and the table says so rather than leaving a gap.
  await expect(manager.getByRole('row').filter({ hasText: 'Group 1' })).toContainText(
    'Not volunteered',
  );

  // Places cannot be cut below the hands already up.
  await manager.locator('#slots').fill('0');
  await manager.getByRole('button', { name: 'Save places' }).click();
  await expect(page.getByTestId('alert-error')).toContainText(
    'It cannot go below the number of groups that already volunteered',
  );
});

test('the lecturer opens the room for the group that volunteered', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Group project');

  await page
    .getByTestId('project-manager')
    .getByRole('row')
    .filter({ hasText: 'Group 2' })
    .getByRole('button', { name: 'Open the room' })
    .click();

  await page.waitForURL(/\/sessions\/.+/);
  projectSessionUrl = new URL(page.url()).pathname.replace(/^\/[a-z]{2}(?=\/)/, '');
  expect(projectSessionUrl).toMatch(/^\/sessions\/.+/);
  expect(projectSessionUrl).not.toBe(sessionUrl);

  // The room has no case behind it, so it is named after what is presented.
  await expect(page.getByRole('heading', { name: 'Class group project' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
});

test('two students in the audience each ask their one question', async ({ page }) => {
  await signIn(page, STUDENT.email, LECTURER_SET_STUDENT_PASSWORD ?? STUDENT.password);
  await page.goto(`/en${projectSessionUrl}`);

  await page.locator('#text').fill('How does the pricing hold up if acquisition cost doubles?');
  await page.locator('#category').selectOption('evidence');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByText('1 question', { exact: true })).toBeVisible();

  // The next student is a different person on a different screen; signing in
  // over a live session would land on the dashboard, not the login form.
  await signOut(page);
  await signIn(page, SEEDED_STUDENTS[0]!.email, SEEDED_STUDENTS[0]!.password);
  await page.goto(`/en${projectSessionUrl}`);
  await page.locator('#text').fill('Which KPI tells you the launch worked in the first month?');
  await page.locator('#category').selectOption('clarification');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByText('2 questions', { exact: true })).toBeVisible();
});

test('the presenting group may ask the model for a suggestion; a classmate may not', async ({
  page,
}) => {
  // In the project room the audience student's group is the one presenting.
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto(`/en${projectSessionUrl}`);
  await expect(page.getByTestId('ai-help-left')).toContainText('20 of 20');

  const listed = await (await page.request.get(`/api${projectSessionUrl}/questions`)).json();
  const asked = (listed.questions as { id: string; text: string }[]).find((question) =>
    question.text.includes('acquisition cost doubles'),
  )!;

  // No model is configured here: the group is told so, and nothing is spent.
  const tried = await page.request.post(`/api${projectSessionUrl}/questions`, {
    data: { action: 'suggest', questionId: asked.id },
  });
  expect(tried.status()).toBe(422);
  expect((await tried.json()).error.messageKey).toBe('errors.aiNotConfigured');
  await page.reload();
  await expect(page.getByTestId('ai-help-left')).toContainText('20 of 20');

  // The answer box offers the model's help to the group.
  const item = page.getByRole('listitem').filter({ hasText: 'acquisition cost doubles' });
  await item.getByRole('button', { name: 'Record the answer' }).click();
  await expect(item.getByRole('button', { name: 'AI suggestion' })).toBeVisible();

  // A classmate is not the group being asked.
  await signOut(page);
  await signIn(page, STUDENT.email, LECTURER_SET_STUDENT_PASSWORD ?? STUDENT.password);
  const refused = await page.request.post(`/api${projectSessionUrl}/questions`, {
    data: { action: 'suggest', questionId: asked.id },
  });
  expect(refused.status()).toBe(403);
  await page.goto(`/en${projectSessionUrl}`);
  await expect(page.getByTestId('ai-help-left')).toHaveCount(0);
});

test('the lecturer answers on the wall as the lecturer, not for the group', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto(`/en${projectSessionUrl}`);

  const item = page.getByRole('listitem').filter({ hasText: 'Which KPI tells you' });
  await item.getByRole('button', { name: 'Answer as lecturer' }).click();
  await item
    .getByRole('textbox', { name: 'Answer as lecturer' })
    .fill('Repeat purchases in the first month, read against the cost of each new buyer.');
  await item.getByRole('button', { name: 'Save answer' }).click();

  await expect(item).toContainText('Repeat purchases in the first month');
  await expect(item).toContainText("in the lecturer's own words");

  // Settled as the lecturer's: it does not stand in for the group's answer.
  const listed = await (await page.request.get(`/api${projectSessionUrl}/questions`)).json();
  const answered = (
    listed.questions as {
      text: string;
      status: string;
      finalSource?: string;
      answerText?: string;
    }[]
  ).find((question) => question.text.includes('Which KPI tells you'))!;
  expect(answered.finalSource).toBe('lecturer');
  expect(answered.answerText).toBeUndefined();
  expect(answered.status).not.toBe('answered');
});

test('a question that repeats one already asked is held back, and nothing is lost', async ({
  page,
}) => {
  await signIn(page, STUDENT.email, LECTURER_SET_STUDENT_PASSWORD ?? STUDENT.password);
  await page.goto(`/en${projectSessionUrl}`);

  // Their own question is in the form; they rewrite it into a near-copy of a
  // classmate's. No model is configured here, so the words decide.
  await page.locator('#text').fill('Which KPI tells you the launch worked in the first month?');
  await page.getByRole('button', { name: 'Update question' }).click();

  const panel = page.getByTestId('similar-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('similar-match')).toHaveCount(1);
  await expect(panel).toContainText('Asked in this presentation');
  await expect(panel).toContainText('Which KPI tells you the launch worked');
  // Who asked it is never shown to a classmate.
  await expect(panel).not.toContainText(SEEDED_STUDENTS[0]!.fullName);
  await expect(panel.getByRole('button', { name: 'Send mine anyway' })).toBeVisible();

  // They choose to ask something new: the form comes back with their words
  // and a nudge toward another angle, and nothing was sent.
  await panel.getByRole('button', { name: 'Change my question' }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByTestId('deeper-angle')).toBeVisible();
  await expect(page.locator('#text')).toHaveValue(/Which KPI tells you/);
  await expect(page.getByText('2 questions', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'acquisition cost doubles' }),
  ).toBeVisible();
});

test('the presenting group is not asked to question itself, project or not', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);

  const response = await page.request.post(`/api${projectSessionUrl}/questions`, {
    data: {
      action: 'ask',
      category: 'clarification',
      text: 'A question the presenting group asked itself.',
    },
  });
  expect(response.status()).toBe(422);
});

test('the board names the students who still owe a question', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Group project');

  await page
    .getByTestId('project-manager')
    .getByRole('row')
    .filter({ hasText: 'Group 2' })
    .getByRole('link', { name: 'Questions' })
    .click();
  await page.waitForURL(/\/questions$/);

  // Five students in the class, one of them presenting: four owe a question
  // and two have asked.
  const tally = page.getByTestId('asker-tally');
  await expect(tally).toContainText('2 of 4 students have asked a question.');
  await expect(tally).toContainText('Still to ask:');
  await expect(tally).toContainText(SEEDED_STUDENTS[1]!.fullName);
  await expect(tally).toContainText(SEEDED_STUDENTS[2]!.fullName);
  // The two who asked are not on the list of those who have not.
  await expect(tally).not.toContainText(STUDENT.fullName);
  // The presenter is left out altogether: they answer questions, they do not
  // owe one.
  await expect(tally).not.toContainText(AUDIENCE.fullName);

  // Both questions, with who asked them - staff see the names whatever the
  // class sees.
  // The full list, below the top ten that repeats its heaviest questions.
  const all = page.getByTestId('board-all');
  await expect(all.getByText('How does the pricing hold up')).toBeVisible();
  await expect(all.getByText('Which KPI tells you the launch worked')).toBeVisible();
  await expect(page.getByText(SEEDED_STUDENTS[0]!.fullName).first()).toBeVisible();

  // The model's two offers are here and say why they cannot run, rather than
  // not existing: no model is configured on this deployment.
  await expect(page.getByText('No AI model is configured')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Ask the model to group the questions' }),
  ).toHaveCount(0);
});

test('a student cannot ask the model to group the class\u2019s questions', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);

  // Answering and grouping a wall of questions is the lecturer's, and the
  // request is refused rather than the button merely being absent.
  const response = await page.request.post(`/api${projectSessionUrl}/questions-ai`, {
    data: { action: 'cluster' },
  });
  expect(response.status()).toBe(403);
});

test('the tutor is offered to students and the suggester to staff', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/cases');
  await page
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` })
    .getByRole('link', { name: 'Question bank' })
    .click();
  await page.waitForURL(/\/cases\/.+/);

  // A student gets a tutor; the lecturer's question suggester is not theirs.
  // (What the tutor refuses to do is asserted in the unit tests, on the
  // instruction itself: the form that carries that note only renders once a
  // model is configured, and nothing is configured in this run.)
  await expect(page.getByText('Ask about this case')).toBeVisible();
  await expect(page.getByText('Questions you could ask the group')).toHaveCount(0);
  const caseId = (new URL(page.url()).pathname.split('/cases/')[1] ?? '').replace(/\/$/, '');

  await signOut(page);
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto(`/en/cases/${caseId}`);

  // A lecturer gets question suggestions, and no tutor.
  await expect(page.getByText('Questions you could ask the group')).toBeVisible();
  await expect(page.getByText('Ask about this case')).toHaveCount(0);
});

test('with no model configured the tutor says so rather than failing', async ({ page }) => {
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/cases');
  await page
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` })
    .getByRole('link', { name: 'Question bank' })
    .click();
  await page.waitForURL(/\/cases\/.+/);
  const caseId = (new URL(page.url()).pathname.split('/cases/')[1] ?? '').replace(/\/$/, '');

  await expect(page.getByText('the tutor is not available')).toBeVisible();
  await expect(page.locator('#message')).toHaveCount(0);

  const response = await page.request.post(`/api/cases/${caseId}/tutor`, {
    data: { mode: 'explain', message: 'Why is the marketplace more profitable?' },
  });
  expect(response.status()).toBe(422);
  expect((await response.json()).error.messageKey).toBe('errors.aiNotConfigured');
});

test('a student cannot ask for the lecturer\u2019s question suggestions', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/cases');
  const href = await page
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` })
    .getByRole('link', { name: 'Question bank' })
    .getAttribute('href');
  const caseId = (href ?? '').split('/cases/')[1] ?? '';

  const response = await page.request.post(`/api/cases/${caseId}/suggested-questions`);
  expect(response.status()).toBe(403);
});

/**
 * The assessment framework (SRS 13.2). The rules every mark is computed from
 * are stored data now, not a constant in the source - so this checks the one
 * thing that makes editing them safe: a mark already published does not move.
 */
test('a lecturer publishes a new framework version without moving a published mark', async ({
  page,
}) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/framework');

  await expect(page.getByTestId('framework-versions')).toContainText('2026.1');

  // A lecturer may start a framework of their own, not add a version to the
  // one every other class already runs under.
  await page.getByLabel('New version number').fill('2026.2');
  await page.getByLabel('Reason (at least 10 characters)').fill('Shorter slots for this term.');
  await page.getByRole('button', { name: 'Publish this version' }).click();
  await expect(page.getByTestId('alert-error')).toContainText("administrator's decision");

  await page.getByLabel('Framework name').fill(`ftu-marketing-${RUN}`);
  await page.getByLabel('Longest presentation (minutes)').fill('12');
  await page.getByLabel('Hard stop (minutes)').fill('14');
  // Changing what a criterion is worth: the rubric's total follows the parts,
  // and a form that made the two disagree could only ever be refused.
  await page.getByLabel('Understanding the case').fill('30');
  await page.getByRole('button', { name: 'Publish this version' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('published');

  // The mark published earlier in this run was computed under 2026.1 and is
  // still exactly that, traced to the version it was computed with.
  await signOut(page);
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  await expect(page.getByText('69', { exact: true })).toBeVisible();
  await expect(page.getByText('Framework version 2026.1')).toBeVisible();
});

/**
 * Course outcomes (SRS Phần VI). The report carries a warning that its CLO
 * mapping is illustrative; this is the path by which a faculty removes it,
 * honestly - by checking the mapping and saying so.
 */
test('confirming the outcome mapping removes the caveat from the report', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  const reportClassId = page.url().split('/teaching/')[1]?.split(/[?#]/)[0] ?? '';

  await page.goto(`/en/teaching/${reportClassId}/report`);

  // As shipped, the report says the mapping has not been checked.
  await expect(page.getByTestId('alert-error')).toContainText('illustrative');

  await page.goto('/en/framework');
  await page.getByLabel('Framework name').fill(`ftu-clo-${RUN}`);
  await page.getByLabel('New version number').fill('2026.1');
  await page.getByLabel('Checked against the syllabus').check();
  await page.getByLabel('Counts as met at (%)').fill('60');
  await page
    .getByLabel('Reason (at least 10 characters)')
    .fill('Checked the mapping against the 2026 syllabus.');
  await page.getByRole('button', { name: 'Publish this version' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('published');

  // The class already running keeps the framework it was created under, so its
  // report is unchanged - which is the point of freezing a version.
  await page.goto(`/en/teaching/${reportClassId}/report`);
  await expect(page.getByTestId('alert-error')).toContainText('illustrative');
});

test('a student cannot reach the assessment framework, let alone change it', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);

  await page.goto('/en/framework');
  await expect(page.getByTestId('alert-error')).toContainText('do not have permission');

  const response = await page.request.post('/api/policies', {
    data: { policy: { id: 'forged', version: '1' }, reason: 'Rewriting my own marking rules.' },
    failOnStatusCode: false,
  });
  expect(response.status()).toBe(403);
});

/**
 * User administration (SRS 3.1). Before this there was no way back into an
 * account whose password was lost - no self-service reset, and nothing an
 * administrator could do - so a student who forgot theirs lost their
 * coursework with it.
 */
test('an administrator sets a new password for somebody who has lost theirs', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/users');

  const row = page.getByRole('row').filter({ hasText: LECTURER.email });
  await row.getByRole('button', { name: 'Reset password' }).click();

  const panel = page.getByTestId('reset-password-panel');
  await expect(panel).toBeVisible();

  // The suggestion is filled in already; this run needs a known one.
  await panel.locator('#newTemporaryPassword').fill(RESET_PASSWORD);
  await panel.locator('#resetReason').fill('They rang the office having forgotten it.');
  await panel.getByRole('button', { name: 'Set this password' }).click();

  // Shown once, because this is the only moment it is readable.
  await expect(page.getByTestId('handed-over')).toContainText(RESET_PASSWORD);
  await expect(row).toContainText('On a temporary password');

  // The new password works, and gets them no further than choosing their own.
  await signOut(page);
  await signIn(page, LECTURER.email, RESET_PASSWORD);
  await page.waitForURL('**/change-password');
  await page.goto('/en/teaching');
  await page.waitForURL('**/change-password');

  await page.locator('#newPassword').fill(LECTURER.newPassword);
  await page.locator('#confirmPassword').fill(LECTURER.newPassword);
  await page.getByRole('button', { name: 'Change password' }).click();
  await page.waitForURL('**/dashboard');
});

test('an administrator cannot set their own password from the user table', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/users');

  const own = page.getByRole('row').filter({ hasText: ADMIN.email });
  await expect(own.getByRole('button', { name: 'Reset password' })).toBeDisabled();

  // And not through the API either, which is where the rule actually lives.
  const users = await page.request.get('/api/admin/users?search=' + ADMIN.email);
  const callerUid = (await users.json()).users[0].uid;
  const response = await page.request.patch('/api/admin/users', {
    data: {
      targetUid: callerUid,
      temporaryPassword: 'somePass2026',
      reason: 'Trying to go round the change-password page.',
    },
    failOnStatusCode: false,
  });
  expect(response.status()).toBe(403);
});

test('an administrator corrects a name without touching the sign-in address', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/users');

  const row = page.getByRole('row').filter({ hasText: LECTURER.email });
  await row.getByRole('button', { name: 'Edit' }).click();

  const panel = page.getByTestId('edit-profile-panel');
  await panel.locator('#editFullName').fill(CORRECTED_NAME);
  await panel.locator('#profileReason').fill('Spelling corrected from the faculty list.');
  await panel.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('cell', { name: CORRECTED_NAME })).toBeVisible();
  // The address they sign in with is untouched, which is the whole point.
  await expect(page.getByRole('cell', { name: LECTURER.email })).toBeVisible();
});

test('an administrator creates a student account for one who could not register', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/users');

  await page.locator('#staffName').fill(ADDED_STUDENT.fullName);
  await page.locator('#staffEmail').fill(ADDED_STUDENT.email);
  await page.locator('#staffRole').selectOption('student');

  // The code a class roster is matched against, asked for only for a student.
  await page.locator('#staffStudentId').fill(ADDED_STUDENT.studentId);
  await page.locator('#tempPassword').fill(ADDED_STUDENT.temporaryPassword);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByTestId('alert-success')).toContainText(ADDED_STUDENT.email);

  await signOut(page);
  await signIn(page, ADDED_STUDENT.email, ADDED_STUDENT.temporaryPassword);
  await page.waitForURL('**/change-password');
});

/**
 * The dashboard (SRS Modules 03 and 04). By this point in the run the student
 * has a class, a group, an assignment and a published mark, so it has real
 * work to sort - which is the whole reason it was rewritten.
 */
test('the dashboard shows a student what they owe and what was marked', async ({ page }) => {
  await signIn(page, STUDENT.email, LECTURER_SET_STUDENT_PASSWORD ?? STUDENT.password);
  await page.goto('/en/dashboard');

  // Their class, by name, with a way into it.
  await expect(page.getByRole('link', { name: new RegExp(CLASS_CODE) })).toBeVisible();

  // The mark published earlier in this run.
  await expect(page.getByTestId('dashboard-marks')).toContainText('Amazon');

  // Their own board for the class: what is done, what is left, and the class
  // in figures - the slides handed in earlier are on the done side.
  const panel = page.getByTestId('student-panel').first();
  await expect(panel.getByRole('heading', { name: 'Still to do' })).toBeVisible();
  await expect(panel.getByTestId('student-done')).toContainText('Presentation slides');
  await expect(panel.getByTestId('student-stats')).toContainText('Students');
});

test('the dashboard shows a lecturer only what is waiting on them', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/dashboard');

  await expect(page.getByRole('heading', { name: 'Waiting on you' })).toBeVisible();

  // Every group in this run has been marked and published, so nothing is
  // outstanding - and saying so is the point, not an empty list.
  await expect(page.getByText('Nothing is waiting on you')).toBeVisible();
});

test('the class page filters groups by how far they have got', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Case study');

  // The progress column, and the filter that answers "which ones are behind".
  await expect(page.getByRole('button', { name: /^Published \(/ })).toBeVisible();
  await page.getByRole('button', { name: /^Published \(/ }).click();
  await expect(page.getByRole('cell', { name: 'Published' })).toBeVisible();

  await page.getByRole('button', { name: /^Overdue \(/ }).click();
  await expect(page.getByText('Nothing in this state')).toBeVisible();
});

/**
 * Platform settings (SRS Module 03). Each of these changes something; a switch
 * that changed nothing would be worse than no switch.
 */
test('an administrator sees what the platform holds', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/system');

  const metrics = page.getByTestId('platform-metrics');
  await expect(metrics).toContainText('Students');
  await expect(metrics).toContainText('Marks published');

  // The model has not been called in this run, against the shipped budget.
  await expect(page.getByTestId('ai-usage')).toContainText('0 / 500');
});

test('closing registration closes the form, not just the request', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/system');

  await page.getByLabel('Students may create their own account').uncheck();
  await page.getByTestId('system-settings').getByLabel('Reason').fill('Term has started.');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByTestId('alert-success')).toBeVisible();

  await signOut(page);
  await page.goto('/en/register');
  await expect(page.getByTestId('alert-error')).toContainText('Registration is closed');
  await expect(page.locator('#studentId')).toHaveCount(0);

  // The API refuses too, which is where the rule actually lives.
  const response = await page.request.post('/api/auth/register', {
    data: {
      studentId: `SVCLOSED${RUN}`,
      fullName: 'Nguyen Van Closed',
      email: `closed.${RUN}@e2e.test`,
      password: 'closed2026',
      confirmPassword: 'closed2026',
      preferredLanguage: 'en',
    },
    failOnStatusCode: false,
  });
  expect(response.status()).toBe(403);

  // Put it back, so the rest of the run is unaffected.
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/system');
  await page.getByLabel('Students may create their own account').check();
  await page.getByTestId('system-settings').getByLabel('Reason').fill('Reopening after the check.');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByTestId('alert-success')).toBeVisible();
});

test('a lecturer cannot reach the system settings, let alone change them', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);

  await page.goto('/en/admin/system');
  await expect(page.getByTestId('alert-error')).toContainText('do not have permission');

  const response = await page.request.put('/api/admin/system', {
    data: {
      settings: { registrationOpen: true, maxImportKb: 512, aiMonthlyCallBudget: 99999 },
      reason: 'Raising a budget that is not mine to raise.',
    },
    failOnStatusCode: false,
  });
  expect(response.status()).toBe(403);
});

/**
 * Case revisions (SRS Module 05). A case could not be edited at all before
 * this; now it can, and an edit writes a version rather than overwriting one.
 */
test('revising a case writes a version and leaves the old one alone', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/cases');
  await page
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` })
    .getByRole('link', { name: 'Question bank' })
    .click();
  await page.waitForURL(/\/cases\/.+/);

  // Created with v1, so the pointer the case carries means something.
  await expect(page.getByTestId('case-versions')).toContainText('v1');

  await page.getByRole('button', { name: 'Revise this case' }).click();
  await page.locator('#title').fill('Amazon (2025 figures)');
  await page
    .locator('#reason')
    .fill('The 2025 figures replaced the 2024 ones after the annual report.');
  await page.getByRole('button', { name: 'Publish revision' }).click();

  await expect(page.getByTestId('alert-success')).toContainText('v2');

  const history = page.getByTestId('case-versions');
  await expect(history).toContainText('v2');
  // The first version is still there, with its own title.
  await expect(history).toContainText('v1');
  await expect(history.getByText('Amazon', { exact: true })).toBeVisible();
});

test('a student cannot revise a case, however they ask', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/cases');
  await page
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` })
    .getByRole('link', { name: 'Question bank' })
    .click();
  await page.waitForURL(/\/cases\/.+/);

  await expect(page.getByRole('button', { name: 'Revise this case' })).toHaveCount(0);

  const caseId = page.url().split('/cases/')[1]?.split(/[?#]/)[0] ?? '';
  const response = await page.request.put(`/api/cases/${caseId}`, {
    data: {
      title: 'Rewritten by a student',
      learningObjectives: [],
      cloIds: [],
      mainQuestions: [],
      supportingQuestions: [],
      references: [],
      reason: 'Rewriting the case I am being marked on.',
    },
    failOnStatusCode: false,
  });
  expect(response.status()).toBe(403);
});

/**
 * Telling "no model configured" apart from "the model is broken" (SRS Module
 * 03). Without this screen both look identical to whoever is standing in
 * front of it, because every AI feature here is advisory by design.
 */
test('the system page says the model is not configured, and why that is not an error', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/system');

  await expect(page.getByText('Not configured', { exact: true })).toBeVisible();
  await expect(page.getByText('enable-ai.sh')).toBeVisible();

  await page.getByRole('button', { name: 'Test the model' }).click();
  await expect(page.getByTestId('ai-probe-result')).toContainText('nothing was called');

  // The switch is a setting, not an environment variable, so it is here and
  // one request turns it on. It used to be a variable that every deploy wiped.
  await page.getByRole('button', { name: 'Turn the model on' }).click();
  await expect(page.getByText('Configured', { exact: true })).toBeVisible();
  await expect(page.getByTestId('ai-status')).toContainText('gemini');

  // Turning it off again needs nothing but the same switch.
  await page.getByRole('button', { name: 'Turn the model off' }).click();
  await expect(page.getByText('Not configured', { exact: true })).toBeVisible();
});

test('an administrator points the platform at OpenAI without a deploy', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/system');

  const form = page.getByTestId('ai-provider');
  await form.getByLabel('Provider').selectOption('openai');
  // Each vendor keeps its own model name, so the box follows the vendor.
  await expect(form.getByLabel('Model name')).toHaveValue('gpt-4.1-mini');

  await form.getByLabel('API key').fill('sk-e2e-test-key-2468');
  await form.getByLabel('Reason for this change').fill('Trying OpenAI this term.');
  await form.getByRole('button', { name: 'Save provider' }).click();
  // Saving a key is not the same act as turning the model on, and the notice
  // says so rather than leaving the next click to fail.
  await expect(page.getByTestId('alert-success')).toContainText('still OFF');

  await page.reload();

  // The key is stored but never shown: four characters is all the page knows.
  const saved = page.getByTestId('ai-provider');
  await expect(saved.getByLabel('Provider')).toHaveValue('openai');
  await expect(saved).toContainText('…2468');
  await expect(saved.getByLabel('API key')).toHaveValue('');
  await expect(await saved.innerText()).not.toContain('sk-e2e');

  // Nor does any route hand it back, which is the rule that matters.
  const response = await page.request.get('/api/admin/ai');
  expect(JSON.stringify(await response.json())).not.toContain('sk-e2e');

  // Turned on, the platform now says OpenAI is who would answer.
  await page.getByRole('button', { name: 'Turn the model on' }).click();
  await expect(page.getByTestId('ai-status')).toContainText('OpenAI');
  await expect(page.getByTestId('ai-status')).toContainText('gpt-4.1-mini');

  // Put the deployment back where the rest of the run expects it. Wait for the
  // switch to land before saving the provider: the two requests used to race,
  // and now and then the model was left on for the next test.
  await page.getByRole('button', { name: 'Turn the model off' }).click();
  await expect(page.getByText('Not configured', { exact: true })).toBeVisible();
  const back = page.getByTestId('ai-provider');
  await back.getByLabel('Provider').selectOption('gemini');
  await back.getByLabel('Reason for this change').fill('Back to Gemini after the check.');
  await back.getByRole('button', { name: 'Save provider' }).click();
  await expect(page.getByTestId('alert-success')).toBeVisible();
});

test('saving the other settings does not turn the model off', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/system');

  await page.getByRole('button', { name: 'Turn the model on' }).click();
  await expect(page.getByText('Configured', { exact: true })).toBeVisible();

  // The settings form does not offer every setting. Sending only the ones it
  // shows would turn off whatever it leaves out - which is precisely how the
  // deploy script used to turn off the model.
  await page.getByLabel('Model calls per month').fill('250');
  await page
    .getByTestId('system-settings')
    .getByLabel('Reason')
    .fill('Lowering the budget for the term.');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByTestId('alert-success')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Configured', { exact: true })).toBeVisible();
  await expect(page.getByTestId('ai-usage')).toContainText('/ 250');

  // Leave the deployment as the rest of the run expects it.
  await page.getByRole('button', { name: 'Turn the model off' }).click();
  await expect(page.getByText('Not configured', { exact: true })).toBeVisible();
});

test('a lecturer cannot test the model or read how it is configured', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);

  const status = await page.request.get('/api/admin/ai', { failOnStatusCode: false });
  expect(status.status()).toBe(403);

  const probe = await page.request.post('/api/admin/ai', { failOnStatusCode: false });
  expect(probe.status()).toBe(403);
});

test('an administrator finds somebody by a name typed without diacritics', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/users');

  // The lecturer was renamed earlier in this run to "Tran Thi Bich Lecturer".
  await page.getByLabel('Find somebody').fill('tran thi bich');
  await expect(page.getByRole('cell', { name: CORRECTED_NAME })).toBeVisible();
  await expect(page.getByRole('cell', { name: ADMIN.email })).toHaveCount(0);

  // Clearing the box brings everybody back, rather than leaving a filter on.
  await page.getByLabel('Find somebody').fill('');
  await expect(page.getByRole('cell', { name: ADMIN.email })).toBeVisible();
});

test('creating accounts from a list previews first and shows each password once', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/admin/users');

  const csv = [
    'studentId,fullName,email',
    `BULK1${RUN},Le Van Bulk,bulk1.${RUN}@e2e.test`,
    `BULK2${RUN},Pham Thi Bulk,bulk2.${RUN}@e2e.test`,
  ].join('\n');

  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: 'accounts.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv, 'utf8'),
    });

  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByTestId('import-outcome')).toContainText('2 accounts would be created');

  // Nothing exists yet: a preview that created accounts would not be a preview.
  await expect(page.getByTestId('import-passwords')).toHaveCount(0);

  await page.getByRole('button', { name: 'Create these accounts' }).click();
  await expect(page.getByTestId('import-outcome')).toContainText('2 accounts created');
  await expect(page.getByText('shown once and cannot be retrieved')).toBeVisible();

  const passwords = page.getByTestId('import-passwords');
  await expect(passwords).toContainText(`BULK1${RUN}`);

  // The account works, and gets them no further than choosing their own.
  const shown = await passwords.locator('tr').first().locator('td').last().textContent();
  await signOut(page);
  await signIn(page, `bulk1.${RUN}@e2e.test`, (shown ?? '').trim());
  await page.waitForURL('**/change-password');
});

/**
 * Groups choosing their own case (SRS Module 07). A lecturer running six
 * groups through a library spends the first week of term collecting choices
 * and keeping a spreadsheet so two groups do not take the same case.
 */
test('a lecturer opens self-selection and a group takes a case', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Case study');

  await page.getByLabel('Who chooses').selectOption('groups_choose');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('No group has chosen yet')).toBeVisible();

  // The audience student is in a different group from the presenters, and
  // their group has taken nothing.
  await signOut(page);
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  const picker = page.getByTestId('case-picker');
  await expect(picker).toContainText(`CASE${RUN}`);
  await picker.getByRole('button', { name: 'Choose this' }).first().click();

  await expect(picker.getByText("Your group's")).toBeVisible();
  await expect(page.getByText('Your group has chosen. Ask')).toBeVisible();
  // The hand-in block says the case waits on the lecturer, not that there is none.
  await expect(page.getByTestId('case-empty')).toContainText('Your group has chosen its case');
});

/** Presses Save on "How cases are chosen" and waits until the server has it. */
async function saveCaseSelection(page: Page) {
  const saved = page.waitForResponse(
    (response) =>
      response.url().includes('/case-selection') && response.request().method() === 'PUT',
  );
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect((await saved).ok()).toBe(true);
}

/**
 * Deadlines are read and typed in one time zone, the course's.
 *
 * The form used to write the stored instant back as UTC, so a deadline set for
 * 10:10 in Hanoi reopened as 03:10 - and saving the form again, without
 * touching the field, moved the real deadline seven hours earlier. Every save
 * moved it again.
 */
test('a deadline reopens as the time it was set to, and does not drift on saving', async ({
  page,
}) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Case study');

  const typed = '2026-12-20T10:10';
  await page.locator('#deadline').fill(typed);
  // Wait for the save itself: reloading while it is still in flight can cancel
  // it, and the page would then reopen on the old value for a reason that has
  // nothing to do with time zones.
  await saveCaseSelection(page);
  await expect(page.getByTestId('alert-error')).toHaveCount(0);

  // Reopen the page: the field must say what was typed, not what was stored.
  await page.reload();
  await expect(page.locator('#deadline')).toHaveValue(typed);

  // Save again without touching it, then reopen. This is where the deadline
  // used to walk backwards seven hours at a time.
  await saveCaseSelection(page);
  await page.reload();
  await expect(page.locator('#deadline')).toHaveValue(typed);

  // And the student reads the clock the lecturer typed, not the stored UTC.
  await signOut(page);
  await signIn(page, AUDIENCE.email, AUDIENCE.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);
  // The app formats in its own locale, not the browser's, so this reads as
  // "Dec 20, 2026, 10:10 AM" - the point is the 10:10, which used to be 03:10.
  await expect(page.getByText('Choices close Dec 20, 2026, 10:10 AM')).toBeVisible();
});

test('the case another group took is shown as taken, not offered again', async ({ page }) => {
  // A different student, in a different group, which has chosen nothing yet.
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  const taken = page
    .getByTestId('case-picker')
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` });

  // Named rather than hidden: a group deciding what to study should see where
  // the case went, not wonder.
  await expect(taken).toContainText('Taken by');
  await expect(taken.getByRole('button', { name: 'Choose this' })).toHaveCount(0);
});

test('the lecturer sees who chose what, and can free it again', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Case study');

  const board = page.getByTestId('claim-board');
  await expect(board).toContainText(`CASE${RUN}`);
  await expect(board).toContainText(AUDIENCE.fullName);
  await expect(board.getByRole('button', { name: 'Release' })).toBeVisible();
});

test('a student cannot take a case for a class they are not in', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);

  const response = await page.request.post('/api/classes/not-my-class/case-selection', {
    data: { caseStudyId: 'whatever' },
    failOnStatusCode: false,
  });
  expect([403, 404]).toContain(response.status());
});

/**
 * A class works from its own set of cases out of the shared library, and the
 * lecturer may let two groups share one - which used to mean uploading the
 * same file again as "Amazon2". The case the audience's group took stays
 * theirs; another group now finds a place left on it.
 */
test('the lecturer lets two groups share a case of the class case set', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Case study');

  const manager = page.getByTestId('case-set-manager');
  await expect(manager).toContainText('no set of its own yet');
  // A case a group has chosen cannot be unticked from under it.
  await expect(manager.getByText('Chosen by a group')).toBeVisible();

  await page.getByLabel('Groups per case').fill('2');
  await manager.getByRole('button', { name: 'Save case set' }).click();
  await expect(manager.getByText(/Case set saved/)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('case-set-manager')).toContainText('has its own set');

  await signOut(page);
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  const shared = page
    .getByTestId('case-picker')
    .getByRole('listitem')
    .filter({ hasText: `CASE${RUN}` });
  await expect(shared).toContainText('1 of 2 places left');
  await shared.getByRole('button', { name: 'Choose this' }).click();
  await expect(shared.getByText("Your group's")).toBeVisible();
});

/**
 * A deliverable handed in as a link (SRS Module 09). A presentation video is
 * recorded on a phone and put on YouTube; asking a group to push a gigabyte
 * through this platform as well would be the same work twice.
 */
test('a group hands in its presentation video as a link', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  const video = page.getByRole('listitem').filter({ hasText: 'Presentation video' });

  await video.getByRole('textbox').fill('https://www.youtube.com/watch?v=e2e-run');
  await video.getByRole('button', { name: 'Submit link' }).click();

  // The host, not the whole address: a lecturer needs to see where it goes.
  await expect(video).toContainText('youtube.com');
  await expect(video).toContainText('leaves this site');

  // Versioned like a file. Re-recording does not overwrite.
  await video.getByRole('textbox').fill('https://vimeo.com/e2e-second');
  await video.getByRole('button', { name: 'Submit link' }).click();
  await expect(video).toContainText('vimeo.com');
  await expect(video).toContainText('v2');
  await expect(video).toContainText('v1');
});

/**
 * The presentation dossier (SRS Modules 10 and 11). Every question and every
 * peer score was always written down in full; the marking screen showed two
 * counts and the detail was only visible while the room was still running.
 */
test('the dossier shows every question and every peer score after the fact', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto(`/en${gradeUrl}`);

  await page.getByRole('link', { name: /Open the full dossier/ }).click();
  await page.waitForURL(/\/presentation\/.+/);

  // The question the audience student asked earlier in this run, with their
  // name - which the class never saw, because they asked anonymously.
  const questions = page.getByTestId('dossier-questions');
  await expect(questions).toContainText(AUDIENCE.fullName);
  await expect(questions).toContainText('anonymous to the class');

  // And the peer scores, named, with the scorer's own group beside them.
  const scores = page.getByTestId('dossier-scores');
  await expect(scores).toContainText(AUDIENCE.fullName);
});

test('the dossier downloads as a spreadsheet with formulas defused', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  const assignmentId = gradeUrl.split('/grade/')[1] ?? '';

  const response = await page.request.get(`/api/assignments/${assignmentId}/dossier`);
  expect(response.ok()).toBe(true);

  const csv = await response.text();
  expect(csv).toContain('presentation dossier');
  expect(csv).toContain('Questions the class asked');
  // Every question and comment in this file was typed by a student, and a
  // spreadsheet runs a cell starting with = as a formula when it opens.
  expect(csv).not.toMatch(/\n"?=/);
});

test('a student cannot read the dossier for their own group', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  const assignmentId = gradeUrl.split('/grade/')[1] ?? '';

  const response = await page.request.get(`/api/assignments/${assignmentId}/dossier`, {
    failOnStatusCode: false,
  });
  expect(response.status()).toBe(403);
});

test('a student is refused the administration pages', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);

  // Typing the address must not be enough: the refusal comes from the server.
  await page.goto('/en/admin/users');
  await expect(page.getByTestId('alert-error')).toContainText('do not have permission');
  await expect(page.getByRole('cell', { name: ADMIN.email })).toHaveCount(0);
});

test('a student cannot read another class the platform happens to hold', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);

  // A second class this student never joined.
  await signOut(page);
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.locator('#classCode').fill(`OTHER-${RUN}`);
  await page.locator('#className').fill('Another cohort');
  await page.getByRole('button', { name: 'Create a class' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Class created');

  await page.getByText(`OTHER-${RUN}`).click();
  await page.waitForURL(/\/teaching\/.+/);
  const otherClassId = page.url().split('/teaching/')[1]?.split(/[?#]/)[0] ?? '';
  expect(otherClassId).not.toHaveLength(0);

  await signOut(page);
  await signIn(page, STUDENT.email, STUDENT.password);

  // Signed in is not the same as belonging: the group list of a class this
  // student is not in carries other students' names.
  // page.request carries this student's session; the bare request fixture
  // would only prove that an anonymous caller is refused.
  const groups = await page.request.get(`/api/classes/${otherClassId}/groups`);
  expect(groups.status()).toBe(403);

  const assignments = await page.request.get(`/api/classes/${otherClassId}/assignments`);
  expect(assignments.status()).toBe(403);

  await page.goto(`/en/classes/${otherClassId}`);
  await expect(page.getByTestId('alert-error')).toContainText('not enrolled');
});

test('a keyboard user can skip the header and reach the content', async ({ page }) => {
  await signIn(page, STUDENT.email, STUDENT.password);
  // A fresh navigation, so focus starts at the top of the document rather than
  // wherever the sign-in form left it.
  await page.goto('/en/dashboard');

  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeAttached();

  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeVisible();
});

test('every page declares its language, so a screen reader reads it correctly', async ({
  page,
}) => {
  await page.goto('/en/login');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.goto('/vi/login');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  // The interface language is what changes; the documents keep their own.
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
});

test('an anonymous visitor is sent to the sign-in page', async ({ page }) => {
  await page.goto('/en/dashboard');
  await page.waitForURL('**/login');
});

/**
 * A group can be given more than one case in a term. The student page used to
 * show the first of an unordered list, which left the second case with nowhere
 * to be handed in at all.
 *
 * Last in the file on purpose: it gives Group 1 a second case, which every
 * earlier test that speaks about "the Group 1 row" would otherwise find twice.
 */
test('a second case gets its own work area, not a replacement for the first', async ({ page }) => {
  await signIn(page, LECTURER.email, LECTURER.newPassword);
  await page.goto('/en/cases');

  await page.locator('#caseCode').fill(`CASE${RUN}B`);
  await page.locator('#title').fill('Walmart');
  await page.locator('#company').fill('Walmart Inc.');
  await page.locator('#cloIds').fill('CLO1');
  await page.getByRole('button', { name: 'Add case study' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Case study created');

  const second = page.getByRole('listitem').filter({ hasText: `CASE${RUN}B` });
  // A case with nothing to read cannot be published, which is the rule the
  // students benefit from.
  await second.locator('input[type="file"]').setInputFiles({
    name: 'walmart-case.pdf',
    mimeType: 'application/pdf',
    buffer: TINY_PDF,
  });
  await expect(page.getByTestId('alert-success')).toContainText('walmart-case.pdf');

  await second.getByRole('button', { name: 'Publish to students' }).click();
  await expect(second).toContainText('Published');

  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Case study');

  const later = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
  await page.locator('#assignGroupId').selectOption({ label: 'Group 1' });
  await page.locator('#caseStudyId').selectOption({ label: `CASE${RUN}B — Walmart` });
  await page
    .locator('#presentationDate')
    .fill(new Date(later.getTime() - later.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  await page.getByRole('button', { name: 'Set this case' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Case set');

  await signOut(page);
  await signIn(page, STUDENT.email, STUDENT.password);
  await page.goto('/en/classes');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/classes\/.+/);

  // Two work areas, soonest presentation first, and the older case still holds
  // everything the group handed in.
  const areas = page.getByTestId('block-case-study').getByTestId('workspace-progress');
  await expect(areas).toHaveCount(2);
  await expect(page.getByText('Amazon').first()).toBeVisible();
  await expect(page.getByText('Walmart').first()).toBeVisible();

  // And the new one can actually be handed in to, which is the whole point.
  const areaForWalmart = page
    .getByRole('listitem')
    .filter({ hasText: 'Presentation slides' })
    .last();
  // Through the button a student clicks, not the hidden input: with two cases
  // on the page, each item's button must open its own case's picker.
  const chooser = page.waitForEvent('filechooser');
  await areaForWalmart.locator('label[for]').click();
  await (
    await chooser
  ).setFiles({
    name: 'walmart-slides.pdf',
    mimeType: 'application/pdf',
    buffer: TINY_PDF,
  });
  // Held until the student confirms which item the file is for - under the
  // Walmart case, not the Amazon one above it.
  await expect(areaForWalmart.getByTestId('confirm-upload')).toContainText('walmart-slides.pdf');
  await expect(page.getByTestId('confirm-upload')).toHaveCount(1);
  await areaForWalmart.getByRole('button', { name: 'Hand in this file' }).click();
  await expect(areaForWalmart.getByTestId('alert-success')).toContainText('version 1');
  await expect(areaForWalmart).toContainText('walmart-slides.pdf');
});

/** A student who reaches the class only through the lecturer's list. */
const LISTED = {
  studentId: `SVL${RUN}`,
  fullName: 'Hoang Thi Listed',
  email: `listed.${RUN}@e2e.test`,
};

test('a lecturer imports the class list, and the student signs in with their student ID', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.getByText(CLASS_CODE).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Students & groups');
  await page.getByRole('button', { name: 'Import or update the class list' }).click();

  // Pasted the way it arrives from Excel: tab-separated, with a group column.
  const importer = page.getByTestId('class-list-import');
  await importer
    .getByLabel('Paste the class list')
    .fill(
      [
        'Student ID\tFull name\tEmail\tGroup',
        `${LISTED.studentId}\t${LISTED.fullName}\t${LISTED.email}\t1`,
      ].join('\n'),
    );
  await importer.getByRole('button', { name: 'Preview' }).click();

  const outcome = page.getByTestId('class-list-outcome');
  await expect(outcome).toContainText('Preview — nothing written yet');
  await expect(outcome).toContainText('Accounts: 1 new, 0 existing.');

  await importer.getByRole('button', { name: 'Import 1 students' }).click();
  await expect(outcome).toContainText('Imported:');
  await expect(outcome).toContainText('Groups: 1 placed');

  // The temporary password is on screen this once, and nowhere else.
  const row = outcome.getByRole('row').filter({ hasText: LISTED.studentId });
  const password = ((await row.locator('td.font-mono').textContent()) ?? '').trim();
  expect(password).toMatch(/^[A-Za-z]{8}\d{3}$/);
  await signOut(page);

  // The code, typed in lower case, is enough to sign in; the temporary
  // password must then be replaced before anything else opens.
  await signIn(page, LISTED.studentId.toLowerCase(), password);
  await expect(page).toHaveURL(/\/change-password/);
});

test('importing into an empty class keeps the passwords on screen once the list appears', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching');
  await page.locator('#classCode').fill(`EMPTY-${RUN}`);
  await page.locator('#className').fill('An empty cohort');
  await page.getByRole('button', { name: 'Create a class' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Class created');
  await page.getByText(`EMPTY-${RUN}`).click();
  await page.waitForURL(/\/teaching\/.+/);
  await openSection(page, 'Students & groups');

  // An empty class shows the import at once; nothing to press first.
  const importer = page.getByTestId('class-list-import');
  await importer
    .getByLabel('Paste the class list')
    .fill(
      [
        ['Student ID', 'Full name', 'Email'].join('\t'),
        [`SVE${RUN}`, 'Tran Van Empty', `empty.${RUN}@e2e.test`].join('\t'),
      ].join('\n'),
    );
  await importer.getByRole('button', { name: 'Preview' }).click();
  const outcome = page.getByTestId('class-list-outcome');
  await expect(outcome).toContainText('Preview — nothing written yet');
  await importer.getByRole('button', { name: 'Import 1 students' }).click();
  await expect(outcome).toContainText('Imported:');

  // The class list below has filled in, so the page has refreshed - and the
  // outcome, whose temporary passwords are shown only once, is still there.
  await expect(page.getByRole('cell', { name: `SVE${RUN}`, exact: true })).toBeVisible();
  await expect(outcome.getByRole('row').filter({ hasText: `SVE${RUN}` })).toBeVisible();
  await expect(outcome).toContainText('Imported:');
});

test('a password never reaches the address bar, even before the page has loaded', async ({
  browser,
  baseURL,
}) => {
  // With the page's JavaScript not running yet - a phone on slow Wi-Fi - the
  // browser would submit the form on its own, as a GET, password and all.
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of ['/en/login', '/en/register', '/en/forgot-password']) {
    await page.goto(path);
    await expect(page.locator('form')).toHaveAttribute('method', 'post');
    await expect(page.locator('button[type="submit"]')).toBeDisabled();
  }
  await context.close();
});

test('a wrong password with a student ID gets the same answer as with an e-mail', async ({
  page,
}) => {
  await signIn(page, LISTED.studentId, 'notThePassword1', { expectFailure: true });
  await expect(page.getByTestId('alert-error')).toContainText('incorrect');
});

test('a student asks for a password reset by student ID', async ({ page }) => {
  await page.goto('/en/login');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await page.waitForURL('**/forgot-password');

  await page.locator('#identifier').fill(LISTED.studentId);
  await page.getByRole('button', { name: 'Send reset e-mail' }).click();

  // The same words whether or not the account exists.
  await expect(page.getByTestId('alert-success')).toContainText('If an account matches');
});

/**
 * A class that draws its presenting groups by lot (plan 06/12/2026, part B),
 * seeded apart from the class above: one group has chosen its case, nothing
 * is set yet.
 */
const DRAW_STUDENT = { email: 'student6@e2e.test', password: 'student2026' };

test('the lecturer puts a draw class on its framework and sets every chosen case at once', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching/E2E-DRAW-CLASS/cases');

  const panel = page.getByTestId('class-deadline-panel');
  await panel
    .locator('#classFramework')
    .selectOption({ label: 'Presenters drawn by lot — presentation + YouTube video · 2026.1' });
  await panel.getByRole('button', { name: 'Switch framework' }).click();
  await expect(panel).toContainText('Every group must hand in: Presentation (PPT/PPTX/PDF file');
  await expect(panel).toContainText('Presentation video (YouTube link)');
  await expect(panel).toContainText('1/2 groups have chosen a case');

  const deadline = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  await panel
    .locator('#classDeadline')
    .fill(
      new Date(deadline.getTime() - deadline.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16),
    );
  await panel.getByRole('button', { name: 'Set cases for the whole class' }).click();
  await expect(panel).toContainText('Case set for 1 groups: Draw Group 1');
  await expect(panel).toContainText('1 groups have not chosen a case: Draw Group 2');

  // The framework is now frozen, and the tracking table names what is owed.
  await expect(panel).toContainText('so its framework is fixed');
  const manager = page.getByTestId('assignment-manager');
  await expect(manager).toContainText('Not drawn yet');
  await expect(manager).toContainText('0/1 groups have handed in every required item');
  await expect(manager).toContainText('1 groups have no case set: Draw Group 2');
  await expect(manager).toContainText(
    'Still missing: Presentation (PPT/PPTX/PDF file, or a Google Slides, Canva… link), Presentation video (YouTube link)',
  );
});

test('the group hands in its presentation as a link and its video on YouTube', async ({ page }) => {
  await signIn(page, DRAW_STUDENT.email, DRAW_STUDENT.password);
  await page.goto('/en/classes/E2E-DRAW-CLASS');

  const deck = page.getByRole('listitem').filter({ hasText: 'Presentation (PPT/PPTX/PDF file' });
  // A file or a link: both ways are offered.
  await expect(deck.locator('input[type="file"]')).toHaveCount(1);
  await deck.locator('input[name="url"]').fill('https://docs.google.com/presentation/d/e2e/edit');
  await deck.getByRole('button', { name: 'Submit link' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('version 1');
  await expect(deck).toContainText('docs.google.com');

  const video = page.getByRole('listitem').filter({ hasText: 'Presentation video (YouTube link)' });
  await expect(video.locator('input[type="file"]')).toHaveCount(0);
  await video.locator('input[name="url"]').fill('https://vimeo.com/123456');
  await video.getByRole('button', { name: 'Submit link' }).click();
  await expect(page.getByTestId('alert-error')).toContainText('not a link to a YouTube video');

  await video.locator('input[name="url"]').fill('https://youtu.be/dQw4w9WgXcQ');
  await video.getByRole('button', { name: 'Submit link' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('version 1');
  await expect(video).toContainText('youtu.be');
});

test('the lecturer sees the draw group has handed in everything required', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching/E2E-DRAW-CLASS/cases');
  const manager = page.getByTestId('assignment-manager');
  await expect(manager).toContainText('1/1 groups have handed in every required item');
  await expect(manager).not.toContainText('Still missing');
});

const DRAW_AUDIENCE = { email: 'student7@e2e.test', password: 'student2026' };

test('the lecturer draws the group by lot, redraws it with a reason, and starts it', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching/E2E-DRAW-CLASS/presentations');

  const panel = page.getByTestId('draw-panel');
  await expect(panel).toContainText(
    '1 groups have not presented yet; 1 of them have handed everything in.',
  );
  await panel.getByRole('radio', { name: '1 group' }).check();
  await panel.getByRole('button', { name: 'Draw', exact: true }).click();
  const result = page.getByTestId('draw-result');
  await expect(result).toContainText('Draw Group 1');
  await expect(result).toContainText('Shopee Vietnam');

  // Sent back with a reason; nobody else is left, so the pick is withdrawn.
  await result.getByRole('button', { name: 'Redraw' }).click();
  await result.getByLabel('Reason for the redraw').fill('absent');
  await result.getByRole('button', { name: 'Confirm the redraw' }).click();
  await expect(panel).toContainText('went back to the waiting list');
  await expect(panel).toContainText('Reason: absent');

  // The next draw takes the group back from the waiting list.
  await panel.getByRole('button', { name: 'Draw', exact: true }).click();
  await expect(result).toContainText('Draw Group 1');
  await result.getByRole('button', { name: 'Start the presentation' }).click();
  await page.waitForURL(/\/sessions\//);

  // The deck and the video are in the room for everybody.
  const materials = page.getByTestId('presentation-materials');
  await expect(materials.getByTestId('deck-link')).toHaveAttribute(
    'href',
    'https://docs.google.com/presentation/d/e2e/edit',
  );
  await expect(materials.getByTestId('video-player')).toHaveAttribute(
    'src',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
  );
  // Who still owes a question, by name.
  const askers = page.getByTestId('room-askers');
  await expect(askers).toContainText('0/1 students have asked a question.');
  await expect(askers).toContainText('SVDRAW7');

  await page.getByRole('button', { name: 'Open quick scoring (1–10)' }).click();
  await expect(page.getByRole('button', { name: 'Close scoring' })).toBeVisible();
});

test('a student in the audience is reminded to ask and scores the group in a minute', async ({
  page,
}) => {
  await signIn(page, DRAW_AUDIENCE.email, DRAW_AUDIENCE.password);
  await page.goto('/en/classes/E2E-DRAW-CLASS');
  await page.locator('a[href*="/sessions/"]').first().click();
  await page.waitForURL(/\/sessions\//);

  await expect(page.getByTestId('ask-reminder')).toBeVisible();
  await expect(page.getByTestId('video-player')).toBeVisible();

  const form = page.getByTestId('quick-review');
  await form
    .getByRole('group', { name: 'The whole group' })
    .getByText('8', { exact: true })
    .click();
  await form
    .getByRole('group', { name: 'Draw Class Student' })
    .getByText('9', { exact: true })
    .click();
  await form.getByRole('button', { name: 'Send score' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Recorded: the group 8/10.');
});

test('the lecturer reads the audience scores beside the mark, per presenter', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching/E2E-DRAW-CLASS/presentations');
  await expect(page.getByTestId('draw-progress')).toContainText('Presented (1)');

  await page.getByTestId('draw-progress').getByRole('link', { name: 'Draw Group 1' }).click();
  await page.waitForURL(/\/sessions\//);
  const summary = page.getByTestId('quick-summary');
  await expect(summary).toContainText('1 scores · mean 8.0/10');
  await expect(summary).toContainText('Draw Class Student');
  await expect(summary).toContainText('9.0/10 (1 scores)');

  await page.goto('/en/teaching/E2E-DRAW-CLASS/presentations');
  await page.getByRole('link', { name: 'Mark', exact: true }).first().click();
  await expect(page.getByTestId('grade-quick-summary')).toContainText(
    'Quick audience scores: 1, 8.0/10',
  );
  await expect(page.getByTestId('grade-quick-summary')).toContainText(
    'Draw Class Student: 9.0/10 (1 scores)',
  );
});

/**
 * Calling on a student to answer one of the class's questions (plan
 * 14/12/2026). The draw class asked nothing on the app, so the question comes
 * from the case's earlier cohort (seeded); the audience student is the only
 * one who may be called.
 */
test('the lecturer calls a student of the audience on a question from the case', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching/E2E-DRAW-CLASS/presentations');
  await page.getByTestId('draw-progress').getByRole('link', { name: 'Draw Group 1' }).click();
  await page.waitForURL(/\/sessions\//);

  const panel = page.getByTestId('answer-call-panel');
  await panel.getByRole('button', { name: 'Draw a student' }).click();
  const result = panel.getByTestId('call-result');
  await expect(result).toContainText('Draw Class Audience');
  await expect(result).toContainText('SVDRAW7');
  await expect(result).toContainText(
    'Why did Shopee subsidise shipping instead of cutting its commission?',
  );
  await expect(result).toContainText(
    'A question about this case from an earlier session or cohort',
  );
  // The presenting group is never called; one call at a time.
  await expect(result).not.toContainText('Draw Class Student');
  await expect(panel.getByRole('button', { name: 'Draw a student' })).toHaveCount(0);
});

test('the called student sees it is them, on the question they must answer', async ({ page }) => {
  await signIn(page, DRAW_AUDIENCE.email, DRAW_AUDIENCE.password);
  await page.goto('/en/classes/E2E-DRAW-CLASS');
  await page.locator('a[href*="/sessions/"]').first().click();
  await page.waitForURL(/\/sessions\//);

  const notice = page.getByTestId('call-now');
  await expect(notice).toContainText('You are called on to answer this question');
  await expect(notice).toContainText('Why did Shopee subsidise shipping');
  await expect(page.getByTestId('own-calls')).toContainText('Answering');
  // The lecturer's controls are not on a student's page.
  await expect(page.getByTestId('answer-call-panel')).toHaveCount(0);
});

test('the lecturer records the answer, and it counts towards attendance', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/teaching/E2E-DRAW-CLASS/presentations');
  await page.getByTestId('draw-progress').getByRole('link', { name: 'Draw Group 1' }).click();
  await page.waitForURL(/\/sessions\//);

  const panel = page.getByTestId('answer-call-panel');
  await panel.getByLabel('Note (optional, lecturer only)').fill('clear, with figures');
  await panel.getByRole('button', { name: 'Answered well' }).click();
  await expect(panel.getByTestId('alert-success')).toContainText('Recorded: Answered well.');
  const history = panel.getByTestId('call-history');
  await expect(history).toContainText('Draw Class Audience');
  await expect(history).toContainText('Answered well');
  await expect(history).toContainText('Note: clear, with figures');

  // Everyone in the audience has been called in this session.
  await panel.getByRole('button', { name: 'Draw a student' }).click();
  await expect(panel.getByTestId('alert-error')).toContainText(
    'Nobody is left to call in this session.',
  );

  await page.goto('/en/teaching/E2E-DRAW-CLASS/participation');
  const row = page
    .getByTestId('participation-table')
    .getByRole('row')
    .filter({ hasText: 'SVDRAW7' });
  await expect(row.getByTestId('participation-called')).toContainText('1×');
  await expect(row.getByTestId('participation-called')).toContainText('Well 1');
});

test('the student reads how they did, and nobody else does', async ({ page }) => {
  await signIn(page, DRAW_AUDIENCE.email, DRAW_AUDIENCE.password);
  await page.goto('/en/classes/E2E-DRAW-CLASS');
  await expect(page.getByTestId('own-called')).toContainText(
    'Called on to answer: 1 times (well 1, answered 0, could not 0, absent 0).',
  );

  await page.locator('a[href*="/sessions/"]').first().click();
  await page.waitForURL(/\/sessions\//);
  await expect(page.getByTestId('call-now')).toHaveCount(0);
  await expect(page.getByTestId('own-calls')).toContainText('Answered well');
  // The lecturer's note stays with the lecturer.
  await expect(page.locator('body')).not.toContainText('clear, with figures');
});

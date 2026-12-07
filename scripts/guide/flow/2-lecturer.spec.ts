import { expect, test, type Page } from '@playwright/test';
import {
  CASES,
  CLASS,
  LECTURER,
  STUDENTS,
  caption,
  daysFromNow,
  expectSuccess,
  shot,
  signIn,
  writeState,
} from './helpers';

/**
 * Lecturer: first sign-in, the case library, the class, its framework and case
 * set, the class list with groups and cases, one shared deadline, and the
 * table that follows who has handed in what.
 */

/** A short case document, printed to PDF by the browser itself. */
async function casePdf(page: Page, study: (typeof CASES)[number]) {
  const doc = await page.context().newPage();
  await doc.setContent(`
    <html><body style="font: 14px/1.5 Georgia, serif; margin: 48px">
      <p style="color:#888">E-Commerce · teaching case · demo material for the user guide</p>
      <h1>${study.code}: ${study.title}</h1>
      <p><b>Company:</b> ${study.company}</p>
      <h2>Background</h2>
      <p>This short document stands in for a full case study. In class, the case text
      describes the company, its market and the decision its managers face.</p>
      <h2>Discussion questions</h2>
      <ol>
        <li>What is the company's business model, and how does it make money?</li>
        <li>Who are its customers, and what keeps them coming back?</li>
        <li>What would you recommend management do next, and why?</li>
      </ol>
    </body></html>`);
  const buffer = await doc.pdf({ format: 'A4' });
  await doc.close();
  return buffer;
}

test('lecturer', async ({ page }) => {
  // --- First sign-in ---
  await page.goto('/en/login');
  await caption(page, 'First sign-in with the temporary password');
  await page.locator('#identifier').fill(LECTURER.email);
  await page.locator('#password').fill(LECTURER.temporaryPassword);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/change-password');

  await caption(page, 'Choose your own password');
  await page.locator('#newPassword').fill(LECTURER.password);
  await page.locator('#confirmPassword').fill(LECTURER.password);
  await shot(page, 'l01-change-password', [
    {
      target: page.getByText('temporary password', { exact: false }).first(),
      note: 'The app asks for a new password before anything else opens.',
    },
    { target: page.locator('#newPassword'), note: 'Your new password.' },
    { target: page.locator('#confirmPassword'), note: 'The same password again.' },
    {
      target: page.getByRole('button', { name: 'Change password' }),
      note: 'Save it. From now on you sign in with this password.',
    },
  ]);
  await page.getByRole('button', { name: 'Change password' }).click();
  await page.waitForURL(/\/(dashboard|login)$/, { timeout: 30_000 });
  if (page.url().endsWith('/login')) {
    await page.locator('#identifier').fill(LECTURER.email);
    await page.locator('#password').fill(LECTURER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL('**/dashboard');
  }
  await shot(page, 'l02-dashboard', [
    {
      target: page.getByRole('link', { name: 'Case study library' }).first(),
      note: 'Case study library: the cases, shared by every class.',
    },
    {
      target: page.getByRole('link', { name: 'Teaching' }).first(),
      note: 'Teaching: the classes you run.',
    },
    {
      target: page.getByRole('link', { name: 'Assessment framework' }).first(),
      note: 'Assessment framework: how presentations are marked.',
    },
  ]);

  // --- The case library ---
  await caption(page, 'Add the case studies to the library');
  await page.goto('/en/cases');
  for (const [index, study] of CASES.entries()) {
    await page.locator('#caseCode').fill(study.code);
    await page.locator('#title').fill(study.title);
    await page.locator('#company').fill(study.company);
    await page.locator('#cloIds').fill('CLO1, CLO2, CLO3');
    await page.locator('#language').selectOption('en');
    if (index === 0) {
      await shot(page, 'l03-case-form', [
        {
          target: page.locator('#caseCode'),
          note: 'A short code. Students and the class list use it, e.g. CASE01.',
        },
        { target: page.locator('#title'), note: 'Title of the case.' },
        { target: page.locator('#company'), note: 'The company it is about.' },
        { target: page.locator('#courseId'), note: 'The course it belongs to.' },
        { target: page.locator('#cloIds'), note: 'Learning outcomes the case measures.' },
        {
          target: page.getByRole('button', { name: 'Add case study' }),
          note: 'Add it. It starts as a draft that students cannot see.',
        },
      ]);
    }
    await page.getByRole('button', { name: 'Add case study' }).click();
    await expectSuccess(page, 'Case study created');

    const item = page.locator('li.surface-card').filter({ hasText: study.code });
    await item
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: `${study.code.toLowerCase()}-case.pdf`,
        mimeType: 'application/pdf',
        buffer: await casePdf(page, study),
      });
    await expectSuccess(page, `${study.code.toLowerCase()}-case.pdf`);
    if (index === 0) {
      await caption(page, 'Upload the case file, then publish it');
      await shot(page, 'l04-case-upload', [
        {
          target: item.locator('input[type="file"]').first(),
          note: 'Upload the case material: PDF, Word, PowerPoint or an image.',
        },
        {
          target: item.getByText('Draft', { exact: true }),
          note: 'Still a draft: only lecturers see it.',
        },
        {
          target: item.getByRole('button', { name: 'Publish to students' }),
          note: 'Publish it when it is ready.',
        },
      ]);
    }
    await item.getByRole('button', { name: 'Publish to students' }).click();
    await expect(item).toContainText('Published');
  }
  await shot(page, 'l05-case-library', [
    {
      target: page
        .locator('li.surface-card')
        .filter({ hasText: CASES[0]!.code })
        .getByText('Published', { exact: true }),
      note: 'Published: students of a class offered this case can read it.',
    },
    {
      target: page
        .locator('li.surface-card')
        .filter({ hasText: CASES[0]!.code })
        .getByRole('link', { name: 'Question bank' }),
      note: 'Question bank: prepared questions for the presentation day.',
    },
  ]);

  // --- The class ---
  await caption(page, 'Create the class');
  await page.goto('/en/teaching');
  await page.locator('#classCode').fill(CLASS.code);
  await page.locator('#className').fill(CLASS.name);
  await page.locator('#language').selectOption('en');
  await page.locator('#joinMode').selectOption('code');
  await shot(page, 'l06-create-class', [
    {
      target: page.locator('#classCode'),
      note: 'Class code: students type it to join (capitals, digits, hyphens).',
    },
    { target: page.locator('#className'), note: 'Class name.' },
    {
      target: page.locator('#courseId'),
      note: 'Course and semester, set up by the administrator.',
    },
    { target: page.locator('#language'), note: 'Language of the class.' },
    {
      target: page.locator('#joinMode'),
      note: 'How students join: straight away with the code, after your approval, or closed.',
    },
    { target: page.getByRole('button', { name: 'Create a class' }), note: 'Create the class.' },
  ]);
  await page.getByRole('button', { name: 'Create a class' }).click();
  await expectSuccess(page, 'Class created');

  await page.getByText(CLASS.code).first().click();
  await page.waitForURL(/\/teaching\/[^/]+$/);
  const classId = page.url().split('/teaching/')[1]!.split(/[?#]/)[0]!;
  writeState({ classId });
  const menu = page.getByTestId('class-menu');
  await shot(page, 'l07-class-page', [
    {
      target: menu.getByRole('link', { name: 'Class home' }),
      note: 'The class menu, the same on every page of the class. Class home: the figures, what is waiting on you, what falls due soon.',
    },
    {
      target: menu.getByRole('link', { name: 'Students & groups' }),
      note: 'Students & groups: the class list and the groups.',
    },
    {
      target: menu.getByRole('link', { name: 'Case study' }),
      note: 'Case study: framework, the class’s cases, who chooses, each group’s case.',
    },
    {
      target: menu.getByRole('link', { name: 'Presentations' }),
      note: 'Presentations: the draw, the rooms, questions & answers.',
    },
    {
      target: menu.getByRole('link', { name: 'Group project' }),
      note: 'Group project: deadline, brief, who handed in what.',
    },
    {
      target: menu.getByRole('link', { name: 'Tracking' }),
      note: 'Tracking: the hand-in table, the class report, participation and attendance.',
    },
    {
      target: page.getByTestId('class-tasks'),
      note: 'Waiting on you: each line opens the page where it is done.',
    },
  ]);

  // --- The framework: presenters drawn by lot ---
  await caption(page, 'Put the class on the draw framework');
  await openSection(page, 'Case study');
  const panel = page.getByTestId('class-deadline-panel');
  await panel
    .locator('#classFramework')
    .selectOption({ label: 'Presenters drawn by lot — presentation + YouTube video · 2026.1' });
  await shot(page, 'l08-framework', [
    {
      target: panel.locator('#classFramework'),
      note: 'Choose the framework: here, presenting groups are drawn by lot on the day.',
    },
    {
      target: panel.getByRole('button', { name: 'Switch framework' }),
      note: 'Switch. This is only possible before any case is set.',
    },
  ]);
  await panel.getByRole('button', { name: 'Switch framework' }).click();
  await expect(panel).toContainText('Presentation video (YouTube link)');

  // --- The class case set ---
  await caption(page, 'Choose the cases this class works from');
  const caseSet = page.getByTestId('case-set-manager');
  await caseSet.getByRole('button', { name: 'Select all of this course' }).click();
  await page.locator('#groupsPerCase').fill('1');
  await shot(page, 'l09-case-set', [
    { target: page.getByTestId('case-set-list'), note: 'Tick the cases this class works from.' },
    {
      target: caseSet.getByRole('button', { name: 'Select all of this course' }),
      note: 'Or select every published case of the course at once.',
    },
    {
      target: page.locator('#groupsPerCase'),
      note: 'How many groups may take the same case (1 = one group per case).',
    },
    { target: caseSet.getByRole('button', { name: 'Save case set' }), note: 'Save.' },
  ]);
  await caseSet.getByRole('button', { name: 'Save case set' }).click();
  await expect(caseSet.getByText(/Case set saved/)).toBeVisible();

  // --- The class list ---
  await caption(page, 'Import the class list, with groups and cases');
  await openSection(page, 'Students & groups');
  const importer = page.getByTestId('class-list-import');
  const list = [
    'Student ID\tFull name\tEmail\tGroup\tCase',
    ...STUDENTS.map((s) =>
      (s.listedInGroup
        ? [s.studentId, s.fullName, s.email, String(s.group), s.case]
        : [s.studentId, s.fullName, s.email, '', '']
      ).join('\t'),
    ),
  ].join('\n');
  await importer.getByLabel('Paste the class list').fill(list);
  await importer.getByRole('button', { name: 'Preview' }).click();
  const outcome = page.getByTestId('class-list-outcome');
  await expect(outcome).toContainText('Preview — nothing written yet');
  await shot(page, 'l10-import-preview', [
    {
      target: importer.getByLabel('Paste the class list'),
      note: 'Paste from Excel: Student ID, Full name, Email, and optionally Group and Case (the case code).',
    },
    { target: importer.getByLabel('Choose a list file'), note: 'Or choose a CSV file.' },
    {
      target: outcome,
      note: 'Preview first: nothing is written yet. Check the counts and any line that needs attention.',
    },
    {
      target: importer.getByRole('button', { name: `Import ${STUDENTS.length} students` }),
      note: 'Then import.',
    },
  ]);
  await importer.getByRole('button', { name: `Import ${STUDENTS.length} students` }).click();
  await expect(outcome).toContainText('Imported:');

  const tempPasswords: Record<string, string> = {};
  for (const student of STUDENTS) {
    const row = outcome.getByRole('row').filter({ hasText: student.studentId });
    tempPasswords[student.studentId] = (
      (await row.locator('td.font-mono').textContent()) ?? ''
    ).trim();
  }
  writeState({ tempPasswords });
  // The guide shows where the passwords are, not the passwords.
  await outcome
    .locator('td.font-mono')
    .evaluateAll((cells) =>
      cells.forEach((cell) => ((cell as HTMLElement).style.filter = 'blur(5px)')),
    );
  await shot(page, 'l11-import-done', [
    {
      target: outcome.getByText(/^Groups:/),
      note: 'Students placed in their groups; new groups are created as needed.',
    },
    { target: outcome.getByText(/^Cases:/), note: 'Each group has the case from the list.' },
    {
      target: outcome.getByRole('button', { name: 'Download temporary passwords (CSV)' }),
      note: 'Temporary passwords are shown ONCE: download them now to hand out.',
    },
    {
      target: outcome.getByRole('row').filter({ hasText: STUDENTS[0]!.studentId }),
      note: 'One line per student: account, group, case, temporary password.',
    },
  ]);

  await caption(page, 'Groups');
  await page.reload();
  await shot(page, 'l12-groups', [
    {
      target: page.getByRole('button', { name: /^Randomly place/ }),
      note: 'Students still without a group can be placed at random, or join a group themselves.',
    },
    {
      target: page.getByRole('button', { name: 'Lock all groups' }),
      note: 'Lock the groups when group formation is over.',
    },
    {
      target: page.getByRole('button', { name: 'Add more groups' }),
      note: 'Or create empty groups for students to join themselves.',
    },
    {
      target: page.getByTestId('group-card').first().getByRole('button', { name: 'Edit' }),
      note: 'One line per group, with who is in it. Edit opens the group: capacity, roles, lock, remove a member.',
    },
  ]);

  await caption(page, 'A group students join themselves');
  await page.getByRole('button', { name: 'Add more groups' }).click();
  await page.locator('#count').fill('1');
  await page.locator('#maxMembers').fill('4');
  await page.locator('#formationMode').selectOption('student_self_join');
  await shot(page, 'l12b-create-group', [
    { target: page.locator('#count'), note: 'How many new groups.' },
    { target: page.locator('#maxMembers'), note: 'Members per group.' },
    {
      target: page.locator('#formationMode'),
      note: 'Students join themselves, you place them, or the class is divided at random.',
    },
    { target: page.getByRole('button', { name: 'Create groups' }), note: 'Create.' },
  ]);
  await page.getByRole('button', { name: 'Create groups' }).click();
  await expectSuccess(page, 'Created 1');

  await caption(page, 'Let groups choose their own case');
  await openSection(page, 'Case study');
  const selection = page.locator('form').filter({ has: page.locator('#mode') });
  await selection.locator('#mode').selectOption('groups_choose');
  await selection.locator('#deadline').fill(daysFromNow(7, 23, 0));
  await shot(page, 'l12c-case-choice', [
    {
      target: selection.locator('#mode'),
      note: 'Who chooses: you assign each group a case, or groups take one each, first come first served.',
    },
    { target: selection.locator('#deadline'), note: 'When choosing closes (optional).' },
    { target: selection.getByRole('button', { name: 'Save' }), note: 'Save.' },
  ]);
  // Saving shows no message of its own: wait for the server to have it.
  const saved = page.waitForResponse(
    (response) =>
      response.url().includes('/case-selection') && response.request().method() === 'PUT',
  );
  await selection.getByRole('button', { name: 'Save' }).click();
  expect((await saved).ok()).toBe(true);

  // --- One shared deadline, every chosen case set ---
  await caption(page, 'Set every group’s case, with one deadline');
  const deadlinePanel = page.getByTestId('class-deadline-panel');
  await deadlinePanel.locator('#classDeadline').fill(daysFromNow(14, 23, 0));
  await shot(page, 'l13-deadline', [
    {
      target: deadlinePanel.getByText('Every group must hand in', { exact: false }),
      note: 'What each group must hand in under this framework.',
    },
    {
      target: deadlinePanel.getByText(/groups have chosen a case/),
      note: 'How many groups already have a case.',
    },
    { target: deadlinePanel.locator('#classDeadline'), note: 'One deadline for the whole class.' },
    {
      target: deadlinePanel.getByRole('button', { name: 'Set cases for the whole class' }),
      note: 'Set each group’s case with this deadline. Press again later to change the deadline or add late choices.',
    },
  ]);
  await deadlinePanel.getByRole('button', { name: 'Set cases for the whole class' }).click();
  await expect(deadlinePanel).toContainText('Case set for 3 groups');

  await caption(page, 'Follow who has handed in what');
  await page.reload();
  const manager = page.getByTestId('assignment-manager');
  await expect(manager).toContainText('Not drawn yet');
  await shot(page, 'l14-tracking', [
    {
      target: manager.getByText(/groups have handed in every required item/),
      note: 'How many groups have handed in everything.',
    },
    {
      target: manager.getByRole('row').nth(1),
      note: 'One row per group: its case, the deadline, what is handed in.',
    },
    { target: manager.getByText(/^Still missing/).first(), note: 'What a group still owes.' },
  ]);

  // --- The class group project: a separate piece of work, its own deadline ---
  await caption(page, 'Open the group project');
  await openSection(page, 'Group project');
  const project = page.getByTestId('project-manager');
  await project.locator('#projectTemplate').selectOption('ecom-app');
  await project.locator('#projectDeadline').fill(daysFromNow(42, 23, 0));
  await project
    .locator('#projectReason')
    .fill('Final week of the course, as announced in week one.');
  await shot(page, 'l15-project', [
    {
      target: project.locator('#projectTemplate'),
      note: 'The project brief: ECOM OCT 2026 (build an app) asks for the report, slides, video, app URL, code and handover pack. It can be changed until the first group hands something in.',
    },
    {
      target: project.locator('#projectDeadline'),
      note: 'One project deadline for the whole class.',
    },
    { target: project.locator('#projectReason'), note: 'A short reason, kept in the record.' },
    {
      target: project.getByRole('button', { name: 'Set the deadline' }),
      note: 'Open the project: every group sees its own hand-in block at once.',
    },
  ]);
  await project.getByRole('button', { name: 'Set the deadline' }).click();
  await expect(page.getByTestId('alert-success').first()).toBeVisible();

  await expect(project.getByTestId('project-summary')).toBeVisible();

  // --- Back to the class home, now that there is something to show ---
  await caption(page, 'The class home');
  await openSection(page, 'Class home');
  await shot(page, 'l16-class-home', [
    {
      target: page.getByTestId('class-figures'),
      note: 'Four figures: students signed up, groups, case study handed in, group project handed in. Click one to open its page.',
    },
    {
      target: page.getByTestId('class-tasks'),
      note: 'Waiting on you: join requests, students without a group, chosen cases to confirm, work to mark.',
    },
    {
      target: page.getByTestId('class-upcoming'),
      note: 'What falls due in the next 14 days.',
    },
  ]);
});

/** Opens one part of the class from the class menu. */
async function openSection(page: Page, name: string) {
  const link = page.getByTestId('class-menu').getByRole('link', { name }).first();
  await link.click();
  await expect(link).toHaveAttribute('aria-current', 'page');
}

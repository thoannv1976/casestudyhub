import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  CLASS,
  LECTURER,
  STUDENTS,
  caption,
  expectSuccess,
  readState,
  shot,
  signIn,
  signOut,
  studentPassword,
} from './helpers';

/**
 * Students and the class day. The recorded window follows one student,
 * ECD012 (listed without a group), and the lecturer; the other students act in
 * windows of their own that are not recorded: they hand in, ask and score, so
 * the room is not empty.
 *
 * Groups 1 and 4 hand in everything, group 2 only its deck, group 3 nothing,
 * so a draw of two always picks groups 1 and 4.
 */

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 860 };
const ME = STUDENTS.find((s) => s.studentId === 'ECD012')!;
const YOUTUBE = 'https://youtu.be/jNQXAC9IVRw';

function student(id: string) {
  return STUDENTS.find((s) => s.studentId === id)!;
}

/** Signs a student in from their temporary password, in a window of their own. */
async function studentWindow(browser: Browser, baseURL: string, id: string): Promise<Page> {
  const context = await browser.newContext({
    baseURL,
    locale: 'en-GB',
    timezoneId: 'Asia/Ho_Chi_Minh',
    viewport: DESKTOP,
  });
  const p = await context.newPage();
  const temp = readState().tempPasswords?.[id];
  if (!temp) throw new Error(`no temporary password for ${id}: run 2-lecturer first`);
  await p.goto('/en/login');
  await p.locator('#identifier').fill(id);
  await p.locator('#password').fill(temp);
  await p.getByRole('button', { name: 'Sign in' }).click();
  await p.waitForURL('**/change-password');
  await p.locator('#newPassword').fill(studentPassword(id));
  await p.locator('#confirmPassword').fill(studentPassword(id));
  await p.getByRole('button', { name: 'Change password' }).click();
  await p.waitForURL('**/dashboard');
  return p;
}

/** A short slide deck, printed to PDF. */
async function deckPdf(page: Page, group: string) {
  const doc = await page.context().newPage();
  const slides = [
    'Our recommendation',
    'The market',
    'The business model',
    'What we would do next',
  ];
  await doc.setContent(
    `<html><body style="margin:0;font:28px/1.4 system-ui,sans-serif">${slides
      .map(
        (title, i) =>
          `<section style="height:100vh;box-sizing:border-box;padding:60px;page-break-after:always;background:${
            i === 0 ? '#1f6b4a' : '#fff'
          };color:${i === 0 ? '#fff' : '#111'}"><h1>${title}</h1><p>${group} · demo slide ${i + 1}</p></section>`,
      )
      .join('')}</body></html>`,
  );
  const buffer = await doc.pdf({ width: '1280px', height: '720px', printBackground: true });
  await doc.close();
  return buffer;
}

const deckItem = (p: Page) =>
  p.getByRole('listitem').filter({ hasText: 'Presentation (PPT/PPTX/PDF file' });
const videoItem = (p: Page) =>
  p.getByRole('listitem').filter({ hasText: 'Presentation video (YouTube link)' });

async function handInLink(p: Page, classId: string, deck: boolean, video: boolean) {
  await p.goto(`/en/classes/${classId}`);
  if (deck) {
    await deckItem(p)
      .locator('input[name="url"]')
      .fill('https://docs.google.com/presentation/d/demo/edit');
    await deckItem(p).getByRole('button', { name: 'Submit link' }).click();
    await expectSuccess(p, 'version 1');
  }
  if (video) {
    await videoItem(p).locator('input[name="url"]').fill(YOUTUBE);
    await videoItem(p).getByRole('button', { name: 'Submit link' }).click();
    await expectSuccess(p, 'version 1');
  }
}

async function ask(p: Page, sessionUrl: string, text: string, category: string) {
  await p.goto(sessionUrl);
  await p.locator('#text').fill(text);
  await p.locator('#category').selectOption(category);
  await p.getByRole('button', { name: 'Send question' }).click();
  await expect(
    p
      .getByRole('listitem')
      .filter({ hasText: text.slice(0, 30) })
      .first(),
  ).toBeVisible();
}

async function quickScore(p: Page, sessionUrl: string, score: string) {
  await p.goto(sessionUrl);
  const form = p.getByTestId('quick-review');
  const groups = form.getByRole('group');
  const count = await groups.count();
  for (let i = 0; i < count; i += 1) {
    await groups.nth(i).getByText(score, { exact: true }).click();
  }
  await form.getByRole('button', { name: 'Send score' }).click();
  await expect(p.getByTestId('alert-success')).toContainText('Recorded');
}

/** Signs the lecturer in on one page of the class menu (the class home by default). */
async function signInLecturer(page: Page, classId: string, section = '') {
  await signIn(page, LECTURER.email, LECTURER.password);
  await page.goto(`/en/teaching/${classId}${section}`);
}

test('class', async ({ page, browser, baseURL }) => {
  const { classId } = readState();
  if (!classId) throw new Error('no class: run 2-lecturer first');
  const base = baseURL!;

  // ===== The student's first sign-in =====
  await page.goto('/en/login');
  await caption(page, 'Student: sign in with your student ID');
  await page.locator('#identifier').fill(ME.studentId);
  await page.locator('#password').fill(readState().tempPasswords![ME.studentId]!);
  await shot(page, 's01-login', [
    { target: page.locator('#identifier'), note: 'Your student ID (or your university e-mail).' },
    { target: page.locator('#password'), note: 'The temporary password your lecturer gave you.' },
    { target: page.getByRole('button', { name: 'Sign in' }), note: 'Sign in.' },
    {
      target: page.getByRole('link', { name: 'Forgot your password?' }),
      note: 'Forgot your password? A reset link goes to your e-mail.',
    },
  ]);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/change-password');

  await caption(page, 'Choose your own password');
  await page.locator('#newPassword').fill(studentPassword(ME.studentId));
  await page.locator('#confirmPassword').fill(studentPassword(ME.studentId));
  await shot(page, 's02-change-password', [
    {
      target: page.locator('#newPassword'),
      note: 'A new password: at least 8 characters, with a letter and a digit.',
    },
    { target: page.locator('#confirmPassword'), note: 'The same password again.' },
    {
      target: page.getByRole('button', { name: 'Change password' }),
      note: 'Save. Next time, sign in with this password.',
    },
  ]);
  await page.getByRole('button', { name: 'Change password' }).click();
  await page.waitForURL('**/dashboard');

  await caption(page, 'Your dashboard');
  await shot(page, 's03-dashboard', [
    {
      target: page.getByRole('link', { name: 'My classes' }).first(),
      note: 'My classes: your class, your group and what you hand in.',
    },
    {
      target: page.getByTestId('notification-bell'),
      note: 'Notifications: new marks, answers and reminders.',
    },
    {
      target: page
        .getByRole('link', { name: 'EN' })
        .or(page.getByText('EN', { exact: true }))
        .first(),
      note: 'Switch the language: VI or EN.',
    },
  ]);

  await caption(page, 'My classes');
  await page.goto('/en/classes');
  await shot(page, 's04-classes', [
    {
      target: page.getByText(CLASS.code).first(),
      note: 'Your class is already here: your lecturer imported the class list. Open it.',
    },
    {
      target: page.locator('#classCode'),
      note: 'Only if your class is missing: type the class code from your lecturer, then Join class.',
    },
  ]);

  // The rest of the class signs in, off camera.
  const others: Record<string, Page> = {};
  for (const id of ['ECD001', 'ECD004', 'ECD007', 'ECD010', 'ECD011']) {
    others[id] = await studentWindow(browser, base, id);
  }
  const joinGroup4 = async (p: Page) => {
    await p.goto(`/en/classes/${classId}`);
    await p
      .getByTestId('group-card')
      .filter({ hasText: 'Group 4' })
      .getByRole('button', { name: 'Join this group' })
      .click();
    await expect(p.getByText('Your group', { exact: true }).first()).toBeVisible();
  };
  await joinGroup4(others.ECD010!);

  // ===== Join a group =====
  await caption(page, 'Join your group');
  await page.goto(`/en/classes/${classId}`);
  const group4 = page.getByTestId('group-card').filter({ hasText: 'Group 4' });
  await shot(page, 's05-groups', [
    {
      target: page.getByTestId('group-card').first(),
      note: 'The groups of your class, with their members. Already placed in a group by your lecturer? Skip this step.',
    },
    {
      target: group4.getByRole('button', { name: 'Join this group' }),
      note: 'Join the group you agreed with your classmates.',
    },
  ]);
  await group4.getByRole('button', { name: 'Join this group' }).click();
  await expect(page.getByText('Your group', { exact: true }).first()).toBeVisible();

  await caption(page, 'Choose your group’s case');
  const picker = page.getByTestId('case-picker');
  const case4 = picker.getByRole('listitem').filter({ hasText: 'CASE04' });
  await shot(page, 's06-choose-case', [
    { target: group4, note: 'Your group, and its members.' },
    {
      target: picker.getByRole('listitem').filter({ hasText: 'CASE01' }),
      note: 'A case another group has taken is shown as taken.',
    },
    {
      target: case4.getByRole('button', { name: 'Choose this' }),
      note: 'Choose a case that is still free: first come, first served. One member chooses for the whole group.',
    },
  ]);
  await case4.getByRole('button', { name: 'Choose this' }).click();
  await expect(case4.getByText("Your group's")).toBeVisible();
  await joinGroup4(others.ECD011!);

  // The lecturer sets the case the group chose, with the class deadline.
  const lecturerWindow = await browser.newContext({
    baseURL: base,
    locale: 'en-GB',
    viewport: DESKTOP,
  });
  const lp = await lecturerWindow.newPage();
  await signInLecturer(lp, classId, '/cases');
  await lp
    .getByTestId('class-deadline-panel')
    .getByRole('button', { name: 'Update the deadline and set new choices' })
    .click();
  await expect(lp.getByTestId('class-deadline-panel')).toContainText('Case set for 1 groups');
  await lecturerWindow.close();

  // ===== Hand in =====
  await caption(page, 'Hand in your presentation and your video');
  await page.goto(`/en/classes/${classId}`);
  await deckItem(page)
    .locator('input[type="file"]')
    .setInputFiles({
      name: 'group4-presentation.pdf',
      mimeType: 'application/pdf',
      buffer: await deckPdf(page, 'Group 4'),
    });
  await deckItem(page).getByRole('button', { name: 'Hand in this file' }).click();
  await expectSuccess(page, 'version 1');
  await videoItem(page).locator('input[name="url"]').fill(YOUTUBE);
  await shot(page, 's07-hand-in', [
    {
      target: deckItem(page).getByText('Choose a new version'),
      note: 'Presentation: upload a PDF or PowerPoint file — it is uploaded as soon as you choose it…',
    },
    {
      target: deckItem(page).locator('input[name="url"]'),
      note: '…or paste a Google Slides, Canva or OneDrive link.',
    },
    {
      target: videoItem(page).locator('input[name="url"]'),
      note: 'Presentation video: the YouTube link (Unlisted is fine).',
    },
    {
      target: videoItem(page).getByRole('button', { name: 'Submit link' }),
      note: 'Submit the link.',
    },
  ]);
  await videoItem(page).getByRole('button', { name: 'Submit link' }).click();
  await expectSuccess(page, 'version 1');

  await caption(page, 'Hand in again: a new version');
  await deckItem(page)
    .locator('input[type="file"]')
    .setInputFiles({
      name: 'group4-presentation-final.pdf',
      mimeType: 'application/pdf',
      buffer: await deckPdf(page, 'Group 4 (final)'),
    });
  await deckItem(page).getByRole('button', { name: 'Hand in this file' }).click();
  await expectSuccess(page, 'version 2');
  await shot(page, 's08-handed-in', [
    {
      target: deckItem(page)
        .getByText(/Version 2/)
        .first(),
      note: 'Handing in again makes a new version; the latest one counts. Before the deadline, nothing is late.',
    },
    {
      target: videoItem(page)
        .getByText(/Version 1/)
        .first(),
      note: 'Your video link is recorded.',
    },
  ]);

  // ===== Two assignments, two blocks =====
  await caption(page, 'Two assignments, two places to hand in');
  await page.reload();
  const summary = page.getByRole('navigation', { name: 'Your two assignments' });
  await shot(
    page,
    's08b-two-blocks',
    [
      {
        target: summary.getByRole('link').first(),
        note: 'Assignment 1, the case study presentation (blue): how many required items are in, and the deadline. Click to jump to it.',
      },
      {
        target: summary.getByRole('link').nth(1),
        note: 'Assignment 2, the group project (orange): a separate piece of work with its own deadline.',
      },
    ],
    { scrollTo: page.locator('h1') },
  );

  await caption(page, 'Hand in the group project');
  const projectBlock = page.getByTestId('block-group-project');
  const appUrl = projectBlock.getByRole('listitem').filter({ hasText: 'App URL on Google Cloud' });
  await appUrl.locator('input[name="url"]').fill('https://group4-shop-demo.a.run.app');
  await shot(page, 's08c-project', [
    {
      target: projectBlock.getByRole('heading', { name: 'Group project', exact: true }),
      note: 'The group project block. Hand the project in here, not in the case study block.',
    },
    {
      target: projectBlock.getByText(/Do not hand in demo-account passwords/),
      note: 'Never put passwords here: send the demo accounts to your lecturer privately.',
    },
    {
      target: projectBlock.getByTestId('workspace-progress'),
      note: 'How many of the required project items are in.',
    },
    {
      target: appUrl.locator('input[name="url"]'),
      note: 'Links (video, app URL, source code) are pasted; files (report, slides, timing sheet, handover pack) are uploaded.',
    },
  ]);
  await appUrl.getByRole('button', { name: 'Submit link' }).click();
  await expectSuccess(page, 'version 1');

  await caption(page, 'Your dashboard: done, still to do, class statistics');
  await page.goto('/en/dashboard');
  const board = page.getByTestId('student-panel').first();
  await shot(
    page,
    's08d-student-board',
    [
      {
        target: board.getByTestId('student-todo'),
        note: 'Still to do: every item your group still owes, overdue first, with its deadline. Click one to go straight to it.',
      },
      {
        target: board.getByTestId('student-done'),
        note: 'Done: what your group has handed in, with version and time.',
      },
      {
        target: board.getByTestId('student-stats'),
        note: 'Class statistics: how many groups have handed in everything, and your questions and attendance against the class average.',
      },
    ],
    { scrollTo: board },
  );
  await signOut(page);

  // ===== The rest of the class hands in, off camera =====
  await handInLink(others.ECD001!, classId, true, true); // group 1: everything
  await handInLink(others.ECD004!, classId, true, false); // group 2: deck only

  // ===== The lecturer draws =====
  await signInLecturer(page, classId, '/presentations');
  await caption(page, 'Lecturer: draw the presenting groups');
  const drawPanel = page.getByTestId('draw-panel');
  await drawPanel.getByRole('radio', { name: '2 groups' }).check();
  await shot(page, 'c01-draw', [
    {
      target: drawPanel.getByText(/groups have not presented yet/),
      note: 'Groups still to present, and how many have handed everything in.',
    },
    { target: drawPanel.getByRole('radio', { name: '2 groups' }), note: 'Draw one or two groups.' },
    {
      target: drawPanel.getByText('Include groups that have not handed everything in'),
      note: 'Normally only groups that handed everything in are drawn.',
    },
    {
      target: drawPanel.getByRole('button', { name: 'Draw', exact: true }),
      note: 'Draw. The lot is drawn on the server and recorded.',
    },
  ]);
  await drawPanel.getByRole('button', { name: 'Draw', exact: true }).click();
  const result = page.getByTestId('draw-result');
  await expect(result).toContainText('Group 1');
  await expect(result).toContainText('Group 4');
  const pick = (name: string) => result.locator('li').filter({ hasText: name });
  await shot(page, 'c02-draw-result', [
    {
      target: result.locator('li').first(),
      note: 'The groups drawn, in presenting order, with their case.',
    },
    {
      target: page.getByRole('button', { name: 'Show full screen' }),
      note: 'Show the result full screen on the projector.',
    },
    {
      target: result.getByRole('button', { name: 'Redraw', exact: true }).first(),
      note: 'Redraw a group (for example, absent): a reason is required and recorded.',
    },
    {
      target: result.getByRole('button', { name: 'Start the presentation' }).first(),
      note: 'Start the presentation: this opens the room.',
    },
  ]);
  await pick('Group 4').getByRole('button', { name: 'Redraw', exact: true }).click();
  await pick('Group 4').getByLabel('Reason for the redraw').fill('The group is absent');
  await shot(page, 'c03-redraw', [
    {
      target: pick('Group 4').getByLabel('Reason for the redraw'),
      note: 'Why the group is redrawn.',
    },
    {
      target: pick('Group 4').getByRole('button', { name: 'Confirm the redraw' }),
      note: 'Confirm: another waiting group is drawn in its place.',
    },
  ]);
  await pick('Group 4').getByRole('button', { name: 'Redraw', exact: true }).click(); // not this time

  // ===== Group 1 presents; the student is in the audience =====
  await caption(page, 'Start the first presentation');
  await pick('Group 1').getByRole('button', { name: 'Start the presentation' }).click();
  await page.waitForURL(/\/sessions\//);
  const session1 = new URL(page.url()).pathname;
  await page.getByRole('button', { name: 'Open quick scoring (1–10)' }).click();
  await expect(page.getByRole('button', { name: 'Close scoring' })).toBeVisible();
  await shot(page, 'c04-room-lecturer', [
    {
      target: page.getByText('Clock', { exact: true }).first(),
      note: 'The clock, against the time the framework allows.',
    },
    {
      target: page.getByTestId('presentation-materials'),
      note: 'The group’s presentation and video, open for the whole class.',
    },
    { target: page.getByTestId('room-askers'), note: 'Who has not asked a question yet, by name.' },
    {
      target: page.getByRole('button', { name: 'Close scoring' }),
      note: 'Quick scoring (1–10) is open; close it when the class is done.',
    },
  ]);
  await signOut(page);

  await ask(
    others.ECD007!,
    session1,
    'How does Shopee keep sellers from leaving for TikTok Shop?',
    'critical',
  );

  await caption(page, 'Student: the presentation room on your phone');
  await page.setViewportSize(PHONE);
  await signIn(page, ME.studentId, studentPassword(ME.studentId));
  await page.goto(`/en/classes/${classId}`);
  const roomLink = page.locator('a[href*="/sessions/"]').first();
  await shot(page, 's09-in-class-now', [
    {
      target: roomLink,
      note: 'During class, the presentation now running appears here. Tap to open the room.',
    },
  ]);
  await roomLink.click();
  await page.waitForURL(/\/sessions\//);
  await shot(
    page,
    's10-room',
    [
      {
        target: page.getByTestId('ask-reminder'),
        note: 'A reminder until you have asked this group your question.',
      },
      {
        target: page.getByTestId('deck-link'),
        note: 'Open the group’s slides on your own screen…',
      },
      {
        target: page.getByRole('link', { name: 'Open the video on YouTube' }),
        note: '…and its video.',
      },
    ],
    { scrollTo: page.getByTestId('ask-reminder') },
  );

  await caption(page, 'Ask the group your question');
  await page.locator('#text').fill('Which figure shows that free shipping pays for itself?');
  await page.locator('#category').selectOption('evidence');
  await shot(page, 's11-ask', [
    {
      target: page.locator('#text'),
      note: 'Your one question for this group. You can change it while the window is open.',
    },
    {
      target: page.locator('#category'),
      note: 'The type of question: clarification, evidence, critique, application or decision.',
    },
    {
      target: page.locator('#anonymousToClass'),
      note: 'Hide your name from classmates (the lecturer still sees it).',
    },
    { target: page.getByRole('button', { name: 'Send question' }), note: 'Send.' },
  ]);
  await page.getByRole('button', { name: 'Send question' }).click();
  const mine = page.getByRole('listitem').filter({ hasText: 'free shipping pays' });
  await expect(mine.first()).toBeVisible();
  const theirs = page.getByRole('listitem').filter({ hasText: 'TikTok Shop' });
  await shot(page, 's12-question-wall', [
    { target: mine.first(), note: 'Your question on the wall.' },
    {
      target: theirs.getByRole('button', { name: /Interested/ }),
      note: 'Mark the questions you also want answered.',
    },
  ]);
  await theirs.getByRole('button', { name: /Interested/ }).click();

  await caption(page, 'Score the group, 1 to 10');
  const quick = page.getByTestId('quick-review');
  const quickGroups = quick.getByRole('group');
  await quickGroups.first().getByText('8', { exact: true }).click();
  const quickCount = await quickGroups.count();
  for (let i = 1; i < quickCount; i += 1) {
    await quickGroups
      .nth(i)
      .getByText(i % 2 ? '9' : '8', { exact: true })
      .click();
  }
  await shot(page, 's13-quick-score', [
    { target: quickGroups.first(), note: 'Score the whole group from 1 to 10.' },
    { target: quickGroups.nth(1), note: 'And each presenter you can judge (you may skip any).' },
    {
      target: quick.getByRole('button', { name: 'Send score' }),
      note: 'Send. Sending again replaces your score.',
    },
  ]);
  await quick.getByRole('button', { name: 'Send score' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Recorded: the group 8/10.');
  await signOut(page);
  await page.setViewportSize(DESKTOP);

  await quickScore(others.ECD007!, session1, '7');
  await quickScore(others.ECD004!, session1, '8');

  // The presenting group chooses a question and records its answer.
  await others.ECD001!.goto(session1);
  const toAnswer = others.ECD001!.getByRole('listitem').filter({ hasText: 'free shipping pays' });
  await toAnswer.getByRole('button', { name: 'Choose to answer' }).click();
  await toAnswer.getByRole('button', { name: 'Record the answer' }).click();
  await toAnswer
    .getByRole('textbox', { name: 'Record the answer' })
    .fill('Slide 3: repeat orders rose faster than shipping cost per order.');
  await toAnswer.getByRole('button', { name: 'Save answer' }).click();
  await expect(toAnswer.getByText('Answered')).toBeVisible();

  await caption(page, 'Lecturer: close scoring and end the session');
  await signInLecturer(page, classId);
  await page.goto(session1);
  await page.getByRole('button', { name: 'Close scoring' }).click();
  await page.getByRole('button', { name: 'End session' }).click();
  await expect(page.getByText('Finished').first()).toBeVisible();
  await shot(page, 'c05-room-ended', [
    {
      target: page.getByTestId('quick-summary'),
      note: 'What the class gave: the mean score, and each presenter’s.',
    },
  ]);

  // ===== Group 4 presents; the student is presenting =====
  await caption(page, 'Start the next group');
  await page.goto(`/en/teaching/${classId}/presentations`);
  await pick('Group 4').getByRole('button', { name: 'Start the presentation' }).click();
  await page.waitForURL(/\/sessions\//);
  const session2 = new URL(page.url()).pathname;
  await page.getByRole('button', { name: 'Open quick scoring (1–10)' }).click();
  await expect(page.getByRole('button', { name: 'Close scoring' })).toBeVisible();
  await signOut(page);

  await ask(
    others.ECD007!,
    session2,
    'Why did Amazon open its marketplace to rivals of its own retail?',
    'critical',
  );
  await ask(
    others.ECD001!,
    session2,
    'What share of Amazon revenue comes from seller services?',
    'evidence',
  );
  await quickScore(others.ECD007!, session2, '9');
  await quickScore(others.ECD001!, session2, '8');
  await quickScore(others.ECD004!, session2, '8');

  await caption(page, 'Student: your group answers questions');
  await signIn(page, ME.studentId, studentPassword(ME.studentId));
  await page.goto(session2);
  const q = page.getByRole('listitem').filter({ hasText: 'open its marketplace' });
  await q.getByRole('button', { name: 'Choose to answer' }).click();
  await q.getByRole('button', { name: 'Record the answer' }).click();
  await q
    .getByRole('textbox', { name: 'Record the answer' })
    .fill('Seller fees and logistics earn more per order than its own retail margin.');
  await shot(page, 's14-answer', [
    {
      target: q.getByRole('button', { name: /Unchoose|Choose to answer/ }),
      note: 'Your group chooses the two or three questions it answers aloud.',
    },
    {
      target: q.getByRole('textbox', { name: 'Record the answer' }),
      note: 'Write down the answer you gave.',
    },
    { target: q.getByRole('button', { name: 'Save answer' }), note: 'Save it.' },
  ]);
  await q.getByRole('button', { name: 'Save answer' }).click();
  await expect(q.getByText('Answered')).toBeVisible();
  await signOut(page);

  await caption(page, 'Lecturer: end the session and mark');
  await signInLecturer(page, classId);
  await page.goto(session2);
  await page.getByRole('button', { name: 'Close scoring' }).click();
  await page.getByRole('button', { name: 'End session' }).click();
  await expect(page.getByText('Finished').first()).toBeVisible();

  await page.goto(`/en/teaching/${classId}/presentations`);
  await shot(page, 'c06-draw-progress', [
    {
      target: page.getByTestId('draw-progress'),
      note: 'Who has presented and who is still waiting for the next draw.',
    },
  ]);
  const board4 = page
    .getByRole('listitem')
    .filter({ hasText: 'Amazon marketplace economics' })
    .filter({ has: page.getByRole('link', { name: 'Mark', exact: true }) })
    .last();
  await shot(page, 'c06b-presentations', [
    {
      target: board4.getByText('Finished'),
      note: 'Presentations: each group’s session, and whether it has finished.',
    },
    {
      target: board4.getByRole('link', { name: 'Open', exact: true }),
      note: 'Open the room again, for example to read the questions.',
    },
    { target: board4.getByRole('link', { name: 'Mark', exact: true }), note: 'Mark the group.' },
  ]);
  await board4.getByRole('link', { name: 'Mark', exact: true }).click();
  await page.waitForURL(/\/grade\//);
  await shot(page, 'c07-grade-evidence', [
    { target: page.getByTestId('handed-in'), note: 'Everything the group handed in, to open.' },
    {
      target: page.getByTestId('grade-quick-summary'),
      note: 'The class’s quick scores: evidence to read, never added automatically.',
    },
  ]);
  await page.locator('#understanding').fill('18');
  await page.locator('#analysis').fill('22');
  await page.locator('#evidence').fill('12');
  await page.locator('#critique').fill('13');
  await page.locator('#transferDecision').fill('13');
  await page.locator('#delivery').fill('8');
  await page
    .locator('#comment')
    .fill('A clear recommendation; one more slide on the numbers would have helped.');
  const scores = page.locator('input[name^="score_"]');
  for (let i = 0; i < (await scores.count()); i += 1) await scores.nth(i).fill(String(70 + i * 5));
  await shot(page, 'c08-grade-form', [
    { target: page.locator('#understanding'), note: 'Score each criterion of the rubric.' },
    { target: page.locator('#comment'), note: 'Feedback for the group.' },
    {
      target: scores.first(),
      note: 'Each member’s individual score; tick "Did not present" for an absent member.',
    },
    {
      target: page.getByRole('button', { name: 'Save marking' }),
      note: 'Save: a draft only, students see nothing yet.',
    },
  ]);
  await page.getByRole('button', { name: 'Save marking' }).click();
  await expect(page.getByTestId('grade-preview')).toBeVisible();
  await shot(page, 'c09-grade-preview', [
    {
      target: page.getByTestId('grade-preview'),
      note: 'What each member would get: group part + individual part.',
    },
    {
      target: page.getByRole('button', { name: 'Publish to students' }),
      note: 'Publish: every member sees their mark. It cannot be edited afterwards.',
    },
  ]);
  await page.getByRole('button', { name: 'Publish to students' }).click();
  await expectSuccess(page, 'published');

  await caption(page, 'Questions & answers: settle the answer the class keeps');
  await page.goto(`/en/teaching/${classId}/questions`);
  const qa = page.getByTestId('qa-question').filter({ hasText: 'open its marketplace' });
  await qa.getByRole('button', { name: /Start from the group/ }).click();
  await shot(page, 'c10-qa', [
    { target: qa.getByText(/Group’s answer/).first(), note: 'The group’s answer from the room.' },
    {
      target: qa.getByRole('textbox', { name: 'Answer to settle' }),
      note: 'The answer the class keeps: start from the group’s, from an AI suggestion, or write your own.',
    },
    {
      target: qa.getByRole('button', { name: 'Settle this answer' }),
      note: 'Settle it: students read it on the wall.',
    },
    {
      target: qa.getByRole('button', { name: '★ Good question' }),
      note: 'Mark a good question: it earns the asker a bonus.',
    },
  ]);
  await qa.getByRole('button', { name: 'Settle this answer' }).click();
  await expect(qa.getByText('Settled', { exact: true })).toBeVisible();
  await qa.getByRole('button', { name: '★ Good question' }).click();

  await caption(page, 'Participation and attendance');
  await page.goto(`/en/teaching/${classId}/participation`);
  await shot(page, 'c11-participation', [
    {
      target: page.getByTestId('participation-table'),
      note: 'For each student: presentations attended, asked at, scored; attendance out of 10.',
    },
    { target: page.getByRole('link', { name: 'Download (CSV)' }), note: 'Download as CSV.' },
  ]);
  await signOut(page);

  // ===== The student reads the mark =====
  await caption(page, 'Student: your mark and notifications');
  await signIn(page, ME.studentId, studentPassword(ME.studentId));
  await expect(page.getByTestId('notification-count')).toBeVisible({ timeout: 15_000 });
  await shot(page, 's15-bell', [
    {
      target: page.getByTestId('notification-bell'),
      note: 'The bell shows new notifications, for example your mark is out.',
    },
  ]);
  await page.goto(`/en/classes/${classId}`);
  await expect(page.getByRole('heading', { name: 'Your mark' })).toBeVisible();
  await shot(page, 's16-mark', [
    {
      target: page.getByRole('heading', { name: 'Your mark' }),
      note: 'Your mark, once the lecturer publishes it, with the feedback.',
    },
    {
      target: page.getByTestId('audience-mean'),
      note: 'What the audience scored your group, as an average only.',
    },
  ]);
  await shot(page, 's17-participation', [
    {
      target: page.getByTestId('own-participation'),
      note: 'Your participation: presentations you attended, asked at and scored, and your attendance so far.',
    },
  ]);
  await page.goto(session1);
  const settledMine = page.getByRole('listitem').filter({ hasText: 'free shipping pays' });
  await shot(page, 's18-wall-after', [
    {
      target: settledMine.first(),
      note: 'After the session, your question stays on the wall with the group’s answer.',
    },
  ]);

  for (const p of Object.values(others)) await p.context().close();
});

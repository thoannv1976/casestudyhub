import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Helpers for the guide flow: annotated screenshots, a caption banner for the
 * recorded walkthrough, and a small state file carried between the three
 * role runs (temporary passwords made in one run are used in the next).
 *
 * Every value here is a test value for the local emulator.
 */

export const OUT = process.env.GUIDE_OUT ?? 'guide-out';
export const SHOTS = join(OUT, 'shots');
const MANIFEST = join(OUT, 'manifest.jsonl');
const STATE = join(OUT, 'state.json');
export const DEMO = process.env.GUIDE_DEMO === '1';

mkdirSync(SHOTS, { recursive: true });

export const ADMIN = { email: 'admin@demo.test', password: 'DemoAdmin2026' };
export const LECTURER = {
  fullName: 'Dr. Anna Nguyen',
  email: 'lecturer@demo.test',
  temporaryPassword: 'TempLect2026',
  password: 'AnnaOwn2026',
};
export const CLASS = { code: 'ECOM-DEMO', name: 'ECOM DEMO 2026' };

export const CASES = [
  { code: 'CASE01', title: 'Shopee Vietnam', company: 'Shopee' },
  { code: 'CASE02', title: 'Tiki: winning on fast delivery', company: 'Tiki Corporation' },
  { code: 'CASE03', title: 'Lazada and cross-border trade', company: 'Lazada Group' },
  { code: 'CASE04', title: 'Amazon marketplace economics', company: 'Amazon.com, Inc.' },
];

/**
 * Twelve fictional students. Groups 1-3 come with the class list; the three of
 * group 4 are listed without a group, and join one themselves in class.
 */
export const STUDENTS = [
  ['ECD001', 'Tran Minh Anh', 1],
  ['ECD002', 'Le Hoang Nam', 1],
  ['ECD003', 'Pham Thu Ha', 1],
  ['ECD004', 'Nguyen Duc Long', 2],
  ['ECD005', 'Vo Thanh Mai', 2],
  ['ECD006', 'Dang Quoc Bao', 2],
  ['ECD007', 'Bui Khanh Linh', 3],
  ['ECD008', 'Hoang Gia Huy', 3],
  ['ECD009', 'Do Phuong Thao', 3],
  ['ECD010', 'Ngo Tuan Kiet', 4],
  ['ECD011', 'Ly Bao Ngoc', 4],
  ['ECD012', 'Truong Nhat Minh', 4],
].map(([id, name, group]) => ({
  studentId: id as string,
  fullName: name as string,
  email: `${(id as string).toLowerCase()}@student.demo.test`,
  group: group as number,
  case: CASES[(group as number) - 1]!.code,
  /** Whether the class list puts them in their group. */
  listedInGroup: (group as number) < 4,
}));

/** Each student's own password after the first sign-in. */
export const studentPassword = (studentId: string) => `My${studentId}pass`;

export type State = Record<string, unknown> & {
  tempPasswords?: Record<string, string>;
  changed?: string[];
  classId?: string;
};

export function readState(): State {
  return existsSync(STATE) ? (JSON.parse(readFileSync(STATE, 'utf8')) as State) : {};
}

export function writeState(patch: Partial<State>) {
  writeFileSync(STATE, JSON.stringify({ ...readState(), ...patch }, null, 2));
}

let stepNo = 0;

/** A caption across the top of the recorded walkthrough. Nothing outside demo mode. */
export async function caption(page: Page, text: string) {
  stepNo += 1;
  if (!DEMO) return;
  await page.evaluate(
    ({ text, n }) => {
      document.getElementById('guide-caption')?.remove();
      const bar = document.createElement('div');
      bar.id = 'guide-caption';
      bar.textContent = `Step ${n} — ${text}`;
      Object.assign(bar.style, {
        position: 'fixed',
        left: '50%',
        bottom: '18px',
        transform: 'translateX(-50%)',
        zIndex: '2147483647',
        background: 'rgba(17,24,39,.92)',
        color: '#fff',
        font: '600 18px/1.35 system-ui, sans-serif',
        padding: '10px 18px',
        borderRadius: '10px',
        maxWidth: '90vw',
        pointerEvents: 'none',
        boxShadow: '0 6px 24px rgba(0,0,0,.25)',
      });
      document.body.appendChild(bar);
    },
    { text, n: stepNo },
  );
  await page.waitForTimeout(1200);
}

export type Mark = { target: Locator; note: string };

/**
 * Photographs the window with numbered red boxes around the things the guide
 * talks about. The notes, in the same order, go to the manifest the Word
 * builder reads, so a number on the picture always matches a note under it.
 */
export async function shot(
  page: Page,
  name: string,
  marks: Mark[] = [],
  options: { scrollTo?: Locator; fullPage?: boolean } = {},
) {
  const first = options.scrollTo ?? marks[0]?.target;
  if (first) {
    await first.first().scrollIntoViewIfNeeded();
    await first.first().evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  }
  await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('guide-caption')?.remove());

  const boxes: { x: number; y: number; width: number; height: number }[] = [];
  for (const mark of marks) {
    const box = await mark.target.first().boundingBox();
    if (!box) throw new Error(`mark not visible in ${name}: ${mark.note}`);
    boxes.push(box);
  }
  await page.evaluate((boxes) => {
    boxes.forEach((box, index) => {
      const pad = 4;
      const frame = document.createElement('div');
      frame.className = 'guide-mark';
      Object.assign(frame.style, {
        position: 'absolute',
        left: `${box.x + window.scrollX - pad}px`,
        top: `${box.y + window.scrollY - pad}px`,
        width: `${box.width + pad * 2}px`,
        height: `${box.height + pad * 2}px`,
        border: '3px solid #E11D48',
        borderRadius: '8px',
        zIndex: '2147483646',
        pointerEvents: 'none',
        boxSizing: 'border-box',
      });
      const badge = document.createElement('div');
      badge.textContent = String(index + 1);
      Object.assign(badge.style, {
        position: 'absolute',
        left: '-14px',
        top: '-14px',
        width: '26px',
        height: '26px',
        borderRadius: '50%',
        background: '#E11D48',
        color: '#fff',
        font: '700 15px/26px system-ui, sans-serif',
        textAlign: 'center',
        boxShadow: '0 1px 4px rgba(0,0,0,.3)',
      });
      frame.appendChild(badge);
      document.body.appendChild(frame);
    });
  }, boxes);

  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: options.fullPage });
  appendFileSync(
    MANIFEST,
    JSON.stringify({
      name,
      width: page.viewportSize()?.width,
      height: page.viewportSize()?.height,
      notes: marks.map((m) => m.note),
    }) + '\n',
  );
  if (DEMO) await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('.guide-mark').forEach((el) => el.remove()));
}

export async function signIn(page: Page, identifier: string, password: string) {
  await page.goto('/en/login');
  await page.locator('#identifier').fill(identifier);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/(dashboard|change-password)/);
}

export async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login');
}

export async function expectSuccess(page: Page, text: string | RegExp) {
  await expect(page.getByTestId('alert-success').first()).toContainText(text);
}

/** A local datetime-local value some days from now. */
export function daysFromNow(days: number, hour = 23, minute = 0) {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setHours(hour, minute, 0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

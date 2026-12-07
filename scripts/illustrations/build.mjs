/**
 * Turns the drawings made in Gemini into what the app ships.
 *
 *   node scripts/illustrations/build.mjs "<folder with the PNGs>"
 *
 * Each PNG (2336x1752, as Gemini makes them) is cut to 4:3, scaled to 800x600 and written as WebP into
 * apps/web/public/illustrations, under 150 KB so a phone on 4G opens a page
 * without waiting on a picture. The sources stay with the owner; only the
 * small copies are in the repository.
 */
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SOURCES = {
  '01-lop-thuyet-trinh.png': 'classroom.webp',
  '02-nhom-lam-viec.png': 'teamwork.webp',
  '03-phan-tich-case.png': 'case-analysis.webp',
  '04-app-ban-hang.png': 'shop-app.webp',
  '05-giang-vien.png': 'lecturer.webp',
  '06-boc-tham.png': 'draw.webp',
  '07-trang-trong.png': 'empty.webp',
  '08-khen-thuong.png': 'award.webp',
};

const from = process.argv[2];
if (!from) throw new Error('Give the folder that holds the PNGs.');
const to = join(import.meta.dirname, '../../apps/web/public/illustrations');
mkdirSync(to, { recursive: true });

const LIMIT = 150 * 1024;
for (const [source, target] of Object.entries(SOURCES)) {
  const out = join(to, target);
  // Step the quality down until the file fits, rather than guessing one
  // number that is too heavy for one drawing and too soft for another.
  for (const quality of [80, 72, 64, 56, 48]) {
    await sharp(join(from, source))
      // Gemini marks the bottom-right corner of every drawing with a small
      // sparkle. A 4:3 window that stops short of that corner leaves it out.
      .extract({ left: 40, top: 40, width: 2133, height: 1600 })
      .resize(800, 600, { fit: 'cover', position: 'centre' })
      .webp({ quality, effort: 6 })
      .toFile(out);
    if (statSync(out).size <= LIMIT) break;
  }
  console.log(`${target}  ${Math.round(statSync(out).size / 1024)} KB`);
}

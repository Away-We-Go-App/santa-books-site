import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';

const assets = new URL('../public/assets/', import.meta.url);
const photos = new URL('../public/photos/', import.meta.url);
const origin = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}` : 'https://thesantabooks.com';
const template = await readFile(new URL('index.html', photos), 'utf8');
const font = fileURLToPath(new URL('eb-garamond.ttf', assets));
if (!GlobalFonts.registerFromPath(font, 'SantaYear')) throw new Error('Could not load the year typeface');

const poster = await loadImage(fileURLToPath(new URL('christmas-motion/poster.webp', assets)));
const canvas = createCanvas(1200, 640);
const ctx = canvas.getContext('2d');
const paper = ctx.createLinearGradient(0, 0, 1200, 640);
paper.addColorStop(0, '#fff1d5');
paper.addColorStop(0.55, '#fcf5e5');
paper.addColorStop(1, '#fff0d5');

// Match the Santa invitation service's supported Christmas years.
for (let year = 1900; year <= 2200; year++) {
  const directory = new URL(year + '/', photos);
  await mkdir(directory, { recursive: true });

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  // The source poster has transparent padding around the clay figures.
  ctx.drawImage(poster, 350, 60, 1300, 1180, 42, 16, 650, 590);
  ctx.fillStyle = '#364722';
  ctx.font = '500 298px SantaYear';
  ctx.textAlign = 'center';
  const digits = String(year);
  const metrics = ctx.measureText(digits);
  const baseline = (canvas.height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
  ctx.fillText(digits, 861, baseline, 536);
  await writeFile(new URL('preview.jpg', directory), await canvas.encode('jpeg', 90));

  const title = `Christmas ${year} photo request`;
  const page = template
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${title}">`)
    .replace(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${origin}/photos/${year}/preview.jpg">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${title} · Santa Books</title>`);
  await writeFile(new URL('index.html', directory), page);
}

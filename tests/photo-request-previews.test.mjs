import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { loadImage } from '@napi-rs/canvas';

const photos = new URL('../public/photos/', import.meta.url);

test('built Christmas previews expose their year and artwork before any JavaScript runs', async () => {
  const images = [];
  for (const year of [1900, 2024, 2025, 2200]) {
    const html = await readFile(new URL(year + '/index.html', photos), 'utf8');
    assert.ok(html.includes(`<meta property="og:title" content="Christmas ${year} photo request">`));
    assert.ok(html.includes(`<meta property="og:image" content="https://thesantabooks.com/photos/${year}/preview.jpg">`));
    const jpg = await readFile(new URL(year + '/preview.jpg', photos));
    const image = await loadImage(jpg);
    assert.equal(image.width, 1200);
    assert.equal(image.height, 640);
    images.push(jpg);
  }
  assert.notDeepEqual(images[1], images[2], 'Changing Christmas years also changes the image itself.');
});

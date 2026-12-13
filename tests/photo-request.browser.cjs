// Run with Playwright installed outside the static site. See README.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { chromium, webkit } = require('playwright');

const root = path.resolve(__dirname, '../public');
const relay = 'https://abcdefghijklmnopqrst.supabase.co/functions/v1/santa-photo-requests';
let server, origin;
before(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
    const file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep)) { res.writeHead(404).end(); return; }
    const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css',
      '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' };
    try {
      const data = await readFile(file);
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(resolve => server.close(resolve)));

for (const [engine, browserType] of Object.entries({ chromium, webkit })) {
  test(`${engine} recovers from partial uploads by retrying or removing the failed photo`, async () => {
    const browser = await browserType.launch(engine === 'chromium' && process.env.CHROME_CHANNEL ?
      {channel: process.env.CHROME_CHANNEL} : {});
    try {
      const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true });
      const ids = [];
      let failAt = 2;
      let closed = false;
      await page.route('**/photos/relay.json', route => route.fulfill({ json: { production: relay } }));
      await page.route(relay + '*', async route => {
        const request = route.request();
        if (request.method() === 'OPTIONS') return route.fulfill({ headers: {
          'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': '*' } });
        if (request.url().endsWith('?action=upload')) {
          assert.equal(request.headers()['content-type'], 'image/jpeg');
          assert.equal(decodeURIComponent(request.headers()['x-sender-name']), 'June');
          ids.push(request.headers()['x-photo-id']);
          return ids.length === failAt ? route.fulfill({ status: 503 }) :
            route.fulfill({ json: { expiresAt: '2026-12-28T12:00:00Z' } });
        }
        return closed ? route.fulfill({ status: 410 }) : route.fulfill({ json: { year: 2025, ownerName: 'Alex' } });
      });
      const fragment = '#production/' + 'A'.repeat(43);
      await page.goto(origin + '/photos/' + fragment);
      await page.getByRole('heading', { name: 'Christmas 2025', exact: true }).waitFor();
      // The public year selects the preview. Only the invitation defines the guest's destination.
      await page.goto(origin + '/photos/2024/' + fragment);
      await page.getByRole('heading', { name: 'Christmas 2025', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Choose photos', exact: true }).waitFor();
      const sample = await readFile(path.join(root, 'assets/christmas-motion/poster.webp'));
      await page.locator('#files').setInputFiles(['one.webp', 'two.webp'].map(name =>
        ({ name, buffer: sample, mimeType: 'image/webp' })));
      await page.locator('#name').fill('A'.repeat(61));
      await page.locator('#send').click();
      await page.getByText('Use a name or nickname up to 60 characters.').waitFor();
      assert.equal(ids.length, 0);
      await page.locator('#name').fill('June');
      assert.equal(await page.locator('#consent').innerText(), 'Alex will receive a copy of each photo to keep and use in their Christmas book.');
      await page.locator('#send').click();
      await page.getByRole('button', { name: 'Retry 1 photo', exact: true }).click();
      await page.locator('#again').waitFor();
      assert.equal(ids.length, 3);
      assert.notEqual(ids[0], ids[1]);
      assert.equal(ids[1], ids[2]);
      assert.match(await page.locator('#status').innerText(), /Sent 2 photos to Alex/);
      await page.locator('#again').click();
      assert.equal(await page.locator('#name').inputValue(), 'June');
      // A failure beyond the six visible thumbnails must be actionable without expanding.
      ids.length = 0;
      failAt = 7;
      const select = length => page.locator('#files').setInputFiles(Array.from({ length }, (_, i) =>
        ({ name: `photo-${i}.webp`, buffer: sample, mimeType: 'image/webp' })));
      await select(8);
      await page.getByRole('button', { name: 'Send 8 photos' }).click();
      await page.getByRole('button', { name: 'Retry 2 photos', exact: true }).waitFor();
      assert.equal(ids.length, 7, 'pause before preparing another photo on uncertain delivery');
      const thumbnails = page.locator('#selection li');
      assert.equal(await thumbnails.count(), 6);
      assert.match(await thumbnails.first().innerText(), /Unconfirmed/);
      assert.equal(await thumbnails.first().getByRole('button', { name: /Remove photo 7/ }).isVisible(), true);
      await select(1);
      assert.match(await page.locator('#status').innerText(), /3 photos haven’t been confirmed/);
      await page.getByRole('button', { name: 'Remove photo 9' }).click();
      await page.getByRole('button', { name: 'Remove photo 8' }).click();
      assert.match(await page.locator('#status').innerText(), /1 photo hasn’t been confirmed/);
      await page.getByRole('button', { name: 'Remove photo 7' }).click();
      const receipt = await page.locator('#status').innerText();
      assert.match(receipt, /Sent 6 photos to Alex\s+Alex can save them until/);
      assert.match(receipt, /1 removed photo may have arrived/);
      assert.doesNotMatch(receipt, /been confirmed/);
      assert.equal(await page.locator('#send').isVisible(), false);
      assert.equal(ids.length, 7);
      await page.getByRole('button', { name: 'Send more photos' }).click();

      await select(21);
      assert.equal(await thumbnails.count(), 6);
      const send = page.getByRole('button', { name: 'Send 21 photos' });
      const bounds = await send.boundingBox();
      assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height <= page.viewportSize().height);
      await page.getByRole('button', { name: 'Show all 21 selected photos' }).click();
      assert.equal(await thumbnails.count(), 21);
      await page.locator('#selection-toggle').click();
      assert.equal(await thumbnails.count(), 6);
      closed = true;
      await page.reload();
      await page.getByRole('heading', { name: 'This request is closed' }).waitFor();
      assert.equal(await page.locator('#choose').isVisible(), false);
    } finally { await browser.close(); }
  });
}

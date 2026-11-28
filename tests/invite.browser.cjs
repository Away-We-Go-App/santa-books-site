const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { chromium, webkit, devices } = require('playwright');

const site = 'https://thesantabooks.com';
const root = path.resolve(__dirname, '../public');

test('gift links route to Santa Books and its public invitation page', async () => {
  const config = require('../vercel.json');
  assert.ok(config.rewrites.some(r => r.source === '/invite/:path*' && r.destination === '/invite/index.html'));
  const association = '/.well-known/apple-app-site-association';
  const aasa = JSON.parse(await readFile(root + association));
  assert.deepEqual(aasa.applinks.details, [{
    appIDs: ['5CC3T43XKF.com.sebdeluca.SantaBooks'], components: [{ '/': '/invite/*' }]
  }]);
  assert.ok(config.headers.some(r => r.source === association &&
    r.headers.some(h => h.key === 'Content-Type' && h.value === 'application/json')));
});

for (const [engine, type] of Object.entries({ chromium, webkit })) {
  test(`${engine} offers the gift code and the correct app and store handoffs`, async () => {
    const mobile = engine === 'webkit';
    const browser = await type.launch(!mobile && process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
    try {
      const page = await browser.newPage(mobile ? devices['iPhone 13'] : { permissions: ['clipboard-read', 'clipboard-write'] });
      let released = false;
      await page.route(site + '/**', async route => {
        const pathname = new URL(route.request().url()).pathname;
        if (pathname.startsWith('/invite/')) {
          const html = await readFile(root + '/invite/index.html', 'utf8');
          return route.fulfill({ contentType: 'text/html', body: html.replace(/data-available="(true|false)"/, `data-available="${released}"`) });
        }
        return route.fulfill({ path: root + pathname });
      });
      await page.goto(site + '/invite/12ab34cd');
      await page.getByText('12AB34CD', { exact: true }).waitFor();
      const preview = page.locator('meta[property="og:image"]');
      assert.equal(await preview.getAttribute('content'), site + '/assets/invite-card.jpg');
      const imageSize = await page.evaluate(async url => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      }, await preview.getAttribute('content'));
      assert.deepEqual(imageSize, [1200, 630]);
      const open = page.getByRole('link', { name: 'Open Santa Books' });
      if (mobile) {
        assert.equal(await open.getAttribute('href'), 'santabooks://invite/12AB34CD');
      } else {
        await page.getByRole('img', { name: 'QR code for this Santa Books invitation' }).waitFor();
        await page.getByRole('button', { name: 'Copy gift code' }).click();
        await page.getByText('Gift code copied.').waitFor();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '12AB34CD');
      }
      const download = page.getByRole('link', { name: 'Download on the App Store' });
      assert.equal(await download.isVisible(), false);
      assert.equal(await page.getByText(/coming to the App Store/).isVisible(), true);
      released = true;
      await page.reload();
      assert.equal(await download.getAttribute('href'), 'https://apps.apple.com/app/id6822586723');
      assert.equal(await download.isVisible(), true);
      assert.equal(await page.getByText(/reopen this invitation/).isVisible(), true);

      await page.goto(site + '/invite/12AB34CD/extra');
      await page.getByRole('heading', { name: 'This invitation is incomplete' }).waitFor();
      assert.equal(await open.isVisible(), false);
      assert.equal(await page.getByRole('button', { name: 'Copy gift code' }).isVisible(), false);
    } finally {
      await browser.close();
    }
  });
}

// DESK_URL can point to either the Phase 1 baseline or the candidate hub.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function compare(browser, width, league) {
  const phone = width === 390;
  const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: phone, hasTouch: phone });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
  });
  page.on('popup', () => errors.push('Unexpected tab'));
  const sheet = page.locator('dialog[open]');
  const current = (pane) => sheet.locator('[data-pane="' + pane + '"][aria-current]');
  const click = (link) => (phone ? link.tap() : link.click());
  try {
    await page.goto(
      new URL('dynasty/?league=' + league + '#players', process.env.DESK_URL || 'http://127.0.0.1:8000/')
        .href,
    );
    await page.fill('#find', 'Ashton Jeanty');
    await click(page.locator('.identity').filter({ hasText: 'Ashton Jeanty' }));
    await current('overview').waitFor();
    await click(sheet.locator('[data-pane=college]'));
    await current('college').waitFor();
    const original = page.url();
    assert.equal(new URL(original).hash, '#players/profile/d2025-6/college');
    assert.equal(await sheet.locator('#band').inputValue(), 'r1');
    await click(sheet.locator('.production summary').filter({ hasText: 'compare players' }));
    await sheet.locator('#overlay').selectOption('d2023-8');
    const link = sheet.locator('#pointNote').getByRole('link', { name: 'Bijan Robinson' });
    await link.waitFor();
    const target = await link.getAttribute('href');
    assert.equal(target, '#players/profile/d2023-8/college');

    // Catch a close/reopen cycle even if the final URL and visible pane look right.
    const trace = await sheet.evaluateHandle((dialog) => {
      const log = [];
      new MutationObserver((changes) => log.push(...changes.map((c) => c.oldValue))).observe(dialog, {
        attributes: true,
        attributeFilter: ['open'],
        attributeOldValue: true,
      });
      return log;
    });
    const routes = [];
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) routes.push(new URL(frame.url()).hash);
    });
    await click(link);
    await page.waitForURL((url) => url.href !== original);
    assert.equal(new URL(page.url()).hash, target, JSON.stringify(routes));
    await current('college').waitFor();
    await sheet.locator('#agePlot svg[aria-label*="Bijan Robinson"]').waitFor();
    assert.deepEqual(await trace.jsonValue(), [], 'Player link closed the sheet');

    await page.goBack();
    await page.waitForURL(original);
    await current('college').waitFor();
    await sheet.locator('#agePlot svg[aria-label*="Ashton Jeanty"]').waitFor();
    await link.waitFor();
    assert.equal(await sheet.locator('#overlay').inputValue(), 'd2023-8');
    assert.equal(await sheet.locator('#format').inputValue(), league);

    const before = await trace.jsonValue();
    await click(sheet.locator('[data-pane=projection]'));
    await current('projection').waitFor();
    assert.deepEqual(await trace.jsonValue(), before, 'Pane link closed the sheet');
    assert.deepEqual(errors, []);
    console.log(width, league, 'Jeanty College to Robinson College, Back and pane navigation passed');
  } finally {
    await page.close();
  }
}
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const width of [390, 1280])
      for (const league of ['sf', '1qb']) await compare(browser, width, league);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

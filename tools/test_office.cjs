// Run with DESK_URL pointing at the Pages base, including the trailing slash.
// Test both fallback fonts and storage denial without real GitHub requests.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const stamp = require('../maxpf/data/latest.json').generated;
const pages = {
  projects: '.project',
  desk: 'article.hero',
  trades: '#list tbody tr',
  season: '#now-table tbody tr',
  prospects: '#rookie .mp-entry',
};
async function check(page, dest, key) {
  await page.waitForSelector(pages[dest]);
  assert.equal(await page.locator('[data-office]').getAttribute('data-office'), dest);
  assert.equal(await page.locator('#league').count(), 1);
  assert.equal(await page.inputValue('#league'), key);
  assert.equal(await page.locator('a[target="_blank"]').count(), 0);
  assert.ok(page.url().startsWith(root));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  if (dest === 'prospects')
    assert.equal(await page.evaluate(() => POSSTATE.tep()), key === 'sf' ? 'on' : 'off');
  if (dest === 'season') {
    assert.equal(
      await page.locator('#outlook strong').nth(1).textContent(),
      (100 * require('../maxpf/data/desk-' + key + '.json').next.playoffs).toFixed(1) + '%',
    );
  }
  const urls = await page.locator('[data-dest]').evaluateAll((nodes) => nodes.map((a) => a.href));
  assert.equal(urls.length, 5);
  for (const url of urls)
    assert(
      url.startsWith(root) &&
        (url.includes('/#/' + key + '/') || new URL(url).searchParams.get('league') === key),
      url,
    );
  await page.evaluate(() => scrollTo(0, 650));
  assert.equal(await page.locator('[data-office]').evaluate((n) => n.getBoundingClientRect().top), 0);
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const errors = [];
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
      page.setDefaultTimeout(8000);
      page.on('popup', (p) => errors.push('Extra tab ' + p.url()));
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await page.clock.setFixedTime(new Date(stamp));
      const queries = [];
      await page.route('https://api.github.com/**', (r) => {
        queries.push(new URL(r.request().url()).searchParams.get('path'));
        return r.fulfill({ json: [] });
      });
      await page.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ status: 204, body: '' }));
      if (width === 390)
        await page.addInitScript(() => {
          Object.defineProperty(window, 'localStorage', {
            get() {
              throw new Error('Storage blocked');
            },
          });
        });
      await page.goto(root);
      await check(page, 'projects', 'sf');
      assert.equal(await page.locator('.project').count(), require('../data/projects.json').length);
      assert.equal(await page.locator('.group').count(), 3);
      assert.match(
        await page.locator('#group-fantasy-football + ul .project-meta').first().innerText(),
        /20\d\d/,
      );
      for (const path of ['dynasty', 'maxpf', 'ktc-redux', 'nfl-prospect-model'])
        assert(queries.includes(path));
      await page.selectOption('#league', '1qb');
      await page.click('.project[href*="/dynasty/"]');
      await check(page, 'desk', '1qb');
      for (const dest of ['trades', 'season', 'prospects', 'projects']) {
        await page.click('[data-dest="' + dest + '"]');
        await check(page, dest, '1qb');
      }
      for (const dest of ['prospects', 'season', 'trades', 'desk']) {
        await page.click('[data-dest="' + dest + '"]');
        await check(page, dest, '1qb');
        await page.selectOption('#league', 'sf');
        if (dest === 'desk') await page.waitForURL('**/#/sf/insights');
        await check(page, dest, 'sf');
        if (dest === 'trades') {
          await page.click('#clear');
          await page.click('#list tbody button');
          assert.equal(await page.locator('.chips button').count(), 1);
        }
        await page.selectOption('#league', '1qb');
        if (dest === 'desk') await page.waitForURL('**/#/1qb/insights');
        await check(page, dest, '1qb');
      }
      if (width === 1280) {
        await page.goto(root + 'maxpf/');
        await check(page, 'season', '1qb');
      }
      console.log('Shared navigation, stored and linked league selection, project dates', width);
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

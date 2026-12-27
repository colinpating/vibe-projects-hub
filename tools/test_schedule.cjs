// Run against a served Desk. Use the paired data from this release as the oracle.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const root = process.env.DESK_URL || 'http://127.0.0.1:8000/';
async function check(browser, league, width) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: width < 500 });
  const basis = require('../ktc-redux/basis-' + league + '.json');
  const model = require('../ktc-redux/values-' + league + '.json');
  const trial = Object.values(basis.rows).filter(x => x.o === model.me && x.schedule)
    .sort((a, b) => Math.abs(b.schedule[2]) - Math.abs(a.schedule[2]));
  assert(trial.length);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.clock.setFixedTime(new Date(Date.parse(basis.built) + 43200000));
  await page.goto(root + 'dynasty/?league=' + league + '#insights/team');
  await page.waitForSelector('.schedule-trial summary');
  console.log(league, width, 'collapsed height', await page.evaluate(() => document.body.scrollHeight));
  await page.click('.schedule-trial summary');
  const rows = page.locator('.schedule-trial tbody tr');
  assert.equal(await rows.count(), trial.length);
  function cells({schedule: [a, b, d]}) {
    return [a.toFixed(2) + ' → ' + b.toFixed(2), (d < 0 ? '−' : d > 0 ? '+' : '') + '$' + Math.abs(d).toFixed(2)];
  }
  const actual = await rows.evaluateAll(nodes => nodes.map(n => Array.from(n.cells, c => c.textContent)));
  assert.deepEqual(actual, trial.map(x => [x.n, ...cells(x)]));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert(await rows.evaluateAll(nodes => nodes.every(n => Array.from(n.cells).every(c => c.scrollWidth <= c.clientWidth + 1))));
  await rows.first().locator('button').click();
  await page.click('[data-pane=value]');
  const section = await page.innerText('dialog .schedule-profile');
  for (const s of cells(trial[0])) assert(section.includes(s));
  assert(await page.evaluate(() => document.querySelector('dialog').scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  await page.close();
  console.log(league, width, trial.length, 'paired forecasts and profile passed');
}
(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [390, 320, 1280]) for (const lg of ['sf', '1qb']) await check(browser, lg, width);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

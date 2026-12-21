// Display wiring only. Do not score 2026 projections or use player outcomes
// as test fixtures. Compare formatting to the paired public export on disk.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { DESK_URL = 'http://127.0.0.1:8000/', AXE_PATH, SEASON_SHOTS } = process.env;

async function check(browser, league, width, theme) {
  const id = [league, theme, width].join('-');
  const mobile = width === 390;
  const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.url()); });
  const url = DESK_URL + 'dynasty/?league=' + league + '&theme=' + theme + '#players/profile/';
  const source = require('../maxpf/data/season-' + league + '.json');
  const roster = require('../maxpf/data/latest.json').leagues.find((l) => l.updated === source.run &&
    l.slots.includes('superflex') === (league === 'sf'));
  const star = 'n' + roster.rosters.find((r) => r.name === 'Jaxon Smith-Njigba').pid;
  const figure = page.locator('#career');
  const graph = figure.locator('.graph');
  const complete = page.locator('.annual-data');
  const splitRow = complete.locator('tbody tr').filter({ hasText: '2026' });
  const amount = (n) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toFixed(2);
  for (const uid of ['n9508', 'n7564', star, 'n13287']) {
    await page.goto(url + uid + '/overview');
    await page.waitForSelector('#career [data-piece=played]', { state: 'attached' });
    await figure.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const [a, b] = source.rows[uid];
    const expect = ['So far ' + amount(a), 'Projected ' + amount(b), '2026 total ' + amount(a + b)];
    assert.equal(await graph.locator('[data-piece]').count(), 2);
    const bars = await graph.locator('[data-piece]').evaluateAll((rects) =>
      rects.map((r) => ({ x: +r.getAttribute('x'), width: +r.getAttribute('width'), height: +r.getAttribute('height') })));
    assert.equal(bars[0].x, bars[1].x);
    if (a && b) assert(Math.abs(bars[0].height / bars[1].height - Math.abs(a / b)) < 1e-6);
    const unit = await graph.evaluate((e) => e.clientWidth / e.querySelector('svg').viewBox.baseVal.width);
    const position = { x: (bars[0].x + bars[0].width / 2) * unit, y: 74 };
    if (mobile) await graph.tap({ position });
    else await graph.hover({ position });
    for (const line of expect) assert((await figure.locator('.tip').innerText()).includes(line), id + ' ' + line);
    await graph.focus();
    await graph.press('Home');
    const index = await splitRow.evaluate((tr) => tr.sectionRowIndex);
    for (let i = 0; i < index; ++i) await graph.press('ArrowRight');
    for (const line of expect) assert((await graph.getAttribute('aria-valuetext')).includes(line));
    if (SEASON_SHOTS && uid === star)
      await page.screenshot({ path: SEASON_SHOTS + '/readout-' + id + '.png' });
    await complete.locator('summary').click();
    const line = await splitRow.innerText();
    for (const n of [a, b, a+b]) assert(line.includes(amount(n)), line);
    assert(!/NaN|undefined|Infinity|Update unavailable/.test(await page.innerText('dialog')));
    assert(await page.evaluate(() => [document.documentElement, document.querySelector('dialog')]
      .every((v) => v.scrollWidth <= v.clientWidth + 1)));
    await figure.evaluate((e) => {
      const dialog = e.closest('dialog');
      dialog.scrollTop += e.getBoundingClientRect().top - dialog.querySelector('.sheetTitle').getBoundingClientRect().bottom;
    });
    await page.mouse.move(0, 0);
    if (SEASON_SHOTS)
      await page.screenshot({ path: SEASON_SHOTS + '/' + uid + '-' + id + '.png' });
    if (AXE_PATH) {
      if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: AXE_PATH });
      const violations = await page.evaluate(async () => (await axe.run(document,
        { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }))
        .violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]));
      assert.deepEqual(violations, [], id);
    }
    await figure.locator('[data-discount]').click();
    await complete.locator('summary').click();
    assert.equal(await splitRow.innerText(), line);
    if (uid === star) {
      await page.click('[data-pane=value]');
      await page.waitForSelector('[data-pane=value][aria-current]');
      await complete.locator('summary').click();
      assert.equal(await splitRow.innerText(), line);
    }
  }
  // A crossed release must not attach an old projection to a current price.
  await page.route('**/season-' + league + '.json', (r) =>
    r.fulfill({ json: { ...source, run: 'stale' } }));
  await page.goto(url + 'n9508/overview');
  await page.reload();
  await complete.waitFor();
  assert.equal(await graph.locator('[data-piece]').count(), 0);
  assert((await splitRow.textContent()).includes('—'));
  assert.deepEqual(errors, []);
  await page.close();
  console.log(id, 'player replay OK');
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const league of ['1qb', 'sf'])
      for (const width of [390, 1280])
        for (const theme of ['dark', 'light']) await check(browser, league, width, theme);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });

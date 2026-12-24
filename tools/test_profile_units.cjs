// The NFL log, first-five summary, comparison paths and annual chart must agree.
// Read paired display exports, never treat current production as grading data.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { DESK_URL, AXE_PATH, SEASON_SHOTS } = process.env;
const amount = (x) => (x < 0 ? '−' : '') + '$' + Math.abs(x).toFixed(2);
const signed = (x) => (+x.toFixed(1) > 0 ? '+' : +x.toFixed(1) < 0 ? '−' : '') + Math.abs(x).toFixed(1);

async function check(browser, league, theme, width) {
  const tag = [league, theme, width].join('-');
  const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width === 390, isMobile: width === 390 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (['warning','error'].includes(m.type())) errors.push(m.text()); });
  const earned = require('../dynasty/earned-' + league + '.json');
  const replay = require('../maxpf/data/season-' + league + '.json');
  const { levels } = require('../ktc-redux/basis-' + league + '.json');
  const sheet = page.locator('dialog');
  async function audit() {
    assert(!/legacy|included in result|NaN|undefined|update unavailable/i.test(await sheet.innerText()));
    assert(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), tag);
    if (AXE_PATH) {
      if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: AXE_PATH });
      const issues = await page.evaluate(async () => (await axe.run(document,
        { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'] })).violations.map(v => [v.id, v.nodes[0].target]));
      assert.deepEqual(issues, [], tag);
    }
  }
  const root = DESK_URL + 'dynasty/?league=' + league + '&theme=' + theme + '#players/profile/';
  for (const [name, uid, draft] of [['rice','n10229','d2023-55'],['olave','n8144','d2022-11']]) {
    await page.goto(root + uid + '/nfl');
    const table = sheet.locator('.nflLog');
    await table.waitFor();
    const rows = await table.locator('tbody tr').evaluateAll(rows => rows.map(r => [...r.cells].map(c => c.textContent)));
    assert.equal(rows.length, name === 'rice' ? 4 : 5);
    for (const [year, games, ppg, gap, prize] of rows) {
      const current = year === '2026*';
      const points = current ? replay.points[uid] : earned.points[draft][year];
      assert.equal(ppg, (points / +games).toFixed(1));
      assert.equal(gap, signed(points - games * levels.WR));
      assert.equal(prize, amount(current ? replay.rows[uid][0] : earned.rows[uid][year]));
      if (!current) assert.equal(earned.rows[draft][year], earned.rows[uid][year]);
    }
    assert((await sheet.innerText()).includes(levels.WR.toFixed(2)));
    assert((await sheet.innerText()).includes("typical team"));
    assert((await table.innerText()).includes("Season $"));
    if (replay.ownerSwing?.[uid] != null) {
      const evidence = sheet.locator('.fold').filter({hasText: 'Evidence'});
      await evidence.locator('summary').click();
      assert((await evidence.innerText()).includes(amount(replay.ownerSwing[uid])));
      await evidence.locator('summary').click();
    }
    const fold = sheet.locator('.fold').filter({hasText:'2025 workload'});
    await fold.locator('summary').click();
    assert((await fold.innerText()).includes(amount(earned.rows[uid][2025])));
    await sheet.evaluate((el) => el.scrollTop = 0);
    if (SEASON_SHOTS) {
      await page.screenshot({path: SEASON_SHOTS + '/' + name + '-' + tag + '.png'});
      await fold.evaluate((el) => el.scrollIntoView({block: 'center'}));
      await page.screenshot({path: SEASON_SHOTS + '/' + name + '-workload-' + tag + '.png'});
    }
    await audit();
    await sheet.locator('[data-pane=college]').click();
    await sheet.locator('.fold summary').filter({hasText: 'First five NFL seasons'}).click();
    assert((await table.innerText()).includes(amount(replay.rows[uid][0])));
    await sheet.locator('[data-pane=projection]').click();
    await sheet.locator('[data-pane=projection][aria-current]').waitFor();
    assert((await sheet.innerText()).includes('model pts'));
    assert.equal(await table.locator('tbody tr').count(), rows.length);
    assert((await table.innerText()).includes(amount(replay.rows[uid][0])));
    await sheet.locator('[data-pane=comps]').click();
    await sheet.locator('.comps').waitFor();
    assert((await sheet.locator('.comps').innerText()).includes('Season $'));
    await sheet.locator('[data-comp] summary').first().click();
    await audit();
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log(tag, 'Rice and Olave matched');
}
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const league of ['sf','1qb']) for (const theme of ['dark','light']) for (const width of [390,1280])
      await check(browser, league, theme, width);
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode=1; });

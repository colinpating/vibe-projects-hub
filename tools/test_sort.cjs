// DESK_URL points at a loopback Pages root. Optional SORT_SHOTS and AXE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { DESK_URL = 'http://127.0.0.1:8000/', SORT_SHOTS, AXE_PATH, DESK_THEME } = process.env;
const latest = require('../maxpf/data/latest.json');

async function journey(browser, league, theme, width) {
  const tag = [league, theme, width].join('-'),
    phone = width === 390;
  const p = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: phone, isMobile: phone });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) errors.push(m.text());
  });
  const ready = () => p.waitForSelector('main[aria-busy=false] h1');
  const open = async (hash) => {
    await p.goto(DESK_URL + 'dynasty/?league=' + league + '&theme=' + theme + '#' + hash);
    await ready();
  };
  const check = async (name) => {
    await ready();
    assert.equal(await p.inputValue('#league'), league);
    assert.equal(await p.getAttribute('html', 'data-theme'), theme);
    assert(
      await p.evaluate(() =>
        [document.documentElement, document.querySelector('dialog')].every(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
      ),
      name + ' overflow',
    );
    await p.evaluate(() => document.activeElement.blur());
    if (SORT_SHOTS) await p.screenshot({ path: `${SORT_SHOTS}/${name}-${tag}.png` });
    if (AXE_PATH) {
      if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE_PATH });
      const issues = await p.evaluate(async () =>
        (
          await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
        ).violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
      );
      assert.deepEqual(issues, [], tag + ' ' + name + ' ' + JSON.stringify(issues));
    }
  };
  const tap = async (selector) => (phone ? p.tap(selector) : p.click(selector));
  const active = async (table, button, dir) => {
    const sort = dir > 0 ? 'ascending' : 'descending';
    await p.waitForSelector(`${table} th[aria-sort="${sort}"] ${button}`);
    assert.equal(await p.locator(table + ' [aria-sort]').count(), 1);
    assert.equal((await p.innerText(table + ' ' + button)).trim().slice(-1), dir > 0 ? '▴' : '▾');
  };
  const rows = latest.leagues.find((l) => l.slots.includes('superflex') === (league === 'sf')).next.rows;
  const matches = async (table, k, dir) => {
    const btn = (table === '.forecast' ? '#odds-' : '#change-') + k;
    await active(table, btn, dir);
    const expected = [...rows].sort(
      (a, b) =>
        dir * (k === 'name' ? a.team.localeCompare(b.team, 'en', { sensitivity: 'base' }) : a[k] - b[k]),
    );
    assert.deepEqual(
      await p.locator(table + ' tbody th').allTextContents(),
      expected.map((r) => r.team),
    );
  };
  await open('league');
  assert.equal(await p.locator('#odds-sort').count(), 0);
  const starters = rows.some(r => Number.isFinite(r.starter_pf));
  assert.equal(await p.locator('.forecast thead button').count(), starters ? 5 : 4);
  await matches('.forecast', 'playoffs', -1);
  await check('odds');
  for (const k of ['playoffs', 'name', ...(starters ? ['starter_pf'] : []), 'proj', 'title']) {
    const first = ['playoffs', 'name'].includes(k) ? 1 : -1;
    await tap('#odds-' + k);
    await matches('.forecast', k, first);
    await p.locator('#odds-' + k).press('Enter');
    await matches('.forecast', k, -first);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'odds-' + k);
  }
  await p.goBack();
  await matches('.forecast', 'title', -1);
  await p.reload();
  await matches('.forecast', 'title', -1);
  await check('title');
  await tap('.forecast .own button');
  await p.waitForSelector('dialog[open] a[href*="history/next/title"]');
  await p.goBack();
  await matches('.forecast', 'title', -1);
  await tap('#change-vs_league');
  await matches('.changes', 'vs_league', -1);
  await tap('#change-rookies');
  await matches('.changes', 'rookies', -1);
  await matches('.forecast', 'title', -1);
  await tap('[data-tab="players"]');
  await active('.rank', '[data-do="sort:value"]', -1);
  await tap('[data-tab="league"]');
  await matches('.forecast', 'title', -1);
  await matches('.changes', 'rookies', -1);
  await p.goBack();
  await p.waitForSelector('#find');
  await p.goBack();
  await matches('.changes', 'rookies', -1);
  await open('players');
  await p.fill('#find', 'Ashton Jeanty');
  await tap('.identity');
  await tap('[data-pane=college]');
  await active('.seasonLog', '[data-key=season]', -1);
  const log = () => p.locator('.seasonLog:has([data-key=season]) tbody th').allTextContents();
  const years = await log();
  await p.locator('details[data-year] summary').first().click();
  await tap('.seasonLog [data-key=season]');
  await active('.seasonLog', '[data-key=season]', 1);
  assert.deepEqual(await log(), years.slice().reverse());
  assert.equal(await p.getAttribute('details[data-year][open]', 'data-year'), years[0]);
  await p
    .locator('.seasonLog:has([data-key=season])')
    .evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await check('college');
  await tap('[data-pane=comps]');
  await active('.matches', '[data-key=similarity]', -1);
  await tap('.matches [data-key=pick]');
  await active('.matches', '[data-key=pick]', 1);
  const picks = (await p.locator('.matches tbody td:nth-child(4)').allTextContents()).map(Number);
  assert.deepEqual(
    picks,
    [...picks].sort((a, b) => a - b),
  );
  await check('comps');
  await p.locator('.matches a').first().click();
  await p.waitForSelector('[data-pane=overview][aria-current]');
  await p.goBack();
  await active('.matches', '[data-key=pick]', 1);
  await open('draft/rookies/detail');
  await tap('[data-sort=value]');
  await active('.gridRoll', '[data-sort=value]', -1);
  await check('draft');
  await p.locator('.gridRoll tbody button').first().click();
  await p.waitForSelector('dialog[open] [data-pane]');
  await p.goBack();
  await active('.gridRoll', '[data-sort=value]', -1);
  await tap('#default-order');
  assert.equal(await p.locator('.gridRoll [aria-sort]').count(), 0);
  assert.deepEqual(errors, []);
  console.log(tag, 'order, direction, detail, Back and reload passed');
  await p.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const theme of DESK_THEME ? [DESK_THEME] : ['dark', 'light'])
      for (const width of [390, 1280])
        for (const league of ['1qb', 'sf']) await journey(b, league, theme, width);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

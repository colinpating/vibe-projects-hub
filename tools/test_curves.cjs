// Serve the Pages root at DESK_URL. Optional AXE_PATH and CURVE_SHOTS.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { DESK_URL = 'http://127.0.0.1:8000/', AXE_PATH, CURVE_SHOTS } = process.env;

function expected(league) {
  const { assets, run } = require('../ktc-redux/values-' + league + '.json');
  const pool = assets.filter((a) => a.t && a.k > 0);
  const players = pool.filter((a) => a.p !== 'PICK');
  const cents = (a) => Math.round(3700 * (a.t.reduce((x, y) => x + y, 0) + (a.extra ?? 0)));
  const total = (fn) => pool.reduce((sum, a) => sum + fn(a), 0);
  const rate = total(cents) / 100 / total((a) => a.k);
  const ours = [...players].sort((a, b) => cents(b) - cents(a));
  const market = [...players].sort((a, b) => b.k - a.k);
  const rows = {};
  for (const pos of ['All', 'QB', 'RB', 'WR', 'TE']) {
    const matches = (a) => pos === 'All' || a.p === pos;
    const their = market.filter(matches);
    rows[pos] = ours.filter(matches).map((a, i) => {
      const name = (pos === 'All' ? '#' : pos) + (i + 1);
      const price = cents(a) / 100,
        quote = rate * their[i].k;
      return `${name}, Ours $${Math.round(price)}, #${ours.indexOf(a) + 1} overall, KTC $${Math.round(quote)}, #${market.indexOf(their[i]) + 1} overall`;
    });
  }
  if (run === '2026-12-18T18:44:20+00:00') {
    const sf = league === 'sf';
    const ranks = [rows.QB[11], rows.RB[11], rows.WR[11], rows.WR[23], rows.TE[5]].map((s) =>
      s.match(/#\d+/g).map((r) => Number(r.slice(1))),
    );
    assert.deepEqual(
      ranks,
      sf
        ? [
            [44, 31],
            [37, 49],
            [33, 32],
            [80, 57],
            [39, 64],
          ]
        : [
            [58, 78],
            [28, 38],
            [30, 21],
            [76, 46],
            [45, 56],
          ],
    );
    assert.deepEqual(rows.All[99].match(/\$\d+/g), sf ? ['$128', '$153'] : ['$98', '$134']);
  }
  return {
    count: assets.filter((p) => p.p !== 'PICK').length,
    rows,
    cross: ours.findIndex((p, i) => cents(p) / 100 < market[i].k * rate) + 1,
  };
}

async function run(b, league, theme, width) {
  const phone = width === 390;
  const tag = `${league}-${theme}-${width}`;
  const p = await b.newPage({ viewport: { width, height: 844 }, isMobile: phone, hasTouch: phone });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) errors.push(m.text());
  });
  p.on('pageerror', (e) => errors.push(e.message));
  const { count, rows, cross } = expected(league);
  const base = DESK_URL + `dynasty/?league=${league}&theme=${theme}#`;
  const check = async (name) => {
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
    assert.equal(await p.getAttribute('html', 'data-theme'), theme);
    assert(!/NaN|undefined|Infinity|Update unavailable/.test(await p.innerText('main')));
    if (CURVE_SHOTS) await p.screenshot({ path: `${CURVE_SHOTS}/curves-${tag}-${name}.png` });
    if (AXE_PATH) {
      if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE_PATH });
      const violations = await p.evaluate(async () =>
        (
          await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
        ).violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
      );
      assert.deepEqual(violations, [], tag + name + JSON.stringify(violations));
    }
  };
  await p.goto(base + 'players');
  await p.waitForSelector('#jump');
  const players = p.locator('#results .identity');
  assert.equal(await players.count(), 50);
  assert.equal(await p.locator('#jump option').count(), Math.ceil(count / 50));
  await check('players');
  await p.selectOption('#jump', '1');
  assert.equal(await p.inputValue('#jump-end'), '1');
  assert.equal(await p.textContent('#results tbody tr > :first-child'), '51');
  await p.selectOption('#jump-end', String(Math.ceil(count / 50) - 1));
  assert.equal(await players.count(), count % 50 || 50);
  await p.selectOption('#jump', '1');
  await p.evaluate(() => scrollTo(0, 900));
  const sticky = async (table) => {
    const top = await p.locator(table + ' thead').boundingBox();
    const bar = await p.locator('header').boundingBox();
    assert(Math.abs(top.y - bar.height) < 3, tag + ' sticky ' + table);
  };
  await sticky('#results');
  await p.click('[data-do="sort:k"]');
  assert.equal(await p.inputValue('#jump'), '0');
  assert((await players.first().boundingBox()).y < 500);
  await p.click('[data-do=reset]');
  await p.click('[data-do="pos:QB"]');
  await p.click('#results a');
  const slider = p.locator('#curves input');
  await slider.waitFor();
  const value = () => slider.getAttribute('aria-valuetext');
  assert.equal(await value(), rows.QB[11]);
  await check('qb');
  await p.goBack();
  await p.waitForSelector('[data-do="pos:QB"][aria-pressed=true]');
  await p.click('[data-do="pos:All"]');
  await p.click('#results a');
  await slider.waitFor();
  assert.equal(await value(), rows.All[99]);
  assert.equal(await p.locator('#curves path.trace').count(), 2);
  assert((await p.innerText('#curves .take strong')).includes('#' + cross + '.'));
  await check('all');
  const svg = p.locator('#curves svg');
  if (!phone && league === 'sf') {
    for (const w of [390, width]) {
      await p.setViewportSize({ width: w, height: 844 });
      await p.waitForFunction(() => {
        const chart = document.querySelector('#curves svg');
        return chart.clientWidth === chart.viewBox.baseVal.width;
      });
      assert.equal(await value(), rows.All[99]);
    }
  }
  const rect = await svg.boundingBox();
  if (phone) await p.touchscreen.tap(rect.x + 4, rect.y + 75);
  else await p.mouse.move(rect.x + 4, rect.y + 75);
  assert.equal(await value(), rows.All[0]);
  await slider.press('End');
  assert.equal(await value(), rows.All.at(-1));
  await p.click('[aria-label="Previous rank"]');
  assert.equal(await value(), rows.All.at(-2));
  await p.click('[aria-label="Next rank"]');
  assert.equal(await value(), rows.All.at(-1));

  for (const [pos, expected] of Object.entries(rows)) {
    await p.click(`[data-curve="${pos}"]`);
    const actual = await slider.evaluate((input) =>
      Array.from({ length: +input.max }, (_, i) => {
        input.value = i + 1;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return input.getAttribute('aria-valuetext');
      }),
    );
    assert.deepEqual(actual, expected);
  }
  if (league === 'sf') {
    const before = await value();
    await p.selectOption('#scoring', 'current');
    assert.equal(await value(), before);
  }
  // The filter should also stay put when comparing the other league.
  assert(p.url().endsWith('#insights/positions/TE'));
  const other = league === 'sf' ? '1qb' : 'sf';
  await p.selectOption('#league', other);
  await p.waitForSelector('#curves [data-curve=TE][aria-pressed=true]');
  assert.equal(await value(), expected(other).rows.TE[5]);
  await p.selectOption('#league', league);
  await p.waitForSelector('#curves [data-curve=TE][aria-pressed=true]');
  assert.equal(await value(), rows.TE[5]);
  await p.click('[data-do=dates]');
  await p.waitForSelector('dialog[open] .metrics');
  assert.match(await p.innerText('dialog'), /Value curves/);
  await p.goBack();
  await p.waitForSelector('dialog:not([open])', { state: 'attached' });
  await p.goto(base + 'trades/finder');
  await p.uncheck('#both');
  // The last page can be partial after removing players under review.
  const dealCount = require('../ktc-redux/trades-' + league + '.json').comparisons.length;
  assert.equal(await p.locator('.deals tbody tr').count(), Math.min(15, dealCount));
  await check('finder');
  await p.evaluate(() => scrollTo(0, 570));
  await sticky('.deals');
  if (dealCount > 15) {
    await p.selectOption('#jump-end', '1');
    assert.equal(await p.inputValue('#jump'), '1');
    assert.equal(await p.locator('.deals tbody tr').count(), Math.min(dealCount - 15, 15));
  } else assert.equal(await p.locator('#jump').count(), 0);
  await p.check('#both');
  assert.equal(await p.locator('#jump').count(), 0);
  assert.deepEqual(errors, []);
  await p.close();
  console.log(tag, rows.All.length, 'players, all rank readouts and both pagers passed');
}

async function main() {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const theme of process.env.DESK_THEME ? [process.env.DESK_THEME] : ['dark', 'light'])
      for (const width of [390, 1280]) for (const league of ['sf', '1qb']) await run(b, league, theme, width);
    const p = await b.newPage();
    const values = require('../ktc-redux/values-sf.json');
    await p.route('**/values-sf.json', (r) => r.fulfill({ json: { ...values, run: 'different' } }));
    await p.goto(DESK_URL + 'dynasty/?league=sf#insights/positions');
    await p.waitForSelector('#shares svg path');
    assert.match(await p.innerText('#curves'), /Waiting for matching/);
    console.log('Mismatched live files leave position history available');
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

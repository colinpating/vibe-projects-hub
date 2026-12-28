// Serve the Pages root at DESK_URL. Optional AXE_PATH and CURVE_SHOTS.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { DESK_URL = 'http://127.0.0.1:8000/', AXE_PATH, CURVE_SHOTS } = process.env;

// A gap under a dollar shows its cents.
const signed = (gap) => (gap > 0 ? '+$' : '−$') + (Math.abs(gap) < 1 ? Math.abs(gap).toFixed(2) : Math.abs(Math.round(gap)));
function expected(league) {
  const { assets } = require('../ktc-redux/values-' + league + '.json');
  const pool = assets.filter((a) => a.t && a.k > 0);
  const players = pool.filter((a) => a.p !== 'PICK');
  const cents = (a) => Math.round(3700 * (a.t.reduce((x, y) => x + y, 0) + (a.extra ?? 0)));
  const total = (fn) => pool.reduce((sum, a) => sum + fn(a), 0);
  const rate = total(cents) / 100 / total((a) => a.k ** 1.9);
  const market = [...players].sort((a, b) => b.k - a.k);
  const { checks } = require('../ktc-redux/insights-' + league + '.json');
  const rows = {};
  for (const pos of ['All', 'QB', 'RB', 'WR', 'TE']) {
    const gaps = players
      .filter((a) => pos === 'All' || a.p === pos)
      .map((a) => {
        const ours = cents(a) / 100,
          ktc = rate * a.k ** 1.9;
        return {
          gap: ours - ktc,
          check: !!checks[assets.indexOf(a)],
          text: [a.n, 'KTC $' + Math.round(ktc).toLocaleString('en-US'), 'Ours $' + Math.round(ours).toLocaleString('en-US'), signed(ours - ktc)],
        };
      })
      .sort((a, b) => b.gap - a.gap);
    rows[pos] = [gaps.filter((g) => g.gap >= 0.5), gaps.filter((g) => g.gap <= -0.5).reverse()];
  }
  const { tiers } = require('../ktc-redux/insights-' + league + '.json');
  const picks = tiers
    .map((t) => {
      const ours = 37 * t.t5,
        ktc = rate * t.k ** 1.9;
      return { gap: ours - ktc, check: false, text: [t.n, 'KTC $' + Math.round(ktc).toLocaleString('en-US'), 'Ours $' + Math.round(ours).toLocaleString('en-US'), signed(ours - ktc)] };
    })
    .sort((a, b) => b.gap - a.gap);
  rows.PICK = [picks.filter((g) => g.gap >= 0.5), picks.filter((g) => g.gap <= -0.5).reverse()];
  return {
    count: assets.filter((p) => p.p !== 'PICK').length,
    rows,
    top: market.slice(0, 12).reduce((s, p) => s + cents(p) / 100, 0) / 12,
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
  const { count, rows, top } = expected(league);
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
  // Every row must show the feed's price, ours and the difference, biggest gaps first.
  const shown = async (list, all) => {
    const got = await p.locator('#curves .gaps tbody').evaluateAll((groups) =>
      groups.map((g) =>
        [...g.querySelectorAll('tr:not(.group)')].map((r) => ({ text: r.innerText, note: !!r.querySelector('.why') })),
      ),
    );
    const want = list.map((g) => (all ? g : g.slice(0, 3))).filter((g) => g.length);
    assert.deepEqual(got.map((g) => g.length), want.map((g) => g.length));
    want.forEach((g, i) =>
      g.forEach((x, j) => {
        for (const part of x.text) assert(got[i][j].text.includes(part), part + ' | ' + got[i][j].text);
        assert.equal(got[i][j].note, x.check);
      }),
    );
  };
  await p.waitForSelector('#curves .gaps');
  await shown(rows.QB);
  await check('qb');
  await p.goBack();
  await p.waitForSelector('[data-do="pos:QB"][aria-pressed=true]');
  await p.click('[data-do="pos:All"]');
  await p.click('#results a');
  await p.waitForSelector('#curves .gaps');
  await shown(rows.All);
  await p.click('.curve-tiers details:first-child > summary');
  assert((await p.innerText('.curve-tiers tbody tr:first-child')).includes('$' + Math.round(top)));
  assert.equal(await p.locator('#position-shares tbody tr').count(), 5);
  assert.equal(await p.locator('#history').getAttribute('open'), null);
  await check('all');
  // The columns stay aligned on rows with a note too.
  const lefts = await p.locator('#curves .span').evaluateAll((e) => [...new Set(e.map((x) => Math.round(x.getBoundingClientRect().left)))]);
  assert.equal(lefts.length, 1);
  for (const [pos, list] of Object.entries(rows)) {
    await p.click(`[data-curve="${pos}"]`);
    await shown(list);
    if (Math.max(...list.map((g) => g.length)) <= 3) continue;
    await p.click('#curves [data-all]');
    await shown(list, true);
    await p.click('#curves [data-all]');
    await shown(list);
  }
  await p.click('[data-curve=TE]');
  // The filter should also stay put when comparing the other league.
  assert(p.url().endsWith('#insights/positions/TE'));
  const other = league === 'sf' ? '1qb' : 'sf';
  await p.selectOption('#league', other);
  await p.waitForSelector('#curves [data-curve=TE][aria-pressed=true]');
  await shown(expected(other).rows.TE);
  await p.selectOption('#league', league);
  await p.waitForSelector('#curves [data-curve=TE][aria-pressed=true]');
  await shown(rows.TE);
  await p.click('[data-do=dates]');
  await p.waitForSelector('dialog[open] .metrics');
  assert.match(await p.innerText('dialog'), /Price gaps/);
  await p.goBack();
  await p.waitForSelector('dialog:not([open])', { state: 'attached' });
  await p.goto(base + 'trades/finder');
  await p.uncheck('#both');
  // The last page can be partial after removing players under review.
  const dealCount = require('../ktc-redux/trades-' + league + '.json').comparisons.length;
  const size = await p.evaluate(() => pageSize.trades);
  assert.equal(await p.locator('.deals tbody tr').count(), Math.min(size, dealCount));
  await check('finder');
  await p.evaluate(() => scrollTo(0, 570));
  await sticky('.deals');
  if (dealCount > size) {
    await p.selectOption('#jump-end', '1');
    assert.equal(await p.inputValue('#jump'), '1');
    assert.equal(await p.locator('.deals tbody tr').count(), Math.min(dealCount - size, size));
  } else assert.equal(await p.locator('#jump').count(), 0);
  await p.check('#both');
  assert.equal(await p.locator('#jump').count(), 0);
  assert.deepEqual(errors, []);
  await p.close();
  console.log(tag, rows.All.flat().length, 'player gaps and both pagers passed');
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
    await p.click('#history > summary');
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

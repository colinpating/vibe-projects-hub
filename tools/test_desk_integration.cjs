// DESK_URL points at the locally served hub, with a trailing slash.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const latest = require('../maxpf/data/latest.json');
const theme = process.env.DESK_THEME || 'dark';
const pct = x => x === 1 ? '100%' : x >= .995 ? '>99%' : x > 0 && x < .005 ? '<1%' : Math.round(100*x) + '%';
const signed = (x, places = 1) => (x < 0 ? '−' : x > 0 ? '+' : '') + Math.abs(x).toFixed(places);
const dollars = x => x == null ? '—' : '$' + Math.round(x).toLocaleString('en-US');
const cells = (page, selector) => page.locator(selector + ' tbody tr').evaluateAll(rows =>
  rows.map(row => Array.from(row.cells, el => el.textContent.trim())));

async function test(browser, key, width) {
  const p = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width === 390, isMobile: width === 390 });
  p.setDefaultTimeout(10000);
  const errors = [], requests = [];
  p.on('pageerror', e => errors.push(e.stack));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('request', r => requests.push(new URL(r.url()).pathname));
  const base = root + 'dynasty/?league=' + key + '&theme=' + theme;
  const run = structuredClone(latest);
  const l = run.leagues.find(x => x.slots.includes('superflex') === (key === 'sf'));
  const summary = require('../maxpf/data/desk-' + key + '.json');
  const board = require('../nfl-prospect-model/board-' + key + '.json');
  await p.route('**/maxpf/data/latest.json', r => r.fulfill({json: run}));
  async function ready(selector) {
    await p.waitForSelector('main[aria-busy=false] ' + selector);
    assert.doesNotMatch(await p.innerText('main'), /NaN|undefined|Update unavailable|Infinity/);
    assert.equal(await p.locator('.draft-tabs [aria-current]').count(), 1);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  async function audit() {
    if (!process.env.AXE_PATH) return;
    await p.addScriptTag({path: process.env.AXE_PATH});
    const failures = await p.evaluate(async () => (await axe.run(document.querySelector('main'))).violations
      .filter(v => ['critical','serious'].includes(v.impact)).map(v => [v.id, v.nodes[0].target]));
    assert.deepEqual(failures, []);
  }
  function priced(rows) {
    return rows.map(r => ({
      ...r, price: board.rankings.find(t => t.n === r.player && t.p === r.pos)?.value,
    })).sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
  }
  await p.goto(base + '#draft');
  await ready('.picks');
  assert(!requests.some(x => x.endsWith('/latest.json') || x.endsWith('/draft-odds.mjs')));
  await p.locator('.draft-tabs a[href="#draft/odds"]').click();
  await ready('.at-pick');
  await audit();
  assert.equal(await p.locator('.odds-rights a').count(), summary.picks.length);
  for (const r of summary.picks) {
    const id = '#draft/odds/' + r.round + '-' + r.origin;
    const selected = '.odds-rights a[href="' + id + '"]';
    const pick = l.now.board.picks.find(x => x.from === r.from && x.round === r.round);
    await p.locator(selected).click();
    await ready(selected + '[aria-current]');
    const rows = priced(pick.rows);
    assert.deepEqual(await cells(p, '.at-pick'), rows.map(x =>
      [x.player + x.pos, dollars(x.price), pct(x.avail), pct(x.took)]));
    const lead = await p.innerText('.odds-lead');
    assert(lead.includes(pick.fav) && lead.includes(pct(pick.fav_share)));
    assert.deepEqual(await p.locator('.trade-back strong').allTextContents(),
      [2,4].map(d => pick.fav_if_available?.[d]).filter(v => v?.n).map(v => pct(v.p)));
    assert.deepEqual(await cells(p, '#room details'), rows.map(x =>
      [x.player + x.pos, String(x.model_rank ?? '—'), String(x.consensus), x.goes, x.sure]));
  }
  await p.locator('a[href="#draft/odds/fit"]').click();
  await ready('.roster-fit');
  assert((await p.innerText('#room')).includes(Math.min(l.sims, 2000).toLocaleString('en-US')));
  assert.deepEqual(await cells(p, '.roster-fit'), priced(l.next.for_me.rows).map(x => [
    x.player + x.pos, dollars(x.price), Math.abs(x.title) < .0015 ? '≈0' : signed(100*x.title, 2) + ' pp',
    signed(x.maxpf), String(x.board ?? '—'), x.nfl_pick == null ? '—' : String(Math.round(x.nfl_pick)),
  ]));
  await audit();
  await p.locator('.roster-fit button').first().click();
  await p.waitForSelector('dialog.playerResearch [data-pane]');
  await p.keyboard.press('Escape');
  await p.waitForURL('**#draft/odds/fit');
  await p.locator('a[href="#draft/research"]').click();
  await ready('.grade-group');
  await audit();
  const { catalog } = await import('../dynasty/class-data.mjs');
  const db = catalog(require('../nfl-prospect-model/classes-' + key + '.json'),
    require('../nfl-prospect-model/profiles/index.json'));
  for (const pos of ['QB','RB','WR','TE']) {
    const a = 'a[href="#draft/research/' + pos + '"]';
    await p.locator(a).click();
    await ready(a + '[aria-current]');
    const expected = db.all.filter(r => r.p === pos && r.year >= 2008 && r.year <= 2021 && r.held &&
      [r.base, r.projected, r.result].every(Number.isFinite)).sort((a,b) => b.projected - a.projected);
    assert.deepEqual(await cells(p, '.grade-group'), expected.map(r =>
      [r.n, String(r.year), r.projected.toFixed(1), r.result.toFixed(1)]));
    assert.equal(await p.locator('.grade-group').count(), 5);
  }
  assert(!requests.some(x => x.endsWith('/nfl-prospect-model/')));
  await p.locator('.grade-group summary').first().click();
  await p.locator('.grade-group button').first().click();
  await p.waitForSelector('dialog.playerResearch [data-pane]');
  await p.keyboard.press('Escape');
  await p.waitForURL('**#draft/research/TE');
  await p.locator('#full-study summary').click();
  const frame = p.frameLocator('#full-study iframe');
  await frame.locator('#te-model-notes').waitFor();
  assert.equal(await frame.locator('#league').inputValue(), key);
  assert(!await frame.locator('[data-office]').isVisible());
  await p.waitForFunction(() => document.querySelector('iframe')?.offsetHeight > 1000);
  await frame.locator('#model-pos [data-mpos="QB"]').click();
  await frame.locator('#qb-model-notes').waitFor();
  // Exercise a real source citation without leaving the offline test.
  await frame.locator('#tab-rb').click();
  await frame.locator('#rb-prospects .money-tools select').selectOption('2026');
  assert.equal(await frame.locator('a[href^="https://github.com/"]').first().evaluate(a => {
    a.addEventListener('click', e => e.preventDefault(), { once: true });
    a.click();
    return a.target;
  }), '_top');
  await p.click('#theme');
  assert.equal(await frame.locator('html').getAttribute('data-theme'), theme === 'dark' ? 'light' : 'dark');
  await p.selectOption('#league', key === 'sf' ? '1qb' : 'sf');
  await ready('.grade-group');
  assert.equal(await p.locator('iframe').count(), 0);
  if (width === 390) {
    // A fresh Tuesday run can precede Wednesday's prices. Display only
    // simulation-time values until the trade files catch up.
    const stamp = run.generated;
    run.generated = l.updated = new Date(Date.parse(stamp) + 86400000).toISOString();
    const path = '**/maxpf/data/desk-' + key + '.json';
    await p.route(path, r => r.fulfill({json: {...summary, run: run.generated, attempted: run.generated}}));
    await p.goto(base + '&gap=true#draft/odds');
    await ready('.at-pick');
    for (const [selector, candidates] of [
      ['.at-pick', l.now.board.picks.find(r => r.round === summary.picks[0].round && r.from === summary.picks[0].from).rows],
      ['.roster-fit', l.next.for_me.rows],
    ]) {
      if (selector === '.roster-fit') await p.click('a[href="#draft/odds/fit"]');
      await ready(selector);
      assert.match(await p.innerText(selector + ' thead'), /Run \$/);
      assert.equal(await p.locator(selector + ' button').count(), 0);
      const rows = await cells(p, selector);
      assert.equal(rows.length, candidates.length);
      for (const c of candidates) {
        const shown = rows.find(r => r[0] === c.player + c.pos);
        assert.equal(shown[1], dollars(c.model_title == null ? null : 3700 * c.model_title));
      }
    }
    run.generated = l.updated = stamp;
    await p.unroute(path);
    l.next.error = 'unavailable';
    await p.goto(base + '&failure=forecast#draft/odds/fit');
    await ready('#room');
    assert.match(await p.innerText('#room'), /Rookie effects are unavailable/);
    l.now.board.picks.pop();
    await p.goto(base + '&failure=rights#draft/odds');
    await ready('#room');
    assert.match(await p.innerText('#room'), /unavailable for these rights/);
    l.updated = '2020-01-01';
    await p.goto(base + '&failure=run#draft/odds');
    await ready('#room');
    assert.match(await p.innerText('#room'), /Waiting for a matching simulation/);
    l.updated = latest.generated;
    l.error = 'retained';
    await p.goto(base + '&failure=retained#draft/odds');
    await ready('#room');
    assert.match(await p.innerText('#room'), /Waiting for a matching simulation/);
  }
  assert.deepEqual(errors, []);
  await p.close();
  console.log(key, width, theme, 'checked all owned picks, rookie effects, completed classes and the original report');
}
(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [390,1280]) for (const key of ['sf','1qb']) await test(browser, key, width);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

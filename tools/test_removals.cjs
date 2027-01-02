// Serve the hub root locally. DESK_URL, AXE_PATH and DESK_THEME are optional.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const latest = require('../maxpf/data/latest.json');
const url = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const theme = process.env.DESK_THEME || 'dark';
const dollars = (x) => '$' + Math.round(x).toLocaleString('en-US');
const short = (s) => new Date(s).toLocaleDateString('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});
const cells = (p, selector) =>
  p.locator(selector).evaluateAll((rs) => rs.map((r) => Array.from(r.cells, (c) => c.textContent)));

async function test(browser, key, width) {
  const mobile = width === 390;
  const p = await browser.newPage({ viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) errors.push(m.text());
  });
  const report = structuredClone(latest);
  const l = report.leagues.find((x) => x.slots.includes('superflex') === (key === 'sf'));
  const t = l.next.tank;
  await p.route('**/maxpf/data/latest.json', (route) => route.fulfill({ json: report }));
  const ready = async () => {
    await p.waitForSelector('main[aria-busy=false] h1');
    const text = await p.innerText('main');
    assert.doesNotMatch(text, /NaN|undefined|Infinity|Update unavailable|private detail/);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    return text;
  };
  let revision = 0;
  async function visit(tab = '') {
    await p.goto(url + 'dynasty/?league=' + key + '&theme=' + theme + '&n=' + ++revision + '#league/removals' + tab);
    return ready();
  }
  async function verify(r) {
    const [values] = await cells(p, '.season table.record tbody tr');
    const amounts = values.map((s) => Number(s.replace('−', '-').replace(/[$,<]/g, '')));
    const prizeChange = r.prizes - t.base.prizes;
    [r.gain_cash, prizeChange, r.gain_cash + prizeChange].forEach((v, i) =>
      assert(Math.abs(amounts[i] - v) <= 0.501, values + ' vs ' + v),
    );
    const [prizes, title, playoffs, slot] = await cells(p, '.season table.record + .hint + table tbody tr');
    assert.deepEqual(prizes, ['Expected prizes', dollars(t.base.prizes), dollars(r.prizes)]);
    assert(Math.abs(parseFloat(title[2]) - (r.title ?? t.base.title - r.lost)) < .051);
    const projected = r.exp_pick == null ? t.base.playoffs + r.playoffs : r.playoffs;
    assert(Math.abs(parseFloat(playoffs[2]) - 100 * projected) < .051);
    assert(Math.abs(parseFloat(slot[2]) - (r.exp_pick ?? t.base.exp_pick + r.slot)) < .0051);
  }
  const text = await visit();
  assert(text.includes(short(t.ktc_asof)) && text.includes(short(l.updated)));
  if (t.rows[0].net_se > 0) assert(text.includes('±' + dollars(74 * t.rows[0].net_se)));
  await verify(t.rows[0]);
  const first = await cells(p, '.s-scroll tbody tr');
  assert.deepEqual(first.map((r) => r[0]), t.rows.map((r) => r.player));
  for (const [i, r] of t.rows.entries()) {
    assert.equal(first[i][3], r.later == null ? '—' : dollars(r.later * 37));
    assert(Math.abs(parseFloat(first[i][4]) - r.maxpf) < .01);
    assert(Math.abs(parseFloat(first[i][5]) - r.pf) < .01);
  }
  await p.selectOption('#removal', { index: 1 });
  await p.waitForSelector('.s-scroll tbody tr:nth-child(2).own');
  await verify(t.rows[1]);
  await p.click('a[href="#league/removals/next/group"]');
  await p.waitForSelector('.s-scroll[aria-label="Cumulative removals"]');
  await ready();
  await verify(t.ladder.at(-1));
  const graph = p.locator('#removal-steps [role="slider"]');
  await graph.press('End');
  assert((await graph.getAttribute('aria-valuetext')).includes(t.ladder.at(-1).add));
  await graph.press('Home');
  assert.match(await graph.getAttribute('aria-valuetext'), /Keep everyone/);
  await graph.press('Escape');
  const group = await cells(p, '.s-scroll tbody tr');
  assert.deepEqual(group.map((r) => r[0]), t.ladder.map((r, i) => (i + 1) + '. ' + r.add));
  for (const [i, r] of t.ladder.entries()) {
    assert.equal(group[i][3], dollars(r.later_sold * 37));
    assert(Math.abs(parseFloat(group[i][4].replace(',', '')) - r.maxpf_cut) < .01);
    assert(Math.abs(parseFloat(group[i][5]) - r.pf_cut) < .01);
  }
  await p.click('.s-scroll tbody tr:first-child a');
  await p.waitForSelector('.s-scroll tbody tr:first-child.own');
  await verify(t.ladder[0]);
  for (const summary of await p.locator('.s-fold summary').all()) await summary.click();
  const expanded = await ready();
  assert.match(expanded, /Weekly high/);
  for (const x of t.own_elsewhere) assert(expanded.includes(x.owner));
  if (process.env.AXE_PATH) {
    await p.addScriptTag({ path: process.env.AXE_PATH });
    const issues = await p.evaluate(async () =>
      (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }))
        .violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
    );
    assert.deepEqual(issues, []);
  }
  await p.click('a[href="#league/removals/next/waivers"]');
  await p.waitForSelector('h2:text("Skip waiver additions")');
  await ready();
  await verify(t.skip_waivers);
  if (mobile) {
    // Simulate an in-season run, a stale price annotation and a failed refresh without changing disk data.
    l.now.tank = { ...structuredClone(t), season: l.season + 1, skip_waivers: null, ktc_asof: '2020-08-20' };
    delete l.now.tank.rows[0].net_se;
    delete l.now.tank.ladder;
    l.last_scored = 5;
    const now = await visit('/now');
    assert.match(now, /Aug 20, 2020/);
    assert.match(now, /simulation noise/);
    assert.doesNotMatch(now, /Waivers/);
    assert.match(await visit('/now/group'), /No group removals/);
    delete l.now.tank;
    l.last_scored = l.reg_end;
    assert.match(await visit('/now'), /trade deadline/);
    l.error = 'private detail';
    l.error_at = '2027-01-01T00:00:00Z';
    assert.match(await visit(), /Last good run/);
    delete l.error;
    t.valued = false;
    assert.match(await visit(), /Waiting for a full payout/);
    l.next.tank_error = 'private detail';
    assert.match(await visit(), /Removal simulation unavailable/);
    l.next = { error: 'private detail' };
    assert.match(await visit(), /Removal simulation unavailable/);
  }
  assert.deepEqual(errors, []);
  console.log(key, width, theme, first.length, 'individuals,', group.length, 'steps and waivers checked');
  await p.close();
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const width of [390, 1280]) for (const key of ['sf', '1qb']) await test(browser, key, width);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

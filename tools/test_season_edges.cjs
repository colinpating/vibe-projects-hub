// Offline fixtures only. Run in a hub clone with historical MaxPF commits.
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const root = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const latest = require('../maxpf/data/latest.json'),
  hist = require('../maxpf/data/history.json');
const runs = Object.fromEntries(
  ['994103e', '8f6f310', '1baf201'].map((id) => [
    id,
    JSON.parse(execFileSync('git', ['show', id + ':maxpf/data/latest.json'])),
  ]),
);
const errors = [];
const pct = (n) => (n * 100).toFixed(1) + '%';
const shots = process.env.SEASON_SHOTS;
async function test(browser, k, width, theme) {
  const tag = [k, theme, width].join('-');
  const p = await browser.newPage({
    viewport: { width, height: 844 },
    isMobile: width === 390,
    hasTouch: width === 390,
  });
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => errors.push([tag, e.stack]));
  p.on('console', (e) => {
    if (['error', 'warning'].includes(e.type())) errors.push([tag, e.text()]);
  });
  const index = latest.leagues.findIndex((l) => l.slots.includes('superflex') === (k === 'sf'));
  let report, history, summary;
  await p.route('**/maxpf/data/latest.json', (route) => route.fulfill({ json: report }));
  await p.route('**/maxpf/data/history.json', (route) => route.fulfill({ json: history }));
  await p.route('**/maxpf/data/desk-' + k + '.json', (route) => route.fulfill({ json: summary }));
  const reset = (input = latest) => {
    report = structuredClone(input);
    history = structuredClone(hist);
    summary = structuredClone(require('../maxpf/data/desk-' + k + '.json'));
    return report.leagues[index];
  };
  let seq = 0;
  const visit = async (view) => {
    await p.goto(root + 'dynasty/?league=' + k + '&theme=' + theme + '&fixture=' + ++seq + '#league/' + view);
    await p.waitForSelector('main[aria-busy=false] h1');
    const text = await p.innerText('main');
    assert(!/undefined|NaN|Update unavailable/.test(text), text);
    assert(await p.evaluate(() => innerWidth === document.documentElement.scrollWidth), view);
    return text;
  };
  for (const [id, snapshot] of Object.entries(runs)) {
    const l = reset(snapshot),
      s = l.scenarios,
      me = l.me;
    const text = await visit('paths');
    assert.equal(await p.locator('.race .cut').count(), s.divisions ? 0 : 1);
    const actual = await p
      .locator('.race tbody tr')
      .evaluateAll((rows) =>
        rows.map((r) => [+r.dataset.origin, ...[...r.cells].slice(1).map((c) => c.textContent)]),
      );
    assert.deepEqual(
      actual,
      s.standings.map((r) => [
        r.i,
        r.record.replaceAll('-', '–'),
        pct(r.playoffs),
        r.pf.toLocaleString('en-US', { minimumFractionDigits: 2 }),
        ...(s.live ? [r.now.toFixed(2)] : []),
        r.left.map((x) => 'W' + x.week + ' ' + l.teams[x.opp]).join('') || '—',
      ]),
    );
    assert(text.includes(pct(l.now.rows[me].playoffs)));
    assert.equal(
      await p.locator('#hunt option').count(),
      s.standings.filter((r) => s.teams[r.i] || r.i === me).length,
    );
    if (process.env.AXE_PATH) {
      await p.addScriptTag({ path: process.env.AXE_PATH });
      const issues = await p.evaluate(async () =>
        (
          await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
        ).violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
      );
      if (issues.length) errors.push([tag, id, issues]);
    }
    if (id === '994103e' && shots) {
      const height = await p.evaluate(() => document.body.scrollHeight);
      await p.setViewportSize({ width, height });
      await p.screenshot({ path: shots + '/' + tag + '-race-week13.png' });
      await p.setViewportSize({ width, height: 844 });
    }
    if (id === '994103e') assert(text.includes(k === 'sf' ? 'Live 70.76–99.23' : 'Lost 85.50–100.38'));
    if (!s.teams[me]) assert(!text.includes('Root for') && !text.includes('in every simulation'));
    for (const [i, t] of Object.entries(s.teams)) {
      if ((await p.inputValue('#hunt')) !== 'paths/' + i) {
        await p.selectOption('#hunt', 'paths/' + i);
        await p.waitForFunction(
          (i) =>
            routed === location.href &&
            location.hash.endsWith('/' + i) &&
            document.querySelector('main').ariaBusy === 'false',
          i,
        );
      }
      const paths = await p.locator('.s-path').allInnerTexts();
      assert.equal(paths.length, t.rows.length);
      for (const [j, r] of t.rows.entries()) {
        for (const part of [pct(r.p), pct(r.share), ...(r.record ? [r.record.replaceAll('-', '–')] : [])])
          assert(paths[j].includes(part), part);
        const table = await p
          .locator('.s-path')
          .nth(j)
          .locator('tbody tr')
          .evaluateAll((rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
        assert.deepEqual(
          table,
          r.games.map((x) => {
            const g = s.games[x.g],
              a = x.p_a >= x.p_b;
            return [
              String(g.week),
              l.teams[a ? g.a : g.b],
              l.teams[a ? g.b : g.a],
              pct(a ? x.p_a : x.p_b),
              pct(a ? x.p_b : x.p_a),
            ];
          }),
        );
      }
    }
    await visit('weeks/total');
    for (const r of l.now.rows) {
      const amounts = await p
        .locator('.matrix tr[data-origin="' + r.i + '"] [data-amount]')
        .evaluateAll((c) => c.map((e) => +e.dataset.amount));
      let start = 0;
      for (const [j, x] of l.weekly.maxpf[r.i].entries()) {
        if (j === l.weekly.played.length) start = r.banked;
        start += x;
        assert(Math.abs(amounts[j] - start) < 0.0001);
      }
    }
  }
  if (width === 390 && theme === 'dark') {
    let l = reset();
    [0, 0.01, 0.5, 0.99, 1, null].forEach((x, i) => (l.now.rows[i].playoffs = x));
    const standings = await visit('standings');
    for (const [i, v] of ['0.0%', '1.0%', '50.0%', '99.0%', '100.0%', '—'].entries())
      assert.equal(await p.innerText('.league:not(.changes) tr[data-origin="' + i + '"] td:nth-child(3)'), v);
    assert(!/\b(In|Out|Clinched)\b/.test(standings));
    l.next = { error: 'failed' };
    l.now.mine.picks = [];
    history = {};
    assert.match(await visit('order'), /hold no picks/);
    assert.match(await visit('order/next'), /unavailable/);
    assert.match(await visit('history'), /0 available/);
    assert.match(await visit('standings'), /regular season|standings/i);
    l.error = 'private description';
    l.error_at = '2026-12-21T12:00:00Z';
    summary.failed = true;
    const bad = await visit('standings');
    assert(bad.includes('Last good run') && bad.includes('Dec 21') && !bad.includes('private description'));
    await p.click('.league .own button');
    assert.equal(await p.locator('[data-do^="roster:"]').count(), 0);
    l = reset();
    summary.run = '2026-12-22T15:00:00Z';
    assert.match(await visit('window'), /different run/);
    assert.equal(await p.locator('.windowtable').count(), 0);
    l = reset();
    l.next.tank.ktc_asof = '2026-12-23';
    const details = await visit('about');
    assert(
      details.includes('Dec 23, 2026') &&
        details.includes(new Date(l.updated).toLocaleDateString('en-US',
          { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })) &&
        details.includes('Top 2 seeds') &&
        details.includes('consolation'),
    );
    l.fifth_winner_first = false;
    l.check.max_gap = 99;
    assert.match(await visit('about'), /fifth-place loser picks before/);
    await visit('weeks');
    await p.click('.s-fold summary');
    assert.match(await p.innerText('.s-fold'), /IR and taxi/);
    l = reset();
    l.last_scored = 0;
    l.reg_left = l.weekly.weeks;
    l.season++;
    assert.match(await visit('about'), /Preseason/);
    l.weekly.live = 1;
    assert.match(await visit('about'), /Week 1 under way/);
    l.notes.push('After kickoff, traded players count on the original roster for that week.');
    await visit('about');
    assert.match(await p.innerText('.s-fold[open]'), /After kickoff/);
    assert.match(await visit('order/next'), /2029 draft/);
    assert.match(await visit('history'), /0 available/);
    l.last_scored = 1;
    l.reg_left = l.reg_left.slice(1);
    assert.match(await visit('about'), /Through Week 1.*Weeks 2–14/);
    l = reset(runs['8f6f310']);
    const t = l.scenarios.teams[l.me],
      g = l.scenarios.games[t.own[0]];
    g.live = { a: 99, b: 99, a_left: 0, b_left: 0 };
    t.rows = t.rows.filter((r) => r.wins === 0);
    assert.match(await visit('paths'), /Tied 99.00–99.00/);
    assert(!/6–8|5–9/.test(await p.innerText('.s-path')));
    l.scenarios.median = true;
    t.rows[0].path = null;
    assert.match(await visit('paths'), /Win 0 of 1/);
    assert.match(await p.innerText('main'), /median/);
    l = reset();
    for (const r of l.next.rows) r.rookies = null;
    await visit('odds');
    assert.equal(await p.locator('#change-rookies').count(), 0);
    const a = history[l.id];
    delete a[6].now[l.teams[l.me]];
    await visit('history/now/pick');
    const d = await p.getAttribute('#movement path[data-series="' + l.me + '"]', 'd');
    assert.equal(d.split('M').length, 3);
    history[l.id] = a.slice(-1);
    assert.match(await visit('history/next'), /1 available/);
    reset();
    await p.route('**/ktc-redux/values-' + k + '.json', (route) =>
      route.fulfill({ json: { league: k, run: 'unmatched' } }),
    );
    assert.match(await visit('standings'), /Price files unavailable/);
    assert.equal(await p.locator('.league:not(.changes) tbody tr').count(), 12);
    await p.click('[data-do=dates]');
    await p.waitForSelector('.s-fold');
    assert.match(await p.innerText('main'), /simulations/);
  }
  console.log(tag, 'three archived races, schedules, conditional paths, cumulative bank passed');
  await p.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const theme of process.env.DESK_THEME ? [process.env.DESK_THEME] : ['dark', 'light'])
      for (const width of [390, 1280]) for (const k of ['sf', '1qb']) await test(b, k, width, theme);
  } finally {
    await b.close();
  }
  assert.deepEqual(errors, []);
})().catch((e) => {
  console.error(e, errors);
  process.exitCode = 1;
});

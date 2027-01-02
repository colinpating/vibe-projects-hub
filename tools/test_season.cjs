// Serve the Pages root. DESK_URL, AXE_PATH, DESK_THEME and SEASON_SHOTS are optional.
const assert = require('node:assert/strict'),
  { chromium } = require('playwright');
const root = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const latest = require('../maxpf/data/latest.json'),
  archive = require('../maxpf/data/history.json');
const errors = [],
  shots = process.env.SEASON_SHOTS;
const n = (x) =>
  x == null ? '—' : x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const total = (x, weeks) => n(x) + (x != null && weeks > 0 ? n(x / weeks) + '/wk' : '');
const pct = (x) => (x == null ? '—' : (x * 100).toFixed(1) + '%');
const sign = (x) => (x > 0 ? '+' + n(x) : n(x).replace('-', '−'));
const impact = (r) => [
  ['Without picks', n(r.starter_pf_no_rookies), n(r.maxpf_no_rookies)],
  ['From picks', sign(r.rookie_starter_pf), sign(r.rookies)],
  ['Total', n(r.starter_pf), n(r.proj)],
];
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const near = (a, b, t = 0.00001) => assert(Math.abs(a - b) <= t, `${a} vs ${b} within ${t}`);
const cells = (p, selector) =>
  p
    .locator(selector + ' tbody tr')
    .evaluateAll((rs) => rs.map((r) => Array.from(r.cells, (d) => d.textContent.trim())));
const ready = (p) => p.waitForSelector('main[aria-busy=false] h1');
// Exercise both sides of the snapshot upgrade even after the first refresh.
async function scoring(b) {
  const snapshot = structuredClone(latest);
  const l = snapshot.leagues.find(x => x.slots.includes('superflex'));
  l.reg_end = 12;
  l.next.learn_starters = true;
  const rows = l.next.rows;
  // Weekly scores land exactly between two tenths. The two reports
  // should handle ties alike even when binary rounding goes down.
  for (const r of rows) {
    r.starter_pf = 1200.6 + r.i * 12;
    r.rookie_starter_pf = r.i === l.me ? -3.5 : 0;
    r.rookies = r.i === l.me ? 71.3 : 0;
    r.starter_pf_no_rookies = r.starter_pf - r.rookie_starter_pf;
    r.maxpf_no_rookies = r.proj - r.rookies;
  }
  // Tied scores keep roster order even when the original report starts in pick order.
  const [first, second] = rows.filter(r => r.i !== l.me);
  first.exp_pick = 8;
  second.exp_pick = 3;
  second.starter_pf = second.starter_pf_no_rookies = first.starter_pf;
  const mine = rows[l.me];
  const order = [...rows].sort((a, b) => b.starter_pf - a.starter_pf).map(r => r.team);
  const expected = [n(mine.starter_pf) + n(100.1 + l.me) + '/wk', total(mine.proj, l.reg_end)];
  const p = await b.newPage({ viewport: {width: 320, height: 700}, isMobile: true, hasTouch: true });
  p.setDefaultTimeout(5000);
  p.on('pageerror', e => errors.push(e.message));
  await p.route('**/maxpf/data/latest.json*', route => route.fulfill({ json: snapshot }));
  await p.goto(root + 'dynasty/?league=sf#league');
  await p.tap('#odds-starter_pf');
  await p.waitForSelector('[aria-sort=descending] #odds-starter_pf');
  assert.deepEqual((await cells(p, '.forecast')).map(r => r[0]), order);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320);
  assert.match(await p.innerText('.season'), /earlier games in each simulated season/);
  await p.tap('.forecast .own button');
  await p.waitForSelector('dialog[open] .scoring');
  assert.deepEqual((await cells(p, 'dialog .scoring'))[1].slice(-2), expected);
  assert.deepEqual(await cells(p, 'dialog .draft-impact'), impact(mine));
  assert.match(await p.innerText('dialog'), /waiver options/);
  assert(await p.locator('dialog').evaluate(d => d.scrollWidth <= d.clientWidth));
  assert((await p.innerText('dialog')).includes(n(mine.lo) + '–' + n(mine.hi)));
  await p.goto(root + 'maxpf/?league=sf#next');
  await p.tap('#next-table button:has-text("Starter PF")');
  const original = await cells(p, '#next-table');
  assert.deepEqual(original.map(r => r[0]), order);
  assert.deepEqual(original.find(r => r[0] === mine.team).slice(1, 3), expected);
  await p.tap('#next-table button:has-text("MaxPF")');
  assert.equal((await cells(p, '#next-table'))[0][0], [...rows].sort((a,b) => b.proj-a.proj)[0].team);
  assert.match(await p.innerText('#next-sub'), /earlier games in each simulated season/);
  assert.deepEqual(await cells(p, '.draft-impact'), impact(mine));
  assert(await p.locator('#impact-scores').evaluate(d => d.scrollWidth <= d.clientWidth));
  await p.selectOption('#impact-team', String(first.i));
  assert.deepEqual(await cells(p, '.draft-impact'), impact(first));

  // A run without a board still has both scores. Don't carry over a stale split.
  const split = ['starter_pf_no_rookies', 'maxpf_no_rookies', 'rookie_starter_pf'];
  const noBoard = snapshot.leagues.find(x => !x.slots.includes('superflex')).next;
  noBoard.learn_starters = false;
  noBoard.board = null;
  for (const r of noBoard.rows) {
    r.starter_pf = r.proj - 150;
    for (const k of [...split, 'rookies']) r[k] = null;
  }
  await p.reload();
  await p.waitForSelector('#impact-team');
  await p.selectOption('#league', '1qb');
  await p.waitForSelector('#draft-impact', { state: 'hidden' });
  assert.match(await p.innerText('#next-table'), /Starter PF/);
  assert.doesNotMatch(await p.innerText('#next-sub'), /earlier games/);
  await p.goto(root + 'dynasty/?league=1qb#league');
  await p.tap('.forecast .own button');
  await p.waitForSelector('dialog[open] .scoring');
  assert.equal(await p.locator('dialog .draft-impact').count(), 0);
  assert.equal(await p.locator('#change-rookies').count(), 0);

  delete l.next.learn_starters;
  for (const r of rows) for (const k of [...split, 'starter_pf']) delete r[k];
  await p.goto(root + 'maxpf/?league=sf#next');
  await p.waitForSelector('#next-table tbody tr');
  assert.doesNotMatch(await p.innerText('#next-table'), /Starter PF/);
  assert.equal(await p.locator('#draft-impact').isVisible(), false);
  await p.goto(root + 'dynasty/?league=sf#league/odds/starter_pf/desc');
  await p.waitForSelector('[aria-sort=descending] #odds-playoffs');
  assert.equal(await p.locator('#odds-starter_pf').count(), 0);
  await p.tap('.forecast .own button');
  await p.waitForSelector('dialog[open] .rights');
  assert.equal(await p.locator('dialog .draft-impact').count(), 0);
  assert.match(await p.innerText('dialog'), /MaxPF from rookies/);
  await p.close();
}
async function journey(b, key, width, theme) {
  const small = width === 390;
  const tag = [key, theme, width].join('-');
  const p = await b.newPage({ viewport: { width, height: 844 }, isMobile: small, hasTouch: small });
  const L = latest.leagues.find((l) => l.slots.includes('superflex') === (key === 'sf'));
  const v = require('../ktc-redux/values-' + key + '.json'),
    h = archive[L.id];
  const pool = v.assets.filter(a => a.k > 0 && a.t);
  const rate = sum(pool.map(a => Math.round((sum(a.t) + (a.extra || 0)) * 3700) / 100)) / sum(pool.map(a => a.k ** 1.9));
  const quote = (k) => {
    if (k == null) return '—';
    const amount = rate * k ** 1.9;
    return '$' + (amount && amount < 1 ? amount.toFixed(2) : Math.round(amount).toLocaleString('en-US'));
  };
  const edge = (dollars, k) => {
    if (!(k > 0)) return '—';
    const raw = dollars - rate * k ** 1.9;
    if (raw && Math.abs(raw) < 1) {
      const cents = Math.abs(raw).toFixed(2);
      return (raw < 0 ? '−' : '+') + (cents === '0.00' ? '<$0.01' : cents === '1.00' ? '<$1' : '$' + cents);
    }
    const n = Math.round(raw);
    return (n < 0 ? '−' : n > 0 ? '+' : '') + '$' + Math.abs(n).toLocaleString('en-US');
  };
  const suffix = '/?league=' + key + '&theme=' + theme;
  p.setDefaultTimeout(5500);
  p.on('pageerror', (e) => errors.push([tag, e.stack]));
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) errors.push([tag, m.text()]);
  });
  p.on('popup', () => errors.push('new tab'));
  // Read the actual legacy page as a separate reference before opening Desk.
  await p.goto(root + 'maxpf' + suffix);
  await p.waitForSelector('#now-table tbody tr');
  const old = {};
  for (const id of ['now-grid', 'next-grid', 'now-table', 'next-table', 'weeks-table'])
    old[id] = await cells(p, '#' + id);
  assert.equal(old['now-grid'].length, 12);
  await p.goto(root + 'dynasty' + suffix + '#desk');
  await ready(p);
  if (process.env.AXE_PATH) await p.addScriptTag({ path: process.env.AXE_PATH });
  async function audit(id, capture = true) {
    const main = await p.innerText('main');
    assert(!/undefined|NaN|Update unavailable|\bTeam \d+\b/.test(main), main.slice(0, 160));
    const overflow = await p.evaluate(() => [
      document.documentElement.scrollWidth - innerWidth,
      document.querySelector('dialog').scrollWidth - document.querySelector('dialog').clientWidth,
    ]);
    if (overflow.some((n) => n > 1)) errors.push([tag, id, 'overflow', overflow]);
    if (process.env.AXE_PATH) {
      const a = await p.evaluate(async () =>
        (
          await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
        ).violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
      );
      if (a.length) errors.push([tag, id, a]);
    }
    if (shots && capture) {
      await p.evaluate(() => scrollTo(0, 0));
      const modal = await p.locator('dialog[open]').count();
      // Enlarge the viewport for a full capture without overlaying the fixed mobile bar.
      const ht = modal ? 844 : await p.evaluate(() => Math.max(844, document.body.scrollHeight));
      if (ht > 844) await p.setViewportSize({ width, height: ht });
      await p.screenshot({ path: `${shots}/${tag}-${id}.png` });
      if (ht > 844) await p.setViewportSize({ width, height: 844 });
    }
  }
  const go = async (target, id) => {
    await p.evaluate((v) => (location.hash = v), target);
    await p.waitForFunction(
      (v) =>
        location.hash === '#' + v &&
        page === v.split('/')[0] &&
        document.querySelector('main').ariaBusy === 'false' &&
        routed === location.href,
      target,
    );
    if (id) await audit(id);
  };
  const own = L.now.rows[L.me];
  await audit('desk');
  const personal = await p.innerText('.overview');
  for (const t of [
    pct(own.title),
    pct(own.playoffs),
    own.owner_1st || 'yours',
    '1.' + String(own.exp_pick).padStart(2, '0'),
  ])
    assert(personal.includes(t), t);
  await go('league', 'odds');
  const projections = await cells(p, '.forecast');
  const starters = L.next.rows.some(r => Number.isFinite(r.starter_pf));
  for (const r of L.next.rows) {
    const shown = projections.find((a) => a[0] === r.team);
    const range = n(r.lo) + '–' + n(r.hi);
    const scores = [total(r.starter_pf, L.reg_end), total(r.proj, L.reg_end)];
    assert.deepEqual(shown, [r.team, pct(r.playoffs), pct(r.title),
      ...(starters ? [...scores, range] : [n(r.proj) + range])]);
    if (starters) assert.deepEqual(old['next-table'].find(a => a[0] === r.team).slice(1, 3), scores);
  }
  const changes = await cells(p, '.changes');
  for (const r of L.next.rows)
    assert.deepEqual(
      changes.find((a) => a[0] === r.team),
      [r.team, sign(r.vs_league), sign(r.rookies)],
    );
  await p.click('#change-rookies');
  await p.waitForSelector('.changes th[aria-sort="descending"] #change-rookies');
  assert.deepEqual(
    (await cells(p, '.changes')).map((c) => c[0]),
    [...L.next.rows].sort((a, b) => b.rookies - a.rookies).map((r) => r.team),
  );
  await p.click('.forecast .own button');
  await p.waitForSelector('dialog[open] .rights');
  assert((await p.innerText('dialog')).includes(pct(L.next.rows[L.me].title)));
  if (L.next.rows[L.me].starter_pf_no_rookies != null)
    assert.deepEqual(await cells(p, 'dialog .draft-impact'), impact(L.next.rows[L.me]));
  await audit('team');
  await p.goBack();
  await ready(p);
  assert.equal(await p.locator('dialog[open]').count(), 0);
  await p.waitForSelector('.changes th[aria-sort="descending"] #change-rookies');
  await go('league/standings', 'standings');
  const standings = await cells(p, '.league:not(.changes)'),
    totals = await cells(p, '.changes');
  for (const r of L.now.rows) {
    assert.deepEqual(
      standings.find((a) => a[0] === r.team),
      [r.team, r.record.replaceAll('-', '–'), pct(r.playoffs), pct(r.title)],
    );
    assert.deepEqual(
      totals.find((a) => a[0] === r.team),
      [r.team, n(r.banked), n(r.proj), n(r.lo) + '–' + n(r.hi)],
    );
  }
  for (const period of ['now', 'next']) {
    const block = L[period],
      draft = L.season + (period === 'now' ? 1 : 2);
    await go('league/order/' + period, 'order-' + draft);
    const order = await cells(p, '.all-order');
    const groups = await cells(p, '.groups');
    const sorted = [...block.rows].sort((a, b) => a.exp_pick - b.exp_pick);
    for (const [idx, r] of sorted.entries()) {
      const probs = block.probs[r.i];
      near(sum(probs), 1, 0.00601);
      near(sum(block.probs.map((v) => v[r.i])), 1, 0.00601);
      near(sum(probs.map((x, i) => x * (i + 1))), r.exp_pick, 0.04);
      near(probs[0], r.p1);
      near(sum(probs.slice(0, 3)), r.top3, 0.00201);
      assert.deepEqual(order[idx], [
        r.team,
        n(r.exp_pick),
        pct(r.p1),
        pct(r.top3),
        r.owner_1st || r.team,
        ...(period === 'now' ? [r.record.replaceAll('-', '–'), n(r.banked)] : []),
        pct(r.playoffs),
        ...(period === 'next' && starters ? [n(r.starter_pf)] : []),
        n(r.proj),
        n(r.lo) + '–' + n(r.hi),
      ]);
      const original = old[period + '-table'][idx];
      assert.deepEqual(order[idx].slice(0, 2), [original[0], original[period === 'next' && starters ? 3 : 1]]);
      const first = L.pick_owners.find((a) => a.season === draft && a.from === r.i && a.round === 1);
      assert.equal(order[idx][4], L.teams[first.owner]);
    }
    for (const pick of block.mine.picks) {
      const grouped = groups.find((g) => g[0] === pick.from);
      assert(grouped[1].split(', ').includes(String(pick.round)));
      assert.deepEqual(grouped.slice(2), [n(pick.exp), pct(pick.p1), pct(pick.top3)]);
    }
    await p.click('a[href="#draft/mine/' + draft + '"]');
    await p.waitForSelector('.picks');
    const priced = await cells(p, '.picks');
    const owned = v.assets
      .filter((a) => a.o === v.me && a.season === draft)
      .sort((a, b) => a.x.localeCompare(b.x));
    assert.equal(priced.length - 1, owned.length);
    const amounts = owned.map((a) => Math.round((sum(a.t) + (a.extra || 0)) * 3700) / 100);
    for (const [j, a] of owned.entries()) {
      assert.deepEqual(priced[j], [
        period === 'now' &&
        L.reg_left.length === 0 &&
        L.now.rows[a.frm].playoffs === 0 &&
        L.now.probs[a.frm].includes(1)
          ? a.x
          : a.x + '*',
        a.frm === v.me ? 'Yours' : v.teams[a.frm],
        '$' + Math.round(amounts[j]),
        quote(a.k),
        edge(amounts[j], a.k),
      ]);
    }
    assert.equal(priced.at(-1)[2], '$' + Math.round(sum(amounts)).toLocaleString('en-US'));
    await audit('prices-' + draft);
    const projected = owned.findIndex((a) => a.lo !== a.hi);
    if (projected >= 0) {
      await p.locator('.picks tbody button').nth(projected).click();
      await p.waitForSelector('dialog[open] .facts');
      assert((await p.innerText('dialog')).includes(owned[projected].lo + ' to ' + owned[projected].hi));
      await p.keyboard.press('Escape');
    }
    await p.click('a[href="#draft/values/' + draft + '"]');
    await p.waitForSelector('main h2:has-text("Market by pick range")');
    // The hit-rate table further down the page has its own test.
    const quoted = await cells(p, 'main table:not(.hits)');
    const tiers = require('../ktc-redux/insights-' + key + '.json').tiers.filter((t) =>
      t.n.startsWith(draft),
    );
    assert.equal(quoted.length, tiers.length);
    for (const t of tiers) {
      const displayed = quoted.find((r) => r[0] === t.n.slice(5));
      assert.deepEqual(displayed, [
        t.n.slice(5),
        '$' + Math.round(t.t5 * 37).toLocaleString('en-US'),
        quote(t.k),
        edge(37 * t.t5, t.k),
      ]);
    }
    await p.goBack();
    await p.waitForSelector('.picks');
    await p.goBack();
    await p.waitForSelector('.all-order');
    await go('league/order/' + period + '/grid', 'grid-' + draft);
    const actual = await p
      .locator('.matrix tbody tr')
      .evaluateAll((rows) =>
        rows.map((r) => [...r.querySelectorAll('button[data-amount]')].map((x) => +x.dataset.amount)),
      );
    assert.deepEqual(
      actual,
      sorted.map((r) => block.probs[r.i]),
    );
    assert.deepEqual(await cells(p, '.matrix'), old[period + '-grid']);
    assert.deepEqual(await p.locator('.s-exact b').allTextContents(), block.probs[L.me].map(pct));
    await p.selectOption('#read-team', '0');
    assert.deepEqual(await p.locator('.s-exact b').allTextContents(), block.probs[0].map(pct));
    const target = p.locator('.matrix .own [data-amount]').last();
    await p.locator('.matrix .own [data-amount]').first().press('End');
    assert(await target.evaluate((b) => document.activeElement === b));
    assert((await p.innerText('.s-read')).includes('slot 12'));
    await p.locator('.matrix .own .teamname').click();
    await p.waitForSelector('dialog[open]');
    await p.goBack();
    await p.waitForSelector('.matrix');
    assert.equal(await p.inputValue('#read-team'), '0');
    if (small) assert(await p.locator('.s-scroll').evaluate((e) => e.scrollLeft > 0));
    for (const [metric, col] of [
      ['pick', 0],
      ['playoffs', 4],
      ['title', 5],
    ]) {
      await go('league/history/' + period + '/' + metric + '/' + L.me, 'history-' + period + '-' + metric);
      assert.equal(await p.locator('#movement path[data-series]').count(), 12);
      assert.equal(
        await p.locator('#movement circle').count(),
        h.filter((s) => s[period]?.[L.teams[L.me]]?.[col] != null).length,
      );
      const log = await cells(p, '.log');
      assert.deepEqual(
        log.map((r) => r.slice(1)),
        [...h].reverse().map((s) => {
          const a = s[period][L.teams[L.me]];
          return [n(a[0]), pct(a[4]), pct(a[5])];
        }),
      );
      await p.locator('#movement .graph').press('End');
      const newest = new Date(h.at(-1).at).toLocaleDateString('en-US',
        { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
      assert((await p.getAttribute('#movement .graph', 'aria-valuetext')).includes(newest));
    }
  }
  for (const mode of ['score', 'total', 'rank']) {
    await go('league/weeks/' + mode, 'weeks-' + mode);
    const grid = await p
      .locator('.matrix tbody tr')
      .evaluateAll((rs) =>
        rs.map((r) => [
          +r.dataset.origin,
          [...r.querySelectorAll('[data-amount]')].map((x) => +x.dataset.amount),
        ]),
      );
    for (const [idx, [i, vals]] of grid.entries()) {
      const a = L.weekly.maxpf[i],
        row = L.now.rows[i];
      assert.equal(old['weeks-table'][idx][0], row.team);
      const exp = a.map((x, j) =>
        mode === 'score'
          ? x
          : mode === 'rank'
            ? 1 + L.weekly.maxpf.filter((r) => r[j] > x).length
            : sum(a.slice(0, j + 1)),
      );
      assert.deepEqual(vals, exp.concat([row.banked, row.proj]));
      assert.deepEqual(
        old['weeks-table'][idx].slice(1, -2),
        a.map((x) => Math.round(x).toLocaleString('en-US')),
      );
    }
    await p.click('.s-fold summary');
    const check = await p.innerText('.s-fold');
    assert(check.includes(L.check.rows.filter((r) => Math.abs(r.gap) <= 0.5).length + ' of 12'));
  }
  await go('league/paths', 'race');
  assert.match(await p.innerText('main'), /regular season is complete/);
  await go('league/about', 'about');
  await p.evaluate(() => document.querySelectorAll('.s-fold').forEach((el) => (el.open = true)));
  await audit('method', false);
  await go('league/order/next/grid');
  await p.click('.matrix .own .teamname');
  await p.click('dialog a:has-text("Original pick history")');
  await p.waitForSelector('#track');
  assert.equal(await p.inputValue('#track'), 'history/next/pick/' + L.me);
  await p.goBack();
  await p.waitForSelector('dialog[open] .rights');
  await p.keyboard.press('Escape');
  await p.waitForFunction(
    () => location.hash === '#league/order/next/grid' && !document.querySelector('dialog').open,
  );
  await go('league/history/now/title/' + L.me);
  await p.selectOption('#track', 'history/now/title/0');
  await p.waitForSelector('.self-series');
  await p.selectOption('#league', key === 'sf' ? '1qb' : 'sf');
  await p.waitForFunction(
    (old) => data.snapshot?.id !== old && document.querySelector('main').ariaBusy === 'false',
    L.id,
  );
  assert.equal(await p.locator('#track option:checked').textContent(), 'cpdodger');
  await p.goBack();
  await p.waitForFunction(
    (old) => data.snapshot?.id === old && document.querySelector('main').ariaBusy === 'false',
    L.id,
  );
  assert.equal(await p.inputValue('#league'), key);
  await p.close();
  console.log(
    tag,
    'all team odds, original rights, prices, history, weekly values and both published grids matched',
  );
}
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    await scoring(b);
    for (const theme of process.env.DESK_THEME ? [process.env.DESK_THEME] : ['dark', 'light'])
      for (const width of [390, 1280]) for (const k of ['sf', '1qb']) await journey(b, k, width, theme);
  } finally {
    await b.close();
  }
  assert.deepEqual(errors, []);
})().catch((e) => {
  console.error(e, errors.slice(0, 5));
  process.exitCode = 1;
});

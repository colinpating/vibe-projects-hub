// From the hub root run node tools/test_scouting.cjs. Set DESK_URL for the browser checks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = name => JSON.parse(fs.readFileSync(name + '.json'));
const data = name => read('nfl-prospect-model/' + name);
const index = data('profiles/index');
const chart = p => p === 'RB' ? data('profiles/rb-scout') : read('dynasty/stats/college-scout-' + p.toLowerCase());
const positions = ['QB', 'RB', 'WR', 'TE'];

async function numbers() {
  const { catalog, scoutingRanks, strength, years } = await import('../dynasty/class-data.mjs');
  const { withScouting, scoutIndex } = await import('../dynasty/age-series.mjs');
  let seasons = 0;
  for (const pos of positions) {
    const raw = data('profiles/' + pos.toLowerCase());
    const extra = chart(pos);
    assert.throws(() => withScouting(raw, { ...extra, rev: 'stale' }, pos));
    const series = withScouting(raw, extra, pos);
    const metric = scoutIndex(pos);
    assert.equal(series.metrics[metric], 'scout');
    for (const [id, rows] of Object.entries(raw.series)) {
      const values = series.series[id];
      rows.forEach((r, i) => {
        seasons++;
        assert.deepEqual(values[i].slice(0, metric + 1), r.slice(0, -2));
        assert.deepEqual(values[i].slice(-2), r.slice(-2));
        assert.equal(values[i][metric + 1], extra.series[id][i]);
        assert.equal(Number.isFinite(extra.series[id][i]), !!r.at(-1) && r[0] != null);
      });
    }
    for (const [key, bands] of Object.entries(series.bands)) {
      assert.deepEqual(bands.map(r => [...r.slice(0, 2), ...r.slice(2 + 4 * metric, 6 + 4 * metric)]), extra.bands[key]);
    }
  }
  for (const league of ['sf', '1qb']) {
    const db = catalog(data('classes-' + league), index);
    for (const p of ['All', ...positions]) {
      const historical = p === 'All' ? [] : strength(db, p, 'college').series;
      for (const y of years) {
        const pool = db.pool(y, p), ranked = scoutingRanks(pool);
        const order = historical.find(t => t.y === y)?.leaders ?? [];
        if (p !== 'All') assert.deepEqual(ranked.map(x => x.id), order.map(x => x.id));
        for (const r of ranked) {
          assert.equal(r.rank, 1 + pool.filter(t => t.college > r.college).length);
          assert.equal(r.withPick, 1 + pool.filter(t => t.full > r.full).length);
        }
      }
    }
    const tate = scoutingRanks(db.pool(2026, 'WR'))[1];
    assert.deepEqual([tate.n, tate.college, tate.withPick], ['Carnell Tate', 49.922, 1]);
    assert.equal(scoutingRanks(db.pool(2028)).length, 0);
  }
  assert.deepEqual(scoutingRanks([{id:'a', college:0, full:2}, {id:'b', college:0, full:4}, {id:'c', college:null}])
    .map(r => [r.rank, r.withPick]), [[1,2], [1,1]]);
  console.log(seasons, 'season indices and all class and position ranks verified for both leagues');
}

async function visit(browser, league, width, theme) {
  const p = await browser.newPage({viewport: {width, height:844}, hasTouch:width < 600, isMobile:width < 600});
  const errors = [];
  p.setDefaultTimeout(9000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  p.on('console', m => { if (['warning','error'].includes(m.type())) errors.push(m.text()); });
  const url = process.env.DESK_URL + 'dynasty/?league=' + league + '&theme=' + theme + '#';
  const go = async path => {
    await p.goto(url + path);
    await p.locator('main[aria-busy=false]').waitFor();
  };
  const bars = p.locator('button.scoutRow');
  const first = bars.first();
  const check = async () => {
    const issues = await p.evaluate(() => [...document.querySelectorAll('html, dialog[open], .scoutSummary, .scoutRow, .production')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => [el.tagName, el.className]));
    assert.deepEqual(issues, []);
    assert.doesNotMatch(await p.innerText('body'), /undefined|NaN|Update unavailable/);
  };
  const axe = async () => {
    if (!process.env.AXE_PATH) return;
    if (!await p.evaluate(() => !!window.axe)) await p.addScriptTag({path:process.env.AXE_PATH});
    assert.deepEqual(await p.evaluate(async () => (await window.axe.run(document, {
      runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']
    })).violations.map(v => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])), []);
  };
  const { rows, columns } = data('classes-' + league);
  const expectChart = async (pos, year) => {
    const col = columns.indexOf('college');
    const full = columns.indexOf('full');
    const selected = rows.filter(([id]) => index.index[id][2] === year && (pos === 'All' || index.index[id][1] === pos));
    const expected = selected.filter(r => Number.isFinite(r[col])).sort((a,b) => b[col]-a[col]).slice(0,12);
    await first.waitFor();
    const actual = await bars.evaluateAll(items => items.map(el => [
      el.dataset.do, el.querySelector('strong').textContent, el.lastElementChild.textContent
    ]));
    assert.deepEqual(actual, expected.map(r => ['college:' + r[0], r[col].toFixed(2),
      (pos === 'All' ? '#' : pos) + (1 + selected.filter(t => t[full] > r[full]).length)]));
    await check();
  };
  try {
    await go('draft/rookies');
    await p.waitForSelector('table.draftRank');
    await p.selectOption('#year', '2026');
    await p.click('[data-do="rook:WR"]');
    await p.click('[data-field="detail"][data-val="2"]');
    await expectChart('WR', 2026);
    await axe();
    await bars.nth(1).click();
    await p.waitForSelector('dialog #agePlot svg');
    const card = await p.innerText('.scoutSummary');
    assert.match(card,/49.92 pts[\s\S]*WR2 of 35[\s\S]*With pick WR1/);
    assert.equal(await p.innerText('#pointNote b'), '+1.97');
    await check();
    await axe();
    await p.selectOption('#metric','0');
    await p.waitForFunction(() => document.querySelector('#pointNote b')?.innerText === '3.066');
    assert.equal(await p.innerText('.scoutSummary'), card);
    await p.selectOption('#metric','3');
    await p.waitForFunction(() => document.querySelector('#pointNote b')?.innerText === '+1.97');
    await p.click('.scoutSummary a');
    await p.waitForSelector('.scoutBoard .pickedRow');
    assert.match(await p.innerText('.scoutBoard .pickedRow'),/Carnell Tate/);
    await p.click('[data-field=full]');
    assert.equal(await bars.count(),35);
    await p.click('[data-field=full]');
    for (const pos of ['All', 'QB', 'TE', 'RB', 'WR']) {
      await p.click('[data-do="rook:' + pos + '"]');
      await expectChart(pos, 2026);
    }
    await p.selectOption('#year','2027');
    await expectChart('WR', 2027);
    await p.selectOption('#year','2028');
    assert.equal(await bars.count(), 0);
    await p.selectOption('#year','2018');
    await expectChart('WR', 2018);
    await p.click('[data-field=detail][data-val="0"]');
    await p.waitForSelector('table.draftRank');
    for (const [pos, id] of [['QB','d2018-32'], ['TE','d2024-13'], ['WR','d2026-4'], ['RB','d2024-147']]) {
      await go('players/profile/' + id + '/college');
      const k = pos === 'QB' ? '2' : '3';
      assert.equal(await p.inputValue('#metric'), k);
      const grade = rows.find(r => r[0] === id)[columns.indexOf('college')];
      assert.equal(await p.innerText('.scoutSummary b'), grade.toFixed(2) + ' pts');
      if (pos === 'QB') assert.match(await p.locator('.seasonLog:has([data-key]) tbody tr').first().innerText(), /1.08\s+9.74\s+10.82/);
      await check();
      await p.click('dialog a:text("Compare class")');
      const canvas = p.locator('.trackCanvas');
      await canvas.waitFor();
      assert.equal(await p.inputValue('#gridMetric'), k);
      const chartData = JSON.parse(await canvas.getAttribute('data-chart'));
      assert.deepEqual(chartData.ref, chart(pos).bands.r1);
      assert.equal(chartData.shown[chartData.index][0], id);
    }
    const late = rows.filter(([id]) => index.index[id][1] === 'WR' && index.index[id][2] === 2026)
      .sort((a,b) => b[columns.indexOf('college')] - a[columns.indexOf('college')])[17][0];
    await go('draft/rookies/scout/WR/2026/' + late);
    assert.equal(await bars.count(), 13);
    assert.equal(await p.locator('.scoutRow.pinned').getAttribute('data-do'), 'college:' + late);
    await p.click('.scoutRow.pinned');
    await p.waitForSelector('dialog .scoutSummary');
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog', {state:'hidden'});
    await p.waitForSelector('.scoutRow.pinned');
    await go('draft/rookies/scout/QB/2026');
    await expectChart('QB', 2026);
    await p.selectOption('#league', league === 'sf' ? '1qb' : 'sf');
    await p.waitForFunction(v => document.querySelector('button.scoutRow strong')?.textContent === v,
      league === 'sf' ? '12.46' : '38.72');
    assert.deepEqual(errors, []);
    console.log(league, width, theme, 'profile, board, historical grades, watch list and league switch passed');
  } finally { await p.close(); }
}

(async () => {
  await numbers();
  if (!process.env.DESK_URL) return;
  const b = await require('playwright').chromium.launch({args:['--no-sandbox']});
  try {
    for (const spec of [['sf',402,'dark'],['1qb',320,'light'],['sf',1280,'light'],['1qb',1280,'dark']])
      await visit(b,...spec);
  } finally { await b.close(); }
})();

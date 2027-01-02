// From the hub root run node tools/test_scouting.cjs. Set DESK_URL for the browser checks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = name => JSON.parse(fs.readFileSync(name + '.json'));
const data = name => read('nfl-prospect-model/' + name);
const index = data('profiles/index');
const chart = p => p === 'RB' ? data('profiles/rb-scout') : read('dynasty/stats/college-scout-' + p.toLowerCase());
const positions = ['QB', 'RB', 'WR', 'TE'];

async function numbers() {
  const { catalog, gradeBands, scoutingRanks, stackedRanks, stackYears, strength, years } = await import('../dynasty/class-data.mjs');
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
        const top = ranked.slice(0, 12);
        const other = years.filter(v => v !== y && v < 2027)
          .map(v => db.pool(v, p).map(r => r.college).filter(Number.isFinite).sort((a,b) => b - a));
        const ref = gradeBands(db, y, p, top);
        for (const [i, {rank}] of top.entries()) {
          const sample = other.map(a => a[rank - 1]).filter(Number.isFinite).sort((a,b) => a - b);
          assert.deepEqual(ref[i].slice(0,2), [i + 1, sample.length]);
          for (const [j, q] of [.25, .50, .75, .90].entries()) {
            const x = q * (sample.length - 1), f = x % 1;
            const expected = (1 - f) * sample[Math.floor(x)] + f * sample[Math.ceil(x)];
            assert(Math.abs(ref[i][j + 2] - expected) < 1e-9);
          }
        }
        for (const r of ranked) {
          assert.equal(r.rank, 1 + pool.filter(t => t.college > r.college).length);
          assert.equal(r.withPick, 1 + pool.filter(t => t.full > r.full).length);
        }
      }
    }
    const tate = scoutingRanks(db.pool(2026, 'WR'))[1];
    assert.deepEqual([tate.n, tate.college, tate.withPick], ['Carnell Tate', 49.924, 1]);
    assert.equal(scoutingRanks(db.pool(2028)).length, 0);
    for (const end of stackYears) for (const pos of positions) for (const metric of ['full', 'college']) {
      const candidates = Array.from({length:5}, (_,i) => db.pool(end-i, pos)).flat()
        .filter(r => Number.isFinite(r[metric]));
      const list = stackedRanks(db, end, pos, metric);
      assert.deepEqual(list.map(r => r.id).sort(), candidates.map(r => r.id).sort());
      for (const [i,r] of list.entries()) {
        assert.equal(r.grade, r[metric]);
        if (i) assert(list[i-1].grade >= r.grade);
        const above = candidates.filter(t => t[metric] > r.grade);
        assert.equal(r.rank, 1 + above.length);
        assert.equal(r.classRank, 1 + above.filter(t => t.year === r.year).length);
      }
    }
    assert.deepEqual(stackedRanks(db, 2028, 'QB'), []);
    assert.deepEqual(stackedRanks(db, 2011, 'WR'), []);
    assert.deepEqual(stackedRanks(db, 2027, 'All'), []);
    const qb = stackedRanks(db, 2027, 'QB');
    assert.deepEqual(qb.map(r => r.id), stackedRanks(db, 2027, 'QB','full').map(r => r.id));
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
  const rankedRows = p.locator('button.scoutRow');
  const first = rankedRows.first();
  const check = async () => {
    const issues = await p.evaluate(() => [...document.querySelectorAll('html, dialog[open], .scoutSummary, .scoutRow, .trackCanvas, .trackNote, .trackKey, .production')]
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
    const line = p.locator('.gradePlot');
    await line.locator('svg').waitFor();
    assert.equal(await p.locator('.gradeBar').count(),0);
    const plot = JSON.parse(await line.getAttribute('data-chart'));
    assert.deepEqual(plot.players.map(r => [r.id, r.college]),expected.map(r => [r[0], r[col]]));
    assert.equal(await line.locator('polygon').count(),1);
    assert.equal(await line.locator('polyline').count(),3);
    assert.equal(await line.locator('circle').count(),expected.length + 1);
    assert.equal(await p.locator('[data-field=scoutView]').count(),pos === 'All' ? 0 : 2);
    const actual = await rankedRows.evaluateAll(items => items.map(el => [
      el.dataset.do, el.querySelector('strong').textContent, el.lastElementChild.textContent
    ]));
    assert.deepEqual(actual, expected.map(r => ['college:' + r[0], r[col].toFixed(2),
      (pos === 'All' ? '#' : pos) + (1 + selected.filter(t => t[full] > r[full]).length)]));
    await check();
  };
  const ages = p.locator('.scoutAge .trackCanvas');
  const expectAge = async () => {
    await ages.locator('svg').waitFor();
    assert.equal(await p.getAttribute('[data-field=scoutView][aria-pressed=true]', 'data-val'), 'age');
  };
  const showRanks = () => p.click('[data-field=scoutView][data-val=rank]');
  try {
    await go('draft/rookies');
    await p.waitForSelector('table.draftRank');
    await p.click('[data-field=detail][data-val="4"]');
    const stack = p.locator('button.stackRow');
    const rankOf = name => stack.filter({hasText:name}).locator('span').first().innerText();
    assert(p.url().endsWith('/stack/QB/2027'));
    assert.equal(await p.inputValue('#stackMetric'), 'full');
    assert.equal(await stack.count(),64);
    assert.equal(await rankOf('Devon Dampier'),league === 'sf' ? '25' : '18');
    await check();
    await axe();
    await p.selectOption('#stackMetric','college');
    await p.click('[data-field=stackOnly]');
    assert(p.url().endsWith('/stack/QB/2027/college/only'));
    await p.reload();
    await stack.first().waitFor();
    assert.equal(await stack.count(),15);
    assert.equal(await rankOf('Devon Dampier'),'3');
    assert.match(await stack.first().innerText(), /Proj. #225/);
    await stack.first().click();
    await p.waitForSelector('dialog .scoutSummary');
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog',{state:'hidden'});
    assert.equal(await rankOf('Devon Dampier'),'3');
    await p.click('[data-field=stackOnly]');
    await p.click('[data-do="rook:TE"]');
    assert.equal(await stack.count(),80);
    assert.deepEqual(await stack.locator('span:first-child').allTextContents().then(a=>a.slice(0,6)), ['1','1','1','1','1','6']);
    await p.selectOption('#year','2026');
    assert.equal(await stack.count(),84);
    assert.doesNotMatch(await p.innerText('.scoutBoard'),/Proj\. #/);
    await check();
    await go('draft/rookies/stack/QB/2009');
    await p.waitForURL(/stack\/QB\/2012$/);
    assert.equal(await p.inputValue('#year'),'2012');
    await p.selectOption('#year','2027');
    await p.selectOption('#league', league === 'sf' ? '1qb' : 'sf');
    const dampier = stack.filter({hasText:'Devon Dampier'});
    await dampier.locator('strong').filter({hasText:league === 'sf' ? '10.680' : '18.011'}).waitFor();
    assert.equal(await rankOf('Devon Dampier'),league === 'sf' ? '18' : '25');
    await p.selectOption('#league',league);
    await dampier.locator('strong').filter({hasText:league === 'sf' ? '18.011' : '10.680'}).waitFor();
    await p.click('[data-field=detail][data-val="0"]');
    assert(p.url().endsWith('#draft/rookies'));
    await p.selectOption('#year','2008');
    await p.click('[data-field=detail][data-val="4"]');
    assert(p.url().endsWith('/stack/QB/2012'));
    await p.click('[data-field=detail][data-val="0"]');
    await p.click('[data-do="rook:All"]');
    await p.selectOption('#year', '2026');
    await p.click('[data-do="rook:WR"]');
    await p.click('[data-field="detail"][data-val="2"]');
    await expectAge();
    await showRanks();
    assert(p.url().endsWith('/scout/WR/2026/rank'));
    await p.reload();
    await expectChart('WR', 2026);
    await axe();
    await rankedRows.nth(1).click();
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
    await expectAge();
    assert.equal(await p.innerText('.scoutAge .trackNote button'),'Carnell Tate');
    await showRanks();
    await p.waitForSelector('.scoutBoard .pickedRow');
    assert.match(await p.innerText('.scoutBoard .pickedRow'),/Carnell Tate/);
    await p.click('[data-field=full]');
    assert.equal(await rankedRows.count(),35);
    await p.click('[data-field=full]');
    for (const pos of ['All', 'QB', 'TE', 'RB', 'WR']) {
      await p.click('[data-do="rook:' + pos + '"]');
      if (pos === 'QB') {
        // After All the first single-position chart should open by age.
        await expectAge();
        await showRanks();
      }
      await expectChart(pos, 2026);
    }
    await p.selectOption('#year','2027');
    await expectChart('WR', 2027);
    const line = p.locator('.gradePlot');
    const name = p.locator('.scoutBoard .trackNote button');
    await line.press('Home');
    assert.equal(await name.innerText(),'Jeremiah Smith');
    assert.match(await p.innerText('.gradeFigure .trackNote'), /148.75 pts[\s\S]*Median 93.11/);
    await line.press('ArrowRight');
    assert.equal(await name.innerText(),'Ryan Coleman-Williams');
    await line.press('End');
    assert.equal(await line.getAttribute('aria-valuenow'),'12');
    const third = line.locator('circle').nth(2);
    if (width < 600) await third.tap(); else await third.click();
    assert.equal(await name.innerText(),'Nick Marsh');
    assert.equal(await line.getAttribute('aria-valuenow'),'3');
    await p.click('[data-field=scoutView][data-val=age]');
    await expectAge();
    assert.equal(await name.innerText(),'Nick Marsh');
    assert.equal(await ages.locator('[data-path]').count(),12);
    assert(p.url().endsWith('/scout/WR/2027/age'));
    await check();
    await axe();
    await p.click('[data-track="1"]');
    assert.equal(await name.innerText(),'Ryan Coleman-Williams');
    await name.click();
    await p.waitForSelector('dialog .scoutSummary');
    const ryan = rows.find(([id]) => index.index[id][0] === 'Ryan Coleman-Williams' && index.index[id][2] === 2027);
    assert.equal(await p.innerText('dialog .scoutSummary b'), ryan[columns.indexOf('college')].toFixed(2) + ' pts');
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog',{state:'hidden'});
    await p.click('[data-field=scoutView][data-val=rank]');
    await line.locator('svg').waitFor();
    assert.equal(await name.innerText(),'Ryan Coleman-Williams');
    await p.selectOption('#year','2028');
    assert.equal(await rankedRows.count(), 0);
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
    assert.equal(await rankedRows.count(), 13);
    assert.equal(await p.locator('.scoutRow.pinned').getAttribute('data-do'), 'college:' + late);
    await p.click('.scoutRow.pinned');
    await p.waitForSelector('dialog .scoutSummary');
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog', {state:'hidden'});
    await p.waitForSelector('.scoutRow.pinned');
    for (const pos of positions) {
      await go('draft/rookies/scout/' + pos + '/2026');
      await expectAge();
      const plot = JSON.parse(await ages.getAttribute('data-chart'));
      const values = chart(pos);
      const col = columns.indexOf('college');
      const ids = rows.filter(([id]) => index.index[id][2] === 2026 && index.index[id][1] === pos)
        .sort((a,b) => b[col] - a[col]).slice(0,12).map(r => r[0])
        .filter(id => values.series[id]?.some(Number.isFinite));
      assert.deepEqual(plot.shown.map(r => r[0]), ids);
      assert.deepEqual(plot.ref,values.bands.r1);
      for (const [id, , path] of plot.shown)
        assert.deepEqual(path.map(t => t.value), values.series[id].filter(Number.isFinite));
    }
    await go('draft/rookies/scout/QB/2026/age');
    await expectAge();
    await showRanks();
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

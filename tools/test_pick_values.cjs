// Run from the hub root. Set DESK_URL to include the browser checks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const load = name => JSON.parse(fs.readFileSync(name + '.json'));
const index = load('nfl-prospect-model/profiles/index');
const classes = lg => load('nfl-prospect-model/classes-' + lg);
const scenarios = lg => load('dynasty/stats/pick-values-' + lg);
const picks = [16, 32, 64, 100, 150, 200];

async function numbers() {
  const { catalog, historicalRank, rankGaps, positions, years } = await import('../dynasty/class-data.mjs');
  for (const league of ['sf', '1qb']) {
    const doc = classes(league), db = catalog(doc, index);
    const prices = scenarios(league);
    assert.equal(prices.league, league);
    assert.equal(prices.rev, index.rev);
    assert.deepEqual(prices.picks, picks);
    let checked = 0;
    for (const r of db.all) {
      const amounts = prices.rows[r.id];
      if (r.value == null) {
        assert.equal(amounts, undefined);
        continue;
      }
      assert.equal(amounts.length, picks.length);
      assert(amounts.every(v => Number.isInteger(v) && v >= 0));
      if (r.year === 2027) assert.deepEqual(amounts, amounts.slice().sort((a,b) => b-a));
      if (r.round && picks.includes(r.slot)) {
        assert.equal(amounts[picks.indexOf(r.slot)], Math.round(r.value));
        checked++;
      }
    }
    assert(checked > 0);
    for (const year of years) {
      const all = rankGaps(db, year, 'All');
      assert.equal(all.length, db.pool(year).filter(r => r.college != null).length);
      assert(all.every((r, i) => !i || r.spread <= all[i-1].spread));
      for (const pos of positions) {
        const pool = db.pool(year, pos).filter(r => r.college != null);
        const market = (doc.mocks[year]?.order || []).filter(([name,p,later]) =>
          !later && p === pos && pool.some(x => x.n === name)).map(r => r[0]);
        const subset = rankGaps(db, year, pos);
        assert.deepEqual(all.filter(r => r.p === pos), subset);
        for (const r of subset) {
          const expected = ['college','full','price'].map(k =>
            r[k] == null ? undefined : 1 + pool.filter(x => x[k] > r[k]).length);
          expected.push(market.indexOf(r.n) + 1 || undefined);
          assert.deepEqual([r.rank, r.withPick, r.priceRank, r.mock], expected);
          const ok = expected.filter(Number.isFinite);
          assert.equal(r.spread, Math.max(...ok) - Math.min(...ok));
          const ranks = years.filter(y => y !== year && y < 2027).map(y =>
            db.pool(y, pos).filter(x => x.college != null)).filter(g => g.length)
            .map(g => 1 + g.filter(x => x.college > r.college).length).sort((a,b) => a-b);
          const i = (ranks.length - 1) / 2;
          assert.deepEqual(historicalRank(db, r), {
            median: (ranks[Math.floor(i)] + ranks[Math.ceil(i)]) / 2,
            first: ranks.filter(x => x === 1).length, count: ranks.length,
          });
        }
      }
    }
    const prospect = n => db.pool(2027).find(r => r.n === n);
    assert.equal(historicalRank(db, prospect('Ahmad Hardy')).median, 7);
    assert.equal(historicalRank(db, prospect('Jeremiah Smith')).first, 17);
    assert.deepEqual(rankGaps(db, 2028, 'All'), []);
    console.log(league, Object.keys(prices.rows).length, 'price curves and all ranks verified,', checked, 'actual pick matches');
  }
  const { pickValues } = await import('../dynasty/breakdown.mjs');
  const id = 'd2024-147';
  const m = { id, p:'RB', r:{p:{title_superflex:0.02}} };
  const valid = scenarios('sf');
  for (const invalid of [{...valid, rev:'stale'}, {...valid, league:'1qb'}, {...valid, picks:[32]},
    {...valid, rows:{[id]:[0,0,0,-1,0,0]}}, {...valid, rows:{}}]) {
    global.read = async () => invalid;
    assert.deepEqual(await pickValues(m, 'sf', index.rev), {unavailable:true});
  }
  delete global.read;
  // Equal grades share rank, an absent class casts no vote, and the player's own draft is excluded.
  const db = { pool: y => y === 2010 ? [{college:5}, {college:6}] : y === 2011 ? [{college:5}] : [] };
  assert.deepEqual(historicalRank(db, {year:2012, college:5}), {median:1.5,first:1,count:2});
  assert.deepEqual(historicalRank(db, {year:2010, college:5}), {median:1,first:1,count:1});
}

async function visit(browser, league, width, theme) {
  const p = await browser.newPage({viewport:{width, height:844}, isMobile:width < 600, hasTouch:width < 600});
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  p.on('console', m => { if (['warning','error'].includes(m.type())) errors.push(m.text()); });
  const url = process.env.DESK_URL + 'dynasty/?league=' + league + '&theme=' + theme + '#';
  const go = async hash => {
    await p.goto(url + hash);
    await p.locator('main[aria-busy=false]').waitFor();
  };
  const check = async () => {
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll(
      'html, dialog[open], .rankGaps, .rankGaps button, .draftCases, .slotQuotes, .slotQuotes td, .scoutSummary'
    )].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => [e.tagName, e.className])), []);
    assert.doesNotMatch(await p.innerText('body'), /undefined|NaN|Update unavailable/);
    if (!process.env.AXE_PATH) return;
    if (!await p.evaluate(() => !!window.axe)) await p.addScriptTag({path:process.env.AXE_PATH});
    assert.deepEqual(await p.evaluate(async () => (await window.axe.run(document, {
      runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']
    })).violations.map(v => [v.id,v.nodes[0].target,v.nodes[0].failureSummary])), []);
  };
  const values = async (id, lg) => {
    const lines = p.locator('dialog .slotQuotes tbody tr');
    await lines.first().waitFor();
    const raw = await lines.evaluateAll(rows => rows.map(tr => [...tr.cells].map(c =>
      Number(c.innerText.replace('−','-').replace(/[#,$]/g,'')))));
    const original = Math.round(classes(lg).rows.find(r => r[0] === id)[2] * 3700);
    assert.deepEqual(raw, scenarios(lg).rows[id].map((v,i) => [picks[i],v,v-original]));
  };
  try {
    await go('draft/rookies/gaps/All/2027');
    const rows = p.locator('.rankGaps tbody tr');
    await rows.first().waitFor();
    assert.equal(await rows.count(),87);
    const moore = rows.filter({hasText:'T.J. Moore'});
    assert.deepEqual(await moore.locator('td').allInnerTexts(),
      league === 'sf' ? ['10','24','19','17','14'] : ['10','24','20','18','14']);
    await check();
    for (const field of ['spread','mock','priceRank','withPick','rank','n']) {
      await p.click('[data-sort="' + field + '"]');
      await p.waitForSelector('th[aria-sort=ascending] [data-sort="' + field + '"]');
      if (field === 'mock') {
        assert.equal(await rows.first().locator('td').nth(3).innerText(),'1');
        assert.equal(await rows.last().locator('td').nth(3).innerText(),'—');
      }
    }
    await p.click('[data-do="rook:WR"]');
    assert.equal(await rows.count(),35);
    await moore.locator('button').click();
    await p.click('dialog .draftCases summary');
    await values('b2027-wr-tjmoore',league);
    await check();
    await p.click('dialog [data-pane=value]');
    await p.waitForSelector('dialog [data-pane=value][aria-current]');
    await values('b2027-wr-tjmoore',league);
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog',{state:'hidden'});
    await p.selectOption('#year','2026');
    assert.equal(await p.locator('[data-sort=mock]').count(),0);
    assert.match(await p.innerText('.scoutBoard'),/No matched rookie consensus/);
    await p.click('[data-field=detail][data-val="2"]');
    await p.selectOption('#year','2027');
    await p.waitForSelector('.scoutAge [data-path]');
    await p.click('[data-field=scoutView][data-val=rank]');
    assert.match(await p.locator('button.scoutRow').first().innerText(),/Typical WR1/);
    await p.locator('button.scoutRow').first().click();
    await p.waitForSelector('dialog .historicRank');
    assert.match(await p.innerText('.historicRank'),/WR1 in 17 of 19/);
    for (const id of ['d2024-147','d2018-32','d2024-13']) {
      await go('players/profile/' + id + '/value');
      await values(id,league);
    }
    await check();
    if (width < 600) {
      for (const [id, note] of [['d2020-66','RB receiving bonus'], ['d2013-236','early WR picks']]) {
        await go('players/profile/' + id + '/value');
        await values(id,league);
        assert((await p.innerText('dialog')).includes(note));
      }
      await go('players/profile/d2024-13/value');
      await values('d2024-13',league);
    }
    const other = league === 'sf' ? '1qb' : 'sf';
    await p.selectOption('dialog #format',other);
    await p.waitForFunction(v => document.querySelector('dialog .slotQuotes tbody b')?.innerText === v,
      '$' + scenarios(other).rows['d2024-13'][0].toLocaleString('en-US'));
    await values('d2024-13',other);
    assert.deepEqual(errors, []);
    console.log(league,width,theme,'rank gaps, sorting, historical and current quotes, format switch passed');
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

// Run from the hub with DESK_URL set for the browser pass. The arithmetic
// checks also run offline with Node alone.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const profiles = 'nfl-prospect-model/profiles/';
const read = p => JSON.parse(fs.readFileSync(p + '.json'));
const close = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, a + ' vs ' + b);

async function arithmetic() {
  const { points, per100, loadSplits } = await import('../dynasty/season-splits.mjs');
  const scout = read(profiles + 'rb-scout');
  let backs = 0, totals = 0;
  for (const file of fs.readdirSync(profiles).filter(n => /^rb-20.*json$/.test(n))) {
    const { rows } = JSON.parse(fs.readFileSync(profiles + file));
    for (const [id, r] of Object.entries(rows)) {
      r.college.forEach((s, i) => {
        const parts = points('RB', s, .5);
        close(parts.total, s.fpts);
        close(parts.rec, s.rec_yds * .1 + s.rec / 2);
        close(parts.td, (s.rush_td + s.rec_td) * 6);
        backs++;
        for (const metric of [0, 1, 2, 3, 4]) {
          const plays = metric === 1 ? s.team_plays : s.team_plays_gp;
          const rate = per100(s, metric);
          if (!plays) { assert.equal(rate, null); continue; }
          const { rush, rec, td, total } = rate;
          close(total, (metric === 2 ? s.fpts : s.fpts_adj) * 100 / plays, .002);
          close(rush + rec + td, total, .006);
          close(rec, ((metric === 2 ? 1 : s.rec_scale) * 10 * s.rec_yds + 50 * s.rec) / plays, .006);
          if (metric >= 3) close(total - (rush + s.rush_td * 600 / plays) / 2, scout.weighted[id][i], .00001);
        }
      });
    }
  }
  const current = read('maxpf/data/production');
  for (const group of ['sf', '1qb']) {
    const earned = read('dynasty/earned-' + group);
    for (const pos of ['qb', 'rb', 'wr', 'te']) {
      const doc = read('dynasty/stats/nfl-' + pos);
      for (const [id, seasons] of Object.entries(doc.rows)) {
        for (const [year, values] of Object.entries(seasons)) {
          const val = earned.points[id]?.[year];
          if (val == null) continue;
          const s = Object.fromEntries(doc.fields.map((k, i) => [k, values[i]]));
          const part = points(pos.toUpperCase(), s, pos === 'te' && group === 'sf' ? 1 : .5, val);
          close((part.pass ?? part.td) + part.rush + part.rec + part.other, val, .0051);
          totals++;
        }
      }
    }
  }
  const player = { p: 'RB', id: 'd2024-147', r: { nfl: [{ season: 2026 }] }, split: { through: 99 } };
  global.read = async () => current;
  assert.equal((await loadSplits(player, 'nfl', {}))[2026], null);
  player.split.through = current.weeks[0];
  player.split.live = player.split.through + 1;
  assert.equal((await loadSplits(player, 'nfl', {}))[2026], null);
  delete global.read;
  console.log(backs, 'RB seasons in all five views and', totals, 'historical NFL point totals checked');
}

async function visit(b, width, theme, league) {
  const p = await b.newPage({ viewport: { width, height: 840 }, isMobile: width < 500, hasTouch: width < 500 });
  const errors = [];
  p.setDefaultTimeout(7000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  const root = process.env.DESK_URL + 'dynasty/?league=' + league + '&theme=' + theme + '#players/profile/';
  const go = async (id, tab = 'college') => {
    await p.goto(root + id + '/' + tab);
    await p.locator('.seasonSplits').waitFor();
  };
  const line = (table, y) => p.locator('.' + table + ' tbody tr')
    .filter({ has: p.getByRole('rowheader', { name: String(y), exact: true }) })
    .evaluate(tr => Array.from(tr.cells, c => c.textContent));
  const check = async () => {
    assert(await p.locator('dialog').evaluate(d => d.scrollWidth <= d.clientWidth + 1), 'overflow at ' + p.url());
    assert(!/undefined|NaN|Infinity/.test(await p.locator('dialog').innerText()));
  };
  const choose = async (selector, v) => {
    const before = p.locator('.pointLines');
    const old = await before.elementHandle();
    await p.selectOption(selector, v);
    await p.waitForFunction(t => !t.isConnected, old);
    await check();
  };
  try {
    await go('d2024-147');
    assert.deepEqual(await line('statLines', 2023), ['2023','197','1,225','17','16','135','0']);
    assert.deepEqual(await line('pointLines', 2023), ['2023','18.07','3.19','15.04','36.31','19.75']);
    await choose('#metric', '2');
    assert.equal((await line('pointLines', 2023)).at(-1), '36.28');
    await choose('#metric', '1');
    assert.equal((await line('pointLines', 2023)).at(-1), '33.04');
    await choose('#collegeUnit', 'total');
    assert.deepEqual(await line('pointLines', 2023), ['2023','122.50','21.50','102.00','246.00']);
    await choose('#collegeUnit', 'share');
    assert.equal((await line('pointLines', 2023))[3], '41.5%');
    await p.click('details[data-year="2023"] summary');
    const detail = p.locator('details[data-year="2023"] .scoringDetail');
    assert((await detail.innerText()).includes('102.00'));
    await p.click('.seasonLog [data-key=season]');
    await p.waitForFunction(() => document.querySelector('.pointLines tbody th').textContent === '2021');
    assert.equal(await p.locator('.statLines tbody th').first().innerText(), '2021');
    assert(await detail.isVisible());
    await go('d2018-32');
    assert.deepEqual(await line('statLines', 2017), ['2017','236/404','3,411','24','10','225','1,501','17']);
    assert.deepEqual(await line('pointLines', 2017), ['2017','17.70','21.01','38.71']);
    await choose('#metric', '1');
    const season = await p.locator('.seasonLog:has([data-key]) tbody tr').first().innerText();
    assert.match(season, /103.73\s+20.2%/);
    await go('b2027-wr-jeremiahsmith');
    assert.deepEqual(await line('statLines', 2025), ['2025','103','82','1,124','10','3','21','1']);
    await check();
    await go('d2024-13', 'nfl');
    assert.equal((await line('pointLines', 2024))[2], ((119.4 + 112 * (league === 'sf' ? 1 : .5)) / 17).toFixed(2));
    await choose('#proUnit', 'total');
    await choose('#proUnit', 'share');
    await go('d2018-7', 'nfl');
    await check();
    await choose('#proUnit', 'total');
    await choose('#proUnit', 'share');
    await p.goto(root + 'd2014-91/college');
    await p.getByText(/conflicts with this draft record/).waitFor();
    assert.equal(await p.locator('.statLines').count(), 0);
    assert.deepEqual(errors, []);
    console.log(league, width, theme, 'production, scoring, sorting, missing data passed');
  } finally { await p.close(); }
}

(async () => {
  await arithmetic();
  if (!process.env.DESK_URL) return;
  const b = await require('playwright').chromium.launch({args: ['--no-sandbox']});
  try {
    for (const spec of [[320, 'dark', 'sf'], [390, 'light', '1qb'], [1280, 'dark', '1qb'], [1280, 'light', 'sf']])
      await visit(b, ...spec);
  } finally { await b.close(); }
})();

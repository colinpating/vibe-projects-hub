// Run from the hub with DESK_URL pointing to its root, including the trailing slash.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const read = (file) => JSON.parse(fs.readFileSync('nfl-prospect-model/profiles/' + file + '.json'));
const grade = read('rb-scout'),
  base = read('rb');
const index = read('index').index;
const series = { RB: base.series, QB: read('qb').series, TE: read('te').series, WR: read('wr').series };
const baugh = 'b2027-rb-jadanbaugh';
const root = process.env.DESK_URL || 'http://127.0.0.1:8000/';
async function test(browser, league, width, theme) {
  const errors = [];
  const p = await browser.newPage({
    viewport: { width, height: 844 },
    hasTouch: width < 600,
    isMobile: width < 600,
  });
  const url = root + 'dynasty/?league=' + league + '&theme=' + theme;
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) errors.push(m.text());
  });
  p.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url());
  });
  p.setDefaultTimeout(6500);
  const overflow = async () =>
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          [...document.querySelectorAll('.trackLayout, .trackCanvas, .trackKey, dialog[open]')].every(
            (el) => el.scrollWidth <= el.clientWidth + 1,
          ),
      ),
    );
  const view = async () => JSON.parse(await p.getAttribute('.trackCanvas', 'data-chart'));
  const count = async (n) => assert.equal(await p.locator('.trackCanvas [data-path]').count(), n);
  const { columns, rows } = read('../classes-' + league);
  // Derive expectations from the published picks and individual seasons, independent of the UI.
  const ranked = (year, pos, order = 'slot') => {
    const key = order === 'value' ? 'price' : order;
    const score = (row) =>
      key === 'slot' ? (index[row[0]][4] ?? Infinity) : -(row[columns.indexOf(key)] ?? -Infinity);
    return rows
      .filter(([id]) => index[id][1] === pos && index[id][2] === year)
      .sort((a, b) => score(a) - score(b))
      .map(([id]) => id);
  };
  const eligible = (id) => {
    const pos = index[id][1];
    return series[pos][id]?.some(
      (point, i) =>
        Number.isFinite(point[0]) && Number.isFinite(pos === 'RB' ? grade.series[id][i] : point[1]),
    );
  };
  const ordered = async (year, pos, limit, order = 'slot', extra = '') => {
    assert.equal(await p.inputValue('#order'), order);
    const ids = ranked(year, pos, order);
    const expected = ids.filter(eligible).slice(0, limit);
    if (extra && !expected.includes(extra)) expected.push(extra);
    await count(expected.length);
    assert.deepEqual(
      (await view()).shown.map(([id]) => id),
      expected,
    );
    assert.deepEqual(
      await p.locator('.miniProfiles strong button').allTextContents(),
      ids.slice(0, 6).map((id) => index[id][0]),
    );
    if (order === 'slot') {
      assert.equal(
        await p.innerText('#order option:checked'),
        year >= 2027 ? 'Projected NFL pick' : 'NFL draft pick',
      );
      assert.deepEqual(
        await p.locator('[data-track]').allTextContents(),
        expected.map((id) => (index[id][4] == null ? '' : '#' + index[id][4] + ' ') + index[id][0]),
      );
    }
    await overflow();
  };
  const change = async (sel, v) => {
    await p.selectOption(sel, String(v));
    await p.waitForFunction(
      ([field, val]) => {
        const node = document.querySelector(field);
        return node && node.value === val && !node.disabled;
      },
      [sel, String(v)],
    );
  };
  try {
    await p.goto(url + '#draft/rookies/profile/' + baugh + '/college');
    await p.waitForSelector('#agePlot svg');
    assert.equal(await p.inputValue('#metric'), '3');
    // Opponent adjustments can move the season scores on every board refresh.
    const scout = (i) => {
      const score = grade.series[baugh][i];
      return (score > 0 ? '+' : score < 0 ? '−' : '') + Math.abs(score).toFixed(2);
    };
    const full = base.series[baugh].at(-1)[1];
    const weighted = grade.weighted[baugh].at(-1).toFixed(2);
    assert.equal(await p.innerText('#pointNote b'), scout(2));
    assert((await p.innerText('#pointNote')).includes('Full ' + full.toFixed(2) + ' · weighted ' + weighted));
    await overflow();
    for (const [i, q] of [
      [0, String(full)],
      [4, weighted],
      [3, scout(2)],
    ]) {
      await change('#metric', i);
      await p.waitForFunction((q) => document.querySelector('#pointNote b')?.innerText === q, q);
      await overflow();
    }
    await change('#seasonPin', 0);
    assert.equal(await p.innerText('#pointNote b'), scout(0));
    await change('#seasonPin', 2);
    await p.click('dialog a:text("Compare class")');
    await p.waitForSelector('.trackCanvas svg');
    assert.equal(await p.inputValue('#pos'), 'RB');
    assert.equal(await p.inputValue('#year'), '2027');
    assert.equal(await p.inputValue('#gridMetric'), '3');
    await ordered(2027, 'RB', 6, 'slot', baugh);
    assert.match(await p.innerText('.trackNote'), /Baugh/);
    assert((await p.innerText('.trackNote')).includes(scout(2)));
    assert.deepEqual((await view()).ref, grade.bands.r1);
    await p.focus('.trackCanvas');
    await p.keyboard.press('ArrowLeft');
    assert((await p.innerText('.trackNote')).includes(scout(1)));
    const other = (await view()).shown.find(([id]) => id !== baugh);
    await p.locator('.trackKey [data-track]').filter({ hasText: other[1] }).click();
    assert((await p.innerText('.trackNote')).includes(other[1]));
    await p.locator('.trackCanvas [data-path="0"] circle').first().click({ force: true });
    await p.selectOption('#trackCount', '99');
    await ordered(2027, 'RB', 99);
    await change('#gridBand', 'hit');
    for (const i of [0, 1, 2, 4, 3]) {
      await change('#gridMetric', i);
      const { shown, ref } = await view();
      const expected =
        i === 3
          ? grade.bands.hit
          : i === 4
            ? grade.weightedBands.hit
            : base.bands.hit.map((b) => [b[0], b[1], ...b.slice(2 + 4 * i, 6 + 4 * i)]);
      assert.deepEqual(ref, expected);
      for (const [id, , pts] of shown) {
        const orig =
          i === 3 ? grade.series[id] : i === 4 ? grade.weighted[id] : base.series[id].map((a) => a[1 + i]);
        assert.deepEqual(
          pts.map((t) => t.value),
          orig.filter(Number.isFinite),
        );
      }
    }
    await p.click('[data-reset-tracks]');
    await ordered(2027, 'RB', 6);
    await p.selectOption('#addTrack', { index: 1 });
    await count(7);
    const extra = (await view()).shown.at(-1)[0];
    await ordered(2027, 'RB', 6, 'slot', extra);
    await p.click('[data-remove-track]');
    await count(6);
    await p.goto(url + '#draft/classes/profiles/RB/2027/' + extra);
    await p.waitForSelector('.trackCanvas [data-path="6"]');
    await ordered(2027, 'RB', 6, 'slot', extra);
    assert.equal((await view()).index, 6);
    for (const pos of ['WR', 'TE', 'QB', 'RB']) {
      await change('#pos', pos);
      await p.selectOption('#trackCount', '99');
      await ordered(2027, pos, 99);
    }
    for (const year of [2021, 2028, 2027]) {
      await change('#year', year);
      await ordered(year, 'RB', 99);
    }
    await change('#order', 'college');
    await ordered(2027, 'RB', 99, 'college');
    await change('#order', 'value');
    await ordered(2027, 'RB', 99, 'value');
    await change('#year', 2028);
    await ordered(2028, 'RB', 99);
    await change('#year', 2027);
    await p.reload();
    await p.waitForSelector('.trackCanvas svg');
    await ordered(2027, 'RB', 99, 'value');
    assert.deepEqual(errors, []);
    console.log('Passed', league, width, theme);
  } finally {
    await p.close();
  }
}
(async () => {
  const { withScouting } = await import('../dynasty/age-series.mjs');
  assert.throws(() => withScouting(base, { ...grade, rev: 'bad' }));
  assert.throws(() => withScouting(base, { ...grade, series: { ...grade.series, [baugh]: [] } }));
  const data = withScouting(base, grade);
  for (const [id, path] of Object.entries(base.series)) {
    assert.deepEqual(
      path.map((a) => a.slice(0, 4)),
      data.series[id].map((a) => a.slice(0, 4)),
    );
    assert.deepEqual(
      path.map((a) => a.slice(-2)),
      data.series[id].map((a) => a.slice(-2)),
    );
  }
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const [k, w, t] of [
      ['sf', 390, 'dark'],
      ['1qb', 320, 'light'],
      ['sf', 1280, 'light'],
      ['1qb', 1280, 'dark'],
    ])
      await test(b, k, w, t);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

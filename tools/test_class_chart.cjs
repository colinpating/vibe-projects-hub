// Run from the hub with DESK_URL pointing to its root, including the trailing slash.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const read = (file) => JSON.parse(fs.readFileSync('nfl-prospect-model/profiles/' + file + '.json'));
const grade = read('rb-scout'),
  base = read('rb');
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
    assert.match(await p.innerText('#pointNote'), /\+1\.01/);
    assert.match(await p.innerText('#pointNote'), /26\.67.*14\.43/);
    await overflow();
    for (const [i, q] of [
      [0, '26.67'],
      [4, '14.43'],
      [3, '+1.01'],
    ]) {
      await change('#metric', i);
      await p.waitForFunction((q) => document.querySelector('#pointNote b')?.innerText === q, q);
      await overflow();
    }
    await change('#seasonPin', 0);
    assert.match(await p.innerText('#pointNote'), /0\.49/);
    await change('#seasonPin', 2);
    await p.click('dialog a:text("Compare class")');
    await p.waitForSelector('.trackCanvas svg');
    await count(6);
    await overflow();
    assert.equal(await p.inputValue('#pos'), 'RB');
    assert.equal(await p.inputValue('#year'), '2027');
    assert.equal(await p.inputValue('#order'), 'college');
    assert.match(await p.innerText('.trackNote'), /Baugh.*1\.01/);
    assert.deepEqual((await view()).ref, grade.bands.r1);
    await p.focus('.trackCanvas');
    await p.keyboard.press('ArrowLeft');
    assert.match(await p.innerText('.trackNote'), /6\.49/);
    const chosen = p.locator('.trackKey [data-track]').filter({ hasText: 'Isaac Brown' });
    await chosen.click();
    assert.match(await p.innerText('.trackNote'), /Isaac Brown/);
    await p.locator('.trackCanvas [data-path="0"] circle').first().click({ force: true });
    await p.selectOption('#trackCount', '99');
    await count(22);
    await overflow();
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
    await count(6);
    await p.selectOption('#addTrack', { index: 1 });
    await count(7);
    await p.click('[data-remove-track]');
    await count(6);
    await change('#order', 'value');
    await p.waitForFunction(() => document.querySelector('[data-track="0"]').innerText.includes('Baugh'));
    for (const [pos, n] of [
      ['WR', 35],
      ['TE', 15],
      ['QB', 15],
      ['RB', 22],
    ]) {
      await change('#pos', pos);
      await p.selectOption('#trackCount', '99');
      await count(n);
      await overflow();
    }
    await change('#year', 2021);
    assert((await view()).shown.every((t) => t[0].startsWith('d2021-')));
    await change('#year', 2027);
    await count(22);
    await p.reload();
    await p.waitForSelector('.trackCanvas svg');
    await count(22);
    await overflow();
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

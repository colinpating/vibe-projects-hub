// Draft / Pick values: hit rate, value of a hit and the class grid. Serve the Pages root at DESK_URL.
// Optional AXE_PATH and RETURN_SHOTS.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { DESK_URL = 'http://127.0.0.1:8000/', AXE_PATH, RETURN_SHOTS } = process.env;
const usd = (x) => '$' + Math.round(x).toLocaleString('en-US');
const pct = (x) => Math.round(100 * x) + '%';

// Work the figures out again from the picks in the file.
function expected(league) {
  const doc = require(`../dynasty/returns-${league}.json`);
  const picks = Object.entries(doc.classes).flatMap(([y, list]) =>
    list.map(([n, p, won, left], i) => ({ y: +y, i, n, p, left, v: won + (left || 0) })),
  );
  const mean = (a) => a.reduce((t, r) => t + r.v, 0) / a.length;
  const cells = (hit, paid, worth, average) => [`${pct(hit)} ${pct(paid)} paid off`, usd(worth), usd(average)];
  const line = (list) => {
    const hits = list.filter((r) => r.v >= doc.floor);
    return cells(hits.length / list.length, list.filter((r) => r.v >= doc.paid).length / list.length, mean(hits), mean(list));
  };
  const done = picks.filter((r) => r.y <= doc.settled);
  const slots = [[0, 4], [4, 12]].flatMap(([a, b]) => ['RB', 'WR', 'QB', 'TE'].map((p) => done.filter((r) => r.i >= a && r.i < b && r.p === p)));
  return {
    doc,
    picks,
    pick: [0, 1, 2, 3, 4, 5].map((t) => line(done.filter((r) => r.i >= 4 * t && r.i < 4 * t + 4))),
    pos: slots.filter((list) => list.length >= 10).map(line),
    players: doc.versus.flatMap((v) => [v.picks, v.players].map((s) => cells(s.hit, s.paid, s.worth, s.average))),
  };
}

async function run(b, league, theme, width) {
  const phone = width < 700,
    tag = `${league}-${theme}-${width}`,
    want = expected(league),
    errors = [];
  const p = await b.newPage({ viewport: { width, height: 2600 }, isMobile: phone, hasTouch: phone });
  p.setDefaultTimeout(6000);
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(DESK_URL + `dynasty/?league=${league}&theme=${theme}#draft/values`);
  await p.waitForSelector('#returns .hits tbody tr');
  const check = async (name) => {
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width, tag + ' width ' + name);
    assert(!/NaN|undefined|Infinity/.test(await p.innerText('#returns')), tag + name);
    if (RETURN_SHOTS) await p.locator('#returns').screenshot({ path: `${RETURN_SHOTS}/returns-${tag}-${name}.png` });
    if (AXE_PATH) {
      if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE_PATH });
      const bad = await p.evaluate(async () =>
        (await axe.run('#returns', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => [
          v.id, v.nodes[0].target, v.nodes[0].failureSummary,
        ]),
      );
      assert.deepEqual(bad, [], tag + name + JSON.stringify(bad));
    }
  };
  for (const view of ['pick', 'pos', 'players']) {
    await p.click(`[data-hits=${view}]`);
    const got = await p.locator('.hits tbody tr:not(.group)').evaluateAll((rows) => rows.map((r) => [...r.cells].slice(1).map((c) => c.innerText.trim().replace(/\s+/g, ' '))));
    assert.deepEqual(got, want[view], tag + ' ' + view);
    // The bars carry the same numbers as the text beside them.
    const bars = await p.locator('.hits tbody tr:not(.group)').evaluateAll((rows) =>
      rows.map((r) => [...r.querySelectorAll('s')].map((s) => s.getBoundingClientRect().width / s.parentElement.getBoundingClientRect().width)),
    );
    bars.forEach(([hit, paid], i) => {
      const [a, b] = got[i][0].match(/\d+/g).map(Number);
      assert(Math.abs(100 * hit - a) < 1.6 && Math.abs(100 * paid - b) < 1.6 && paid <= hit, tag + ' bar');
    });
    assert(Math.abs(Math.max(...bars.map((x) => x[2])) - 1) < 0.01);
    if (view === 'players') {
      const said = await p.innerText('#hit-rate .take strong');
      for (const v of want.doc.versus) assert(said.includes(Math.abs(v.edge) < 0.05 ? 'about the same' : pct(Math.abs(v.edge)) + (v.edge > 0 ? ' more' : ' less')) && said.includes(v.ahead === v.summers ? 'all ' + v.summers : v.ahead + ' of ' + v.summers), said);
    }
    await check(view);
  }
  const years = Object.keys(want.doc.classes).length,
    read = () => p.innerText('.pick-read');
  for (const round of [0, 1]) {
    await p.click(`[data-round="${round}"]`);
    const cells = p.locator('#returns .grid button');
    assert.equal(await cells.count(), 12 * years);
    const best = want.picks.filter((r) => Math.floor(r.i / 12) === round).sort((a, b) => b.v - a.v)[0];
    assert((await read()).includes(best.n), tag + ' opens on ' + best.n);
    const hits = await p.locator('#returns .grid [role=row]:not(.top) > :last-child').allInnerTexts();
    Object.keys(want.doc.classes).map(Number).sort((a, b) => b - a).forEach((y, i) => {
      const n = want.picks.filter((r) => r.y === y && Math.floor(r.i / 12) === round && r.v >= want.doc.floor).length;
      assert.equal(hits[i], y > want.doc.settled ? '–' : String(n), tag + ' ' + y);
    });
    // One tab stop, arrows move, and the readout follows.
    assert.equal(await p.locator('#returns .grid [tabindex="0"]').count(), 1);
    await cells.first().click();
    const newest = want.picks.filter((r) => r.y === Math.max(...want.picks.map((x) => x.y)));
    assert((await read()).includes(newest[12 * round].n));
    await p.keyboard.press('ArrowRight');
    assert((await read()).includes(newest[12 * round + 1].n));
    await p.keyboard.press('ArrowDown');
    assert(!(await read()).includes(newest[12 * round + 1].n));
    for (const r of want.picks.filter((x) => x.left === null && Math.floor(x.i / 12) === round)) {
      await p.click(`#returns .grid button[aria-label*="${r.n}"]`);
      assert.match(await read(), /No price/);
    }
    const box = await cells.first().boundingBox();
    assert(box.height >= 24 && box.width >= 21, tag + ' cell ' + JSON.stringify(box));
    await check('round' + (round + 1));
  }
  assert.deepEqual(errors, [], tag);
  await p.close();
  console.log(tag, 'hit rates, comparisons and both grids passed');
}

(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const theme of ['dark', 'light']) for (const width of [360, 390, 1280]) for (const league of ['sf', '1qb']) await run(b, league, theme, width);
    // The prices still open when the study is missing.
    const p = await b.newPage();
    await p.route('**/returns-sf.json', (r) => r.fulfill({ status: 404 }));
    await p.goto(DESK_URL + 'dynasty/?league=sf#draft/values');
    await p.waitForSelector('main[aria-busy=false] table');
    assert.match(await p.innerText('main'), /Early 1st/);
    assert.equal(await p.locator('#returns').count(), 0);
    console.log('Prices open without the study');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

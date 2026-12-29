// The price breakdown and the "Where we differ" card. DESK_URL points at a local Pages checkout. AXE_PATH and SHOTS optional.
const { chromium } = require('playwright');
const assert = require('node:assert/strict'),
  path = require('node:path');
const base = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const dollars = (t) => Number(t.replace('−', '-').replace(/[$+,]/g, ''));
(async () => {
  const browser = await chromium.launch();
  const problems = [];
  for (const [league, theme, width] of [['sf', 'dark', 390], ['1qb', 'light', 390], ['sf', 'light', 1280], ['1qb', 'dark', 320]]) {
    const p = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width < 500, isMobile: width < 500 });
    p.setDefaultTimeout(8000);
    const tag = [league, theme, width].join('-');
    p.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push([tag, m.text()]));
    p.on('pageerror', (e) => problems.push([tag, e.message]));
    await p.goto(base + 'dynasty/?league=' + league + '&theme=' + theme + '#draft');
    await p.waitForSelector('table.differs');
    // Every rookie's steps have to add up to the price on the board.
    const all = await p.evaluate(async () => {
      const { parts, differs } = await import('./breakdown.mjs');
      const slots = new Map([[1, 100], [2, 100]]);
      return { rookies: data.rook.map((a) => [a.n, Math.round(a.value), parts(a, a.value)]), near: differs(data.rook, slots).map((x) => x.a.cons), picks: Object.fromEntries(data.rook.map((a) => [a.n, a.nfl])) };
    });
    assert(all.rookies.length > 60);
    for (const [name, price, s] of all.rookies) {
      assert(s, name);
      assert.equal(s.end, price, name);
      let at = s.start;
      for (const [label, , from, to] of s.rows) {
        assert(label && from === at && to !== from, name + ' ' + label);
        at = to;
      }
      assert.equal(at, price, name);
      // Backs nowhere near round four never show its line.
      const pick = all.picks[name];
      assert(!s.rows.some(([l]) => l === 'Round 4 range') || pick > 40, name + ' pick ' + pick);
    }
    assert.deepEqual([...all.near].sort(), [1, 2], 'only slots with a price');
    // Every rookie ranked in five rounds is compared, including at slots nobody's pick is projected to hold.
    const ranked = await p.evaluate(async () => {
      const { differs } = await import('./breakdown.mjs');
      const found = differs(data.rook, new Map(data.slots.map((x, i) => [i + 1, x])));
      return [found.length, data.rook.filter((a) => a.cons && a.cons <= 60).length, found.slice(0, 4).map((x) => x.a.n), found.slice(-4).reverse().map((x) => x.a.n)];
    });
    assert.equal(ranked[0], ranked[1]);
    const rows = await p.$$eval('table.differs tbody tr', (trs) =>
      trs.map((r) => [...r.cells].map((c) => c.innerText.split('\n').map((x) => x.trim()).filter(Boolean))),
    );
    assert.equal(rows.length, 10);
    const shown = rows.filter((r) => r.length === 4).map((r) => r[0].join(' '));
    [...ranked[2], ...ranked[3]].forEach((n, i) => assert(shown[i].includes(n), shown[i] + ' should be ' + n));
    const gaps = rows.filter((r) => r.length === 4).map((r) => {
      const [ours, pick, gap] = [r[1][0], r[2][0], r[3][0]].map(dollars);
      assert(Math.abs(ours - pick - gap) <= 1, r.join(' '));
      assert(/^\d\.\d\d$/.test(r[2][1]), 'slot ' + r[2]);
      return gap;
    });
    assert(gaps.slice(0, 4).every((g, i) => g > 0 && (!i || g <= gaps[i - 1])) && gaps.slice(4).every((g) => g < 0), String(gaps));
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tag + ' overflow');
    const audit = async (where) => {
      if (!process.env.AXE_PATH) return;
      if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: process.env.AXE_PATH });
      const issues = await p.evaluate(async (part) =>
        (await axe.run(part, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => [x.id, x.nodes[0].target]),
        where,
      );
      if (issues.length) problems.push([tag, where, issues]);
    };
    await audit('table.differs');
    await p.locator('table.differs button').first().click();
    await p.waitForSelector('dialog .builds');
    const read = () => p.$$eval('dialog .builds tr', (trs) => trs.map((r) => [r.cells[0].innerText, r.cells[2].innerText]));
    let steps = await read();
    assert.equal(steps.slice(0, -1).reduce((a, [, x]) => a + dollars(x), 0), dollars(steps.at(-1)[1]));
    assert(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), tag + ' sheet overflow');
    await audit('dialog .builds');
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'breakdown-' + tag + '.png') });
    // Opened directly, the Price tab still knows where the rankings have a late rookie.
    const late = await p.evaluate(() => {
      const a = data.rook.find((x) => x.cons > 24 && Math.abs(x.steps[key].at(-1) - x.value) > 2);
      return { id: 'b2027-' + a.p.toLowerCase() + '-' + a.n.toLowerCase().replace(/[^a-z0-9]/g, ''), cons: a.cons };
    });
    await p.goto('about:blank');
    await p.goto(base + 'dynasty/?league=' + league + '&theme=' + theme + '#draft/rookies/profile/' + late.id + '/value');
    await p.waitForSelector('dialog .builds');
    assert((await p.innerText('dialog .builds')).includes('ranked ' + late.cons), tag + ' ' + late.id);
    // A player already in the NFL shows what built his draft price. A veteran without one shows nothing.
    await p.goto(base + 'dynasty/?league=' + league + '&theme=' + theme + '#draft/rookies/profile/d2024-4/value');
    await p.waitForSelector('dialog .builds');
    steps = await read();
    assert.equal(steps.slice(0, -1).reduce((a, [, x]) => a + dollars(x), 0), dollars(steps.at(-1)[1]));
    assert.match(await p.innerText('dialog'), /What built his \$\d+ draft price/);
    // An NFL player's steps start from a typical player who scores like him and end at our price, with KTC's below it.
    const nfl = await p.evaluate(async () => {
      const { nflParts } = await import('./breakdown.mjs');
      const basis = await read('../ktc-redux/basis-' + key + '.json');
      const mine = new Map(assets.filter((a) => a.p !== 'PICK').map((a) => [assetRef(a), a]));
      return Object.values(basis.rows).filter((x) => x.steps).map((x) => {
        const a = mine.get(assetRef(x));
        return [a.n, a.p, Math.round(a.value), nflParts(a, x)];
      });
    });
    assert(nfl.length > 250);
    for (const [name, position, price, s] of nfl) {
      if (!s) {
        assert.equal(price, 0, name);
        continue;
      }
      assert.equal(s.end, price, name);
      let at = s.start;
      for (const [label, small, from, to] of s.rows) {
        assert(label && small && from === at && to !== from && !/NaN|undefined/.test(label + small), name + ' ' + label);
        assert(position !== 'QB' || !/catches/.test(label), name);
        at = to;
      }
      assert.equal(at, price, name);
    }
    // A quarterback who won't start next season gets one more step, down to his new price.
    const benched = await p.evaluate(async () => {
      const { nflParts } = await import('./breakdown.mjs');
      const basis = await read('../ktc-redux/basis-' + key + '.json');
      const x = Object.values(basis.rows).find((r) => r.p === 'QB' && r.steps),
        a = assets.find((b) => b.n === x.n && b.p === 'QB');
      const cut = Math.round(a.value / 2);
      return { cut, full: Math.round(a.value), rows: nflParts({ ...a, value: cut }, { ...x, steps: { ...x.steps, out: cut } }).rows };
    });
    const [label, , from, to] = benched.rows.at(-1);
    assert(/Won’t start in 20\d\d/.test(label) && Math.abs(from - benched.full) <= 2 && to === benched.cut, JSON.stringify(benched));
    // A player his own team has moved on from gets a step that says why.
    const signs = await p.evaluate(async () => {
      const { nflParts } = await import('./breakdown.mjs');
      const basis = await read('../ktc-redux/basis-' + key + '.json');
      const x = Object.values(basis.rows).find((r) => r.p === 'WR' && r.steps && !r.steps.team),
        a = assets.find((b) => b.n === x.n && b.p === 'WR'), cut = Math.round(a.value / 2);
      return [['OLD', null, null], [null, 'NEW', 'Ja’Von O"Neil'], ['OLD', 'NEW', 'Early Pick']].map((why) =>
        nflParts({ ...a, value: cut }, { ...x, steps: { ...x.steps, team: cut, why } }).rows.at(-1));
    });
    assert.deepEqual(signs.map((r) => r.slice(0, 2)), [['Not with his first team', 'left OLD'], ['Early pick at his position', 'NEW drafted Ja’Von O&quot;Neil'],
      ['Not with his first team', 'left OLD, NEW drafted Early Pick']]);
    const hubbard = 'dynasty/?league=' + league + '&theme=' + theme + '#players/profile/d2021-126/overview';
    await p.goto(base + hubbard);
    await p.waitForSelector('dialog .built .builds');
    steps = await read();
    assert.match(steps.at(-1)[0], /KTC/);
    assert.equal(steps.slice(0, -2).reduce((a, [, x]) => a + dollars(x), 0), dollars(steps.at(-2)[1]));
    assert(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), tag + ' NFL sheet overflow');
    await audit('dialog .built');
    // The board names each rookie's ranking.
    await p.goto(base + 'dynasty/?league=' + league + '&theme=' + theme + '#draft/rookies/current');
    await p.waitForSelector('table.draftRank');
    assert.match(await p.innerText('table.draftRank tbody tr:first-child'), /ranked 1\b/);
    await p.close();
  }
  await browser.close();
  assert.deepEqual(problems, []);
  console.log('Breakdown and rankings card verified');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

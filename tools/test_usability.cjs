// Run from a loopback preview. Set UX_SHOTS for viewport captures, AXE_PATH for accessibility.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const {
  DESK_URL = 'http://127.0.0.1:8000/',
  UX_SHOTS,
  AXE_PATH,
  DESK_THEME,
  UX_WIDTH,
  UX_FEATURE,
} = process.env;
const tests = {};
async function run(b, width, lg, theme) {
  const tag = lg + '-' + theme + '-' + width,
    phone = width === 390;
  const p = await b.newPage({ viewport: { width, height: 844 }, hasTouch: phone, isMobile: phone });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) errors.push(m.text());
  });
  const ready = () => p.waitForSelector('main[aria-busy=false] h1');
  let seq = 0;
  const open = async (view) => {
    await p.goto(DESK_URL + 'dynasty/?league=' + lg + '&theme=' + theme + '&test=' + ++seq + '#' + view);
    await ready();
  };
  const check = async (name) => {
    await ready();
    await p.waitForTimeout(100);
    assert(!/NaN|undefined|Update unavailable/.test(await p.innerText('main')), name);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
    assert.equal(await p.inputValue('#league'), lg);
    if (UX_SHOTS) await p.screenshot({ path: `${UX_SHOTS}/${name}-${tag}.png` });
    if (AXE_PATH) {
      if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE_PATH });
      const violations = await p.evaluate(async () =>
        (
          await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
        ).violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
      );
      assert.deepEqual(violations, [], name + ' ' + JSON.stringify(violations));
    }
  };
  for (const [name, test] of Object.entries(tests)) {
    if (UX_FEATURE && !UX_FEATURE.split(',').includes(name)) continue;
    try {
      await test({ p, lg, check, open, ready });
    } catch (e) {
      console.log(errors, p.url(), (await p.innerText('main')).slice(0, 150));
      throw e;
    }
    assert.deepEqual(errors, []);
    console.log(tag, name, 'passed');
  }
  await p.close();
}
// Compare the weekly profile and calculator to the same offer at this release.
const offer = (p, addPick = false) => p.evaluate(add => {
  const send = [assets.find(x => x.n === 'Oronde Gadsden')];
  if (add) send.push(assets.find(x => x.season === 2027 && x.x === '4.06' && x.o === me));
  const receive = assets.find(x => x.n === 'Mason Taylor');
  const q = compare(send, [receive], receive.o);
  return { start: lineCash(q.ownSeasons[0]), total: lineCash(q.mine), net: Math.round(q.r - q.g),
    gap: q.ktc.t1 - Math.round(q.ktc.t2 * (1 - data.haircut)) };
}, addPick);
tests.compare = async ({ p, lg, check, open }) => {
  await open('players');
  await p.click('[data-do="pos:TE"]');
  await p.fill('#find', 'Mason Taylor');
  const values = require('../ktc-redux/values-' + lg + '.json');
  const value = x => Math.round(3700 * (x.t.reduce((a,b) => a+b, 0) + (x.extra || 0))) / 100;
  const te = values.assets.filter(x => x.p === 'TE' && x.t).sort((a,b) => value(b)-value(a));
  const taylor = te.find(x => x.n === 'Mason Taylor');
  assert((await p.innerText('.identity')).includes('TE' + (te.indexOf(taylor) + 1)));
  await p.click('.identity');
  await p.click('dialog [data-do^="duel:"]');
  await p.waitForSelector('#compare-search');
  assert.equal(await p.locator('[data-pair]').count(), 50);
  await p.click('[data-more-pairs]');
  assert.equal(await p.locator('[data-pair]').count(), 100);
  await p.fill('#compare-search', 'Gadsden');
  await p.click('[data-pair]');
  await p.waitForSelector('.duel');
  const duel = await p.innerText('.duel');
  const swap = lg === 'sf' ? await offer(p) : null;
  for (const x of [taylor, te.find(x => x.n === 'Oronde Gadsden')])
    assert(duel.includes('$' + Math.round(value(x))));
  if (swap) assert(duel.includes(swap.start + ' in 2027 and ' + swap.total + ' over 2027–31'));
  // The warning shows only when the weekly review holds one of the two back.
  const held = require('../ktc-redux/flags-' + lg + '.json').flags.some(
    f => ['Mason Taylor', 'Oronde Gadsden'].includes(f.name) && f.type !== 'plausible_market_disagreement');
  assert.equal(/Check model:/.test(await p.innerText('.duel')), held);
  await check('compare');
  await p.locator('.paired [data-do]').last().click();
  await p.waitForSelector('[data-pane=college]');
  await p.goBack();
  await p.waitForSelector('.duel');
  if (lg === 'sf') {
    await p.click('[data-do^=offer]');
    await p.waitForSelector('.calc');
    const calc = await p.innerText('.calc');
    assert(calc.includes('$' + swap.net + ' more in lifetime value') && calc.includes(swap.total));
    await p.goBack();
    await p.waitForSelector('.duel');
  } else assert.equal(await p.locator('[data-do^=offer]').count(), 0);
  await p.goBack();
  await p.waitForSelector('dialog [data-pane=overview]');
  await p.goBack();
  await p.waitForSelector('#find');
  assert.equal(await p.inputValue('#find'), 'Mason Taylor');
  await p.click('[data-do=duel]');
  await p.waitForSelector('#compare-search');
  await p.click('[data-pair]');
  await p.click('[data-pair]');
  await p.waitForSelector('.duel');
  await p.selectOption('#league', lg === 'sf' ? '1qb' : 'sf');
  await p.waitForSelector('#compare-search');
};
tests.search = async ({ p, lg, open, check }) => {
  await open('trades');
  assert.equal(await p.locator('.piece').count(), 0);
  await p.click('.side:last-child .asset-search');
  await p.fill('#picksearch', 'taylor');
  await check('search');
  await p.locator('#options .option').filter({ hasText: 'Mason Taylor' }).click();
  const target = await p.inputValue('#partner');
  assert.equal(target, lg === 'sf' ? '2' : '9');
  await p.click('.side:first-child .asset-search');
  await p.click('[data-kind="2"]');
  await p.fill('#picksearch', '2027');
  await p.locator('#options .option').first().click();
  await p.click('.side:last-child [data-do^=add]');
  assert.equal(await p.locator('#options').getAttribute('data-owner'), target);
  await p.fill('#picksearch', 'nonexistent');
  assert.match(await p.innerText('#options'), /this roster/);
  await p.click('#other-rosters');
  await p.fill('#picksearch', '');
  const other = await p.evaluate(() => assets.find((a) => a.o !== me && a.o !== partner && a.p !== 'PICK'));
  await p.click('[data-do="include:' + other.id + '"]');
  await p.click('dialog [data-do^=replace]');
  assert.equal(await p.inputValue('#partner'), String(other.o));
  assert.match(await p.innerText('.side:first-child'), /2027/);
  await p.selectOption('#partner', target);
  await p.click('dialog .section [data-do=close]');
  assert.equal(await p.inputValue('#partner'), String(other.o));
  await check('offer');
  await p.click('[data-do=example]');
  const offer = await p.locator('.piece').allTextContents();
  assert.equal(offer.length, 3);
  await p.click('[data-do=duel]');
  await p.waitForSelector('.paired');
  const names = await p.locator('.paired [data-do]').allTextContents();
  assert(offer[0].includes(names[0]) && offer[2].includes(names[1]));
  await p.goBack();
  await p.waitForSelector('.piece');
  assert.deepEqual(await p.locator('.piece').allTextContents(), offer);
  await p.click('[data-do=clear]');
};

tests.counter = async ({ p, lg, open, check }) => {
  await open('trades');
  const add = async (side, q) => {
    await p.locator('.party [data-do^="add:"],.counter [data-do^="add:"]').nth(side).click();
    await p.fill('#picksearch', q);
    await p.locator('#options .option').first().click();
  };
  if (lg === 'sf') {
    await add(1, 'Mason Taylor');
    await add(0, 'Oronde Gadsden');
  } else await p.click('[data-do=example]');
  const original = await p.innerText('.verdict');
  await p.click('[data-do=counter]');
  await add(0, '2027 4.06');
  const read = () => p.innerText('.counter table');
  const saved = await read();
  if (lg === 'sf') {
    const base = await offer(p), counter = await offer(p, true);
    const signed = (n) => (n < 0 ? '−$' : '+$') + Math.abs(n);
    assert(saved.includes(signed(base.net)) && saved.includes(signed(counter.net)));
    assert(saved.includes('−' + Math.round(-counter.gap).toLocaleString('en-US')));
  }
  const prices = require('../ktc-redux/values-' + lg + '.json');
  const pick = prices.assets.find((a) => a.season === 2027 && a.o === prices.me && a.x === '4.06');
  const cents = Math.round(3700 * pick.t.reduce((x, y) => x + y, 0));
  const cost = '−$' + Math.round(cents / 100);
  assert(saved.includes('Added ' + cost + '\n'));
  assert((await p.innerText('.counter .hint:first-of-type')).startsWith(cost + ' '));
  await check('counter');
  await p.click('.counter [data-do^="player:"]');
  await p.waitForSelector('dialog [data-pane=overview]');
  await p.goBack();
  await p.waitForSelector('.counter');
  assert.equal(await read(), saved);
  await p.reload();
  await p.waitForSelector('.counter');
  assert.equal(await read(), saved);
  await p.click('a[href="#trades/finder"]');
  await p.waitForSelector('#both');
  // Some weeks no swap helps both lineups.
  if (!(await p.locator('.deal').count())) await p.uncheck('#both');
  await p.locator('.deal').first().click();
  await p.click('[data-do=resume]');
  assert.equal(await read(), saved);
  await p.locator('[data-do=original]').first().click();
  assert.equal(await p.innerText('.verdict'), original);
  await p.click('[data-do=counter]');
  await p.locator('.counter [data-do^=remove]').last().click();
  assert.match(await p.innerText('.counter'), /Choose priced/);
  await p.evaluate(() => {
    const s = history.state;
    s.offer.original.items[0][1] = 99;
    history.replaceState(s, '');
  });
  await p.reload();
  await p.waitForSelector('.calc');
  assert.match(await p.innerText('.calc'), /no longer matches/);
  assert.equal(await p.locator('.piece').count(), 0);
};

tests.finder = async ({ p, lg, check, open }) => {
  await open('trades/finder');
  await check('finder');
  await p.selectOption('#horizon', '1');
  assert.match(await p.innerText('.finder-tools+.hint'), /in 2027\./);
  if (lg === '1qb') assert.doesNotMatch(await p.innerText('.deals'), /McCaffrey/);
  await p.selectOption('#horizon', '0');
  await p.click('[data-do=target]');
  // One player with only one-sided offers and one with a mutual offer.
  const player = lg === 'sf' ? 'Dak Prescott' : 'Colston Loveland';
  await p.fill('#target', player);
  await p.locator('[data-pin]').first().click();
  if (lg === 'sf') {
    assert.equal(await p.locator('.deal').count(), 0);
    await p.click('[data-do=show-all]');
  }
  const list = await p.locator('.deal').allTextContents();
  assert(list.length && list.every((t) => t.includes(player)));
  await check('filtered');
  await p.locator('.deals [data-do^="duel:"]').first().click();
  await p.waitForSelector('.paired');
  assert((await p.innerText('.paired')).includes(player));
  await p.goBack();
  await p.waitForSelector('.deal');
  assert.deepEqual(await p.locator('.deal').allTextContents(), list);
  const changes = await p.locator('.deals tbody tr').first().evaluate(row =>
    [...row.cells].slice(2).map(td => [td.firstChild.textContent, td.querySelector('small').textContent])
  );
  await p.locator('.deal').first().click();
  await p.waitForSelector('.calc');
  const checkRows = await p.locator('.calc table tbody tr').evaluateAll(rows =>
    rows.slice(0, 2).map(row => [...row.cells].slice(1).map(td => td.textContent))
  );
  assert.deepEqual(checkRows, [changes.map(c => c[0]), changes.map(c => c[1])]);
  assert((await p.innerText('.calc')).includes(player));
  await p.goBack();
  await p.waitForSelector('.deal');
  assert.deepEqual(await p.locator('.deal').allTextContents(), list);
  await p.click('[data-do=unpin]');
  await p.click('[data-tab=players]');
  await p.fill('#find', player);
  await p.locator('.identity').first().click();
  await p.click('dialog [data-do^="pin:"]');
  await p.waitForSelector('.finder-tools');
  assert((await p.innerText('.finder-tools')).includes(player));
};

tests.odds = async ({ p, lg, open, check }) => {
  await open('desk');
  await p.waitForFunction(() => document.querySelector('#odds-change')?.textContent.includes('since'));
  const league = require('../maxpf/data/latest.json').leagues.find(
    (l) => l.slots.includes('superflex') === (lg === 'sf'),
  );
  const runs = require('../maxpf/data/history.json')[league.id].filter(
    (r) => r.season === league.season && r.next?.cpdodger,
  );
  const [old, now] = runs.slice(-2).map((r) => r.next.cpdodger[4]);
  const change = Math.round(now * 1000) - Math.round(old * 1000);
  const signed = (change < 0 ? '−' : change > 0 ? '+' : '') + (Math.abs(change) / 10).toFixed(1);
  assert((await p.innerText('#odds-change')).includes(signed + ' percentage points'));
  const expected = await p.evaluate(() => Math.round(37*Math.abs(windows[me][0].me - windows[me][0].cut)));
  assert((await p.innerText('#window')).includes('$' + expected));
  await check('outlook');
  for (const metric of ['playoffs', 'title']) {
    await p.click(metric === 'title' ? '.record a[href*="title"]' : '.record a[href="#league/odds/team/me"]');
    await p.waitForSelector('dialog[open] a[href*="history/next/' + metric + '"]');
    assert.match(await p.innerText('dialog'), /cpdodger/);
    await p.goBack();
    await p.waitForSelector('.record');
  }
  await p.route('**/maxpf/data/history.json', (r) => r.fulfill({ json: {} }));
  await p.reload();
  await p.waitForSelector('#odds-change');
  await p.waitForFunction(() =>
    document.querySelector('#odds-change')?.textContent.includes('No comparable'),
  );
  await p.unroute('**/maxpf/data/history.json');
};

tests.slots = async ({ p, lg, open, check }) => {
  const rights = require('../maxpf/data/desk-' + lg + '.json').picks;
  const v = require('../ktc-redux/values-' + lg + '.json');
  const l = require('../maxpf/data/latest.json').leagues.find(
    (l) =>
      l.teams[l.me] === 'cpdodger' && l.id === (lg === 'sf' ? '1312929287795400704' : '1312235232723730432'),
  );
  const clickPick = async (id) => {
    await p.click('main [data-do="player:' + id + '"]');
    await p.waitForSelector('#pick-odds a');
  };
  for (const yr of [2027, 2028]) {
    await open('draft/mine/' + yr);
    const list = v.assets.map((a, id) => ({ ...a, id })).filter((a) => a.o === v.me && a.season === yr);
    const b = yr === 2027 ? l.now : l.next;
    assert.equal(list.length, b.mine.picks.length);
    for (const a of list) {
      await clickPick(a.id);
      const chance = b.probs[a.frm];
      assert((await p.innerText('dialog')).includes(l.teams[a.frm]));
      // All simulated drafts can agree on a slot before it is officially fixed.
      const fixed = yr === 2027 && rights.find(r => r.origin === a.frm && r.round === a.rd).fixed;
      if (fixed) {
        assert.equal(chance[Number(a.x.split('.')[1]) - 1], 1);
        assert.match(await p.innerText('#pick-odds'), /Confirmed/);
        assert.equal(await p.locator('#pick-odds details').count(), 0);
      } else {
        await p.click('#pick-odds summary');
        assert.deepEqual(
          await p.locator('.slot-grid b').allTextContents(),
          chance.map((x) => (x ? (x * 100).toFixed(1) + '%' : '0%')),
        );
      }
      const n = (a.rd - 1) * 12 + Number(a.x.split('.')[1]);
      const availability = '#draft/odds/' + a.rd + '-' + a.frm;
      const grid = '#league/order/' + (yr === 2027 ? 'now' : 'next') + '/grid/' + a.frm;
      assert.deepEqual(
        await p.locator('#pick-odds a').evaluateAll(links => links.map(a => a.hash)),
        yr === 2027 ? [availability, grid] : [grid],
      );
      if (a.rd === 1 && (lg !== 'sf' || a.x !== '1.11')) {
        if (lg === 'sf' && yr === 2027 && !fixed) {
          const summary = await p.innerText('#pick-odds summary');
          assert(summary.includes((100 * chance[n-1]).toFixed(1) + '% at ' + a.x));
          const high = Math.max(...chance);
          if (chance[n-1] !== high && chance.filter(x => x === high).length === 1)
            assert(summary.includes('1.' + String(chance.indexOf(high) + 1).padStart(2, '0') +
              ' (' + (100 * high).toFixed(1) + '%)'));
        }
        await check('pick' + yr);
        if (yr === 2027) {
          await p.click('#pick-odds a[href="' + availability + '"]');
          await p.waitForSelector('.at-pick');
          assert.equal(await p.getAttribute('.odds-rights [aria-current]', 'href'), availability);
          await p.goBack();
          await p.waitForSelector('#pick-odds a');
          if (!fixed) await p.waitForSelector('.slot-grid');
        }
        await p.click('#pick-odds a[href*="grid"]');
        await p.waitForSelector('#read-team');
        assert.equal(await p.inputValue('#read-team'), String(a.frm));
        await p.goBack();
        await p.waitForSelector('#pick-odds a');
      }
      await p.keyboard.press('Escape');
    }
    await open('league/order/' + (yr === 2027 ? 'now' : 'next'));
    assert.equal(await p.locator('.groups [data-do^="player:"]').count(), list.length);
  }
  await p.route('**/maxpf/data/latest.json', async (r) => {
    const json = await (await r.fetch()).json();
    for (const l of json.leagues) l.now.mine.picks = [];
    await r.fulfill({ json });
  });
  await open('desk');
  await p.locator('main [data-do^="player:"]').filter({ hasText: /^1\./ }).first().click();
  await p.waitForSelector('#pick-odds:has-text("unavailable")');
  assert.equal(await p.locator('#pick-odds a').count(), 0);
  await p.unroute('**/maxpf/data/latest.json');
};

async function main() {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const theme of DESK_THEME ? [DESK_THEME] : ['dark', 'light'])
      for (const width of UX_WIDTH ? [+UX_WIDTH] : [390, 1280])
        for (const lg of ['sf', '1qb']) await run(b, width, lg, theme);
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

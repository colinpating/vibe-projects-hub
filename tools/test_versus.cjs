// Us or KTC: the Market card, Price gaps, player pages and Your team all quote dynasty/versus-*.json.
// Serve the Pages root at DESK_URL. Optional AXE_PATH and SHOTS.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { DESK_URL = 'http://127.0.0.1:8000/', AXE_PATH, SHOTS } = process.env;
const usd = (x) => '$' + Math.round(x).toLocaleString('en-US');
const sum = (a) => a.reduce((x, y) => x + y, 0);
const flat = (s) => s.trim().replace(/\s+/g, ' ');
// Quarterbacks split at their fourth season, backs after the NFL draft's second round.
const drafted = (league) => new Map(Object.values(require(`../ktc-redux/basis-${league}.json`).rows).map((r) => [[r.n, r.p, r.o].join(), r]));
const group = (list, x, next) => {
  const r = list.get([x.n, x.p, x.o].join());
  if (x.p === 'RB' && !(r?.pick > 0)) return;
  if (x.p === 'QB' && !(r?.cls > 0 && r.cls < next)) return;
  return x.p === 'QB' && r.cls > next - 4 ? 'young QB' : x.p === 'RB' && !(r.pick <= 64) ? 'late RB' : x.p;
};
const label = { QB: 'veteran QBs', RB: 'early-round RBs', 'late RB': 'later-round RBs' };

function record(league) {
  const doc = require(`../dynasty/versus-${league}.json`);
  return { doc, calls: doc.calls.map(([side, pos, , ktc, returned, years, , , status]) => ({ side, pos, ktc, returned, right: sum(years), status })) };
}

let examples = 0;
async function run(b, league, theme, width) {
  const phone = width < 700, tag = `${league}-${theme}-${width}`, errors = [], { doc, calls } = record(league), classes = drafted(league);
  const p = await b.newPage({ viewport: { width, height: 900 }, isMobile: phone, hasTouch: phone });
  p.setDefaultTimeout(8000);
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
  p.on('pageerror', (e) => errors.push(e.message));
  const base = DESK_URL + `dynasty/?league=${league}&theme=${theme}#`;
  const check = async (scope, name) => {
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width, tag + ' width ' + name);
    assert(!/NaN|undefined|Infinity|null/.test(await p.innerText(scope)), tag + name);
    if (SHOTS) await p.locator(scope).first().screenshot({ path: `${SHOTS}/versus-${tag}-${name}.png` });
    if (!AXE_PATH) return;
    await p.evaluate(() => scrollTo(0, 0));          // or the sticky header can sit on the control being measured
    if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE_PATH });
    const bad = await p.evaluate(async (s) =>
      (await axe.run(s, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]), scope);
    assert.deepEqual(bad, [], tag + name + JSON.stringify(bad));
  };

  await p.clock.setFixedTime(new Date(require('../ktc-redux/insights-'+league+'.json').built + 'T12:00Z'));
  await p.goto(base + 'insights');
  await p.waitForSelector('.us-ktc .gaps');
  // Trusted calls up top, the other calls folded, each with KTC's price, the return and the years right.
  const rows = (n) => p.locator('.us-ktc .gaps').nth(n).locator('tbody tr:not(.group)').evaluateAll((list) => list.map((r) => ({
    text: r.innerText.replace(/\s+/g, ' ').trim(), dots: [...r.querySelectorAll('.span b')].map((x) => parseFloat(x.style.left)) })));
  const same = (got, want, top) => {
    assert.equal(got.length, want.length, tag);
    for (const c of want) {
      const text = `${c.side === 'buy' ? 'Buy' : 'Sell'} ${label[c.pos] || c.pos + 's'} KTC ${usd(c.ktc)} · Returned ${usd(c.returned)} ${c.right} of 5`;
      const row = got.find((r) => r.text === text);
      assert(row, tag + ' ' + text + ' | ' + got.map((r) => r.text).join(' | '));
      assert(Math.abs(row.dots[0] - (100 * c.ktc) / top) < 0.1 && Math.abs(row.dots[1] - (100 * c.returned) / top) < 0.1, tag + ' dots ' + text);
    }
  };
  const scale = async (n) => +(await p.locator('.us-ktc .scale').nth(n).textContent()).match(/\$(\d+)$/)[1];
  const trusted = calls.filter((c) => c.status === 'trust');
  same(await rows(0), trusted, await scale(0));
  await p.click('.market-tests > summary');
  for (const panel of ['.swaps', '.gap-table', '.gap-proof details:last-child', '.gap-scale', '.rb-comparison', '.other-calls'])
    if (panel !== '.swaps' || (await p.locator('.us-ktc .swaps').count())) await p.locator('.us-ktc ' + panel + ' summary').click();
  const numbers = await p.locator('.gap-proof').innerText();
  for (const n of (league === 'sf' ? ['$80', '$60', '$40', '42 trades', '$6 on average', '$8, ahead'] :
    ['$75', '$56', '$38', '35 trades', '$51 on average', '$51, ahead'])) assert(numbers.includes(n), tag + n);
  await check('.gap-proof', 'evidence');
  same(await rows(1), calls.filter((c) => c.status !== 'trust'), await scale(1));
  const text = flat(await p.innerText('.us-ktc'));
  for (const [pos, t] of Object.entries(doc.trade)) for (const n of [t.career[0], t.season[0]]) assert(text.includes(usd(n)), `${tag} ${pos} ${n}`);
  assert(text.includes(`${usd(doc.held[0])} instead of ${usd(doc.trade.WR.career[0])}`), tag + ' older split');
  const back = doc.calls.find((c) => c[0] === 'sell' && c[1] === 'RB');
  assert(text.includes(`He returned ${usd(doc.rounds.career[0])} more, ahead in all five years`) && doc.rounds.career[1] === 5, tag + ' two backs');
  assert(text.includes(`would have sold, ${back[6]}% fell short of KTC, but`), tag + ' backs sold');
  for (const n of doc.rounds.missed) assert(text.includes(n), tag + ' ' + n);
  for (const n of [doc.trade.WR.any[0], doc.trade.WR.late[0], doc.rounds.rest]) assert(text.includes(usd(n)), tag + ' check ' + n);
  for (const c of trusted.filter((c) => c.side === 'sell')) assert(text.includes({ WR: 'receivers', QB: 'quarterbacks', 'late RB': 'later-round RBs' }[c.pos]));

  // Today's trades: his own sell, a back we'd buy, both reviewed, similar KTC prices and a positive lineup projection for him.
  const deals = await p.locator('.us-ktc .swaps article').evaluateAll((list) => list.map((a) => {
    const [, i, j] = a.querySelector('h5 button').dataset.do.split(':').map(Number), [give, get] = [assets[i], assets[j]];
    const others = [...a.querySelectorAll('p button')].map((x) => assets[+x.dataset.do.split(':')[1]]);
    return { text: a.innerText.replace(/\s+/g, ' '), mine: give.o === me, pos: give.p, next: yrs[0], lineup: 37 * compare([give], [get], get.o).mine, give: { value: give.value, ktc: give.value - give.edge, k: give.k, n: give.n, p: give.p, o: give.o },
      gets: [get, ...others].map((x) => ({ n: x.n, o: x.o, theirs: x.o !== me, pos: x.p, value: x.value, ktc: x.value - x.edge, k: x.k, ok: x.reviewed && !x.check && !x.provisional && x.flag !== 'high' })), ok: give.reviewed && !give.check && !give.provisional };
  }));
  examples += deals.length;
  assert.equal(new Set(deals.map((d) => d.gets[0].n)).size, deals.length);
  for (const d of deals) {
    assert(d.mine && d.ok && d.lineup >= 1 && d.give.ktc >= 1.2 * d.give.value && d.give.ktc >= 50, tag + d.text);
    assert(trusted.some((c) => c.side === 'sell' && c.pos === d.pos) && group(classes, d.give, d.next) === d.pos, tag + d.text);
    for (const g of d.gets) assert(g.theirs && g.ok && group(classes, { n: g.n, p: g.pos, o: g.o }, d.next) === 'RB' && g.value >= 1.2 * g.ktc && g.k <= 1.05 * d.give.k && g.ktc >= 0.85 * d.give.ktc, tag + d.text + g.n);
    for (const n of [d.give.ktc, d.give.value, d.gets[0].ktc, d.gets[0].value, d.lineup]) assert(d.text.includes(usd(n)), tag + d.text + n);
  }
  const week = require(`../ktc-redux/basis-${league}.json`), closed = text.match(/Trading closed after Week (\d+)\. Recheck roles and prices when trading reopens\./);
  assert.equal(closed ? +closed[1] : 0, deals.length && week.scored >= week.deadline ? week.deadline : 0, tag + ' deadline');
  await check('.us-ktc', 'card');
  // When to trade: every cell from the file, shaded only when at least five of six years agree.
  const when = doc.timing, signed = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x) + '%';
  const cells = await p.locator('.when > table tbody tr').evaluateAll((list) => list.map((r) => [...r.cells].map((c) => [c.innerText.trim(), c.className])));
  assert.deepEqual(cells.map((r) => r[0][0]), ['Backs', 'Receivers', 'Tight ends', 'Quarterbacks']);
  ['RB', 'WR', 'TE', 'QB'].forEach((pos, i) => assert.deepEqual(cells[i].slice(1), when.change[pos].map(([x, up]) =>
    [signed(x), up >= when.years - 1 ? 'rise' : up <= 1 ? 'fall' : 'mixed']), tag + pos));
  await p.click('.when details:last-child > summary');
  await p.click('.when .moved > summary');
  const said = flat(await p.innerText('.when')), off = (c) => Math.round(100 - 100 * doc.drift[c][0]);
  assert(said.includes(`would sell lost ${off('sell WR')}% by late August`) && said.includes(`would buy lost ${off('buy RB')}%`), tag + said);
  for (const [x] of Object.values(when.season.rookie)) assert(said.includes(x + '%'), tag + said);
  await check('.when', 'when');
  // Players off their first team: the record, then his own and the rest of the league's by KTC price.
  const left = await p.locator('.when .moved tbody tr').evaluateAll((list) => list.map((r) => [...r.cells].map((c) => c.innerText.trim())));
  const cents = (x) => (x < 0.995 ? Math.round(100 * x) + '¢' : '$' + x.toFixed(2));
  assert.deepEqual(left.map((r) => r.slice(1)), ['WR', 'TE', 'RB', 'QB'].map((x) => [cents(doc.moved[x][0]), cents(doc.moved[x][1]), doc.moved[x][2] + ' of 5']), tag);
  // He's only named if he left his first team, the site calls him a sell (players-only KTC price at least 20% above ours) and nothing about him needs a check.
  const [named, fits] = await p.evaluate(() => {
    const price = ktcPricer(assets.filter((a) => a.p !== 'PICK'), modelDollars);
    const row = (a) => [a.n, a.p, a.o, price(a.k) / a.value, !!a.reviewed && !a.check && !a.provisional && (!a.s || a.s === 'Questionable')];
    const clear = assets.filter((a) => a.p !== 'PICK' && a.p !== 'QB' && data.teams[a.o] && price(a.k) > 1.25 * a.value && price(a.k) - a.value >= 60);
    return [[...document.querySelectorAll('.when .moved [data-do^="player:"]')].map((b) => row(assets[+b.dataset.do.split(':')[1]])), clear.map(row)];
  });
  const gone = ([n, pos, o]) => classes.get([n, pos, o].join())?.steps?.why?.[0];
  for (const x of named) assert(x[1] !== 'QB' && x[3] >= 1.2 && x[4] && gone(x), tag + x);
  if (fits.some((x) => x[4] && gone(x))) assert(named.length, tag + ' nobody named');
  // Past stars or depth numbers come from the same file.
  await p.click('.stars-depth > summary');
  const stars = flat(await p.innerText('.stars-depth'));
  for (const v of doc.stars.tiers) assert(stars.includes('$' + v.toFixed(2)), tag + stars);
  assert(stars.includes(usd(doc.stars.star)) && stars.includes(usd(doc.stars.pair)));
  if (deals.length) {
    await p.locator('.us-ktc .swaps h5 button').first().click();
    await p.waitForSelector('h1:has-text("Trades")');
    const calc = await p.innerText('main');
    assert(calc.includes(deals[0].give.n) && calc.includes(deals[0].gets[0].n), tag + ' calculator');
  }

  // Price gaps names the record for the position in view.
  await p.goto(base + 'insights/positions');
  await p.waitForSelector('#curves .gaps');
  assert.equal(await p.locator('#curves .group small').count(), 0);
  for (const pos of ['QB', 'RB', 'WR', 'TE']) {
    await p.click(`[data-curve=${pos}]`);
    await p.click('.curve-tiers details:nth-child(2) > summary');
    const notes = await p.locator('#curves .group small').allInnerTexts();
    const won = ['buy', 'sell'].flatMap((s) => calls.filter((c) => c.side === s && c.pos.endsWith(pos)).map((c) => c.right));
    assert.deepEqual(notes.flatMap((t) => [...t.matchAll(/(\d) of 5 years/g)].map((m) => +m[1])), won, tag + pos + notes);
  }
  await check('#curves', 'gaps');

  // A big gap brings the record to the player's page. A small one doesn't.
  await p.goto(base + 'players');
  await p.waitForSelector('#results .identity');
  const picks = await p.evaluate(() => {
    const playerPrice = ktcPricer(assets.filter(a => a.p !== 'PICK'), modelDollars);
    const list = assets.filter((x) => x.p !== 'PICK' && x.edge != null && x.t).map((x) => ({ id: x.id, players: playerPrice(x.k), n: x.n, p: x.p, o: x.o, ours: x.value, ktc: x.value - x.edge }));
    const big = (side) => list.filter((x) => Math.max(x.ours, x.ktc) >= 60 && (side === 'buy' ? x.ours >= 1.25 * x.ktc : x.ktc >= 1.25 * x.ours));
    const backs = (side) => big(side).filter((x) => x.p === 'RB').slice(0, 5);
    return { buy: [big('buy').find((x) => x.p !== 'QB'), ...backs('buy')], sell: [big('sell').find((x) => x.p !== 'QB'), ...backs('sell'), ...big('sell').filter((x) => x.p === 'QB').slice(0, 6)],
      none: [list.find((x) => x.ours > 100 && Math.abs(x.ours / x.ktc - 1) < 0.1)] };
  });
  const next = await p.evaluate(() => yrs[0]);
  const signal = (a,b) => Math.max(a,b) < 50 ? '' : a >= 1.2*b ? 'buy' : b >= 1.2*a ? 'sell' : '';
  const eligible = (x,side) => side && signal(x.ours,x.players) === side;
  for (const g of ['young QB', 'RB', 'late RB']) assert([...picks.buy, ...picks.sell].some((x) => group(classes, x, next) === g), tag + ' nobody to check: ' + g);
  for (const [side, x] of Object.entries(picks).flatMap(([s, list]) => list.map((x) => [s, x]))) {
    await p.evaluate((id) => inspect(assets[id]), x.id);
    await p.waitForSelector('dialog .profileNav');
    await p.waitForTimeout(300);
    const built = flat(await p.innerText('dialog .built')), c = eligible(x,side) && calls.find((q) => q.side === side && q.pos === group(classes, x, next));
    if (side !== 'none' && !eligible(x,side)) assert(built.includes('Depends on including picks'), tag + built);
    if (c) assert(built.includes(`returned ${usd(c.returned)} on ${usd(c.ktc)}`), tag + side + built);
    else assert(!built.includes('returned $'), tag + built);
    // When players like him usually cost most and least, if five of six offseasons agree.
    const own = classes.get([x.n, x.p, x.o].join()), came = own?.cls || own?.entry;
    const best = came && when.best[x.p][next - came <= 3 ? '1-3' : next - came <= 6 ? '4-6' : '7+'];
    assert.equal(built.includes('KTC timing.'), !!best && best[3] >= when.years - 1, tag + x.n + built);
    if (built.includes('KTC timing.')) assert(built.includes((best[0] < best[1] ? -best[2] + '% less' : Math.round(100 / (1 + best[2] / 100) - 100) + '% more')), tag + built);
    if (c && side === 'buy') await check('dialog', 'player');
    await p.evaluate(() => sheet.close());
    await p.waitForFunction(() => !location.hash.includes('/profile/') && document.querySelector('main').ariaBusy !== 'true');
  }

  // Your team: every sell or target with a big gap carries its record.
  await p.goto(base + 'insights/team');
  await p.waitForSelector('.action-plan');
  await p.evaluate(() => document.querySelectorAll('.plan-more').forEach(x => x.open = true));
  const cards = await p.locator('.player-call').evaluateAll((list) => list.map((a) => {
    const x = assets[+a.querySelector('button').dataset.do.split(':')[1]];
    return { players: ktcPricer(assets.filter(a => a.p !== 'PICK'), modelDollars)(x.k), text: a.innerText.replace(/\s+/g, ' '), n: x.n, o: x.o, p: x.p, ours: x.value, ktc: x.value - x.edge };
  }));
  assert(cards.length);
  for (const x of cards) {
    const side = Math.max(x.ours, x.ktc) < 50 ? '' : x.ours >= 1.2 * x.ktc ? 'buy' : x.ktc >= 1.2 * x.ours ? 'sell' : '';
    const c = eligible(x,side) && calls.find((q) => q.side === side && q.pos === group(classes, x, next));
    const says = { trust: `Desk’s call held up historically, ${c?.right} of 5 years.`, ktc: 'KTC has done better on these.', mixed: 'Promising, not proven.', even: 'No clear edge on these.', few: 'Too few to judge.' };
    assert.deepEqual(Object.values(says).filter((t) => x.text.includes(t)), c ? [says[c.status]] : [], tag + x.text);
  }
  await check('.action-plan', 'team');
  assert.deepEqual(errors, [], tag);
  await p.close();
}

// Nothing else on the page may depend on the record, and the record may not depend on this week's prices.
async function without(b, league, blocked) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.clock.setFixedTime(new Date(require('../ktc-redux/insights-'+league+'.json').built + 'T12:00Z'));
  await p.route(`**/${blocked}-*.json*`, (r) => r.abort());
  await p.goto(`${DESK_URL}dynasty/?league=${league}#insights`);
  await p.waitForSelector('.leads');
  const record = blocked === 'dynasty/versus';
  // Old prices keep the history and drop the names.
  if (!record) {
    await p.waitForSelector('.when .moved', { state: 'attached' });
    assert.equal(await p.locator('.when .moved [data-do^="player:"]').count(), 0);
  }
  assert.equal(await p.locator('.us-ktc').count(), record ? 0 : 1);
  assert.equal(await p.locator('.us-ktc .swaps article').count(), 0);
  assert.equal(await p.locator('.stars-depth').count(), record ? 1 : 0);
  if (record) {
    await p.goto(`${DESK_URL}dynasty/?league=${league}#insights/positions/RB`);
    await p.waitForSelector('#curves .gaps');
    assert.equal(await p.locator('#curves .group small').count(), 0);
    await p.goto(`${DESK_URL}dynasty/?league=${league}#insights/team`);
    await p.waitForSelector('.player-call', {state:'attached'});
  }
  assert(!/NaN|undefined|Update unavailable/.test(await p.innerText('main')));
  await p.close();
}

(async () => {
  const b = await chromium.launch();
  for (const league of ['sf', '1qb']) {
    for (const [theme, width] of [['light', 390], ['dark', 390], ['light', 1280]]) await run(b, league, theme, width);
    for (const blocked of ['dynasty/versus', 'ktc-redux/values']) await without(b, league, blocked);
  }
  await b.close();
  // One league can have nobody who qualifies. If neither does, check the feed by hand.
  assert(examples, 'no trades today in either league');
  console.log('Us or KTC ok');
})().catch((e) => { console.error(e); process.exit(1); });

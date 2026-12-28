// Serve the hub at DESK_URL. Exercise the real league loader, signals,
// calculator, counters and filters. Pin the clock to the release under test.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function test(browser, lg, width) {
  const theme = width === 390 ? 'dark' : 'light';
  const p = await browser.newPage({viewport:{width,height:844},isMobile:width === 390});
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  const { built, market } = require('../ktc-redux/insights-' + lg + '.json');
  const now = Date.parse(built) + 43200000;
  await p.clock.setFixedTime(new Date(now));
  p.setDefaultTimeout(14000);
  const base = (process.env.DESK_URL || 'http://127.0.0.1:8000/') + 'dynasty/?league=' + lg + '&theme=' + theme + '#';
  async function audit(view) {
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), view);
    assert.doesNotMatch(await p.innerText('main'), /NaN|undefined|Infinity|Update unavailable/);
    if (process.env.SHOTS)
      await p.screenshot({path:process.env.SHOTS + '/' + lg + '-' + width + '-' + view + '.png'});
  }
  await p.goto(base + 'insights/signals');
  await p.waitForSelector('.ts-board');
  await audit('signals');
  const cases = await p.evaluate(async () => {
    const { check, evaluate, decision } = await import('./resale.mjs');
    const before = JSON.stringify(data.assets);
    const all = [...document.querySelectorAll('.ts-board [data-do^="offer:"]')];
    const cases = all.map(node => {
      const ids = node.dataset.do.split(':').slice(1).map(Number);
      const [a,b,c,d] = ids.map(id => assets[id]), l = [a,c].filter(Boolean), r = [b,d].filter(Boolean);
      const v = check(l,r);
      if (!Number.isFinite(v.us) || Math.abs(v.play + v.theirs - v.us - v.them) > 1e-6 ||
          Math.abs((v.received - v.sent) / 1.08 - v.resale) > 1e-6 ||
          Math.abs(v.play + v.resale - v.us) > 1e-6) throw Error('Bad settlement ' + node.innerText);
      const rows = node.closest('article, .ts-change').querySelectorAll('.plan-scenarios td');
      if ([v.hold,v.otherHold,v.us,v.them].some((amt,i) => edgeCash(amt) !== rows[i]?.textContent))
        throw Error('Displayed amount differs from trade calculator for ' + node.textContent);
      return { ids, name:node.textContent, ...v };
    });
    if (JSON.stringify(data.assets) !== before) throw Error('Mutated the price board');
    if (cases.length) {
      const [i,j] = cases[0].ids;
      for (const change of [{signalRelease:false},{comparable:false},{years:[2028]},{evidence:[]}])
        if (!evaluate({...data,...change}, [assets[i]], [assets[j]], 10, 10).reason) throw Error('Stale estimate');
      if (!evaluate(data,[assets[i],assets[i]],[assets[j]],10,10).reason) throw Error('Duplicate');
    }
    if (decision(20, 15, -3, 2).label !== 'Gain → loss' ||
        decision(-3, -5, 25, 20).label !== 'Loss → gain' ||
        decision(100, 32, 10, 78).label !== 'Gain → close call' ||
        decision(100, 32, -.04, 78).label !== 'Gain → even') throw Error('Changed-call logic');
    return cases;
  });
  if (built === '2026-12-27' && market === '2026-12-24') {
    const row = text => cases.find(c => c.name.includes(text));
    if (lg === '1qb') {
      const x = row('3.07* → Brock Purdy');
      assert(Math.abs(x.us - 14.93154) < .001 && x.own.close && x.error > 78 && x.picks > 9);
      assert(Math.abs(row('McMillan + Luther').us + 13.03392) < .001);
      assert.match(await p.locator('.ts-plan').first().textContent(), /Gain → close call[\s\S]*Concepcion Jr. → Brock Purdy/);
      assert.match(await p.innerText('.ts-package'), /Gain → loss/);
    } else {
      assert(Math.abs(row('Rashee Rice → Kyren').us - 135.64822) < .001);
      assert.match(await p.locator('.ts-plan').first().textContent(), /Partner gain disappears[\s\S]*Brenton Strange → 2028/);
    }
  }
  for (const v of cases.filter(x => x.ids.length === 4).slice(0,2).concat(cases.filter(x => x.ids.length === 2).slice(0,1))) {
    const deal = '[data-do="offer:' + v.ids.join(':') + '"]';
    await p.locator(deal).first().evaluate(b => b.click());
    await p.waitForSelector('.calc .exit-card');
    assert.deepEqual(await p.evaluate(() => [...selected].sort()), v.ids.slice().sort());
    assert.equal(await p.innerText('.calc .exit-math span:last-child strong'), await p.evaluate(n => edgeCash(n),v.us));
    await audit('calc');
    await p.click('[data-do=counter]');
    await p.waitForSelector('.counter');
    assert.match(await p.innerText('.counter'), /Sell after 2027/);
    await p.click('[data-do=original]');
    await p.goto(base + 'insights/signals');
    await p.waitForSelector('.ts-board');
  }
  await p.goto(base + 'trades/finder');
  await p.waitForSelector('#horizon');
  assert.equal(await p.inputValue('#horizon'),'recommended');
  if (built === '2026-12-27' && market === '2026-12-24') {
    const prior = await p.evaluate(async () => {
      const { check } = await import('./resale.mjs');
      const offer = data.finder.find(r=>key==='sf' ? r.receive==='Jared Goff' && r.send.includes('whiteclawbrando') :
        r.receive==='Brock Purdy' && r.send==='KC Concepcion Jr.');
      const a = assets.find(p => p.o===me && p.n===offer.send);
      const b = assets.find(p => data.teams[p.o]===offer.partner && p.n===offer.receive);
      const v = check([a],[b]);
      return [v.own.label,Math.round(v.hold),Math.round(v.us)];
    });
    assert.deepEqual(prior, lg==='sf' ? ['Gain → loss',85,-27] : ['Gain → close call',157,18]);
  }
  await p.selectOption('#horizon','sale');
  assert.match(await p.innerText('.finder-tools'),/Both gain after resale/);
  await p.uncheck('#both');
  await p.waitForSelector('.deal');
  await audit('finder');
  const sorted = await p.evaluate(async () => {
    const {check} = await import('./resale.mjs');
    let last = Infinity;
    return [...document.querySelectorAll('.deal')].every(b => {
      const r = data.finder[Number(b.dataset.do.split(':')[1])];
      const send = assets.find(a => a.o === me && a.n === r.send);
      const get = assets.find(a => data.teams[a.o] === r.partner && a.n === r.receive);
      const v = check([send],[get]);
      const ok = v.us <= last && b.innerText.includes(edgeCash(v.us));
      last = v.us;
      return ok;
    });
  });
  assert(sorted);
  await p.locator('.deal').first().click();
  await p.waitForSelector('.calc .exit-card');
  await p.goBack();
  await p.waitForSelector('.deal');
  assert.equal(await p.inputValue('#horizon'),'sale');
  // Current recommendations may contain no inexpensive player. Exercise the
  // low-price path on a manual offer and verify both sides use one sale.
  const low = await p.evaluate(async () => {
    const { priceCheck } = await import('./gap-check.mjs');
    const { check } = await import('./resale.mjs');
    const { forecastExit } = await import('./resale-forecast.mjs');
    const quote = a => priceCheck(assets, a)?.nfl;
    const a = assets.find(p => p.o === me && quote(p) < 50);
    const b = assets.find(p => p.o !== me && quote(p) >= 50);
    if (!a || !b) return null;
    const v = check([a],[b]);
    const price = p => forecastExit(key, p, quote(p));
    if (!v.cheap || v.error !== null || v.sent !== price(a) || v.received !== price(b) ||
        Math.abs(v.play + v.theirs - v.us - v.them) > 1e-6) throw Error('Bad low-price resale');
    data.tools.loadDeal([a.n,b.n]);
    go('trades');
    return edgeCash((price(b) - price(a)) / 1.08);
  });
  if (low !== null) {
    await p.waitForSelector('.calc .exit-card');
    assert.equal(await p.innerText('.calc .exit-math span:nth-child(2) strong'), low);
    assert.match(await p.innerText('.calc .exit-note'), /Under \$50/);
    await audit('manual resale');
    await p.goBack();
    await p.waitForSelector('.deal');
  }
  await p.clock.setFixedTime(new Date(now + 10*86400000));
  await p.reload();
  await p.waitForSelector('.deal');
  assert.equal(await p.locator('#horizon option[value=sale]').count(),0);
  assert.match(await p.innerText('.deals'),/Resale unavailable/);
  assert.deepEqual(errors,[]);
  await p.close();
  console.log(lg,width,cases.length,'offers checked');
}
(async () => {
  const browser = await chromium.launch({args:['--no-sandbox']});
  try {
    for (const lg of ['1qb','sf']) for (const width of [390,1280]) await test(browser,lg,width);
  } finally { await browser.close(); }
})().catch(e => { console.error(e);process.exitCode=1; });

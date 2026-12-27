// Run against the served release. Use the same clock for real and stale snapshots.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
async function run(browser, league, width) {
  const p = await browser.newPage({viewport:{width,height:844}, isMobile:width < 600});
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const report = require('../ktc-redux/trades-' + league + '.json');
  const stamp = Date.parse(report.built) + 43200000;
  await p.clock.setFixedTime(new Date(stamp));
  p.setDefaultTimeout(15000);
  const root = (process.env.DESK_URL || 'http://127.0.0.1:8000/') + 'dynasty/?league=' + league + '#';
  await p.goto(root + 'insights/team');
  await p.waitForSelector('.outlook');
  const priorities = await p.evaluate(() => starterProfile());
  assert.deepEqual(priorities, report.plan.needs);
  const isSF = league === 'sf';
  const pinned = report.built === '2026-12-27' && report.market === '2026-12-24';
  if (pinned) {
    const lead = priorities[0];
    assert.equal(lead.pos, isSF ? 'QB' : 'RB');
    assert.equal(lead.rank, isSF ? 10 : 11);
    assert.equal(lead.gap, isSF ? 202.30 : 330.78);
    if (!isSF) assert.deepEqual(lead.slots.map(s => s.rank), [12,7]);
  }
  const ideas = p.locator('.package-idea');
  if (pinned) assert.equal(await ideas.count(), isSF ? 0 : 3);
  if (await ideas.count()) {
    const summary = p.locator('.package-ideas summary');
    if (pinned && !isSF) assert.match(await summary.innerText(), /RB \/ QB/);
    await summary.click();
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const tests = await p.evaluate(async () => {
      const {check} = await import('./resale.mjs');
      return [...document.querySelectorAll('.package-idea')].map(node => {
        const ids = node.querySelector('button').dataset.do.split(':').slice(1).map(Number);
        const [a,b,c,d] = ids.map(i=>assets[i]), left=[a,c], right=[b,d];
        const swap = compare(left,right,b.o), v=check(left,right,swap);
        const {t1,t2} = swap.ktc;
        const gains = [v.hold,v.otherHold,v.us,v.them];
        const values = [...node.querySelectorAll('td')].map(td => td.textContent);
        const fit = fitForTrade(left,right);
        return {ids, gains, relief:fit.relief, focus:fit.focus, names:[a.n,c.n,b.n,d.n],
          correct:gains.every((n,i) => edgeCash(n)===values[i]),
          balanced:Math.min(t1,t2) >= Math.round(Math.max(t1,t2)*(1-data.haircut)),
          healthy:[a,b,c,d].every(x=>!x.s && !x.flag && !x.provisional && !x.check)};
      });
    });
    for (const [i,t] of tests.entries()) {
      assert(t.healthy && t.correct && t.balanced && Math.min(...t.gains) >= 1);
      assert(t.relief > 0 && (!i || tests[i-1].relief >= t.relief));
    }
    if (pinned && !isSF) {
      assert.equal(tests[0].focus,'RB');
      assert.deepEqual(tests[0].names, ['Matthew Golden','Eli Raridon','Christian McCaffrey','Sam LaPorta']);
      assert.deepEqual(tests[0].gains.map(Math.round),[218,63,50,5]);
    }
    await ideas.first().locator('button').click();
    await p.waitForSelector('.calc .exit-card');
    assert.deepEqual(await p.evaluate(() => [...selected]),tests[0].ids);
    assert((await p.innerText('.calc')).includes('Starter gaps shrink'));
  }
  await p.goto(root + 'trades/finder');
  await p.waitForSelector('#horizon');
  await p.uncheck('#both');
  await p.waitForSelector('.deal');
  const order = await p.evaluate(async () => {
    const {check,recommendation} = await import('./resale.mjs');
    const shown = [...document.querySelectorAll('.deal')].map(n=> Number(n.dataset.do.slice(5)));
    const scores = data.finder.map((r,index) => {
      const a = assets.find(p=>p.o===me && p.n===r.send);
      const b = assets.find(p=>p.p===r.pos && data.teams[p.o]===r.partner && p.n===r.receive);
      const fit = fitForTrade([a],[b]), v=check([a],[b]);
      const ok = r.give >= Math.round(r.get*(1-data.haircut));
      const tier = [a,b].some(p => p.s || p.flag || p.provisional) ? 6 : recommendation(v,ok,v.hold,v.otherHold);
      return {index,tier,relief:fit.relief,hold:v.hold};
    });
    const expected = scores.sort((a,b)=>a.tier-b.tier || b.relief-a.relief || b.hold-a.hold);
    return {first:shown[0],expected:expected[0].index,shown:shown.map(i=>expected.findIndex(r=>r.index===i))};
  });
  assert.equal(order.first,order.expected);
  assert.deepEqual(order.shown,order.shown.slice().sort((a,b)=>a-b));
  await p.clock.setFixedTime(new Date(stamp + 10*86400000));
  await p.goto(root + 'insights/team');
  await p.waitForSelector('.outlook');
  assert.equal(await ideas.count(),0);
  assert.deepEqual(errors,[]);
  console.log(league,width,'starter gaps, packages, finder order and stale checks passed');
  await p.close();
}
(async () => {
  const browser = await chromium.launch();
  try { for (const lg of ['1qb','sf']) for (const width of [390,1280]) await run(browser,lg,width); }
  finally { await browser.close(); }
})().catch(e => {console.error(e);process.exit(1);});

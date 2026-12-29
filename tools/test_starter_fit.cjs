// Serve the release at DESK_URL. Check the default order independently of the
// recommendation helper, and age the same data to exercise stale-result guards.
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
  assert.doesNotMatch(await p.innerText('.action-plan'), /Schedule test|Current → test/);
  assert.deepEqual(await p.evaluate(() => [0, .662, -.662, .0001, -.0001, .999, 1].map(edgeCash)),
    ['$0', '+$0.66', '−$0.66', '+<$0.01', '−<$0.01', '+<$1', '+$1']);
  const priorities = await p.evaluate(() => starterProfile());
  assert.deepEqual(priorities, report.plan.needs);
  const isSF = league === 'sf';
  const pinned = report.built === '2026-12-27' && report.market === '2026-12-24';
  if (pinned) {
    const lead = priorities[0];
    assert.equal(lead.pos, isSF ? 'QB' : 'RB');
    assert.equal(lead.rank, isSF ? 10 : 11);
    assert.equal(lead.gap, isSF ? 200.62 : 334.11);
    if (!isSF) assert.deepEqual(lead.slots.map(s => s.rank), [12,7]);
  }
  const expected = await p.evaluate(() => {
    const all = [];
    for (const t of data.plan.packages) {
      const left = t.out.map(i=>assets[i]), right = t.into.map(i=>assets[i]);
      const c = compare(left, right, right[0].o), { t1,t2 } = c.ktc;
      if (Math.abs(c.mine*37 - t.gain) > .005001) throw Error('Package uses stale lineup values');
      if (![...left,...right].every(x=>(!x.s && !x.check || x.tradeIR) && !x.flag && !x.provisional && x.k > 0 && x.t)) continue;
      if (Math.min(t1,t2) < Math.round(Math.max(t1,t2)*(1-data.haircut)) || Math.min(c.mine,c.theirs)*37 < 1) continue;
      all.push({ids:[t.out[0],t.into[0],t.out[1],t.into[1]], amount:c.mine*37, asset:Math.round(100*(c.r-c.g))/100, prize:t.prize});
    }
    const best = all.filter(t=>t.prize.us>=1 && t.prize.them>=1).sort((a,b)=>b.prize.us-a.prize.us)[0];
    const shown = all.sort((a,b)=>b.amount-a.amount || b.asset-a.asset).slice(0,3);
    if (best && !shown.includes(best)) shown.push(best);
    return shown;
  });
  const ideas = p.locator('.package-idea');
  assert.equal(await ideas.count(),expected.length);
  if (pinned) assert(expected.length > 0);
  const checks = await p.evaluate(async () => {
    const { prizeCheck } = await import('./resale-view.mjs');
    const { recommendation } = await import('./resale.mjs');
    const sample = { us:3, them:2, se:.8, otherSe:1.3, finish:2, weekly:-1, tail:2 };
    const html = prizeCheck([{prize:sample}]);
    const bad = [null,{...sample,se:-1},{...sample,otherSe:Infinity},{...sample,tail:1},{...sample,us:NaN}];
    return {
      valid: html.includes(edgeCash(sample.us)) && html.includes(cash(sample.se)),
      rejected: bad.every(prize => !prizeCheck([{prize}])),
      tiers: [[true,1,1],[true,.999,30],[false,2,2],[true,3,.999],[false,3,-2],[true,NaN,2]]
        .map(args=>recommendation(...args)),
      offers: [...document.querySelectorAll('.swap-card')].map(node=>{
        const [a,b] = node.querySelector('button').dataset.do.split(':').slice(1).map(Number);
        const offer = data.plan.offers.find(t=>t.out===a && t.into===b);
        const v = data.finder[offer.index].prize;
        return node.querySelector('.prize-check summary')?.textContent.includes(edgeCash(v.us)) &&
          node.querySelector('.prize-check')?.textContent.includes(edgeCash(v.them));
      }),
    };
  });
  assert(checks.valid && checks.rejected && checks.offers.every(Boolean));
  assert.deepEqual(checks.tiers,[0,3,1,1,2,3]);
  if (expected.length) {
    await p.locator('.package-ideas > summary').click();
    await p.locator('.package-idea .prize-check summary').first().click();
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const tests = await p.evaluate(async () => {
      const {check} = await import('./resale.mjs');
      return [...document.querySelectorAll('.package-idea')].map(node => {
        const ids = node.querySelector('button').dataset.do.split(':').slice(1).map(Number);
        const [a,b,c,d] = ids.map(i=>assets[i]), left=[a,c], right=[b,d];
        const swap = compare(left,right,b.o), v=check(left,right,swap);
        const {t1,t2} = swap.ktc;
        const gains = [v.hold,v.otherHold,v.us,v.them];
        const values = [...node.querySelectorAll('.plan-scenarios td')].map(td => td.textContent);
        const fit = fitForTrade(left,right);
        return {ids, gains, relief:fit.relief, focus:fit.focus, names:[a.n,c.n,b.n,d.n],
          correct:gains.every((n,i) => edgeCash(n)===values[i]),
          prize:node.querySelector('.prize-check')?.textContent,
          balanced:Math.min(t1,t2) >= Math.round(Math.max(t1,t2)*(1-data.haircut)),
          healthy:[a,b,c,d].every(x=>(!x.s && !x.check || x.tradeIR) && !x.flag && !x.provisional)};
      });
    });
    for (const [i,t] of tests.entries()) {
      assert(t.healthy && t.correct && t.balanced && Math.min(...t.gains.slice(0,2)) >= 1);
      assert.deepEqual(t.ids,expected[i].ids);
      const {us,them,se,otherSe} = expected[i].prize;
      const fields = await p.evaluate(([a,b,c,d])=>[edgeCash(a),edgeCash(b),cash(c),cash(d)],[us,them,se,otherSe]);
      assert(fields.every(value=>t.prize.includes(value)));
    }
    if (pinned) {
      assert(tests.some(t => t.gains[2] < 1 || t.gains[3] < 1), 'resale must not veto a mutual lineup gain');
      const headline = await p.innerText('.outlook');
      assert.match(headline,isSF ? /Darnold \+ Cyrus Allen[\s\S]*Partner −\$167[\s\S]*Partner −\$47/ : /Golden \+ Terrance Ferguson IR[\s\S]*Partner −\$3[\s\S]*Partner −\$32/);
      assert.match(await p.innerText('.package-ideas > summary'), /#3/);
    }
    await ideas.first().locator('button').click();
    await p.waitForSelector('.calc .exit-card');
    assert.deepEqual(await p.evaluate(() => [...selected]),tests[0].ids);
    assert((await p.innerText('.calc')).includes('Starter gaps'));
  }
  await p.goto(root + 'trades/finder');
  await p.waitForSelector('#horizon');
  await p.uncheck('#both');
  await p.waitForSelector('.deal');
  await p.locator('.prize-check summary').click();
  const order = await p.evaluate(() => {
    const shown = [...document.querySelectorAll('.deal')].map(n=> Number(n.dataset.do.slice(5)));
    const scores = data.finder.map((r,index) => {
      const a = assets.find(p=>p.o===me && p.n===r.send);
      const b = assets.find(p=>p.p===r.pos && data.teams[p.o]===r.partner && p.n===r.receive);
      if (!a || !b) throw Error('Unmatched Finder assets');
      const v = compare([a],[b],b.o);
      // The export rounds each side to 0.01 value points. Check both
      // the first year and discounted total for every candidate.
      const expected = [r.first[0], r.first[1], r.mine, r.other];
      const live = [v.ownSeasons[0], v.otherSeasons[0], v.mine, v.theirs];
      if (!live.every((x,i) => Math.abs(x - expected[i]) <= .005001))
        throw Error('Finder uses stale lineup values for ' + r.send + ' → ' + r.receive);
      if ((a.check && !a.tradeIR) || (b.check && !b.tradeIR) || r.get < r.floor) return;
      const tier = [a,b].some(p => (p.s && p.s !== 'IR') || p.flag || p.provisional) ? 4 : v.mine*37 < 1 ? 3 :
        Number(r.give < Math.round(r.get*(1-data.haircut))) + Number(v.theirs*37 < 1);
      const reasons = [
        [a,b].some(x=>x.s && x.s!=='IR') && 'Check status',
        (a.provisional || b.provisional) && 'Provisional projection',
        (a.flag || b.flag) && 'Review RB flag',
        r.give < Math.round(r.get*(1-data.haircut)) && 'Below their KTC limit',
        v.mine*37 < 1 && 'You gain less than $1',
        v.theirs*37 < 1 && 'Partner gains less than $1',
      ].filter(Boolean);
      const card = document.querySelector('.deal[data-do="deal:' + index + '"]');
      if (card && reasons.some(text => !card.textContent.includes(text))) throw Error('Missing caution for ' + r.send);
      return {index,tier,hold:v.mine,asset:Math.round(100*(b.value-a.value)),mine:r.mine};
    }).filter(Boolean);
    const expected = scores.sort((a,b)=>a.tier-b.tier || b.hold-a.hold || b.asset-a.asset || b.mine-a.mine);
    const detail = document.querySelector('.prize-check').innerText;
    return {shown,expected:expected.slice(0,shown.length).map(x=>x.index),
      amounts:shown.every(i=>detail.includes(edgeCash(data.finder[i].prize.us))),
      width:document.documentElement.scrollWidth <= innerWidth};
  });
  assert.deepEqual(order.shown,order.expected);
  assert(order.amounts && order.width);
  await p.selectOption('#horizon','prize');
  const simOrder = await p.evaluate(() => {
    const shown = [...document.querySelectorAll('.deal')].map(n=>Number(n.dataset.do.slice(5)));
    const scores = data.finder.map((r,index)=>{
      const a = assets.find(p=>p.o===me && p.n===r.send);
      const b = assets.find(p=>p.p===r.pos && data.teams[p.o]===r.partner && p.n===r.receive);
      if (!a || !b || (a.check && !a.tradeIR) || (b.check && !b.tradeIR) || r.get < r.floor) return;
      const tier = [a,b].some(p => (p.s && p.s !== 'IR') || p.flag || p.provisional) ? 4 : r.prize.us < 1 ? 3 :
        Number(r.give < Math.round(r.get*(1-data.haircut))) + Number(r.prize.them < 1);
      return {index,tier,us:r.prize.us,asset:Math.round(100*(b.value-a.value)),mine:r.mine};
    }).filter(Boolean).sort((a,b)=>a.tier-b.tier || b.us-a.us || b.asset-a.asset || b.mine-a.mine);
    const values = [...document.querySelectorAll('.deals tbody tr')].every((tr,i)=>{
      const v = data.finder[shown[i]].prize;
      return tr.cells[2].firstChild.textContent===edgeCash(v.us) && tr.cells[3].firstChild.textContent===edgeCash(v.them);
    });
    return {shown,expected:scores.slice(0,shown.length).map(x=>x.index),values};
  });
  assert.deepEqual(simOrder.shown,simOrder.expected);
  assert(simOrder.values);
  await p.selectOption('#horizon','recommended');
  assert.equal(await p.inputValue('#horizon'),'recommended');
  await p.evaluate(()=>{ data.plan.prizes.method = 'old'; render(); });
  assert.equal(await p.locator('.prize-check, #horizon [value="prize"]').count(),0);
  await p.clock.setFixedTime(new Date(stamp + 10*86400000));
  await p.goto(root + 'insights/team');
  await p.waitForSelector('.outlook');
  assert.equal(await ideas.count(),0);
  assert.equal(await p.locator('.prize-check').count(),0);
  assert.deepEqual(errors,[]);
  console.log(league,width,'starter gaps, package gains, finder order and paired scenarios passed');
  await p.close();
}
(async () => {
  const browser = await chromium.launch();
  try { for (const lg of ['1qb','sf']) for (const width of [390,1280]) await run(browser,lg,width); }
  finally { await browser.close(); }
})().catch(e => {console.error(e);process.exit(1);});

// Run under Playwright against a local hub. Pin the test clock to the release, then age it.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = process.env.DESK_URL || 'http://127.0.0.1:8000/';
(async () => {
  const browser = await chromium.launch({args: ['--no-sandbox']});
  try {
    for (const lg of ['1qb','sf']) for (const width of [390,1280]) {
      const review = require('../ktc-redux/insights-' + lg + '.json');
      const p = await browser.newPage({viewport:{width,height:844}, isMobile:width===390, hasTouch:width===390});
      const errors = [];
      p.setDefaultTimeout(16000);
      p.on('pageerror', e => errors.push(e.message));
      p.on('response', r => { if (r.status() === 404) errors.push(r.url()); });
      const clock = Date.parse(review.built) + 43200000;
      await p.clock.setFixedTime(new Date(clock));
      const url = root + 'dynasty/?league=' + lg + '&theme=' + (width===390?'dark':'light') + '#insights/signals';
      await p.goto(url);
      await p.locator('.ts-board').waitFor();
      const actions = await p.locator('.ts-board [data-do^="offer:"]').evaluateAll(xs => xs.map(x => x.dataset.do));
      assert.equal(new Set(actions).size, actions.length, 'duplicate trade terms');
      assert(await p.evaluate(() => document.body.scrollHeight < innerHeight * 2.4));
      const test = await p.evaluate(async () => {
        const {classify} = await import('./trade-signals.mjs');
        const a = {nfl:100,pos:100,ours:80}, b = {nfl:100,pos:120,ours:144};
        const kinds = [b, {...b,ours:130}, {...b,pos:100}, {...b,nfl:84}, {...b,nfl:85}, {...b,ours:NaN}, null]
          .map(x => classify(a,x) || '-');
        const actual = [...document.querySelectorAll('.trade-signals article')].map(node => {
          const [i,j,...picks] = node.querySelector('[data-do^="offer:"]').dataset.do.split(':').slice(1).map(Number);
          const [a,b,x,y] = [i,j,...picks].map(k => assets[k]);
          const left = [a,x].filter(Boolean), right = [b,y].filter(Boolean);
          const v = compare(left,right,b.o);
          if (a.o!==me || b.o===me || b.o==null || a.check || b.check || !a.reviewed || !b.reviewed ||
              a.provisional || b.provisional || a.flag==='high' || b.flag==='high' || v.mine*37 < 1) throw Error('unsafe pairing');
          if (picks.length && (x.o!==me || y.o!==b.o || v.theirs*37<1 ||
              Math.min(v.ktc.t1,v.ktc.t2)<Math.round((1-data.haircut)*Math.max(v.ktc.t1,v.ktc.t2)))) throw Error('bad adjustment');
          const pool = assets.filter(c => c.p!=='PICK' && c.t && c.k>0);
          const rate = g => add(g,c => c.value)/add(g,c => c.k**1.9);
          const posRate = v => rate(pool.filter(c => c.p===v.p));
          const x1 = posRate(a), x2 = posRate(b);
          const z1 = a.k**1.9, z2 = b.k**1.9;
          if (Math.min(z1,z2)*rate(pool)<50 || Math.min(z1,z2)<.85*Math.max(z1,z2)) throw Error('outside band');
          const tilt = x2>=1.2*x1, player = x1*z1>=1.2*a.value && b.value>=1.2*x2*z2;
          if ((!tilt && !player) || node.dataset.kind!==(tilt && player?'both':tilt?'position':'player')) throw Error('wrong classification');
          const delta = node.querySelector('.plan-scenarios tbody tr').textContent;
          if (!node.closest('details:not([open])') && (v.theirs*37 < 1 ||
              Math.min(v.ktc.t1,v.ktc.t2)<Math.round((1-data.haircut)*Math.max(v.ktc.t1,v.ktc.t2)))) throw Error('one-sided swap featured');
          if (![v.mine,v.theirs].every(n => delta.includes(edgeCash(n*37)))) throw Error('wrong lineup');
          return {i,j,picks,kind:node.dataset.kind};
        });
        return {kinds,actual};
      });
      assert.deepEqual(test.kinds,['both','position','player','-','both','-','-']);
      if (review.built==='2026-12-27' && review.market==='2026-12-24') {
        assert.equal(test.actual.filter(v => v.kind==='both').length,lg==='sf'?1:6);
        assert.equal(test.actual.filter(v => v.picks.length).length,lg==='sf'?0:1);
        assert.match(await p.locator('.ts-board').innerText(), lg==='sf'?/No signal swap works for both teams/: /Luther Burden III \+ 2027 3\.07\* → Brock Purdy \+ 2027 2.10/);
      }
      assert.equal(await p.locator('#ts-proof').isVisible(),false);
      await p.getByText('Position and player signals',{exact:true}).click();
      for (const dest of ['players','positions','swaps']) await p.locator('#ts-'+dest).waitFor();
      await p.locator('summary').filter({hasText:'Backtest'}).click();
      const study = await p.locator('#ts-proof').innerText();
      assert.match(study,lg==='sf'?/\+\$82/:/\+\$73/);
      assert.match(study,lg==='sf'?/−\$9/:/−\$15/);
      await p.evaluate(() => document.querySelectorAll('.trade-signals details').forEach(x => x.open=true));
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (test.actual.length) {
        const first = test.actual[0];
        await p.locator('.trade-signals article [data-do^="offer:"]').first().click();
        await p.locator('.offerPart').first().waitFor();
        assert.deepEqual(await p.evaluate(() => [...selected].sort()), [first.i,first.j,...first.picks].sort());
        assert.equal(await p.locator('.offerPart').count(),2+first.picks.length);
        await p.goBack();
        await p.locator('.ts-board').waitFor();
        await p.evaluate(i => {assets[i].check = 'Review';render();}, first.i);
        assert.equal(await p.locator('.trade-signals [data-do^="offer:'+first.i+':"]').count(),0);
      }
      await p.goto(url.split('#')[0]+'#insights');
      await p.locator('a[href="#insights/signals"]').first().click();
      await p.locator('.ts-board').waitFor();
      await p.clock.setFixedTime(new Date(clock + 10*86400000));
      await p.reload();
      await p.getByText(/Roster signals paused/).waitFor();
      assert.equal(await p.locator('[data-do^="offer:"]').count(),0);
      await p.clock.setFixedTime(new Date(clock));
      await p.route('**/basis-'+lg+'.json*', r => r.fulfill({json:{...require('../ktc-redux/basis-'+lg+'.json'),review:'stale'}}));
      await p.reload();
      await p.getByText(/Roster signals paused/).waitFor();
      assert.equal(await p.locator('[data-do^="offer:"]').count(),0);
      assert(await p.locator('#ts-proof').isVisible());
      assert.deepEqual(errors,[]);
      console.log(lg,width,'signals, calculator and stale safeguards passed');
      await p.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1);});

// Run against the same local preview as test_desk.cjs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const base = process.env.DESK_URL || 'http://127.0.0.1:8000/';
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const league of ['sf', '1qb']) for (const width of [320,390,1280]) {
      const p = await browser.newPage({viewport: {width, height: 844}, isMobile: width<600, hasTouch: width<600});
      p.setDefaultTimeout(7000);
      const errors = [];
      p.on('popup', () => errors.push('new tab'));
      p.on('pageerror', e => errors.push(e.message));
      const url = base+'dynasty/?league='+league+'&theme=dark#insights';
      const values = require('../ktc-redux/values-'+league+'.json');
      const {plan, comparisons} = require('../ktc-redux/trades-'+league+'.json');
      const raw = require('../dynasty/mature-'+league+'.json');
      const {leads} = require('../dynasty/research-'+league+'.json');
      await p.clock.setFixedTime(new Date(require('../ktc-redux/insights-'+league+'.json').built + 'T12:00Z'));
      const screen = async (layer) => {
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),layer);
        assert.equal(await p.getAttribute('html','data-theme'),'dark');
        if (process.env.EXPLICIT_SHOTS)
          await p.screenshot({fullPage:true,path:path.join(process.env.EXPLICIT_SHOTS,league+'-'+layer+'-'+width+'.png')});
      };
      const requests = [];
      p.on('request', r => requests.push(new URL(r.url())));
      await p.goto(url);
      const cards = p.locator('.signal');
      await p.locator('.watch').waitFor();
      await screen('market');
      const clean = async sel => assert.doesNotMatch(await p.locator(sel).innerText(),
        /NaN|undefined|Infinity|\b(residual|decision guard|dated forecast|paid over)\b/i);
      await clean('main');
      const version = requests.find(r => r.pathname.endsWith('/app.js')).search;
      assert.match(version, /^\?v=[0-9a-f]{16}$/);
      for (const file of ['lineup.js','finder.js','insights.mjs','insights.css','history.mjs','assessment.mjs',
        ...['research','mature','insights','values','desk'].map(f => f+'-'+league+'.json')]) {
        assert.equal(requests.find(r => r.pathname.endsWith('/'+file))?.search, version, file);
      }
      const sf = league === 'sf';
      assert.deepEqual(await cards.evaluateAll(a => a.map(c => c.dataset.topic)),
        sf ? ['D','TE','depth'] : ['depth','QB','G','swap']);
      assert.equal(await p.locator('.signal:visible').count(), sf ? 0 : 1);
      assert.equal(await p.locator('.macro-call, .signals > :not(article)').count(), 0);
      // Only Us or KTC suggests trades here. test_versus.cjs checks each one.
      assert.equal(await p.locator('[data-do^="offer:"]:not(.us-ktc *)').count(),0);
      await p.locator('.watch > summary').click();
      await screen('watch');
      await clean('main');
      const receiver = p.locator('[data-topic="depth"]');
      if (sf) {
        const pool = values.assets.filter(a=>a.k>0 && a.t);
        const prices = pool.map(a=>Math.round(((a.extra||0)+a.t.reduce((x,y)=>x+y,0))*3700)/100);
        const rate = prices.reduce((x,y)=>x+y,0)/pool.reduce((x,y)=>x+y.k**1.9,0);
        const ranked = values.assets.filter(a=>a.p==='WR' && a.k>0).sort((a,b)=>b.k-a.k).slice(12,24);
        const fair = ranked.reduce((x,y)=>x+rate*y.k**1.9-Math.round(((y.extra||0)+y.t.reduce((s,t)=>s+t,0))*3700)/100,0)/12;
        assert((await receiver.locator('h2').innerText()).includes('WR13–24 $'+Math.round(fair)));
        assert.match(await receiver.locator('.study-count').innerText(), /WR13–24 did \$5 better/);
      } else {
        assert.match(await receiver.locator('h2').innerText(), /WRs ranked 13th or lower returned \$132 less/);
      }
      await p.locator('.quotes summary').click();
      assert.match(await p.locator('.quotes').innerText(), /2029/);
      await screen('prices-by-rank');
      const rankGap = await p.evaluate(() => {
        const wr = assets.filter(a => a.p==='WR' && a.k>0).sort((a,b) => b.k - a.k)
          .slice(12,24).filter(a => a.edge != null);
        return edgeCash(add(wr,a => a.edge) / wr.length);
      });
      assert.equal(await p.locator('.quotes tbody').first().locator('tr').nth(2).locator('td').nth(1).innerText(),rankGap);
      for (const lead of leads) {
        const c = p.locator('[data-topic="'+lead.id+'"]');
        assert.equal(await c.locator('summary').innerText(),'Evidence');
        assert.equal(await c.locator(':scope > p').count(),2);
        const group = raw.groups[lead.id];
        if (lead.id!=='depth') assert((await c.locator('h2').innerText()).includes('$'+Math.abs(group.halfedge)));
        await c.locator('summary').click();
        const text = await c.innerText();
        assert(text.includes(group.winPct+'% of'));
        if (lead.id==='depth') {
          assert.match(text, /Rookies did/);
          if (sf) {
            assert.match(text, /our average price with KTC \$, which includes its star premium/);
            assert.match(text, /WRs ranked 13th or lower did \$32 worse/);
          } else {
            assert.match(text, /\$448 forecast, \$610 earned, \$725 paid/);
            assert.match(text, /top 12 could have come out ahead/);
          }
        }
        await c.locator('summary').click();
      }
      await p.locator('a[href="#insights/team"]').first().click();
      await p.waitForSelector('.action-plan');
      await screen('team');
      await clean('.action-plan');
      for (const [i,t] of plan.offers.entries()) {
        const article = p.locator('.swap-card').filter({ has:p.locator('[data-do="offer:'+t.out+':'+t.into+'"]') });
        const amounts = await article.locator('.plan-scenarios td').allTextContents();
        const expected = await p.evaluate(async ([out,into]) => {
          const {check} = await import('./resale.mjs');
          const v = check([assets[out]],[assets[into]]);
          return [v.hold,v.otherHold,v.us,v.them].map(edgeCash);
        }, [t.out,t.into]);
        assert.deepEqual(amounts,expected);
        const n = a=>Math.abs(a)<.5?'Even':'$'+Math.round(Math.abs(a))+(a>0?' more':' less');
        assert.deepEqual(await article.locator('.returns b').allTextContents(),[t.net,t.gain,t.partner].map(n));
        assert.deepEqual(await article.locator('.runway').first().locator('b').allTextContents(),t.annual.map(n));
      }
      assert.equal(await p.locator('.player-call').count(),plan.sell.length+plan.targets.length);
      assert.equal(await p.locator('.swap-card').count(),plan.offers.length);
      assert.deepEqual(await p.locator('.holdings b').allTextContents(),
        ['total','starters','bench','picks'].map(x=>'$'+Math.round(plan.portfolio[x][0]).toLocaleString('en-US')));
      for (const t of plan.offers) {
        await p.goto(url+'/team');
        const id = 'offer:'+t.out+':'+t.into;
        const r = comparisons[t.index];
        assert.equal(r.send, values.assets[t.out].n);
        assert.equal(r.receive, values.assets[t.into].n);
        assert.equal(values.assets[t.out].o,values.me);
        await p.locator('[data-do="'+id+'"]').click();
        await p.waitForFunction(() => location.hash==='#trades' && !document.querySelector('main[aria-busy=true]'));
        assert.deepEqual(await p.evaluate(() => [...selected]),[t.out,t.into]);
        assert.equal(await p.evaluate(() => partner),values.assets[t.into].o);
      }
      // A mismatched release must leave research readable and the plan closed.
      await p.route('**/trades-'+league+'.json*', r => r.fulfill({json:{league,run:'old'}}));
      await p.goto(url);
      await p.reload();
      await p.locator('.watch').waitFor();
      await p.locator('a[href="#insights/team"]').first().click();
      await p.getByText(/Your team is paused/).waitFor();
      assert.equal(await p.locator('[data-do^="offer:"]').count(),0);
      // A late medical or model hold overrides even an otherwise matching offer.
      await p.unroute('**/trades-'+league+'.json*');
      const report = require('../ktc-redux/insights-'+league+'.json');
      const checks = {...report.checks, [plan.offers[0].into]: 'Review starting role'};
      await p.route('**/insights-'+league+'.json*', r => r.fulfill({json:{...report, checks}}));
      await p.reload();
      await p.getByText(/Your team is paused/).waitFor();
      assert.equal(await p.locator('.swap-card, .player-call').count(),0);
      // An out-of-step weekly run cannot supply a current WR premium.
      // Keep the selected league's reviewed comparison and its exact scope.
      if (sf) {
        await p.route('**/desk-sf.json?v=*', r => r.fulfill({json:{league, failed:true}}));
        await p.goto(url);
        await p.reload();
        await p.locator('.watch > summary').click();
        assert.match(await receiver.locator('h2').innerText(), /WRs ranked 13th or lower returned \$32 less/);
        await receiver.locator('summary').click();
        assert.match(await receiver.innerText(), /Current WR quotes are unavailable/);
        assert.equal(await p.locator('.quotes').count(), 0);
      }
      assert.deepEqual(errors,[]);
      console.log(league,width,'two layers, same-tab offers and stale guard passed');
      await p.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});

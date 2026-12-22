// Run against the same local preview as test_desk.cjs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const base = process.env.DESK_URL || 'http://127.0.0.1:8000/';
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const league of ['sf', '1qb']) for (const width of [390,1280]) {
      const p = await browser.newPage({viewport: {width, height: 844}, isMobile: width===390, hasTouch: width===390});
      p.setDefaultTimeout(7000);
      const errors = [];
      p.on('popup', () => errors.push('new tab'));
      p.on('pageerror', e => errors.push(e.message));
      const url = base+'dynasty/?league='+league+'&theme=dark#insights';
      const values = require('../ktc-redux/values-'+league+'.json');
      const {plan, comparisons} = require('../ktc-redux/trades-'+league+'.json');
      const raw = require('../dynasty/mature-'+league+'.json');
      const {leads} = require('../dynasty/research-'+league+'.json');
      const screen = async (layer) => {
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.equal(await p.getAttribute('html','data-theme'),'dark');
        if (process.env.EXPLICIT_SHOTS)
          await p.screenshot({fullPage:true,path:path.join(process.env.EXPLICIT_SHOTS,league+'-'+layer+'-'+width+'.png')});
      };
      await p.goto(url);
      const cards = p.locator('.signal');
      await cards.first().waitFor();
      await screen('market');
      const clean = async sel => assert.doesNotMatch(await p.locator(sel).innerText(),
        /[−+]\$|\b(lifetime|close|residual|decision guard|dated forecast|paid over)\b/i);
      await clean('main');
      if (league === '1qb') {
        assert.match(await cards.first().innerText(), /\$448 forecast, \$610 earned, \$725 paid/);
        assert.match(await cards.first().innerText(), /top 12 could have come out ahead/);
      }
      assert.equal(await p.locator('.macro-call').count(),Number(league==='sf'));
      if (league==='sf') {
        const pool = values.assets.filter(a=>a.k>0 && a.t);
        const prices = pool.map(a=>Math.round(((a.extra||0)+a.t.reduce((x,y)=>x+y,0))*3700)/100);
        const rate = prices.reduce((x,y)=>x+y,0)/pool.reduce((x,y)=>x+y.k,0);
        const ranked = values.assets.filter(a=>a.p==='WR' && a.k>0).sort((a,b)=>b.k-a.k).slice(12,24);
        const fair = rate*ranked.reduce((x,y)=>x+y.gap,0)/12;
        const c = p.locator('.macro-call');
        assert((await c.innerText()).includes('$'+Math.round(Math.abs(fair))));
        await c.locator('summary').click();
        assert.match(await c.innerText(), /usual quote.*to dollars/);
      }
      assert.equal(await p.locator('[data-do^="offer:"]').count(),0);
      await cards.first().locator('summary').first().click();
      assert.match(await cards.first().innerText(), /Rookies did/);
      await p.locator('.quotes summary').click();
      assert.match(await p.locator('.quotes').innerText(), /2029/);
      for (const [i, lead] of leads.entries()) {
        await cards.nth(i).locator('summary').last().click();
        assert((await cards.nth(i).innerText()).includes(raw.groups[lead.id].winPct+'% of'));
      }
      await p.locator('a[href="#insights/team"]').first().click();
      await p.waitForSelector('.action-plan');
      await screen('team');
      await clean('.action-plan');
      for (const [i,t] of plan.offers.entries()) {
        const article = p.locator('.swap-card').nth(i);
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
      await p.route('**/trades-'+league+'.json', r => r.fulfill({json:{league,run:'old'}}));
      await p.goto(url);
      await p.reload();
      await cards.first().waitFor();
      await p.locator('a[href="#insights/team"]').first().click();
      await p.getByText(/Your team is paused/).waitFor();
      assert.equal(await p.locator('[data-do^="offer:"]').count(),0);
      // A late medical or model hold overrides even an otherwise matching offer.
      await p.unroute('**/trades-'+league+'.json');
      const report = require('../ktc-redux/insights-'+league+'.json');
      const checks = {...report.checks, [plan.offers[0].into]: 'Review starting role'};
      await p.route('**/insights-'+league+'.json', r => r.fulfill({json:{...report, checks}}));
      await p.reload();
      await p.getByText(/Your team is paused/).waitFor();
      assert.equal(await p.locator('.swap-card, .player-call').count(),0);
      assert.deepEqual(errors,[]);
      console.log(league,width,'two layers, same-tab offers and stale guard passed');
      await p.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});

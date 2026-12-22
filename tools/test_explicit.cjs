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
      await p.goto(url);
      const cards = p.locator('.signal');
      await cards.first().waitFor();
      assert.equal(await p.getAttribute('html','data-theme'),'dark');
      const raw = require('../dynasty/mature-'+league+'.json');
      const values = require('../ktc-redux/values-'+league+'.json');
      const first = cards.first();
      await first.locator('.breakdown:not(.ideas) summary').click();
      assert.match(await first.innerText(), /Rookies returned/);
      await p.locator('.quotes summary').click();
      assert.match(await p.locator('.quotes').innerText(), /2029/);
      const offers = [];
      for (const card of await cards.all()) {
        await card.locator('.ideas summary').click();
        const code = (await card.locator('[data-do^="fit:"]').getAttribute('data-do')).split(':')[1];
        assert((await card.innerText()).includes(raw.groups[code].winPct+'% of'));
        const offer = card.locator('[data-do^="offer:"]').first();
        offers.push(await offer.getAttribute('data-do'));
      }
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.EXPLICIT_SHOTS)
        await p.screenshot({fullPage:true,path:path.join(process.env.EXPLICIT_SHOTS,league+'-'+width+'.png')});
      for (const [i,id] of offers.entries()) {
        if (i) {
          await p.goto(url);
          await cards.nth(i).locator('.ideas summary').click();
        }
        await cards.nth(i).locator('[data-do="'+id+'"]').click();
        await p.waitForFunction(() => location.hash==='#trades' && !document.querySelector('main[aria-busy=true]'));
        const [a,b] = id.split(':').slice(1).map(Number);
        assert.equal(values.assets[a].o,values.me);
        assert.deepEqual(await p.evaluate(() => [...selected]),[a,b]);
        assert.equal(await p.evaluate(() => partner),values.assets[b].o);
      }
      await p.route('**/trades-'+league+'.json', r => r.fulfill({json:{league,run:'old'}}));
      await p.goto(url);
      await p.reload();
      await first.waitFor();
      assert.equal(await p.locator('[data-do^="offer:"]').count(),0);
      assert.deepEqual(errors,[]);
      console.log(league,width,'same-tab examples and stale guard passed');
      await p.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});

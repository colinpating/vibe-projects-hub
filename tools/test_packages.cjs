// Serve the Pages root at DESK_URL. Use the release date so the stale-data
// check stays reproducible even when the weekly export ages out.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const base = process.env.DESK_URL || 'http://127.0.0.1:8000/';

async function run(browser, league, width) {
  const theme = width < 600 ? 'dark' : 'light';
  const p = await browser.newPage({viewport:{width,height:844}, isMobile:width<600, hasTouch:width<600});
  const errors = [];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(base.startsWith('https:') ? 90000 : 10000);
  const params = '?league='+league+'&theme='+theme;
  const {plan,recent,built,market,comparisons} = require('../ktc-redux/trades-'+league+'.json');
  const {assets,me} = require('../ktc-redux/values-'+league+'.json');
  const deals = plan.uneven.concat(plan.packages);
  const pinned = built==='2026-12-27' && market==='2026-12-24';
  const sf = league === 'sf';
  const stamp = Date.parse(built) + 43200000;
  await p.clock.setFixedTime(new Date(stamp));
  const legacy = async (hash, destination, wait) => {
    await p.goto(base+'ktc-redux/'+params+'#'+hash);
    await p.waitForURL('**/dynasty/*#trades'+destination);
    await p.waitForSelector(wait);
    assert.equal(await p.evaluate(()=>key),league);
    assert.equal(await p.getAttribute('html','data-theme'),theme);
  };
  const audit = async () => {
    assert.doesNotMatch(await p.innerText('main'), /NaN|undefined|Update unavailable/);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  };
  await legacy('tfWrap','/packages','#package-shape');
  const totals = () => p.locator('.deal-total b').evaluate(e=>e.textContent.match(/\d+/g).map(Number));
  const ids = () => p.locator('[data-do^="package:"]').evaluateAll(bs=>bs.map(b=>Number(b.dataset.do.split(':')[1])));
  const all = [];
  const lead = xs => xs.slice().sort((a,b)=>assets[b].k-assets[a].k || a-b)[0];
  const groups = new Set();
  const pages = Math.max(1,await p.locator('#jump option').count());
  for (let i=0; i<pages; ++i) {
    if (i) await p.selectOption('#jump',String(i));
    const cards = await p.locator('.deal-card').evaluateAll(ns=>ns.map(n =>
      [...n.querySelectorAll('[data-do^="package:"]')].map(b=>Number(b.dataset.do.split(':')[1]))));
    for (const card of cards) {
      const pair = j => [lead(deals[j].out),lead(deals[j].into)].join('/');
      const group = pair(card[0]);
      assert(!groups.has(group));
      groups.add(group);
      for (const j of card) {
        assert.equal(pair(j),group);
        assert(deals[j].gain<=deals[card[0]].gain);
        all.push(j);
      }
    }
    await audit();
  }
  assert.deepEqual(all.sort((a,b)=>a-b),deals.map((_,i)=>i));
  assert.deepEqual(await totals(),[groups.size,deals.length]);
  if (pinned) assert.deepEqual(await totals(),sf ? [31,43] : [96,183]);
  for (const shape of ['12','21','22']) {
    await p.selectOption('#package-shape',shape);
    const matches = t => ''+t.out.length+t.into.length===shape;
    assert.equal((await totals())[1],deals.filter(matches).length);
    assert((await ids()).every(i=>matches(deals[i])));
  }
  await p.click('[data-do="reset-packages"]');
  await p.selectOption('#package-test','prize');
  const mutual = t => Math.min(t.prize.us,t.prize.them)>=1;
  assert.equal((await totals())[1],deals.filter(mutual).length);
  await p.selectOption('#package-sort','prize');
  if ((await ids()).length) assert.equal(deals[(await ids())[0]].prize.us,
    Math.max(...deals.filter(mutual).map(t=>t.prize.us)));
  await p.selectOption('#package-test','all');
  const agreement = (await totals())[1];
  if (pinned) assert.equal(agreement,sf ? 1 : 16);
  assert((await p.locator('.deal-meta').allTextContents()).every(t=>t.includes('Both gain in all three')));
  await p.click('[data-do="reset-packages"]');
  if (plan.uneven.length) {
    const candidate = plan.uneven[0], target = candidate.into[0], a = assets[target];
    await p.selectOption('#package-team',String(a.o));
    assert.equal((await totals())[1],deals.filter(t=>assets[t.into[0]].o===a.o).length);
    await p.click('[data-do="target"]');
    await p.fill('#target',a.n.split(' (')[0]);
    await p.click('[data-pin="'+target+'"]');
    assert.equal((await totals())[1],deals.filter(t=>t.into.includes(target)).length);
    await p.click('[data-do="tradePos:'+a.p+'"]');
    assert((await ids()).includes(0));
    await p.click('[data-do="reset-packages"]');
  }
  const alt = p.locator('.more-deals').first();
  if (await alt.count()) {
    await alt.locator('> summary').click();
    const btn = alt.locator('[data-do^="package:"]').first();
    const i = Number((await btn.getAttribute('data-do')).split(':')[1]);
    const expected = deals[i];
    await btn.click();
    await p.waitForSelector('.calc');
    assert.deepEqual(await p.evaluate(()=>[partner,[...selected]]),
      [assets[expected.into[0]].o,expected.out.concat(expected.into)]);
    assert(Math.abs(await p.evaluate(()=>37*compare().mine)-expected.gain)<.00501);
    await p.click('[data-do=counter]');
    await p.waitForSelector('.counter');
    await p.locator('[data-do=original]').first().click();
    await p.waitForSelector('.calc');
    await p.goBack();
    await p.waitForSelector('.more-deals[open]');
    assert(await btn.isVisible());
    await audit();
  } else if (pinned) assert.fail('Missing expandable alternatives');
  await legacy('rtWrap','/recent','.recent');
  assert.equal(await p.locator('.recent .deal-card').count(),recent.length);
  const count = await p.locator('.recent .deal-review:visible').count();
  if (pinned) assert.equal(count,sf ? 11 : 9);
  if (count < recent.length) assert.match(await p.innerText('.recent'),/No verdict/);
  if (count) {
    await p.locator('.recent summary').first().click();
    assert.equal(await p.locator('.recent details[open] tbody tr').count(),5);
  }
  await audit();
  await p.click('[data-do=my-trades]');
  assert.equal(await p.locator('.recent .deal-card').count(),recent.filter(t=>t.teams.includes(me)).length);
  await legacy('trade','','.calc');
  await p.click('[href="#trades/finder"]');
  await p.waitForSelector('#horizon');
  assert.equal(await p.evaluate(()=>data.finder.length),comparisons.length);
  await p.clock.setFixedTime(new Date(stamp+10*86400000));
  await p.click('[href="#trades/packages"]');
  await p.getByText(/Package search is paused/).first().waitFor();
  assert.deepEqual(await ids(),[]);
  assert.deepEqual(errors,[]);
  await p.close();
  console.log(league,width,deals.length,'offers',groups.size,'groups',agreement,'agree',count,'of',recent.length,'repriced');
}

(async()=>{
  const browser=await chromium.launch();
  try {
    for (const width of [390,1280]) for (const league of ['sf','1qb']) await run(browser,league,width);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

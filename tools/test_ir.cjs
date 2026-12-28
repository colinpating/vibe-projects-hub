// Run against DESK_URL after copying both league exports.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const base = process.env.DESK_URL || 'http://127.0.0.1:8000/';

async function run(browser, league, width) {
  const p = await browser.newPage({viewport:{width,height:844}, isMobile:width<600, hasTouch:width<600});
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.setDefaultTimeout(base.startsWith('https:') ? 90000 : 12000);
  const root = base + 'dynasty/?league=' + league + '&theme=' + (width<600?'dark':'light') + '#trades/';
  const {plan,built,market,comparisons,rosters} = require('../ktc-redux/trades-'+league+'.json');
  const {assets} = require('../ktc-redux/values-'+league+'.json');
  const offers = plan.uneven.concat(plan.packages);
  const withIR = offers.filter(t => [...t.out,...t.into].some(i=>assets[i].s==='IR'));
  const singles = comparisons.filter(t=>t.status.includes('IR'));
  const pinned = built==='2026-12-27' && market==='2026-12-24';
  const total = async () => Number((await p.innerText('.deal-total')).match(/(\d+) offers?/)[1]);
  const check = async selector => {
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const tags = await p.locator(selector+' .ir').allTextContents();
    const stamp = await p.evaluate(date => shortDate(date),rosters);
    assert(tags.length && tags.every(t => t.includes(stamp)));
  };
  await p.clock.setFixedTime(new Date(built+'T12:00Z'));
  await p.goto(root+'packages/ir/all');
  await p.waitForSelector('#reserve');
  assert.equal(await p.inputValue('#reserve'),'ir');
  assert.equal(await p.inputValue('#package-test'),'all');
  if (pinned) assert.equal(await total(),league==='sf'?0:9);
  await p.selectOption('#package-test','');
  assert.equal(await total(),withIR.length);
  await p.selectOption('#reserve','no-ir');
  assert.equal(await total(),offers.length-withIR.length);
  assert.equal(await p.locator('.package-row .ir').count(),0);
  await p.click('[data-do="reset-packages"]');
  assert.equal(await total(),offers.length);
  await p.selectOption('#reserve','ir');
  if (withIR.length) {
    await check('.package-row');
    const bad = await p.evaluate(()=>[...document.querySelectorAll('.package-row')].some(el=>{
      const i = Number(el.querySelector('button').dataset.do.split(':')[1]);
      const t = data.plan.uneven.concat(data.plan.packages)[i];
      const marked = [...t.out,...t.into].map(j=>assets[j]).filter(a=>a.s==='IR');
      return !marked.length || marked.length!==el.querySelectorAll('.ir').length ||
        marked.some(a=>!a.tradeIR || !el.textContent.includes(a.n));
    }));
    assert(!bad);
    await p.locator('.package-row button').first().click();
    await p.waitForSelector('.calc');
    await check('.calc');
    await p.click('[data-do="counter"]');
    await p.waitForSelector('.counter');
    await check('.counter');
    await p.locator('[data-do="original"]').first().click();
    await p.goBack();
    await p.waitForSelector('#reserve');
    assert.equal(await p.inputValue('#reserve'),'ir');
    assert.equal(await total(),withIR.length);
  }
  await p.goto(root+'finder/ir');
  await p.waitForSelector('#both');
  assert.equal(await p.isChecked('#both'),false);
  if (singles.length) {
    await check('.deals');
    assert(await p.evaluate(()=>[...document.querySelectorAll('.deal')].every(el=>el.querySelector('.ir'))));
    const target = singles.find(r=>r.receive==='Jeremiyah Love') || singles[0];
    const player = target.status[1]==='IR' ? target.receive : target.send;
    await p.click('[data-do="target"]');
    await p.fill('#target',player);
    await p.locator('[data-pin]').filter({hasText:player}).first().click();
    await check('.deals');
    assert.doesNotMatch(await p.innerText('main'),/Suggestions paused|No automatic offers/);
    // Another warning or mismatched status must not inherit a stale IR exception.
    assert(await p.evaluate(()=>{
      const a = resolveAsset(state.target);
      if (!finderAsset(a) || !a.tradeIR) return false;
      a.check='Separate role review';
      render();
      return !finderAsset(a) && !document.querySelector('.deal');
    }));
  }
  assert.deepEqual(errors,[]);
  console.log(league,width,withIR.length,'IR packages and',singles.length,'comparisons. Filters, warnings and reviews passed');
  await p.close();
}

(async()=>{
  const b = await chromium.launch();
  try {
    for (const width of [390,1280]) for (const league of ['1qb','sf']) await run(b,league,width);
  } finally {await b.close();}
})().catch(e=>{ console.error(e); process.exitCode=1; });

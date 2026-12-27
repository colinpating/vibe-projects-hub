// Run against the Pages root at DESK_URL. Optional AXE_PATH and SHOTS.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { DESK_URL = 'http://127.0.0.1:8000/', AXE_PATH, SHOTS } = process.env;

async function check(browser, key, theme, width) {
  const tag = [key, theme, width].join('-');
  const league = '?league=' + key + '&theme=' + theme;
  const { assets, me, teams } = require('../ktc-redux/values-' + key + '.json');
  const picks = assets.filter(p => p.generic);
  const mine = picks.filter(p => p.o === me);
  const traded = picks.find(p => p.o !== p.frm);
  const year = traded.season;
  const quote = p => '$' + Math.round(Math.round(3700 * (p.t.reduce((s,t) => s+t,0) + p.extra)) / 100);
  const phone = width === 390;
  const p = await browser.newPage({ viewport: {width, height: 844}, isMobile: phone, hasTouch: phone });
  const errors = [];
  p.setDefaultTimeout(9000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const open = async route => {
    await p.goto(DESK_URL + 'dynasty/' + league + '#' + route);
    await p.waitForFunction(route => location.hash === '#' + route &&
      document.querySelector('main').ariaBusy === 'false' && page === route.split('/')[0], route);
  };
  async function inspect(view, selector = 'main') {
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.getAttribute('html', 'data-theme'), theme);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width, view);
    assert.doesNotMatch(await p.innerText(selector), /NaN|undefined|Update unavailable/);
    if (SHOTS) await p.screenshot({path: SHOTS + '/' + tag + '-future-' + view + '.png'});
    if (AXE_PATH) {
      if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({path: AXE_PATH});
      const problems = await p.evaluate(async selector => (await axe.run(document.querySelector(selector), {
        runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']
      })).violations.map(x => [x.id, x.nodes[0].target, x.nodes[0].failureSummary]), selector);
      assert.deepEqual(problems, [], tag + ' ' + view + JSON.stringify(problems));
    }
  }

  await open('draft/mine/' + year);
  assert.equal(await p.locator('.picks button').count(), mine.length);
  assert.match(await p.innerText('main'), /Generic-class estimate/);
  assert.equal(await p.locator('[href^="#league/order"]').count(), 0);
  await inspect('mine');
  const pick = mine[0];
  await p.click('.picks [data-do="player:' + assets.indexOf(pick) + '"]');
  await p.waitForSelector('dialog[open] #career');
  assert((await p.innerText('dialog')).includes(quote(pick)));
  assert.match(await p.innerText('dialog'), /2032–33/);
  assert.equal(await p.locator('#pick-odds').count(), 0);
  await inspect('sheet', 'dialog');
  await p.keyboard.press('Escape');
  await p.click('[href="#draft/values/' + year + '"]');
  await p.waitForSelector('[data-do="yr:' + year + '"][aria-pressed=true]');
  assert.match(await p.innerText('main'), /through 2033/);
  assert.equal(await p.locator('main > table tbody tr').count(), 12);
  await inspect('tiers');

  await open('players');
  await p.click('[data-do="pos:PICK"]');
  await p.fill('#find', String(year));
  assert.match(await p.innerText('#results .count'), /60 picks/);
  await p.selectOption('#o', String(traded.o));
  await inspect('players');
  const id = assets.indexOf(traded);
  await p.click('.identity[data-do="player:' + id + '"]');
  await p.waitForSelector('dialog[open] #career');
  const detail = await p.innerText('dialog');
  assert(detail.includes(teams[traded.o]) && detail.includes(teams[traded.frm]) && detail.includes(quote(traded)));
  await p.click('dialog [data-do="start:' + id + '"]');
  await p.waitForSelector('.calc');
  assert((await p.innerText('.calc')).includes(quote(traded)));
  await inspect('trade');
  await open('trades/finder');
  await p.uncheck('#both');
  await p.click('[data-do=target]');
  await p.fill('#target', String(year));
  assert.equal(await p.locator('[data-pin]').count(), picks.length);
  const offer = require('../ktc-redux/trades-' + key + '.json').comparisons.find(r => r.send.startsWith(String(year)));
  const target = assets.find(a => a.o === me && a.n === offer?.send) || pick;
  await p.click('[data-pin="' + assets.indexOf(target) + '"]');
  await inspect('finder');
  if (offer) {
    await p.locator('.deal').first().click();
    await p.waitForSelector('.calc');
    assert((await p.innerText('.calc')).includes(quote(target)));
  }
  await open('league/teams');
  await p.click('.portfolio-team[data-do="team:' + traded.o + '"]');
  await p.click('.asset-groups details:last-child summary');
  await p.click('[data-do="right:' + id + '"]');
  await p.waitForSelector('#career');
  assert((await p.innerText('dialog')).includes(quote(traded)));
  await p.goto(DESK_URL + 'maxpf/' + league);
  await p.waitForSelector('#next-you .sub');
  assert((await p.innerText('#next-you')).includes(year + ' picks'));
  await inspect('maxpf', '#next-you');
  await p.goto(DESK_URL + 'ktc-redux/' + league);
  await p.selectOption('#pkPair','1');
  assert((await p.innerText('#pkV')).includes(String(year)));
  await p.locator('#pkT summary').first().click();
  assert((await p.innerText('#pkT')).includes(String(year)));
  await p.locator('#pickCard').scrollIntoViewIfNeeded();
  await inspect('redux', '#pickCard');
  await p.fill('#q', String(year));
  await p.waitForSelector('#lbd tr');
  assert.match(await p.innerText('#lbd'), /Generic-class estimate/);
  assert.deepEqual(errors, []);
  await p.close();
  console.log(tag, picks.length, 'third-draft rights, ownership, timing and prices checked');
}

(async () => {
  const browser = await chromium.launch({args:['--no-sandbox']});
  try {
    for (const width of [390,1280]) for (const theme of ['dark','light'])
      for (const key of ['sf','1qb']) await check(browser, key, theme, width);
  } finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode = 1;});

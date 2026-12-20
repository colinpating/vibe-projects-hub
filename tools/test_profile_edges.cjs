const assert = require('node:assert/strict'),
  { chromium } = require('playwright');
const base = process.env.DESK_URL + 'dynasty/?league=sf';
const errors = [];
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) errors.push(m.text());
    });
    const go = async (route) => {
      await p.goto(base + '#' + route);
      await p.waitForSelector('dialog.playerResearch');
    };
    for (const id of ['d2008-33', 'd2021-5', 'b2028-wr-jeremiahmcclellan', 'b2029-wr-jalenlott']) {
      await go('players/profile/' + id + '/college');
      assert(!/NaN|undefined/.test(await p.innerText('dialog')));
      await p.setViewportSize({ width: 844, height: 390 });
      await p.waitForTimeout(90);
      await p.setViewportSize({ width: 320, height: 600 });
      await p.waitForTimeout(90);
      assert(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      await p.click('[data-pane=value]');
      await p.waitForSelector('.pair');
      if (id.startsWith('b')) assert((await p.innerText('dialog')).includes('No draft price'));
      console.log(id, 'passed');
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(base + '#trades');
    await p.click('[data-do=example]');
    await p.waitForSelector('.piece');
    await p.click('[data-do^=remove]');
    const offer = () => p.evaluate(() => [partner, [...selected]]);
    const deal = await offer();
    await p.click('.piece');
    await p.waitForSelector('[data-pane=college]');
    await p.reload();
    await p.waitForSelector('[data-pane=college]');
    assert.deepEqual(await offer(), deal);
    await p.goBack();
    await p.waitForSelector('.piece');
    assert.deepEqual(await offer(), deal);
    await p.click('.piece');
    await p.waitForSelector('[data-pane=college]');
    await p.evaluate(() => {
      const s = history.state;
      s.desk.pieces[0][1] = 99;
      history.replaceState(s, '');
    });
    await p.reload();
    await p.waitForSelector('[data-pane=college]');
    assert.equal((await offer())[1].length, 0);
    assert((await p.innerText('main')).includes('Rosters changed'));
    console.log('Reload, Back and stale ownership passed');
    await p.route('**/profiles/rb-2025.json', async (r) => {
      const res = await r.fetch();
      const obj = await res.json();
      obj.rev = 'old';
      await r.fulfill({ response: res, json: obj });
    });
    await p.goto(base + '#players/profile/d2025-6/college');
    await p.reload();
    await p.waitForSelector('dialog[open]');
    await p.waitForFunction(() => document.querySelector('dialog').innerText.includes('don’t match'));
    assert(!(await p.locator('#agePlot').count()));
    await p.unroute('**/profiles/rb-2025.json');
    console.log('Bad revision rejected');
    await p.goto(base + '#rb-model-notes');
    await p.waitForURL('**/nfl-prospect-model/**#rb-model-notes');
    await p.waitForSelector('#rb-model-notes');
    console.log('Old model route passed');
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();

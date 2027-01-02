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
    // Dismiss a profile after changing leagues, before its new prices arrive.
    await p.goto(base + '#draft/rookies');
    await p.waitForSelector('.draftRank');
    await p.locator('.identity').first().click();
    await p.waitForSelector('dialog #format');
    const classes = '**/classes-1qb.json';
    let resume;
    const paused = new Promise(resolve => { resume = resolve; });
    await p.route(classes, async route => {
      await paused;
      await route.continue();
    });
    const pending = p.waitForRequest(classes);
    await p.selectOption('dialog #format', '1qb');
    await pending;
    assert.equal(await p.locator('dialog #format').count(), 0);
    await p.keyboard.press('Escape');
    await p.waitForURL('**#draft/rookies');
    const response = p.waitForResponse(classes);
    resume();
    await (await response).finished();
    await p.unroute(classes);
    await p.waitForSelector('main[aria-busy=false] .draftRank');
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await p.locator('dialog[open]').count(), 0);
    assert.equal(await p.inputValue('#league'), 'sf');
    const top = Math.max(...require('../nfl-prospect-model/board-sf.json').rankings.map(r => r.value));
    assert((await p.innerText('.draftRank')).includes('$' + Math.round(top)));
    if (process.env.AXE_PATH) {
      await p.addScriptTag({ path: process.env.AXE_PATH });
      const issues = await p.evaluate(async () => (await axe.run(document, {
        runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
      })).violations.map(v => [v.id, v.nodes[0].target]));
      assert.deepEqual(issues, []);
    }
    console.log('Escape while waiting on a different league passed');
    await p.goto(base + '#rb-model-notes');
    await p.waitForURL('**/nfl-prospect-model/**#rb-model-notes');
    await p.waitForSelector('#rb-model-notes');
    console.log('Old model route passed');
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();

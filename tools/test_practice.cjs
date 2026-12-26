// Practice edge cases and independent replay of the retired 78accf6 draft board.
const assert = require('node:assert/strict'),
  { chromium } = require('playwright');
const top = require('../nfl-prospect-model/board-sf.json').rankings.reduce((a, b) => (b.value > a.value ? b : a));
const failures = [];
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => failures.push(e.message));
    const root = process.env.DESK_URL + 'dynasty/?league=sf#draft/practice';
    await p.goto(root);
    await p.waitForSelector('#slot');
    for (const k of ['sf', '1qb']) {
      const other = k === 'sf' ? '1qb' : 'sf';
      const n = k === 'sf' ? 10 : 6;
      assert.equal(await p.inputValue('#slot'), String(n));
      const result = await p.evaluate(async () => {
        const { remaining, prepare } = await import('./draft.mjs');
        const list = data.board.map(([n, p, points], i) => ({ n, p, points, rank: i + 1 }));
        function old(taken) {
          return data.board
            .map(([n, p, v], i) => ({ n, p, v, i }))
            .filter((r) => r.v !== null && !taken.has(r.i))
            .sort((a, b) => b.v - a.v)
            .slice(0, 3)
            .map((t) => [t.n, t.v]);
        }
        let checked = 0;
        for (let slot = 1; slot <= 60; slot++) {
          for (const offset of [0, 1, 9, 37]) {
            const gone = new Set(Array.from({ length: slot - 1 }, (_, i) => (i + offset) % list.length));
            const rec = remaining(list, new Set([...gone].map((i) => i + 1))).map((t) => [t.n, t.points]);
            if (JSON.stringify(rec) !== JSON.stringify(old(gone))) throw Error('Practice mismatch ' + slot);
            checked++;
          }
        }
        if (remaining(list, new Set(list.filter((r) => r.points != null).map((r) => r.rank))).length)
          throw Error('Unpriced selection');
        const empty = await prepare('practice', 'synthetic', { ...data, picks: [] });
        return [checked, empty.html().includes('even if you own no picks'), data.picks.length];
      });
      assert.deepEqual(result, [240, true, k === 'sf' ? 8 : 6]);
      const unlabeled = await p.evaluate(() => data.board.findIndex((t) => t[2] === null) + 1);
      while ((await p.locator('[data-taken]').count()) < unlabeled) await p.click('#moreDraft');
      await p.locator('[data-taken="' + unlabeled + '"]').check();
      assert.match(await p.innerText('#answer'), /Restore 1/);
      assert.equal(await p.locator('#answer tr').count(), 0);
      await p.locator('[data-taken="1"]').uncheck();
      assert.match(await p.innerText('#answer'), /Jeremiah Smith/);
      await p.click('a[href="#draft/rookies"]');
      await p.waitForSelector('.draftRank');
      await p.goBack();
      await p.waitForSelector('#slot');
      assert.equal(await p.isChecked('[data-taken="1"]'), false);
      await p.selectOption('#league', other);
      await p.waitForFunction(
        (key) =>
          data.league === key &&
          document.querySelector('#slot') &&
          document.querySelector('main').ariaBusy === 'false',
        other,
      );
    }
    assert.equal(await p.isChecked('[data-taken="1"]'), false);
    await p.evaluate(() => sessionStorage.setItem('desk.practice.sf', JSON.stringify({ signature: 'old' })));
    await p.reload();
    await p.waitForSelector('#slot');
    assert(await p.isChecked('[data-taken="1"]'));
    assert.match(await p.innerText('#room'), /source changed/i);
    await p.addInitScript(() =>
      Object.defineProperty(window, 'sessionStorage', {
        get() {
          throw Error('disabled');
        },
      }),
    );
    await p.reload();
    await p.waitForSelector('#slot');
    await p.uncheck('[data-taken="1"]');
    await p.click('a[href="#draft/classes"]');
    await p.waitForSelector('#classView');
    await p.goBack();
    await p.waitForSelector('#slot');
    assert(!(await p.isChecked('[data-taken="1"]')));
    // A pending cross-league price request must never reopen a dismissed sheet.
    await p.goto(root.replace('/practice', '/rookies'));
    await p.waitForSelector('.draftRank');
    await p.locator('.identity').first().click();
    await p.waitForSelector('dialog #format');
    let release;
    const pause = new Promise((resolve) => {
      release = resolve;
    });
    await p.route('**/classes-1qb.json', async (route) => {
      await pause;
      await route.continue();
    });
    const pending = p.waitForRequest('**/classes-1qb.json');
    await p.selectOption('dialog #format', '1qb');
    await pending;
    assert.equal(await p.locator('dialog #format').count(), 0);
    await p.keyboard.press('Escape');
    await p.waitForURL('**#draft/rookies');
    release();
    await p.waitForSelector('main[aria-busy=false] .draftRank');
    await p.waitForTimeout(150);
    assert.equal(await p.locator('dialog[open]').count(), 0);
    assert.equal(await p.inputValue('#league'), 'sf');
    assert((await p.innerText('.draftRank')).includes('$' + Math.round(top.value)));
    console.log('Escape while waiting on a different league passed');
    assert.deepEqual(failures, []);
    console.log(
      '480 practice cases, 14 owned picks, none, unpriced, Back, league isolation, stale data and blocked storage passed',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

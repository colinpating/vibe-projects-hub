const { chromium } = require('playwright'),
  assert = require('assert').strict,
  fs = require('fs');
const h = __dirname + '/../',
  read = (p) => JSON.parse(fs.readFileSync(h + p)),
  base = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const errors = [];
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        isMobile: width < 500,
        hasTouch: width < 500,
      });
      page.setDefaultTimeout(9000);
      // Replay this release at its snapshot time even when testing an archived build.
      await page.clock.setFixedTime(new Date(read('maxpf/data/latest.json').generated));
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      const loads = [];
      page.on('request', (r) => {
        if (r.url().endsWith('.json')) loads.push(r.url());
      });
      await page.route(/^https:/, (r) =>
        r.fulfill({
          body: r.request().url().includes('api.github') ? '[]' : '',
          contentType: 'text/css',
        }),
      );
      await page.goto(base);
      await page.waitForSelector('a[href*="/dynasty/"]', { state: 'attached' });
      for (const [i, lg] of ['sf', '1qb'].entries()) {
        const league = read('maxpf/data/latest.json').leagues[i],
          s = read('maxpf/data/desk-' + lg + '.json'),
          d = read('ktc-redux/insights-' + lg + '.json');
        loads.length = 0;
        if (!i) await page.goto(base + 'dynasty/#/sf/insights');
        else await page.selectOption('#league', lg);
        await page.waitForSelector('article.picks');
        assert.equal(await page.locator('article').count(), 5);
        assert.equal(loads.length, 2);
        assert((await page.innerText('article.season')).includes(d.lead[1].toFixed(2)));
        const check = async (name) => {
          const o = await page.evaluate(() => document.body.scrollWidth - innerWidth);
          assert(o <= 1, name + ' overflow ' + o);
          if (!i && process.env.SCREENSHOTS)
            await page.screenshot({ path: process.env.SCREENSHOTS + '/' + name + width + '.png' });
        };
        await check('insights');
        for (let k of ['needs', 'draft', 'picks', 'qb', 'trade', 'method', 'dates']) {
          await page
            .locator('[data-info="' + k + '"]')
            .first()
            .click();
          assert(await page.isVisible('dialog'));
          await page.click('#done');
        }
        await page.click('a[href*="/insights/market"]');
        await page.waitForSelector('.marketOnly');
        assert.equal(await page.locator('article').count(), 2);
        for (const [tab, selector] of [
          ['trades', '#send'],
          ['team', '[data-h]'],
          ['draft', '#best'],
        ]) {
          await page.click('nav a[href$="/' + tab + '"]');
          await page.waitForSelector(selector);
          await check(tab);
          if (tab === 'trades') {
            assert.equal(await page.locator('#send').inputValue(), d.trade.send);
            await page.selectOption('#send', { index: 1 });
            assert(await page.locator('#target').inputValue());
          } else if (tab === 'team') {
            const r = league.next.rows[league.me];
            for (let k of ['playoffs', 'title'])
              assert((await page.innerText('#app')).includes((100 * r[k]).toFixed(1) + '%'));
            for (const n of [1, 3, 5]) {
              await page.click('[data-h="' + n + '"]');
              await page.waitForSelector('[data-h="' + n + '"][aria-pressed=true]');
            }
          } else {
            assert.equal(await page.locator('.slot').count(), s.picks.length);
            assert.equal(await page.locator('.slot').count(), league.now.mine.picks.length);
            await page.selectOption('#slot', '6');
            const board = read('nfl-prospect-model/board-' + lg + '.json').board;
            assert.equal(await page.innerText('#best'), board.slice(5).sort((a, b) => b[2] - a[2])[0][0]);
            await page.click('[data-i="0"]');
            assert(!(await page.isVisible('#best')));
            await page.click('.reset');
            await page.waitForSelector('#best');
            await page.click('.slot');
          }
        }
        await page.click('nav a[href$="/insights"]');
        await page.waitForSelector('article.picks');
        for (const [legacy, sel] of [
          ['maxpf', '#switch'],
          ['ktc-redux', '#lgs'],
          ['nfl-prospect-model', '#rookie'],
        ]) {
          await page.click('#legacy a[href*="/' + legacy + '/"]');
          await page.waitForSelector(sel + ' [aria-pressed=true]', { state: 'attached' });
          if (sel === '#rookie') {
            const fmt = i ? '1qb' : 'superflex';
            assert.equal(
              await page.getAttribute('#rookie [data-league][aria-pressed=true]', 'data-league'),
              fmt,
            );
            assert.equal(await page.evaluate(() => window.POSSTATE.lg()), fmt);
            assert.equal(
              await page.getAttribute('#rookie [data-tep][aria-pressed=true]', 'data-tep'),
              i ? 'off' : 'on',
            );
          } else assert.equal(await page.innerText(sel + ' [aria-pressed=true]'), league.name);
          const back = sel === '#rookie' ? '#desk-return' : '#desk';
          assert((await page.getAttribute(back, 'href')).includes('/' + lg + '/'));
          await page.click(back);
          await page.waitForSelector('nav');
          await page.click('nav a[href$="/insights"]');
          await page.waitForSelector('article.picks');
        }
        console.log('ok', width, lg);
      }
      await page.route('**/needs-1qb.json', async (r) => {
        let data = read('ktc-redux/needs-1qb.json');
        data.run = '2001-01-01';
        await r.fulfill({ json: data });
      });
      await page.click('nav a[href$="/team"]');
      await page.getByText(/Comparisons are paused/).waitFor();
      assert.equal(await page.locator('[data-h]').count(), 0);
      await page.route('**/desk-1qb.json', (r) =>
        r.fulfill({ json: { schema: 1, league: '1qb', failed: true } }),
      );
      await page.click('nav a[href$="/draft"]');
      await page.waitForSelector('#retry');
      assert.equal(await page.locator('.slot').count(), 0);
      await page.unroute('**/desk-1qb.json');
      await page.click('#retry');
      await page.waitForSelector('#best');
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    console.log('console', errors);
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

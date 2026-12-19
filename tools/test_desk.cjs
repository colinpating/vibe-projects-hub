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
      page.setDefaultTimeout(Number(process.env.DESK_TIMEOUT || 9000));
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
          assert.match(await page.innerText('.context'), /Data from [A-Z][a-z]{2} [0-9]{1,2}, [0-9]{4}/);
          const rawDate =
            name === 'draft'
              ? read('nfl-prospect-model/board-' + lg + '.json').snapshot + ' 12:00 UTC'
              : name === 'trades'
                ? d.market
                : s.run;
          const expected = new Date(rawDate).toLocaleDateString('en-US', {
            timeZone: 'UTC',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          });
          assert((await page.innerText('.context')).includes(expected));
          if (width === 390 && process.env.SCREENSHOTS) {
            const dir = process.env.SCREENSHOTS;
            const file = lg + '-' + name + '.png';
            fs.mkdirSync(dir + '/full', { recursive: true });
            await page.screenshot({ path: dir + '/' + file });
            // Use the full height for the second capture so the fixed phone
            // navigation sits at the bottom instead of covering a card.
            const height = await page.evaluate(() => document.documentElement.scrollHeight);
            await page.setViewportSize({ width, height });
            await page.screenshot({ path: dir + '/full/' + file });
            await page.setViewportSize({ width, height: 844 });
          }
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
          if (tab === 'draft' && read('nfl-prospect-model/board-' + lg + '.json').season !== s.season + 1) {
            assert((await page.innerText('#board-year')).includes(String(s.season + 1)));
            assert.equal(await page.locator('.slot').count(), 0);
            continue;
          }
          await page.waitForSelector(selector);
          await check(tab);
          if (tab === 'trades') {
            assert.equal(await page.locator('#send').inputValue(), d.trade.send);
            const result = await page.innerText('#app');
            for (const n of [d.trade.give, d.trade.get, d.trade.floor])
              assert(result.includes(n.toLocaleString('en-US')));
            for (const n of [d.trade.mine, d.trade.other]) assert(result.includes(n.toFixed(2)));
            assert(result.includes(Math.round(d.haircut * 100) + '%'));
            await page.selectOption('#send', { index: 1 });
            assert(await page.locator('#target').inputValue());
          } else if (tab === 'team') {
            const r = league.next.rows[league.me];
            if (s.noRookieBoard) assert((await page.innerText('#app')).includes('Rookies are excluded'));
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
          if (sel === '#lgs') {
            const rows = await page.locator('#needT tbody tr').allTextContents();
            const roles = read('ktc-redux/needs-' + lg + '.json').needs['5'].roles;
            for (const [role, add] of roles)
              assert(
                rows.some((r) => r.startsWith(role) && r.includes(add.toFixed(2))),
                role + ' mismatch',
              );
          }
          if (sel === '#switch') {
            const selectors = ['#next-you'];
            if (league.next.pending_draft_prices) {
              assert((await page.innerText('#next-tank-body')).includes(String(s.season + 2)));
              assert.equal(await page.locator('#next-tank tbody').count(), 0);
            } else selectors.push('#next-tank .yourline', '#next-tank tbody tr:first-child');
            for (const selector of selectors) {
              const txt = await page.locator(selector).first().textContent();
              for (const k of ['title', 'playoffs'])
                assert(txt.includes((s.next[k] * 100).toFixed(1) + '%'), selector + ' ' + k);
            }
          }
          const back = sel === '#rookie' ? '#desk-return' : '#desk';
          assert((await page.getAttribute(back, 'href')).includes('/' + lg + '/'));
          await page.click(back);
          await page.waitForSelector('nav');
          await page.click('nav a[href$="/insights"]');
          await page.waitForSelector('article.picks');
        }
        console.log('ok', width, lg);
      }
      // A prior class cannot supply practice choices against next year's picks.
      const season = read('maxpf/data/desk-1qb.json').season;
      await page.route('**/board-1qb.json', (r) =>
        r.fulfill({ json: { ...read('nfl-prospect-model/board-1qb.json'), season } }),
      );
      await page.click('nav a[href$="/draft"]');
      assert((await page.innerText('#board-year')).includes(String(season + 1)));
      assert.equal(await page.locator('.slot').count(), 0);
      await page.unroute('**/board-1qb.json');
      await page.route('**/needs-1qb.json', async (r) => {
        let data = read('ktc-redux/needs-1qb.json');
        data.run = new Date(Date.parse(data.run) - 7 * 86400000).toISOString();
        await r.fulfill({ json: data });
      });
      await page.click('nav a[href$="/team"]');
      await page.getByText(/Comparisons are paused/).waitFor();
      assert.equal(await page.locator('[data-h]').count(), 0);
      // A Tuesday with a new season can land before the first Wednesday report.
      await page.unroute('**/needs-1qb.json');
      await page.route('**/insights-1qb.json', (r) => {
        const old = read('ktc-redux/insights-1qb.json');
        return r.fulfill({ json: { ...old, years: old.years.map((y) => y - 1) } });
      });
      await page.click('nav a[href$="/insights"]');
      // Both the old team tab and the new insights tab can show the pause text.
      await page.locator('article.hero').waitFor();
      await page.getByText(/Comparisons are paused/).waitFor();
      assert.equal(await page.locator('article.picks').count(), 0);
      assert.equal(await page.locator('article.hero').count(), 1);
      await page.unroute('**/insights-1qb.json');
      await page.route('**/desk-1qb.json', (r) =>
        r.fulfill({ json: { schema: 1, league: '1qb', failed: true } }),
      );
      await page.click('nav a[href$="/draft"]');
      await page.waitForSelector('#retry');
      assert.equal(await page.locator('.slot').count(), 0);
      await page.unroute('**/desk-1qb.json');
      await page.click('#retry');
      if (read('nfl-prospect-model/board-1qb.json').season !== season + 1) {
        await page.waitForSelector('#board-year');
        await page.close();
        continue;
      }
      await page.waitForSelector('#best');
      await page.route('**/board-sf.json', (r) =>
        r.fulfill({
          json: {
            ...read('nfl-prospect-model/board-sf.json'),
            snapshot: new Date(Date.parse(read('maxpf/data/latest.json').generated) - 8 * 86400000)
              .toISOString()
              .slice(0, 10),
          },
        }),
      );
      await page.selectOption('#league', 'sf');
      await page.getByText(/updated separately/).waitFor();
      await page.waitForSelector('#best');
      await page.route('**/insights-sf.json', (r) => r.fulfill({ json: { schema: 0 } }));
      await page.click('nav a[href$="/insights"]');
      await page.waitForSelector('article.hero');
      await page.getByText(/Comparisons are paused/).waitFor();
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

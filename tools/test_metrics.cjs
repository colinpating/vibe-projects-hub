// Run against the paired local hub with Chromium and Playwright installed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const root = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const shots = process.env.METRIC_SCREENSHOTS;
const errors = [];
const data = (name) => JSON.parse(fs.readFileSync(__dirname + '/../ktc-redux/' + name + '.json'));
async function capture(page, name) {
  if (!shots) return;
  await page.screenshot({ path: shots + '/' + name + '-' + page.viewportSize().width + '.png' });
}
async function fits(page) {
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth + 1), 'horizontal overflow');
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
        isMobile: width < 500,
        hasTouch: width < 500,
      });
      page.setDefaultTimeout(6500);
      // For offline checks, serve the same Fontsource WOFF2s from a local cache.
      if (process.env.FONT_DIR) {
        await page.route('https://cdn.jsdelivr.net/npm/@fontsource/**', (r) =>
          r.fulfill({
            path: require('node:path').join(
              process.env.FONT_DIR,
              new URL(r.request().url()).pathname.split('/').pop(),
            ),
            headers: { 'access-control-allow-origin': '*' },
            contentType: 'font/woff2',
          }),
        );
      }
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await page.clock.setFixedTime(new Date(data('needs-sf').run));
      await page.addInitScript(() => {
        // Simulate a stale, mismatched preference saved by an older page.
        localStorage.setItem('rk-league', '1qb');
        localStorage.setItem('rk-tep', 'on');
      });
      await page.goto(root + 'nfl-prospect-model/?league=sf');
      await page.waitForSelector('#rookie .mp-entry');
      for (const [tab, pos] of [
        ['rookie', 'all'],
        ['qb', 'qb'],
        ['rb', 'rb'],
        ['prospects', 'wr'],
        ['te', 'te'],
      ]) {
        await page.click('#tab-' + tab);
        const pane = page.locator('.tabpanel:visible').filter({ has: page.locator('.money') });
        const select = pane.locator('.money-tools select');
        const check = async (key, year) => {
          const result = await page.evaluate(
            ({ key, year, pos }) => {
              const lg = key === 'sf' ? 'superflex' : '1qb',
                tep = key === 'sf' ? 'on' : 'off';
              const el = document.querySelector('[data-draw="prices-' + pos + '"]');
              const rows = (pos === 'all' ? ['qb', 'rb', 'wr', 'te'] : [pos])
                .flatMap((p) => {
                  const field = p === 'te' && key === 'sf' ? 'title_tep_superflex' : 'title_' + lg;
                  return dash
                    .data(p + '_players')
                    .data.filter((r) => r.draft_class === year && Number.isFinite(r[field]))
                    .map((r) => ({
                      name: r.player,
                      price: r[field],
                      par: r['par_' + lg],
                      id: year + '-' + r.pick,
                    }));
                })
                .sort((a, b) => b.price - a.price);
              const rendered = [...el.querySelectorAll('.mp-entry')];
              const wrong = [];
              for (const [i, node] of rendered.entries()) {
                const r = rows.find((x) => x.name === node.dataset.name);
                const vals = [...node.querySelectorAll('.mp-line > *')].map((e) => e.textContent);
                const v = window.PAYOUT_DISPLAY[key].blends[r.id];
                if (
                  r.price !== rows[i].price ||
                  vals[2] !== r.par.toFixed(1) ||
                  vals[3] !== (r.price * 100).toFixed(2) ||
                  vals[4] !== d3.format('$,.0f')(3700 * r.price) ||
                  (year === 2026 &&
                    v != null &&
                    !node.querySelector('.mp-current')?.textContent.includes(v.toFixed(1) + ' pts'))
                )
                  wrong.push(r.name);
              }
              return {
                wrong,
                first: el.querySelector('.mp-player h2').textContent === rows[0].name,
                count: rendered.length,
                controls: document.querySelector('#league').value === key && office.league === key,
                state: POSSTATE.lg() === lg && POSSTATE.tep() === tep,
              };
            },
            { key, year, pos },
          );
          assert(result.count > 0 && result.first && result.controls && result.state, JSON.stringify(result));
          assert.deepEqual(result.wrong, []);
          await fits(page);
        };
        await check('sf', 2027);
        if (pos === 'all') {
          assert.equal(await pane.locator('.mp-group:not(.mp-group-head)').count(), 7);
          for (const offset of [12, 24, 0]) {
            await pane.locator('[data-round="' + offset + '"]').click();
            assert.equal(await pane.locator('.mp-rank').first().innerText(), String(offset + 1));
            assert.equal(
              await pane.locator('.mp-player h2').innerText(),
              await pane.locator('.mp-entry').first().getAttribute('data-name'),
            );
          }
          await capture(page, 'class');
        }
        if (pos === 'rb') {
          await capture(page, 'rb');
          await pane.locator('[data-checks]').click();
          for (const lg of ['sf', '1qb', 'sf']) {
            await page.selectOption('#league', lg);
            const actual = await pane
              .locator('.mp-entry:has(.mp-flag)')
              .evaluateAll((rows) =>
                Object.fromEntries(rows.map((r) => [r.dataset.name, r.querySelector('.mp-flag').classList[1]])),
              );
            assert.deepEqual(actual, data('needs-' + lg).rbFlags);
            if (lg === 'sf') {
              await pane.locator('.mp-board').evaluate((el) => el.scrollIntoView({ block: 'start' }));
              await capture(page, 'rb-flags');
            }
          }
          await pane.locator('[data-checks]').click();
        }
        await pane.locator('[data-unit=points]').click();
        await pane.locator('[data-rank="1"]').click();
        assert((await pane.locator('.mp-player span').innerText()).includes('#2'));
        await pane.locator('[data-unit=money]').click();
        await select.selectOption('2026');
        await check('sf', 2026);
        await page.selectOption('#league', '1qb');
        await check('1qb', 2026);
        await select.selectOption('2027');
        await check('1qb', 2027);
        await page.selectOption('#league', 'sf');
        await check('sf', 2027);
      }
      await page.click('#te-prospects .archive > summary');
      for (const trigger of ['rookie', 'te', 'qb', 'te', 'rookie', 'qb']) {
        await page.click('#tab-' + trigger);
        const lg = await page.evaluate(() => (POSSTATE.lg() === '1qb' ? 'superflex' : '1qb'));
        await page.selectOption('#league', lg === '1qb' ? '1qb' : 'sf');
        await page.click('#tab-te');
        const stale = await page.evaluate((lg) => {
          const rows = dash.data('te_players').data.filter((r) => r.draft_class === 2027);
          const field = lg === '1qb' ? 'title_1qb' : 'title_tep_superflex';
          const table = document.querySelector('[data-draw="te-class-table"] table');
          const index = [...table.querySelectorAll('th')].findIndex((t) =>
            t.textContent.includes('Payout points'),
          );
          const values = [...table.querySelectorAll('tbody tr')];
          return (
            index === -1 ||
            !values.length ||
            values.some((tr) => {
              const r = rows.find((r) => r.player === tr.cells[0].textContent);
              return !r || tr.cells[index].textContent !== (100 * r[field]).toFixed(2);
            })
          );
        }, lg);
        assert(!stale, 'stale TE table after ' + trigger + ' ' + lg);
      }
      for (const lg of ['sf', '1qb']) {
        const trades = data('trades-' + lg);
        await page.goto(root + 'dynasty/?league=' + lg + '#players');
        for (const kind of ['low', 'high']) {
          const index = trades.comparisons.findIndex((x) =>
            [x.send, x.receive].some((n) => trades.rbFlags[n] === kind),
          );
          if (index < 0) continue;
          const p = Object.keys(trades.rbFlags).find((n) => trades.rbFlags[n] === kind);
          await page.fill('#find', p);
          await page.locator('.identity').first().click();
          const note = page.locator('dialog .warning');
          assert((await note.innerText()).includes(kind === 'low' ? 'Model likely low' : 'Model may run high'));
          if (lg === 'sf') {
            await page.evaluate(() => document.activeElement.blur());
            await capture(page, 'desk-' + kind);
          }
          await note.locator('summary').click();
          assert.equal(await note.locator('a').count(), 2);
          await fits(page);
          await page.keyboard.press('Escape');
        }
      }
      console.log('Passed at', width, 'px');
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    console.log('Console errors', errors.slice(0, 3));
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

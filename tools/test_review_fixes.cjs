// Loopback test against an empty but otherwise current weekly export.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { DESK_URL = 'http://127.0.0.1:8000/', AXE_PATH } = process.env;
async function run() {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const failures = [];
  try {
    for (const league of ['sf', '1qb'])
      for (const width of [390, 1280])
        for (const theme of ['dark', 'light']) {
          const p = await browser.newPage({
            viewport: { width, height: 844 },
            isMobile: width === 390,
            hasTouch: width === 390,
          });
          const base = DESK_URL + 'dynasty/?league=' + league + '&theme=' + theme + '#';
          const swaps = require('../ktc-redux/trades-' + league + '.json');
          await p.route('**/trades-' + league + '.json', (r) =>
            r.fulfill({ json: { ...swaps, comparisons: [] } }),
          );
          const errors = [];
          p.on('pageerror', (e) => errors.push(e.message));
          p.on('console', (m) => {
            if (['warning', 'error'].includes(m.type())) errors.push(m.text());
          });
          for (const view of ['trades/finder', 'insights/positions']) {
            await p.goto(base + view);
            await p.waitForSelector('main[aria-busy=false] h1', { timeout: 6000 });
            try {
              if (view === 'trades/finder') {
                assert.match(await p.innerText('main'), /No saved swaps/);
                assert.equal(await p.locator('.deal').count(), 0);
                assert(await p.locator('.finder-tools a[href="#trades"]').isVisible());
              } else {
                await p.click('#history > summary');
                await p.click('#checks summary');
                assert.equal(await p.locator('#scoring').count(), league === 'sf' ? 1 : 0);
                assert.match(await p.innerText('#checks'), /Confidence is about a market mistake/);
              }
              assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
              if (AXE_PATH) {
                if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE_PATH });
                const issues = await p.evaluate(async () =>
                  (
                    await axe.run(document, {
                      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
                    })
                  ).violations.map((v) => [v.id, v.nodes[0].target]),
                );
                assert.deepEqual(issues, []);
              }
            } catch (e) {
              failures.push([league, theme, width, view, e.message.slice(0, 150)]);
            }
          }
          failures.push(...errors);
          await p.close();
          console.log(league, width, theme, failures.slice(0, 3));
          assert.deepEqual(failures, []);
        }
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

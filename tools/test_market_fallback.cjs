// Past studies must stay readable when this week's prices can't load.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { DESK_URL = 'http://127.0.0.1:8000/' } = process.env;
(async () => {
  const b = await chromium.launch();
  for (const league of ['sf', '1qb'])
    for (const blocked of [true, false]) {
      const p = await b.newPage({ viewport: { width: 390, height: 844 } });
      await p.clock.setFixedTime(new Date(require('../ktc-redux/insights-'+league+'.json').built + 'T12:00Z'));
      if (blocked) await p.route('**/ktc-redux/values-*.json*', (r) => r.abort());
      await p.goto(`${DESK_URL}dynasty/?league=${league}#insights`);
      await p.waitForSelector('.leads');
      assert(!(await p.innerText('main')).includes('Update unavailable'));
      assert.equal(await p.locator('.stars-depth').count(), blocked ? 0 : 1);
      assert.equal(await p.locator('#price-gaps').count(), blocked ? 0 : 1);
      await p.close();
    }
  await b.close();
  console.log('market fallback ok');
})().catch((e) => { console.error(e); process.exit(1); });

// Run on a local preview with AXE_PATH, optionally POS_SHOTS.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const base = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const { AXE_PATH, POS_SHOTS } = process.env;
async function main() {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const errors = [];
  try {
    for (const width of [390, 1280])
      for (const lg of ['sf', '1qb']) {
        const doc = require('../dynasty/positional-' + lg + '.json');
        const priced = require('../ktc-redux/values-' + lg + '.json').assets.filter((a) => a.t && a.k > 0),
          sum = (x) => x.reduce((s, v) => s + v, 0),
          life = (a) => Math.round((sum(a.t) + (a.extra || 0)) * 3700) / 100,
          total = sum(priced.map(life)),
          rate = total / sum(priced.map((a) => a.k ** 1.9));
        const p = await b.newPage({
          viewport: { width, height: 844 },
          isMobile: width === 390,
          hasTouch: width === 390,
        });
        p.setDefaultTimeout(6000);
        p.on('pageerror', (e) => errors.push(String(e)));
        p.on('console', (m) => {
          if (['error', 'warning'].includes(m.type())) errors.push(m.text());
        });
        p.on('request', r => {
          if (r.resourceType() === 'font') errors.push('Unexpected font request ' + r.url());
        });
        await p.goto(base + 'dynasty/?league=' + lg + '&theme=dark#insights');
        await p.click('a[href="#insights/positions"]');
        await p.click('#history > summary');
        await p.waitForSelector('#prices svg path');
        await p.evaluate(() => document.fonts.ready);
        if (AXE_PATH) await p.addScriptTag({ path: AXE_PATH });
        const share = p.locator('#shares'),
          range = share.locator('input');
        const check = async (name, shot = false) => {
          assert(!/\bNaN|undefined|unavailable|Infinity/i.test(await p.innerText('main')), name);
          assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
          assert.equal(await p.locator('#shares svg path, #relative svg path').count(), 3);
          assert(await p.locator('#prices line.t0[stroke-dasharray="4 3"]').count() > 0);
          if (shot && POS_SHOTS) {
            const height = await p.evaluate(() => Math.max(844, document.body.scrollHeight));
            await p.setViewportSize({ width, height });
            await p.screenshot({ path: path.join(POS_SHOTS, name + '.png'), fullPage: true });
            await p.setViewportSize({ width, height: 844 });
          }
          if (AXE_PATH) {
            const v = await p.evaluate(async () =>
              (
                await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
              ).violations.map((x) => [x.id, x.nodes[0].target, x.nodes[0].failureSummary]),
            );
            if (v.length) errors.push([name, v]);
          }
        };
        for (const theme of ['dark', 'light']) {
          if (theme === 'light') await p.click('#theme');
          assert.equal(await p.locator('html').getAttribute('data-theme'), theme);
          const id = lg + '-' + theme + '-' + width;
          for (const key of lg === 'sf' ? ['live', 'current'] : ['live']) {
            if (lg === 'sf') await p.selectOption('#scoring', key);
            const roles = ['QB', 'RB', 'WR', 'TE', 'PICK'];
            assert.equal(await p.locator('#position-shares tbody tr').count(), 5);
            for (let j = 0; j < 5; j++) {
              const cols = await p.locator('#position-shares tbody tr').nth(j).locator('td').allTextContents(),
                group = priced.filter((a) => a.p === roles[j]),
                ours = sum(group.map(life)),
                v = (ours - rate * sum(group.map((a) => a.k ** 1.9))) / 12;
              assert.equal(cols[1], ((100 * ours) / total).toFixed(1) + '%');
              assert.equal(cols[2], (v < 0 ? '−' : '+') + '$' + Math.round(Math.abs(v)));
            }
            assert.equal(await p.locator('select#window').count(), 0);
            assert.match(await range.getAttribute('aria-valuetext'), /Dec 2026.*Hindsight —.*Forecast only/);
            await share.locator('[data-key="RB"]').click();
            await check(id + '-' + key, true);
            const a = doc.months.slice(doc.months.findIndex((x) => x.ktc));
            for (const role of roles) {
              await share.locator('[data-key="' + role + '"]').click();
              for (const date of ['2021-08','2025-08','2026-03','2026-08']) {
                const at = a.findIndex(x => x.month === date);
                await range.evaluate((el,i) => { el.value=i; el.dispatchEvent(new Event('input')); }, at);
                const label = await range.getAttribute('aria-valuetext');
                const q = a[at].ktc, amounts = q[key === 'live' ? 'lifetime' : 'premiumLifetime'];
                const [cash, remaining] = amounts[role];
                const sharePct = (cash + remaining) * 100 / Object.values(amounts).flat().reduce((x,y) => x+y);
                assert(label.includes('Our forecast ' + q[key][role].toFixed(1) + '%'), label);
                assert(label.includes('Hindsight ' + sharePct.toFixed(1) + '%'), label);
                assert(label.includes(Math.round(cash).toLocaleString('en-US') + ' earned'), label);
                assert(label.includes(Math.round(remaining).toLocaleString('en-US') + ' estimated'), label);
                if (date === '2026-08') assert(label.includes('estimated (100.0%)'));
              }
            }
            await range.press('End');
            assert.match(await share.innerText(), /Dec 2026 Pick share/);
          }
          await p.click('[data-key="PICK"]');
          await range.press('Home');
          assert.match(await range.getAttribute('aria-valuetext'), /Estimated.*0\/48 direct KTC picks/);
          await range.press('End');
          assert.match(await range.getAttribute('aria-valuetext'), /48\/48 direct KTC picks/);
          for (const x of ['TE', 'PICK', 'QB', 'RB', 'WR']) await p.click('[data-key="' + x + '"]');
          for (const x of ['TE6', 'QB12', 'RB12', 'WR24']) await p.click('[data-key="' + x + '"]');
          await p.locator('#relative input').press('Home');
          assert.match(await p.locator('#relative input').getAttribute('aria-valuetext'), /Feb 2019/);
          await p.locator('#relative input').press('End');
          await p.click('#history > details:last-of-type > summary');
          await check(id + '-notes');
          await p.click('#history > details:last-of-type > summary');
          console.log(id, 'checked');
        }
        await p.selectOption('#league', lg === 'sf' ? '1qb' : 'sf');
        if (lg === 'sf') await p.waitForSelector('#scoring', { state: 'detached' });
        else await p.waitForSelector('#scoring', { state: 'attached' });
        await p.click('.insight-tabs a[href="#insights"]');
        await p.waitForSelector('.watch');
        await p.close();
      }
  } finally {
    await b.close();
  }
  assert.deepEqual(errors, []);
  console.log(AXE_PATH ? 'Axe passed' : 'Axe skipped');
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

// Run against the local Pages root with DESK_URL, AXE_PATH and optional TEAM_SHOTS.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { DESK_URL = 'http://127.0.0.1:8000/', AXE_PATH, TEAM_SHOTS } = process.env;
const issues = [];
const price = (v) => '$' + Math.round(v).toLocaleString('en-US');
const cost = (p) => (p.t ? Math.round(3700 * (p.t.reduce((s, t) => s + t, 0) + (p.extra || 0))) / 100 : 0);

async function check(browser, k, theme, width) {
  const small = width === 390,
    id = [k, theme, width].join('-');
  const p = await browser.newPage({ viewport: { width, height: 844 }, isMobile: small, hasTouch: small });
  p.setDefaultTimeout(9000);
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) issues.push([id, m.text()]);
  });
  p.on('pageerror', (e) => issues.push([id, e.stack]));
  p.on('response', (r) => {
    if (r.status() >= 400) issues.push([id, r.url()]);
  });
  const path = DESK_URL + 'dynasty/?league=' + k + '&theme=' + theme + '#';
  const data = require('../ktc-redux/values-' + k + '.json');
  const earned = require('../dynasty/earned-' + k + '.json');
  const audit = async (tag, full = false) => {
    const name = tag + '-' + id;
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width, name);
    assert(!/undefined|NaN|Infinity|Update unavailable/.test(await p.innerText('main')), name);
    assert(
      await p.evaluate(
        () =>
          !document.querySelector('dialog').open ||
          document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth + 1,
      ),
      name,
    );
    if (AXE_PATH) {
      if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE_PATH });
      const a = await p.evaluate(async () =>
        (
          await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
        ).violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
      );
      if (a.length) issues.push([name, a]);
    }
    if (TEAM_SHOTS) {
      const h = await p.evaluate(() => document.body.scrollHeight);
      if (full) await p.setViewportSize({ width, height: h });
      await p.mouse.move(0, 0);
      await p.screenshot({ path: TEAM_SHOTS + '/' + name + '.png' });
      if (full) await p.setViewportSize({ width, height: 844 });
    }
  };
  await p.goto(path + 'desk');
  await p.waitForSelector('#window');
  await audit('desk');
  await p.click('#window a[href="#league/teams"]');
  await p.waitForSelector('.portfolio-team');
  await audit('teams', true);
  const groups = ['QB', 'RB', 'WR', 'TE', 'PICK'];
  const all = await p
    .locator('.team-values tbody tr')
    .evaluateAll((rs) =>
      rs.map((r) => [Number(r.dataset.owner), ...Array.from(r.cells, (x) => x.textContent.trim())]),
    );
  assert.equal(all.length, 12);
  const projected = await p.evaluate(() => windows.map((team) => team.map((v) => '#' + v.rank)));
  let prev = Infinity;
  const sums = data.teams.map((_, i) =>
    data.assets.filter((p) => p.o === i).reduce((t, p) => t + Math.round(100 * cost(p)), 0) / 100,
  );
  for (const [i, name, amount, ...fields] of all) {
    const roster = data.assets.filter((p) => p.o === i);
    assert.equal(name, data.teams[i]);
    assert(sums[i] <= prev);
    prev = sums[i];
    assert.equal(amount, price(sums[i]) + '#' + (1 + sums.filter((v) => v > sums[i]).length));
    for (const [j, g] of groups.entries()) {
      const totals = data.teams.map((_, o) =>
        data.assets.filter((p) => p.o === o && p.p === g).reduce((t, p) => t + Math.round(100 * cost(p)), 0),
      );
      assert.equal(
        fields[j],
        price(totals[i] / 100) + '#' + (1 + totals.filter((v) => v > totals[i]).length),
      );
    }
    const players = roster.filter((p) => p.p !== 'PICK' && p.age);
    const age = players.reduce((s, p) => s + p.age * cost(p), 0) / players.reduce((s, p) => s + cost(p), 0);
    assert.equal(fields[5], age.toFixed(1));
    assert.deepEqual(fields.slice(6), projected[i]);
  }
  await p.click('#teams-QB');
  await p.waitForSelector('[aria-sort="descending"] #teams-QB');
  await p.click('#teams-QB');
  await p.waitForSelector('[aria-sort="ascending"] #teams-QB');
  const cells = await p.locator('.team-values tbody td:nth-child(3)').allTextContents();
  const ranks = cells.map((x) => Number(x.split('#')[1]));
  assert.deepEqual(
    ranks,
    ranks.slice().sort((a, b) => b - a),
  );
  const owner = data.assets.find((p) => p.n === 'Ashton Jeanty').o;
  await p.click('.portfolio-team[data-do="team:' + owner + '"]');
  await p.waitForSelector('.asset-groups');
  await audit('sheet');
  const picks = p.locator('.asset-groups details').last();
  await picks.locator('summary').click();
  await picks.locator('button').first().click();
  await p.waitForURL(/\/right\//);
  await p.waitForSelector('#career');
  await p.goBack();
  await p.waitForSelector('.asset-groups details:last-child[open]');
  await picks.locator('summary').click();
  await p.locator('.asset-groups summary').nth(1).click();
  await p.locator('.asset-groups button').filter({ hasText: 'Ashton Jeanty' }).click();
  await p.waitForSelector('#career .graph');
  const bars = await p.locator('.annual-data tbody tr').allTextContents();
  const jeanty = data.assets.find((p) => p.n === 'Ashton Jeanty');
  const past = earned.rows.n12527;
  assert.equal(bars.length, 7);
  assert(bars[0].includes('2025Recorded') && bars[0].includes(past[2025].toFixed(2)));
  assert.match(bars[1], /2026So farProjectedTotal/);
  for (const [i, t] of jeanty.t.entries()) assert(bars[i + 2].includes((37 * t * 1.08 ** i).toFixed(2)));
  await p.locator('#career').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  if (k === 'sf') {
    const drop = await p.evaluate(() =>
      compare([assets.find(a => a.n === 'Ashton Jeanty')], []).mine);
    assert(drop < 0);
    assert((await p.innerText('dialog')).includes('discounted 2027–31 lineup value by −$' + Math.round(-37 * drop)));
  }
  await audit('jeanty');
  await p.click('[data-discount]');
  const discounted = await p.locator('.annual-data tbody tr').allTextContents();
  for (const [i, t] of jeanty.t.entries()) assert(discounted[i + 2].includes((37 * t).toFixed(2)));
  assert.equal(discounted[0], bars[0]);
  await p.click('[data-pane=value]');
  await p.waitForSelector('.annual-data');
  assert.match(await p.innerText('dialog'), /Price history/);
  await p.locator('#career').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await audit('value');
  await p.goBack();
  await p.waitForSelector('.asset-groups details[open]');
  await p.goBack();
  await p.waitForSelector('[aria-sort="ascending"] #teams-QB');
  await p.waitForSelector('dialog[open]', { state: 'detached' });
  await p.click('[data-tab=trades]');
  await p.click('[data-do=example]');
  await audit('trade');
  // On desktop the chart sits beside the controls. Centering it puts Clear behind the sticky header.
  await p.locator('#change').evaluate((e, block) => e.scrollIntoView({ block }), small ? 'center' : 'nearest');
  await audit('changes');
  for (const [uid, n] of [
    ['n13287', 6],
    ['n4046', 15],
  ]) {
    await p.goto(path + 'players/profile/' + uid + '/overview');
    await p.waitForSelector('#career');
    await p.waitForSelector('.annual-data');
    const seasons = await p.locator('.annual-data tbody tr').allTextContents();
    assert.equal(seasons.length, n);
    if (n === 6) {
      assert.match(seasons[0], /2026So farProjectedTotal/);
      assert(seasons.slice(1).every((v) => v.includes('Forecast')));
    }
    else {
      assert(seasons[0].includes('2017') && seasons[0].includes(earned.rows[uid][2017].toFixed(2)));
      assert(seasons[1].includes(earned.rows[uid][2018].toFixed(2)));
    }
    await p.locator('#career').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await audit(n === 5 ? 'rookie' : 'veteran');
  }
  await p.close();
  console.log(id, 'values, ranks, ages, sorting, team, season dollars, Back passed');
}
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const width of [390, 1280])
      for (const k of ['sf', '1qb'])
        for (const theme of ['dark', 'light']) await check(browser, k, theme, width);
  } finally {
    await browser.close();
    if (issues.length) console.error(issues);
  }
  assert.deepEqual(issues, []);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

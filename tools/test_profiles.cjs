// DESK_URL points at a local Pages checkout. AXE_PATH and PROFILE_SHOTS optional.
const { chromium } = require('playwright');
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const read = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', n + '.json')));
const index = read('nfl-prospect-model/profiles/index').index;
const failures = [];
const base = process.env.DESK_URL || 'http://127.0.0.1:8000/';
async function journey(browser, width, theme, league) {
  const p = await browser.newPage({
    viewport: { width, height: 844 },
    hasTouch: width === 390,
    isMobile: width === 390,
  });
  p.setDefaultTimeout(6000);
  const tag = league + '-' + theme + '-' + width;
  const other = league === 'sf' ? '1qb' : 'sf';
  const values = read('ktc-redux/values-' + league);
  const a = values.assets.find((r) => r.n === 'Ashton Jeanty');
  const price = '$' + Math.round(a.t.reduce((x, y) => x + y, 0) * 37);
  const board = read('nfl-prospect-model/board-' + league);
  const smith = board.rankings.find((x) => x.n === 'Jeremiah Smith');
  const open = async (hash) => {
    await p.goto(base + 'dynasty/?league=' + league + '&theme=' + theme + '#' + hash);
    await p.waitForSelector('main[aria-busy=false] h1');
    if (process.env.AXE_PATH && !(await p.evaluate(() => !!window.axe)))
      await p.addScriptTag({ path: process.env.AXE_PATH });
  };
  const sleep = (ms) => p.waitForTimeout(ms);
  const inspect = async (id, shot = true) => {
    await sleep(70);
    const text = await p.innerText('dialog');
    assert(!/undefined|NaN|could not load|Research unavailable/.test(text), id + text);
    assert(
      await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      id + ' overflow',
    );
    if (process.env.PROFILE_SHOTS && shot)
      await p.screenshot({ path: path.join(process.env.PROFILE_SHOTS, tag + '-' + id + '.png') });
    if (process.env.AXE_PATH) {
      const issues = await p.evaluate(async () =>
        (
          await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
        ).violations.map((x) => [x.id, x.nodes[0].target, x.nodes[0].failureSummary]),
      );
      if (issues.length) failures.push([tag, id, issues]);
    }
    return text;
  };
  const tab = async (t) => {
    await p.click('[data-pane="' + t + '"]');
    await p.waitForSelector('[data-pane="' + t + '"][aria-current]');
  };
  const clickComp = async () => {
    await p.locator('.matches a').first().click();
    await p.waitForSelector('[data-pane=overview][aria-current]');
    await p.goBack();
    await p.waitForSelector('[data-pane=comps][aria-current]');
  };
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) failures.push([tag, m.text()]);
  });
  p.on('pageerror', (e) => failures.push([tag, e.message]));
  p.on('popup', () => failures.push('Unexpected tab'));
  const offer = () =>
    p.evaluate(() => [partner, [...selected], scrollY, document.querySelector('.calc').innerText]);
  try {
    await open('trades');
    if (league === 'sf') await p.click('[data-do=example]');
    if (league === '1qb') {
      await p.selectOption('#partner', String(a.o));
      await p.click('[data-do="add:' + a.o + '"]');
      await p.fill('#picksearch', 'Jeanty');
      await p.click('.option');
    }
    await p.waitForSelector('#deadline .hint');
    await p.evaluate(() => scrollTo(0, 100));
    await sleep(120);
    const before = await offer();
    await p.locator('.piece').filter({ hasText: a.n }).click();
    await p.waitForSelector('[data-pane=college]');
    assert((await inspect('jeanty')).includes(price));
    await tab('college');
    assert.equal(await p.inputValue('#band'), 'r1');
    await inspect('round-one');
    await p.selectOption('#band', 'hit');
    await p.waitForFunction(
      () =>
        document.querySelector('#band')?.value === 'hit' &&
        document.querySelector('dialog').innerText.includes('2008–21'),
    );
    await p.selectOption('#seasonPin', '0');
    await p.focus('#seasonPin');
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.inputValue('#seasonPin'), '1');
    await p.keyboard.press('ArrowLeft');
    await inspect('top-24');
    await p.locator('[data-year]').first().locator('summary').click();
    await inspect('workload');
    await tab('nfl');
    await inspect('nfl');
    await tab('value');
    const v = await inspect('blend');
    assert.doesNotMatch(v, /Schedule test|Current → test/);
    const basis = read('ktc-redux/basis-' + league).rows.n12527;
    assert(v.includes((100 * basis.weight).toFixed(1) + '%') && v.includes(price) && v.includes('2025–2029') && v.includes('2027–2031'));
    await tab('comps');
    await inspect('paths');
    await p.selectOption('#compMode', 'any');
    await p.waitForFunction(() => !document.querySelector('dialog').innerText.includes('NFL picks from'));
    await p.click('.matches [data-key=similarity]');
    await p.waitForSelector('.matches th[aria-sort=ascending] [data-key=similarity]');
    await clickComp();
    await p.waitForSelector('.matches th[aria-sort=ascending] [data-key=similarity]');
    assert.equal(await p.inputValue('#compMode'), 'any');
    await p.goBack();
    await p.waitForSelector('.piece');
    await sleep(120);
    assert.deepEqual(await offer(), before);
    assert(await p.evaluate(() => document.activeElement.classList.contains('piece')));
    await open('draft/rookies');
    await p.locator('.identity').filter({ hasText: smith.n }).click();
    await p.waitForSelector('#owned-pick');
    assert((await inspect('smith')).includes('$' + Math.round(smith.value)));
    assert.equal(await p.locator('dialog [data-profile-action=taken], dialog a[href*="practice"]').count(), 0);
    const right = values.assets.filter(a => a.season === 2027 && a.o === values.me)
      .sort((a, b) => a.x.localeCompare(b.x))[1];
    await p.selectOption('#owned-pick', { index: 1 });
    const availability = '#draft/odds/' + right.rd + '-' + right.frm;
    await p.waitForSelector('dialog a[href="' + availability + '"]');
    await p.click('dialog a[href="' + availability + '"]');
    await p.waitForSelector('.at-pick');
    assert.equal(await p.getAttribute('.odds-rights [aria-current]', 'href'), availability);
    await p.goBack();
    await p.waitForSelector('dialog #owned-pick');
    assert((await p.innerText('#owned-pick option:checked')).startsWith(right.x));
    await tab('college');
    await inspect('smith-curve');
    await tab('projection');
    const projection = await inspect('projection');
    // The age refit also moves other receivers. Compare the profile with the class export.
    const { columns, rows } = read('nfl-prospect-model/classes-' + league);
    const row = rows.find((r) => r[columns.indexOf('id')] === 'b2027-wr-jeremiahsmith');
    const gain = row[columns.indexOf('projected')] - row[columns.indexOf('base')];
    assert(projection.includes((100 * row[columns.indexOf('hit')]).toFixed(1) + '%'));
    assert(projection.includes('+' + gain.toFixed(2)));
    await tab('comps');
    await clickComp();
    await tab('overview');
    await p.selectOption('#format', other);
    await p.waitForFunction(
      (k) =>
        document.querySelector('#format')?.value === k &&
        document.querySelector('dialog').innerText.includes(k === 'sf' ? '$900' : '$822'),
      other,
    );
    await p.selectOption('#format', league);
    await p.waitForFunction((k) => document.querySelector('#format')?.value === k, league);
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog', { state: 'hidden' });
    await p.waitForURL('**#draft/rookies');
    await p.click('[data-do=directory]');
    await p.waitForSelector('#prospect');
    await p.fill('#prospect', 'Josh Allen');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    await p.waitForSelector('[data-pane=overview]');
    await p.focus('[data-pane=overview]');
    await p.keyboard.press('ArrowRight');
    await p.waitForSelector('#agePlot svg');
    await p.click('.production .fold summary');
    await p.selectOption('#metric', '1');
    await p.waitForFunction(() =>
      document.querySelector('dialog').innerText.includes('Rushing yards per game'),
    );
    await inspect('qb-rushing');
    await tab('projection');
    await p.click('details.fold summary');
    await p.selectOption('#oldQB', other);
    await sleep(100);
    assert.equal(await p.inputValue('#format'), league);
    await tab('value');
    assert((await p.innerText('dialog')).includes(league === 'sf' ? '15.31' : '17.64'));
    for (const [n, pick] of [
      ['Brock Bowers', 'TE'],
      ['Jeremiah Smith', 'WR'],
      ['Ashton Jeanty', 'RB'],
      ['Josh Allen', 'QB'],
    ]) {
      const id = Object.keys(index).find((i) => index[i][0] === n && index[i][1] === pick);
      await open('players/profile/' + id + '/college');
      await p.waitForSelector('#agePlot svg');
      assert((await p.innerText('#sheet-title')).includes(n));
      await p.click('.production .fold summary');
      await p.check('[data-layer="1"]');
      await p.uncheck('#showMain');
      assert((await p.innerText('#pointNote')).includes('hidden'));
      await p.check('#showMain');
      await p.selectOption('#overlay', { index: 1 });
      await p.waitForSelector('#pointNote a');
      for (const metric of pick === 'QB' ? ['0', '1'] : ['0', '1', '2']) {
        await p.selectOption('#metric', metric);
        await sleep(60);
        assert.equal(await p.inputValue('#metric'), metric);
      }
      await tab('projection');
      const [playerName, tag, year] = index[id];
      const src = read('nfl-prospect-model/profiles/' + tag.toLowerCase() + '-' + year).rows[id].p;
      const scoring = league === 'sf' ? 'superflex' : '1qb';
      const projected =
        tag === 'QB'
          ? src['value_' + scoring]
          : tag === 'TE' && league === 'sf'
            ? src.value_tep
            : src.capcar_value3;
      const chance = tag === 'QB' ? src['hit_' + scoring] : tag === 'TE' ? src.hit : src.capcar_hit;
      const metrics = await p.innerText('dialog .metrics');
      assert(metrics.includes(projected.toFixed(2)), playerName + ' forecast');
      assert(metrics.includes((100 * chance).toFixed(1) + '%'), playerName + ' hit rate');
      if (pick === 'TE') {
        await p.click('.fold summary');
        const old = await p.innerText('.metrics');
        await p.selectOption('#oldTE', other);
        await p.waitForFunction((old) => document.querySelector('.metrics')?.innerText !== old, old);
      }
    }
    await open('players');
    await p.click('[data-do=young]');
    await p.waitForSelector('dialog .matches');
    await inspect('young', false);
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog', { state: 'hidden' });
    await p.click('[data-do=dates]');
    await p.waitForSelector('dialog .metrics');
    await inspect('dates', false);
    console.log(tag, 'passed');
  } catch (e) {
    console.log(tag, p.url(), (await p.innerText('dialog')).slice(0, 320), failures.slice(0, 1));
    throw e;
  } finally {
    await p.close();
  }
}
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const theme of process.env.DESK_THEME ? [process.env.DESK_THEME] : ['dark', 'light'])
      for (const width of [390, 1280]) for (const k of ['sf', '1qb']) await journey(b, width, theme, k);
    console.log('Issues', failures.length, JSON.stringify(failures.slice(0, 5)));
    assert.equal(failures.length, 0);
  } finally {
    await b.close();
  }
})();

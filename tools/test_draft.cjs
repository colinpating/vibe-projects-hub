// Serve the hub and set DESK_URL to its root. AXE_PATH enables WCAG checks.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  { chromium } = require('playwright');
const theme = process.env.DESK_THEME || 'dark',
  shots = process.env.DRAFT_SHOTS,
  errors = [];
const read = (f) => JSON.parse(fs.readFileSync(f + '.json'));
async function journey(browser, k, width) {
  const mobile = width <= 390;
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  });
  const tag = [k, theme, width].join('-');
  page.setDefaultTimeout(6000);
  page.on('pageerror', (e) => errors.push([tag, e.stack]));
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) errors.push([tag, m.text()]);
  });
  const wait = async () => page.waitForSelector('main[aria-busy=false] #room');
  async function audit(id) {
    // Audit the exact screenshot position. A partly scrolled-away date control
    // must also be reachable by keyboard under the pinned navigation.
    await page.locator('[data-do=dates]').first().focus();
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(45);
    assert(
      await page.evaluate(() => {
        const b = document.querySelector('[data-do=dates]').getBoundingClientRect();
        return b.top >= document.querySelector('[data-office]').getBoundingClientRect().bottom - 1;
      }),
    );
    await page.evaluate(() => document.activeElement.blur());
    const text = await page.innerText('main');
    assert(!/undefined|NaN|Update unavailable/.test(text), id + ' ' + text.slice(0, 180));
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      errors.push([
        tag,
        id,
        'overflow',
        await page.evaluate(() =>
          [...document.querySelectorAll('main *')]
            .filter((el) => el.getBoundingClientRect().right > innerWidth && !el.closest('.gridRoll'))
            .map((el) => el.outerHTML.slice(0, 60))
            .slice(-3),
        ),
      ]);
    if (process.env.AXE_PATH) {
      if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: process.env.AXE_PATH });
      const violations = await page.evaluate(async () =>
        (
          await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
        ).violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
      );
      if (violations.length) errors.push([tag, id, violations]);
    }
    if (shots) {
      await page.evaluate(() => scrollTo(0, 0));
      const height = await page.evaluate(() => {
        // Freeze the internal table viewport while capturing the full document.
        const grid = document.querySelector('.gridRoll');
        if (grid) grid.style.maxHeight = grid.offsetHeight + 'px';
        return Math.max(844, document.body.scrollHeight);
      });
      await page.setViewportSize({ width, height });
      await page.screenshot({ path: shots + '/' + tag + '-' + id + '.png' });
      await page.setViewportSize({ width, height: 844 });
    }
    console.log(tag, id);
  }
  async function sheet(q) {
    const before = page.url();
    await page.locator(q).first().click();
    await page.waitForSelector('dialog.playerResearch [data-pane]');
    assert.equal(
      await page.evaluate(
        () =>
          new Set([...document.querySelectorAll('[id]')].map((e) => e.id)).size ===
          document.querySelectorAll('[id]').length,
      ),
      true,
      'duplicate element IDs',
    );
    await page.goBack();
    await page.waitForURL(before);
    await page.waitForSelector('dialog', { state: 'hidden' });
  }
  const board = read('nfl-prospect-model/board-' + k);
  // Historical 78accf6 draft board logic, including missing prices and stable ties.
  const expected = (removed) =>
    board.board
      .map(([n, p, v], i) => ({ n, p, v, i }))
      .filter((r) => r.v !== null && !removed.has(r.i))
      .sort((a, b) => b.v - a.v)
      .slice(0, 3);
  async function check(taken) {
    const list = await page.locator('#answer tbody tr').allInnerTexts();
    const best = expected(taken);
    assert.equal(list.length, best.length);
    best.forEach((r, i) => assert(list[i].includes(r.n) && list[i].includes('$' + Math.round(r.v * 37).toLocaleString('en-US')), list));
  }
  const slot = k === 'sf' ? 10 : 6;
  try {
    await page.goto(process.env.DESK_URL + 'dynasty/?league=' + k + '&theme=' + theme + '#draft/practice');
    await wait();
    assert.equal(+(await page.inputValue('#slot')), slot);
    const taken = new Set(Array.from({ length: slot - 1 }, (_, i) => i));
    await check(taken);
    await audit('practice');
    await page.uncheck('[data-taken="1"]');
    assert.match(await page.innerText('#answer'), /Mark 1/);
    await page.check('[data-taken="' + slot + '"]');
    taken.delete(0);
    taken.add(slot - 1);
    await check(taken);
    await sheet('#answer [data-do]');
    await page.reload();
    await wait();
    await check(taken);
    await page.selectOption('#slot', '60');
    await check(new Set(Array.from({ length: 59 }, (_, i) => i)));
    await page.click('[data-slot="' + slot + '"]');
    await check(taken);
    await page.click('#consensus');
    assert(await page.isChecked('[data-taken="1"]'));
    await page.fill('#practiceSearch', 'Smith');
    assert((await page.innerText('#takenList')).includes('Jeremiah Smith'));
    await page.click('a[href="#draft/rookies"]');
    await page.waitForSelector('.draftRank');
    assert.equal(await page.innerText('[data-field=detail][aria-pressed=true]'), 'Prices');
    assert.equal(await page.innerText('[data-field=unit][aria-pressed=true]'), 'Dollars');
    await audit('board');
    await page.click('[data-field="round"][data-val="1"]');
    await page.click('[data-index="3"]');
    const readout = page.locator('.roomTools:has(strong)');
    const pick = await readout.locator('button').innerText();
    assert.equal(await page.locator('[data-field=unit][data-val=points]').count(), 0);
    for (const unit of ['par', 'value']) {
      await page.click('[data-field="unit"][data-val="' + unit + '"]');
      assert.equal(await readout.locator('button').innerText(), pick);
    }
    await page.click('[data-field=full]');
    assert.equal(await page.locator('.draftRank tbody tr').count(), 87);
    await page.click('[data-field=full]');
    await sheet('.draftRank .identity');
    assert.equal(await readout.locator('button').innerText(), pick);
    await page.click('[data-field=detail][data-val="1"]');
    if (mobile) await page.locator('[data-expand]').first().click();
    await audit('detailed');
    if (mobile) {
      await page.click('[data-field=wide]');
      await page.click('[data-sort=hit]');
      await page.waitForSelector('th[aria-sort=descending] [data-sort=hit]');
      await page.click('[data-sort=hit]');
      await page.waitForSelector('th[aria-sort=ascending] [data-sort=hit]');
      await page.click('[data-field=wide]');
      await page.waitForSelector('.compact th[aria-sort=ascending] [data-sort=hit]');
      await page.click('#default-order');
      assert.equal(await page.locator('.gridRoll [aria-sort]').count(), 0);
    }
    await page.selectOption('#year', '2008');
    assert.match(await page.innerText('#room'), /Five years of results/);
    await page.selectOption('#year', '2028');
    assert.match(await page.innerText('#room'), /No payout prices/);
    await sheet('.gridRoll tbody button');
    await page.selectOption('#year', '2027');
    await page.click('a[href="#draft/classes"]');
    await page.waitForSelector('#classView');
    await audit('depth');
    await page.click('[data-field=group][data-val="2"]');
    await page.selectOption('#trace', '2014');
    await page.selectOption('#pickIndex', '14');
    await page.getByText('Compare positions', { exact: true }).click();
    await page.selectOption('#placeTE', '1');
    assert.equal(await page.inputValue('#placeTE'), '1');
    await sheet('.plotBox button');
    const mode = async (m) => {
      await page.selectOption('#classView', m);
      await page.waitForFunction(
        (v) =>
          document.querySelector('#classView')?.value === v &&
          document.querySelector('main').ariaBusy === 'false',
        m,
      );
      await page.waitForTimeout(80);
    };
    await mode('consensus');
    await page.waitForSelector('.interval');
    await audit('consensus');
    await sheet('#room tbody button');
    await page.selectOption('#year', '2025');
    assert.match(await page.innerText('#room'), /FantasyPros/);
    await page.selectOption('#year', '2026');
    assert.match(await page.innerText('#room'), /No comparison/);
    await mode('position');
    await page.waitForSelector('.gridRoll');
    assert.match(await page.innerText('#room'), /NFL results so far/);
    await page.selectOption('#year', '2021');
    for (const pos of ['WR', 'RB', 'TE', 'QB']) {
      await page.selectOption('#pos', pos);
      if (!(await page.locator('[data-sort=projected]').count()))
        await page.click('[data-field=wide]');
      await page.click('[data-sort=projected]');
      await page.click('[data-sort=projected]');
      await sheet('.gridRoll tbody button');
    }
    await audit('position');
    await mode('profiles');
    await page.waitForSelector('.miniProfiles');
    await page.selectOption('#gridMetric', '1');
    await page.selectOption('#gridBand', 'hit');
    await page.selectOption('#order', 'age');
    assert.equal(await page.inputValue('#gridMetric'), '1');
    await sheet('.miniProfiles button');
    await page.selectOption('#year', '2029');
    await page.waitForFunction(
      () => document.querySelector('#pos')?.value === 'WR' && !document.querySelector('#pos').disabled,
    );
    assert.equal(await page.inputValue('#pos'), 'WR');
    await page.selectOption('#pos', 'RB');
    await page.waitForFunction(() => document.querySelector('#room')?.innerText.includes('per 100 plays'));
    await page.selectOption('#year', '2027');
    await audit('ages');
    await mode('history');
    await page.waitForSelector('#rankIndex');
    for (const field of ['measure', 'by']) {
      const grade = page.locator('[data-field=' + field + '][data-val=college]');
      assert.equal(await grade.innerText(), 'Excluding draft capital');
      assert.equal(await grade.getAttribute('aria-pressed'), 'true');
    }
    await page.selectOption('#pos', 'WR');
    await page.click('[data-field=by][data-val=full]');
    await page.click('[data-field=sum][data-val="1"]');
    await page.selectOption('#rankIndex', '10');
    await page.selectOption('#returnIndex', '10');
    await audit('strength');
    await mode('explorer');
    await page.waitForSelector('#classSearch');
    await page.selectOption('#rounds', '1');
    await page.selectOption('#finish', '12');
    await page.locator('#classSearch').pressSequentially('Ohio');
    await audit('explorer');
    await sheet('.gridRoll tbody button');
    assert.equal(await page.inputValue('#classSearch'), 'Ohio');
    await page.fill('#classSearch', '');
    await page.selectOption('#rounds', '');
    await page.selectOption('#finish', '');
    await page.click('[data-field=limit]:last-child');
    assert.equal(await page.locator('.gridRoll tbody tr').count(), 622);
    const download = page.waitForEvent('download');
    await page.click('#csv');
    const csv = fs.readFileSync(await (await download).path(), 'utf8');
    assert.equal(csv.split(/\r?\n/).length, 623);
    assert(!/picks,|https:|undefined|source|pff|title_points/i.test(csv));
    await page.selectOption('#cohort', '2029');
    await sheet('.gridRoll tbody button');
    await page.setViewportSize({ width: 320, height: 566 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '320 overflow');
  } catch (e) {
    console.error(
      tag,
      page.url(),
      (await page.innerText('main')).slice(0, 300),
      JSON.stringify(errors).slice(0, 450),
    );
    throw e;
  } finally {
    await page.close();
  }
}
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const w of process.env.DRAFT_WIDTH ? [+process.env.DRAFT_WIDTH] : [390, 1280])
      for (const k of ['sf', '1qb']) await journey(browser, k, w);
    console.log('Issues', errors.length, JSON.stringify(errors).slice(0, 1800));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

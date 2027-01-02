// Serve the repository root at DESK_URL. Keep run and build dates identical
// while moving the new 2029 rights from the end of the file into price order.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const root = (process.env.DESK_URL || 'http://127.0.0.1:8000/') + 'dynasty/?league=sf#';
const values = require('../ktc-redux/values-sf.json');
const notes = require('../ktc-redux/insights-sf.json');
const before = values.assets.slice().sort((a, b) => +(a.season === 2029) - +(b.season === 2029));
const move = i => before.indexOf(values.assets[i]);
const earlier = {
  ...notes,
  checks: Object.fromEntries(Object.entries(notes.checks).map(([i, reason]) => [move(i), reason])),
  cleared: notes.cleared.map(move),
  ir: notes.ir.map(move),
  provisional: notes.provisional.map(move),
};

async function run(browser) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  let old = true;
  await p.route('**/values-sf.json', r => r.fulfill({ json: old ? { ...values, assets: before } : values }));
  await p.route('**/insights-sf.json', r => r.fulfill({ json: old ? earlier : notes }));
  const ready = () => p.waitForSelector('main[aria-busy=false] h1');
  const reload = async () => {
    old = !old;
    await p.reload();
    await ready();
  };
  const open = async page => {
    await p.goto(root + page);
    await p.waitForFunction(page => location.hash === '#' + page && body.ariaBusy === 'false' &&
      document.querySelector('main h1'), page);
  };
  const pair = () => p.locator('.paired [data-do^="player:"]').allTextContents();
  const names = ['Bo Nix', 'Jared Goff'];
  const rows = names.map(n => before.findIndex(a => a.n === n));
  assert(rows.every(i => i >= 0 && before[i].n !== values.assets[i].n));
  await open('players/compare');
  for (const n of names) {
    await p.fill('#compare-search', n);
    await p.click('[data-pair]');
  }
  assert.deepEqual(await pair(), names);
  await reload();
  assert.deepEqual(await pair(), names, 'A reorder changed the saved players');
  await p.locator('.paired [data-do]').first().click();
  await p.waitForSelector('dialog [data-pane]');
  await reload();
  await p.waitForSelector('dialog [data-pane]');
  await p.goBack();
  await p.waitForSelector('.paired');
  assert.deepEqual(await pair(), names);
  // A half-resolvable pair cannot be a complete swap. Legacy rows have no identity.
  await p.evaluate(() => {
    const s = history.state;
    s.duel.refs[1] = 'gone';
    history.replaceState(s, '');
  });
  await reload();
  assert.equal(await p.locator('[data-change]').count(), 0);
  assert.equal(await p.locator('#compare-search').count(), 1);
  await p.evaluate(ids => history.replaceState({ duel: { ids, key, run: data.run, built: data.built } }, ''), rows);
  await p.reload();
  await ready();
  assert.equal(await p.locator('#compare-search').count(), 1);
  assert.equal(await p.evaluate(() => history.state.duel), undefined);
  console.log('Comparison, profile Back, missing player and legacy indices passed');

  await open('trades/finder');
  await p.click('[data-do=target]');
  await p.fill('#target', names[0]);
  await p.click('[data-pin]');
  await reload();
  assert.equal(await p.innerText('.finder-player [data-do^="player:"]'), names[0]);
  await p.evaluate(i => {
    const s = history.state;
    s.finder.filters.target = i;
    history.replaceState(s, '');
  }, rows[0]);
  await reload();
  assert.equal(await p.locator('[data-do=unpin]').count(), 0);

  await open('trades');
  await p.click('[data-do=example]');
  const pieces = () => p.locator('.piece').allTextContents();
  const offer = await pieces();
  assert.equal(offer.length, 3);
  await reload();
  assert.deepEqual(await pieces(), offer);
  // Old offers included enough evidence to validate each player independently.
  await p.evaluate(() => {
    const s = history.state;
    s.offer.current.items = [...selected].map(i => {
      const a = assets[i];
      return [i, a.o, a.p, a.n, a.season, a.rd, a.frm, a.value, a.k];
    });
    history.replaceState(s, '');
  });
  await reload();
  assert.deepEqual(await pieces(), offer);
  await p.click('[data-do=counter]');
  await p.locator('.counter [data-do^="add:"]').first().click();
  await p.fill('#picksearch', '2029');
  await p.locator('#options .option').first().click();
  // The same pieces on the same sides. Their order follows the file, which this test shuffles.
  const counter = async () => (await p.innerText('.counter table')).split('Receive').map((side) => side.split('\n').filter(Boolean).sort());
  const saved = await counter();
  assert.match(saved.flat().join(), /2029/);
  await reload();
  assert.deepEqual(await counter(), saved);
  // Session storage alone must be sufficient after navigating away.
  await p.evaluate(() => history.replaceState(null, ''));
  await reload();
  assert.deepEqual(await counter(), saved);
  await p.click('[data-do=original]');
  assert.deepEqual(await pieces(), offer);
  console.log('Finder pin, offer and mixed pick/player counter passed');

  await open('draft');
  await p.selectOption('#projected', { index: 1 });
  const projected = await p.innerText('#projected option:checked');
  await p.locator('main [data-do^="rookie:"]').first().click();
  await p.waitForSelector('#owned-pick');
  await p.selectOption('#owned-pick', { index: 2 });
  const comparison = await p.innerText('#owned-pick option:checked');
  await reload();
  await p.waitForSelector('#owned-pick');
  assert.equal(await p.innerText('#owned-pick option:checked'), comparison);
  await p.goBack();
  await p.waitForSelector('#projected');
  assert.equal(await p.innerText('#projected option:checked'), projected);
  // Follow the availability link, reload there with a new ordering, then go Back
  // to the same right (including the original team on a traded pick).
  await p.locator('main .picks [data-do^="player:"]').first().click();
  await p.waitForSelector('#pick-odds a');
  const right = await p.innerText('#sheet-title');
  await p.locator('#pick-odds a').first().click();
  await p.waitForSelector('.at-pick');
  await reload();
  await p.goBack();
  await p.waitForSelector('#pick-odds a');
  assert.equal(await p.innerText('#sheet-title'), right);
  await p.keyboard.press('Escape');
  await open('draft/values');
  await p.click('[data-do=method]');
  await p.waitForSelector('dialog .prose');
  assert.match(await p.innerText('dialog'), /Model dollars/);
  assert.deepEqual(errors, []);
  console.log('Owned picks, availability and profile pick comparison passed');
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try { await run(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

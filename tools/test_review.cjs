// Regression checks for the December release. Run like test_desk.cjs.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const root = process.env.DESK_URL || 'http://127.0.0.1:8000/';
const issues = [];
const opposite = theme => theme === 'dark' ? 'light' : 'dark';
async function audit(p, name) {
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),name);
  if (!process.env.AXE_PATH) return;
  await p.addScriptTag({path:process.env.AXE_PATH});
  const results = await p.evaluate(async () => (await axe.run(document, {
    runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']
  })).violations.map(v => [v.id,v.nodes.length,v.nodes[0].target,v.nodes[0].failureSummary]));
  if (results.length) issues.push([name,results]);
}
async function history(p, league, theme) {
  const current = async (tab, key, color) => {
    await p.waitForFunction(([tab,key,color]) =>
      location.hash === '#' + tab && office.league === key && page === tab &&
      document.querySelector('main').ariaBusy === 'false' && data.league === key &&
      document.documentElement.dataset.theme === color, [tab,key,color]);
    assert.equal(await p.inputValue('#league'),key);
    const q = new URL(p.url()).searchParams;
    assert.equal(q.get('league'),key);
    assert.equal(q.get('theme'),color);
  };
  for (const [change,paint] of [[true,false],[false,true],[true,true]]) {
    await p.goto(root+'dynasty/?league='+league+'&theme='+theme+'#desk');
    await current('desk',league,theme);
    await p.click('[data-tab=players]');
    await current('players',league,theme);
    const other = change ? (league === 'sf' ? '1qb':'sf') : league;
    const color = paint ? opposite(theme):theme;
    if (change) await p.selectOption('#league',other);
    if (paint) await p.click('#theme');
    await current('players',other,color);
    await p.goBack();
    await current('desk',league,theme);
    await p.goForward();
    await current('players',other,color);
    await p.reload();
    await current('players',other,color);
  }
}
async function fullTools(p, league, theme, width) {
  const param = '?league='+league+'&theme='+theme;
  for (const [tool,ready,inline] of [
    ['ktc-redux','#list tbody tr','#full-season'],
    ['maxpf','#now-table tbody tr','#rookies'],
    ['nfl-prospect-model','#rookie .mp-entry']
  ]) {
    const id = [tool,league,theme,width].join(' ');
    await p.goto(root+tool+'/'+param);
    await p.waitForSelector(ready);
    await audit(p,id);
    if (tool === 'ktc-redux') {
      // Price both columns from the Desk's other copy, never Redux's rounded t5.
      const {assets} = require('../ktc-redux/values-' + league + '.json');
      const life = a => Math.round((a.t.reduce((s,t) => s+t, 0)+(a.extra||0))*3700)/100;
      const pool = assets.filter(a => a.t && a.k>0);
      const rate = pool.reduce((s,a) => s+life(a), 0)/pool.reduce((s,a) => s+a.k**1.9,0);
      const usd = x => '$' + Math.round(x).toLocaleString('en-US');
      const visible = await p.locator('#lbd tr').evaluateAll(rows =>
        rows.map(r => [r.dataset.id,r.cells[5].textContent,r.cells[6].textContent]));
      assert(visible.length >= 10);
      for (const [asset, dollars, market] of visible) {
        const a = assets.find(a => a.n+'|'+a.p === asset);
        assert(a, asset);
        assert.equal(dollars, a.t ? usd(life(a)) : '—', asset);
        assert.equal(market, a.k == null ? '—' : usd(a.k**1.9 * rate), asset);
      }
      // Converted dollar tick labels need their own space beside the y axis.
      assert(await p.locator('#sc svg').evaluate(svg => {
        const right = svg.querySelector('.axt[transform]').getBoundingClientRect().right;
        return [...svg.querySelectorAll('.tk[text-anchor=end]')].every(el => el.getBoundingClientRect().left > right);
      }));
      const missing = assets.find(a => !a.t);
      if (missing) {
        await p.click('#clear');
        await p.fill('#q',missing.n);
        await p.locator('#lbd button').first().click();
        assert.match(await p.innerText('#warn'), /No verdict/);
        assert(!await p.isVisible('#trade .net'));
        await p.click('#clear');
        await p.fill('#q','');
      }
      const hit = await p.locator('nav a:visible').evaluateAll(all=>all.map(a=>{
        const b = a.getBoundingClientRect();
        return b.width > 24 && a.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
      }));
      assert.deepEqual(hit,Array(width === 390 ? 5 : 6).fill(true));
      assert(await p.locator('#pkT tbody tr').first().evaluate(tr=>
        tr.cells[0].offsetWidth >= 100 && tr.cells[3].getBoundingClientRect().right <= innerWidth));
      if (require('../maxpf/data/latest.json').generated.startsWith('2026-12-18'))
        assert.match(await p.locator('#pkT tr').filter({hasText:'Late 1st'}).innerText(),/Even/);
      await p.waitForFunction(() => !document.querySelector('#tfS').textContent.startsWith('Searching'));
      for (const row of await p.locator('#tfList button').allInnerTexts())
        assert.match(row, /You concede|You gain|Even KTC/);
      if (require('../maxpf/data/latest.json').generated.startsWith('2026-12-18')) {
        await p.click('#rtMore');
        const load = i => p.locator('#rtList button[data-i="' + i + '"]').evaluate(b => b.click());
        // Missing assets still suppress a verdict. All five trades containing
        // 2029 rights can now be priced, including the old Oct 8 regression.
        await load(8);
        assert.match(await p.innerText('#warn'), /^Missing value.*No verdict/);
        for (const id of ['#trade .net','#impact','#trade .boxw','#sticky'])
          assert.equal(await p.isVisible(id),false,id);
        for (const i of league === 'sf' ? [1,4,5] : [4,7]) {
          await load(i);
          assert.match(await p.innerText('#warn'), /2029 picks are generic-class estimates/);
          assert.doesNotMatch(await p.innerText('#warn'), /Missing value|No verdict/);
          assert(await p.isVisible('#trade .net'));
          assert(await p.isVisible('#trade .boxw'));
        }
      }
    }
    if (tool === 'maxpf') {
      const snapshot = require('../maxpf/data/latest.json').leagues.find(l => l.slots.includes('superflex') === (league === 'sf'));
      if (snapshot.board_unit === 'payout37' && snapshot.next.for_me?.rows?.length) {
        const displayed = await p.locator('#forme-table tbody tr').evaluateAll(rows =>
          rows.map(tr => [tr.cells[0].textContent,tr.cells[2].textContent]));
        const board = snapshot.next.for_me.rows;
        assert.equal(displayed.length,board.length);
        let previous = Infinity;
        for (const [name, dollars] of displayed) {
          const {model_title: unit} = board.find(r => r.player === name);
          assert.equal(dollars, unit == null ? '—' : '$' + Math.round(unit*3700).toLocaleString('en-US'), name);
          assert(previous >= (unit ?? -1));
          previous = unit ?? -1;
        }
      }
      const report = await p.innerText('#next-tank-body');
      assert.match(report,/Expected prizes/);
      assert.match(report,/Weekly high/);
      assert.doesNotMatch(report,/NaN|undefined|comes out ahead/);
    }
    if (inline) {
      await p.click('#theme');
      assert.equal(new URL(await p.getAttribute(inline,'href')).searchParams.get('theme'),opposite(theme));
      await p.click('#theme');
      assert.equal(new URL(await p.getAttribute(inline,'href')).searchParams.get('theme'),theme);
    }
  }
}
async function main() {
  const b = await chromium.launch({args:['--no-sandbox']});
  try {
    for (const width of [390,1280]) {
      const p = await b.newPage({viewport:{width,height:844},hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
      p.setDefaultTimeout(6000);
      p.on('pageerror',e=>issues.push(e.stack));
      p.on('console',m=>{if (m.type()==='error') issues.push(m.text());});
      for (const league of ['sf','1qb']) for (const theme of ['dark','light']) {
        await history(p,league,theme);
        await fullTools(p,league,theme,width);
        console.log('Checked',width,league,theme);
      }
      await p.close();
    }
  } finally { await b.close(); console.log(JSON.stringify(issues,null,2)); }
  assert.equal(issues.length,0);
}
main().catch(e=>{console.error(e);process.exitCode=1;});

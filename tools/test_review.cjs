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
    ['ktc-redux','.packages'],
    ['maxpf','#now-table tbody tr','#rookies'],
    ['nfl-prospect-model','#rookie .mp-entry']
  ]) {
    const id = [tool,league,theme,width].join(' ');
    await p.goto(root+tool+'/'+param);
    await p.waitForSelector(ready);
    await audit(p,id);
    if (tool === 'ktc-redux') {
      assert.equal(new URL(p.url()).hash, '#trades/packages');
      assert.equal(await p.inputValue('#league'), league);
      assert.equal(await p.getAttribute('html','data-theme'), theme);
      assert.equal(await p.locator('#tfWrap, #as, #exportTrade').count(), 0);
    }
    if (tool === 'maxpf') {
      for (const [id, target] of [['rookies','rookies'], ['reach','odds'], ['fit','odds/fit']]) {
        const to = new URL(await p.getAttribute('#' + id,'href'), p.url());
        assert(to.pathname.endsWith('/dynasty/'));
        assert.equal(to.hash, '#draft/' + target);
        assert.equal(to.searchParams.get('league'),league);
      }
      const snapshot = require('../maxpf/data/latest.json').leagues.find(l => l.slots.includes('superflex') === (league === 'sf'));
      if (snapshot.board_unit === 'payout37' && snapshot.next.for_me?.rows?.length) {
        assert.equal(await p.locator('#forme-table thead th').nth(2).textContent(),'Run $');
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

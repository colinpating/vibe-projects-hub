// DESK_URL is a local Pages root. Optionally set SHOTS and AXE_PATH.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {DESK_URL='http://127.0.0.1:8000/', SHOTS, AXE_PATH} = process.env;

async function inspect(browser, key, theme, width) {
  const page = await browser.newPage({viewport:{width,height:844}, reducedMotion:'reduce',
    isMobile:width===390, hasTouch:width===390});
  const tag = [key,theme,width].join('-');
  const params = '?league='+key+'&theme='+theme;
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  const capture = async (label, selector) => {
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.getAttribute('html','data-theme'),theme);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.doesNotMatch(await page.innerText(selector), /undefined|NaN|Update unavailable/);
    if (SHOTS) await page.screenshot({path:SHOTS+'/'+tag+'-'+label+'.png'});
    if (AXE_PATH) {
      if (!await page.evaluate(()=>!!window.axe)) await page.addScriptTag({path:AXE_PATH});
      const issues = await page.evaluate(async q => (await axe.run(document.querySelector(q),
        {runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']})).violations.map(v=>[v.id,v.nodes[0].target]), selector);
      assert.deepEqual(issues, [], tag+' '+label+' '+JSON.stringify(issues));
    }
  };
  await page.goto(DESK_URL+'dynasty/'+params+'#league/window');
  await page.waitForSelector('.windowtable');
  assert.match(await page.innerText('main'),/includes expected rookies from future drafts/);
  const expected = await page.evaluate(() => ({
    teams:data.teams, owner:me, ranks:windows.map(t=>t.map(s=>s.rank)),
    slots:data.future.slice(1).map(d=>d[me][0].toFixed(1)),
    gains:[3,4].map(h=>lineCash(windows[me][h].me - windowValue({...data, future:data.future.slice(0,1)},mine(),h,null,me))),
    offered:assets.filter(r=>r.season>yrs[2]).length
  }));
  assert.equal(expected.offered,0);
  await capture('lineup-ranks','main');
  await page.goto(DESK_URL+'dynasty/'+params+'#league/teams');
  await page.waitForSelector('.portfolio-team');
  await capture('portfolio','main');
  await page.click('.portfolio-team[data-do="team:'+expected.owner+'"]');
  const future = page.locator('dialog details').filter({hasText:'Future drafts · lineup only'});
  await future.locator('summary').click();
  await future.evaluate(el=>el.scrollIntoView({block:'center'}));
  const rows = await future.locator('tbody tr').evaluateAll(rows=>rows.map(r=>Array.from(r.cells,x=>x.textContent)));
  assert.deepEqual(rows, expected.slots.map((s,i)=>[String(2030+i),s,expected.gains[i]]));
  await capture('replacement-drafts','dialog');
  await page.goto(DESK_URL+'ktc-redux/'+params);
  await page.click('#indexView');
  await page.locator('#winN').evaluate(e=>e.scrollIntoView({block:'center'}));
  const ranks = await page.locator('#winT tbody tr').evaluateAll(rs=>rs.map(r=>[
    r.cells[0].textContent.replace(/ \(you\)$/,''), Array.from(r.querySelectorAll('small'),s=>parseInt(s.textContent,10))]));
  assert.equal(ranks.length, expected.teams.length);
  for(const [name, rank] of ranks) assert.deepEqual(rank,expected.ranks[expected.teams.indexOf(name)]);
  await capture('redux-window','#winCard');
  await page.click('#tvYr [data-yr="4"]');
  const teamRanks = await page.locator('#tvT tbody tr').evaluateAll(rs=>rs.map(r=>r.cells[1].textContent.replace(/ \(you\)$/,'')));
  teamRanks.forEach((name,i)=>assert.equal(expected.ranks[expected.teams.indexOf(name)][4],i+1));
  await capture('redux-2031','#tvWrap');
  await page.close();
  assert.deepEqual(errors,[]);
  console.log(tag,'Draft contribution, Teams and both Redux ranks match');
}

(async () => {
  const browser = await chromium.launch({args:['--no-sandbox']});
  try {
    for(const width of [390,1280]) for(const theme of ['dark','light'])
      for(const key of ['sf','1qb']) await inspect(browser,key,theme,width);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

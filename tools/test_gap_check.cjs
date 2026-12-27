// Run against each release, with a second calculation of the three conversion rates.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
globalThis.ktcPricer = vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../ktc-redux/lineup.js'),'utf8')+'\nktcPricer');
globalThis.modelDollars = p => p.t ? Math.round((p.t.reduce((a,b) => a+b,0)+(p.extra||0))*3700)/100 : null;
const call = (x,y) => Math.max(x,y)<50 ? '' : x>=y*1.2 ? 'buy' : y>=x*1.2 ? 'sell' : '';
(async () => {
  const {priceCheck,sensitivity} = await import('../dynasty/gap-check.mjs');
  const {callOf} = await import('../dynasty/versus.mjs');
  for (const league of ['sf','1qb']) {
    const {assets} = require('../ktc-redux/values-'+league+'.json');
    const before = JSON.stringify(assets);
    const pool = assets.filter(p=>p.t && p.k>0);
    const rate = rows => rows.reduce((a,p)=>a+modelDollars(p),0)/rows.reduce((a,p)=>a+p.k**1.9,0);
    const players = pool.filter(p=>p.p!=='PICK');
    const all = rate(pool), nfl = rate(players);
    const record = {line:1.2,calls:['buy','sell'].flatMap(side=>['RB','WR','TE','QB'].map(pos=>({pos,side})))};
    globalThis.data = {assets};
    globalThis.yrs = [2027];
    const counts = {tested:0,sells:0,removed:0,added:0};
    for (const p of assets) {
      const c = priceCheck(assets,p);
      if (!players.includes(p)) {assert.equal(c,undefined);continue;}
      const pos = rate(players.filter(a=>a.p===p.p));
      const [a,b,d] = [all,nfl,pos].map(x=>x*p.k**1.9);
      const side = call(c.ours,a);
      assert.deepEqual(c,{ours:modelDollars(p), all:a, nfl:b, pos:d, live:side, players:call(c.ours,b), peers:call(c.ours,d)});
      assert.equal(!!sensitivity(c), !!side && (side!==c.players || side!==c.peers));
      const past = callOf(record,{...p,edge:c.ours-a},{pick:1,cls:2020});
      assert.equal(past?.side || '',side===c.players ? side : '');
      counts.tested++;
      counts.sells += +(side==='sell');
      counts.removed += +(side==='sell' && c.players!=='sell');
      counts.added += +(!side && c.players==='buy');
    }
    assert.equal(JSON.stringify(assets), before);
    assert.equal(priceCheck(undefined,players[0]),undefined);
    console.log(league,counts);
  }
})().catch(e=>{console.error(e);process.exit(1);});

// KTC $ must add up on trades that KTC's own calculator (lineup.js) calls even.
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const box = {};
vm.runInNewContext(read('ktc-redux/lineup.js') + ';this.calc = ktcCalc', box);
// One price for the Desk, KTC Redux, the finder and the weekly review.
const power = Number(read('ktc-redux/lineup.js').match(/const KTC_PRICE_POWER = ([\d.]+);/)[1]);
assert.equal(power, 1.9);
let seed = 42;
const pick = (a) => a[Math.floor(((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * a.length)];
for (const league of ['sf', '1qb']) {
  const k = JSON.parse(read(`ktc-redux/values-${league}.json`)).assets.filter((a) => a.t && a.k > 0).map((a) => a.k);
  const top = Math.max(...k);
  for (const [m, n, limit] of [[1, 2, 0.01], [1, 3, 0.02], [1, 4, 0.04], [2, 2, 0.02], [2, 3, 0.01], [3, 3, 0.02]]) {
    const miss = (e) => (p) => {
      const [a, b] = p.map((s) => s.reduce((t, v) => t + v ** e, 0));
      return Math.abs(a - b) / Math.max(a, b);
    };
    const even = [];
    for (let i = 0; even.length < 500 && i < 2e6; i++) {
      const a = Array.from({ length: m }, () => pick(k)), b = Array.from({ length: n }, () => pick(k));
      const r = box.calc(a, b, top);
      if (Math.abs(r.t1 - r.t2) / Math.max(r.t1, r.t2) < 0.015) even.push([a, b]);
    }
    assert(even.length > 100, `${league} ${m}v${n} has too few even trades`);
    const mid = (e) => even.map(miss(e)).sort((x, y) => x - y)[even.length >> 1];
    assert(mid(power) < limit, `${league} ${m}-for-${n} median miss ${mid(power)}`);
    console.log(league, `${m}-for-${n}`, 'median miss', (100 * mid(power)).toFixed(1) + '%', 'raw scores', (100 * mid(1)).toFixed(1) + '%');
  }
}

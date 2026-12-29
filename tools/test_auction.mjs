import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAP, MIXES, SKILL, model } from '../auction/model.mjs';

const data = JSON.parse(readFileSync(new URL('../auction/data.json', import.meta.url)));
const math = model(data);
const positions = ['QB', 'RB', 'WR', 'TE'];
const start = CAP - 2;
const keys = (obj, names) => assert.deepEqual(Object.keys(obj).sort(), names.split(' ').sort());
const number = (...list) => list.forEach(v => assert.ok(Number.isFinite(v), String(v)));
const dollars = v => assert.ok(Number.isInteger(v) && v >= 1 && v <= CAP);
const tuple = (row, length) => {
  assert.ok(Array.isArray(row));
  assert.equal(row.length, length);
  number(...row);
};
const increasing = (rows, strict = false) => {
  assert.ok(rows.length > 1);
  rows.forEach((v, i) => {
    number(v);
    if (i) assert.ok(strict ? v > rows[i-1] : v >= rows[i-1], `${v} after ${rows[i-1]}`);
  });
};

// Allow only the known schema and narrow label formats. Checking both keys
// and values catches new private fields as well as names in existing cells.
keys(data, 'points base slope average curves top prize sales priceYears plan typical bands seasons allen allenGain asOf through sheet formula facts');
assert.match(data.asOf, /^\d{4}-\d\d-\d\d$/);
assert.match(data.through, /^Week \d+ of \d{4}$/);
number(data.base, data.average);
assert.ok(data.slope > 0.02 && data.slope < 0.3);
tuple(data.top, 3);
assert.equal(data.points.length, 14);
for (const row of data.points) {
  tuple(row, 61);
  increasing(row);
}
for (const field of [data.curves, data.sheet, data.facts.fit, data.priceYears]) keys(field, positions.join(' '));
for (const pos of positions) {
  const years = data.priceYears[pos];
  assert.deepEqual(years.map(row => row[0]), [2022, 2023, 2024, 2025, 2026]);
  for (const [year, prices, ...rest] of years) {
    assert.equal(rest.length, 0);
    const sold = data.sales.filter(([p,,,y,k]) => p === pos && y === year && !k);
    assert.equal(prices.length, Math.max(...sold.filter(r => r[2] > 1).map(r => r[1])));
    // Empty above the first rank sold that year, then never rising with a worse rank.
    const first = Math.min(...sold.map(r => r[1])) - 1;
    assert.ok(prices.slice(0, first).every(v => v === null));
    const line = prices.slice(first);
    increasing([...line].reverse());
    const peak = Math.max(...sold.map(r => r[2]));
    assert.ok(line.every(v => v >= 0.5 && v <= peak && Math.abs(v * 10 - Math.round(v * 10)) < 1e-9));
  }
  data.curves[pos].forEach(dollars);
  increasing([...data.curves[pos]].reverse());
  // One row for every rank the league pays $2 or more for. The sheet and the draft room agree.
  assert.deepEqual(data.sheet[pos].map(r => r.slice(0, 2)), data.curves[pos].map((v, i) => [i+1, v]).filter(r => r[1] > 1));
  increasing(data.sheet[pos].map(r => r[2]).reverse());
  for (const [rank, usual, bid] of data.sheet[pos]) {
    assert.ok(Number.isInteger(bid) && bid >= 0);
    assert.ok(Math.abs(bid - Math.floor(math.ceiling([], start, [math.group(pos), usual]))) <= 1, `${pos}${rank}`);
  }
  number(data.facts.fit[pos]);
}
assert.ok(data.sales.length);
for (const [pos, rank, price, year, kept, ...rest] of data.sales) {
  assert.ok(positions.includes(pos) && !rest.length);
  assert.ok(Number.isInteger(rank) && rank >= 1 && rank <= data.curves[pos].length);
  assert.ok(Number.isInteger(price * 2) && price > 0 && price <= CAP);
  assert.ok(Number.isInteger(year) && [0,1].includes(kept));
}
for (const row of data.prize) tuple(row, 2);
increasing(data.prize.map(r => r[0]), true);
const edges = data.prize.flatMap(([x],i) => i ? [(x + data.prize[i-1][0])/2, x] : [x]);
increasing(edges.map(math.prize), true);
assert.equal(data.plan.length, SKILL);
assert.equal(data.typical.length, SKILL);
for (const p of data.plan) {
  keys(p, 'slot g v lo hi typical');
  assert.match(p.slot, /^(QB|RB|REC)\d+$/);
  assert.ok([0,1,2].includes(p.g));
  [p.v, p.lo, p.hi].forEach(dollars);
  if (p.typical !== null) dollars(p.typical);
  assert.ok(p.lo <= p.v && p.v <= p.hi);
}
for (const r of data.typical) {
  tuple(r, 2);
  assert.ok([0,1,2].includes(r[0]));
  dollars(r[1]);
}
keys(data.formula, 'plan typical');
for (const [key, players] of [['typical', data.typical], ['plan', data.plan.map(p => [p.g,p.v])]]) {
  assert.ok(Math.abs(math.score(players)-data.formula[key]) < 0.02, key);
}
assert.equal(data.bands.length, 7);
for (const band of data.bands) {
  keys(band, 'label QB RB WR TE per n');
  assert.match(band.label, /^\$\d+(?:–\d+|\+)?$/);
  for (const obj of [band.per, band.n]) keys(obj, positions.join(' '));
  for (const pos of positions) {
    number(band.n[pos]);
    for (const value of [band[pos], band.per[pos]]) if (value !== null) number(value);
  }
}
for (const rows of [data.allen, data.allenGain]) {
  assert.equal(rows.length, 7);
  for (const row of rows) tuple(row, 3);
  increasing(rows.map(r => r[0]), true);
}
const f = data.facts;
keys(f, 'priceMiss real wins gain trust gaps versus par shapes flex flexBack te allenLow allenHigh allenStop allenBonus dollarsPerPoint fit keepers');
keys(f.gain, 'rank sales wins blind blindWins simple');
tuple(f.gain.simple, 2);
keys(f.gain.wins, 'rank sales');
keys(f.versus, 'rb qb');
for (const row of Object.values(f.versus)) tuple(row, 2);
assert.equal(f.gaps.length, 6);
for (const [i, [label, points, ahead, ...rest]] of f.gaps.entries()) {
  const band = data.bands[i + 1];
  assert.equal(label, band.label);
  assert.ok(Math.abs(points - (band.WR - band.RB)) <= 0.05, label);
  assert.ok(Number.isInteger(ahead) && ahead >= 0 && ahead <= 7 && !rest.length);
}
assert.ok(f.real.length);
tuple(f.wins, 2);
assert.ok(Math.abs(f.wins[0] - f.wins[1]) < 0.1, 'points no longer turn into wins as they do in the real standings');
for (const [year, replay, real, ...rest] of f.real) {
  assert.ok(Number.isInteger(year) && !rest.length);
  number(replay, real);
  assert.ok(Math.abs(replay - real) < 8, `the replay has drifted from the ${year} standings`);
}
keys(f.shapes, 'qb rb wr');
keys(f.keepers, 'perYear saved perTeam points three rookies others');
number(f.gain.rank, f.gain.sales, f.gain.blind, f.gain.blindWins, ...Object.values(f.gain.wins), f.priceMiss);
number(f.trust, f.par, f.flexBack, f.allenLow, f.allenHigh, f.allenStop, f.allenBonus, f.dollarsPerPoint);
number(f.keepers.perYear, f.keepers.saved, f.keepers.perTeam, f.keepers.points, f.keepers.three);
for (const key of ['rookies','others']) tuple(f.keepers[key], 2);
for (const rows of Object.values(f.shapes)) {
  assert.ok(rows.length);
  for (const row of rows) {
    assert.equal(row.length, 2);
    assert.match(row[0], /^(?:\$\d+ and \$\d+|(?:One star|Two|Ladder|Even|Cheap): \d+(?:, \d+){4})$/);
    number(row[1]);
  }
}
for (const rows of [f.flex, f.te]) {
  assert.ok(rows.length);
  for (const row of rows) tuple(row, 2);
}

const s = data.seasons;
keys(s, 'years plan blind te');
assert.deepEqual(s.years, [2020, 2021, 2022, 2023, 2024, 2025, 2026]);
assert.deepEqual(data.allen.map(r => r[0]), s.years);
for (const [, points, peers] of data.allen) {
  assert.ok(points >= f.allenLow && points <= f.allenHigh && peers > 0 && peers < 40);
}
for (const [price, gain, risk] of data.allenGain) {
  dollars(price);
  assert.ok(-15 < risk && risk < gain && gain < 15);
}
const i = data.allenGain.findIndex(r => r[2] <= 0);
assert.ok(i > 0);
const [lo,,a] = data.allenGain[i-1], [hi,,b] = data.allenGain[i];
assert.ok(Math.abs(lo + (hi-lo)*a/(a-b) - f.allenStop) < 1);
assert.equal(s.te.length, s.years.length);
for (const row of s.te) tuple(row, 2);
assert.deepEqual(s.te.map(r => r[1]), [1, 1, 1, 0, 0, 0, 0]);
for (const values of [s.plan, s.blind, s.te.map(r => r[0])]) {
  tuple(values, s.years.length);
  assert.ok(values.every(v => Math.abs(v) < 20 && +v.toFixed(3) === v));
}
// Facts round the two setups or positions separately to tenths.
const avg = xs => xs.reduce((a,b) => a+b, 0) / xs.length;
assert.ok(Math.abs(avg(s.plan) - avg([f.gain.rank, f.gain.sales])) <= 0.055);
assert.ok(Math.abs(avg(s.blind) - f.gain.blind) <= 0.055);
assert.equal(s.blind.filter(v => v > 0).length, f.gain.blindWins);

// The plan's split counts as average, because its edge did not survive the blind test. The average team also
// keeps players, so the plan bought at full price trails it by the keepers' points.
const plan = data.plan.map(p => [p.g, p.v]);
assert.ok(Math.abs(math.expected(plan) + f.keepers.points) < 0.02);
assert.ok(math.expected(plan.map(([g, v]) => [g, v + 2])) > math.expected(plan) + 1);
assert.equal(Math.floor(math.ceiling([], start, [0, data.top[0]], f.allenBonus)), f.allenStop);
// The last half dollar can still buy the last player.
assert.equal(math.ceiling(plan.slice(0, -1), 0.5, plan.at(-1)), 0.5);

// Compare the solver with plain enumeration on repeatable draft states: up to three spots left, half dollars,
// a third quarterback, a price tier that is gone.
let seed = 17;
function random(n) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 2**32 * n);
}
const cost = v => v || 0.5;
function every(have, cash, spots, gap) {
  let top = -Infinity;
  function buy(list, left, open, group, limit) {
    if (!open) {
      const count = [0, 1, 2].map(g => have.concat(list).filter(p => p[0] === g).length);
      if (MIXES.some(mix => mix.every((n, g) => n === count[g]))) top = Math.max(top, math.score(have.concat(list)));
      return;
    }
    for (let g = group; g < 3; g++) {
      for (let v = Math.min(g === group ? limit : 99, data.top[g], left); v >= 0; v--) {
        v = Math.floor(v);
        if (gap?.[0] === g && v > gap[1] && v < gap[2]) continue;
        if (cost(v) + (open - 1) / 2 <= left) buy([...list, [g, v]], left - cost(v), open - 1, g, v);
      }
    }
  }
  buy([], cash, spots, 0, 99);
  return top;
}
for (let i = 0; i < 160; i++) {
  const spots = 1 + random(3);
  const groups = MIXES[random(3)].flatMap((n, g) => Array(n).fill(g));
  for (let k = 0; k < spots; k++) groups.splice(random(groups.length), 1);
  const have = groups.map(g => [g, 1 + Math.floor(data.top[g] * (random(1000) / 1000) ** 2.5)]);
  const cash = (spots + random(spots === 3 ? 34 : 90)) / 2;
  const result = math.best(have, cash);
  const truth = every(have, cash, spots);
  assert.ok(Math.abs(result.points - truth) < 1e-6, JSON.stringify([have, cash]));
  assert.ok(Math.abs(math.score(have.concat(result.buys)) - truth) < 1e-6);
  assert.ok(result.buys.reduce((s, [, v]) => s + cost(v), 0) <= cash);
  const g = random(3);
  const count = [0, 1, 2].map(k => have.filter(p => p[0] === k).length + (k === g));
  if (!MIXES.some(mix => mix.every((n, k) => count[k] <= n))) continue;
  const v = 1 + random(Math.min(data.top[g], Math.max(1, Math.floor(cash))));
  const tier = [g, Math.max(1, Math.ceil(v * 0.75) - 1), Math.floor(v * 1.33) + 1];
  const pass = every(have, cash, spots, tier) - data.slope / 2;
  let most = 0;
  for (let bid = 0.5; bid <= cash - (spots - 1) / 2; bid += 0.5) {
    const own = every([...have, [g, v]], cash - bid, spots - 1, tier);
    if (own >= pass) most = bid;
  }
  assert.equal(math.ceiling(have, cash, [g, v]), most, JSON.stringify([have, cash, g, v]));
}
// Three strong backs already kept: a $2 receiver is still a $2 receiver.
const strong = [6, 12, 14].map(rank => [1, math.price('RB', rank)]);
assert.ok(math.ceiling(strong, 115, [2, 2]) <= 3);
console.log('Auction data, privacy, prices, prizes, rosters and bids passed.');

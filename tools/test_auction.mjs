import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAP, SKILL, model } from '../auction/model.mjs';

const data = JSON.parse(readFileSync(new URL('../auction/data.json', import.meta.url)));
const math = model(data);
const positions = ['QB', 'RB', 'WR', 'TE'];
const start = CAP - 2;
const keys = (obj, names) => assert.deepEqual(Object.keys(obj).sort(), names.split(' ').sort());
const number = v => assert.ok(Number.isFinite(v));
const dollars = v => assert.ok(Number.isInteger(v) && v >= 1 && v <= CAP);
const tuple = (row, length) => {
  assert.ok(Array.isArray(row));
  assert.equal(row.length, length);
  row.forEach(number);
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
keys(data, 'points base slope trust curves top prize sales plan typical bands allen allenGain asOf through sheet formula facts');
assert.match(data.asOf, /^\d{4}-\d\d-\d\d$/);
assert.match(data.through, /^Week \d+ of \d{4}$/);
number(data.base);
assert.ok(data.slope > 0 && data.slope < 1);
assert.ok(data.trust > 0 && data.trust <= 1);
// A typical team forecasts no edge. The same split with more talent forecasts more points.
assert.ok(Math.abs(math.expected(data.typical)) < 1e-9);
assert.ok(math.expected(data.typical.map(([g, v]) => [g, v + 2])) > 1);
tuple(data.top, 3);
assert.equal(data.points.length, 14);
for (const row of data.points) {
  tuple(row, 61);
  increasing(row);
}
for (const field of [data.curves, data.sheet, data.facts.fit]) keys(field, positions.join(' '));
for (const pos of positions) {
  data.curves[pos].forEach(dollars);
  increasing([...data.curves[pos]].reverse());
  increasing(data.sheet[pos].map(row => row[0]), true);
  for (const row of data.sheet[pos]) {
    tuple(row, 3);
    const [rank, usual, bid] = row;
    assert.equal(data.curves[pos][rank-1], usual);
    assert.ok(Number.isInteger(bid) && bid >= 0 && bid <= start-SKILL+1);
    // The bid sheet and the draft room agree, and no bid reaches the price of a clearly better player.
    assert.ok(Math.abs(bid - math.ceiling([], start, SKILL, [math.group(pos), usual])) <= 1);
    assert.ok(bid <= Math.floor(usual * 1.33) + 2);
  }
  number(data.facts.fit[pos]);
}
assert.ok(data.sales.length);
for (const row of data.sales) {
  const [pos, rank, price, year, kept] = row;
  assert.ok(positions.includes(pos));
  tuple(row.slice(1), 4);
  assert.ok(Number.isInteger(rank) && rank >= 1 && rank <= data.curves[pos].length);
  dollars(price);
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
  number(data.formula[key]);
  assert.ok(Math.abs(math.score(players)-data.formula[key]) < 0.01);
}
assert.ok(data.bands.length);
for (const band of data.bands) {
  keys(band, 'label QB RB WR TE per n');
  assert.match(band.label, /^\$\d+(?:–\d+|\+)?$/);
  for (const obj of [band.per, band.n]) keys(obj, positions.join(' '));
  for (const pos of positions) {
    number(band.n[pos]);
    for (const value of [band[pos], band.per[pos]]) if (value !== null) number(value);
  }
}
assert.ok(data.allen.length && data.allenGain.length);
for (const row of data.allen) {
  const [year, price, kept, points] = row;
  assert.equal(row.length, 4);
  number(year);
  if (price !== null) dollars(price);
  assert.ok([0,1].includes(kept));
  number(points);
}
for (const row of data.allenGain) tuple(row, 2);
const f = data.facts;
keys(f, 'gain mid par shapes flex flexBack allenLow allenHigh allenAt24 dollarsPerPoint fit keepers allenBonus');
keys(f.gain, 'rank sales blind' + ('seasons' in f.gain ? ' seasons' : ''));
keys(f.mid, 'rb wr seasons');
keys(f.shapes, 'qb rb wr');
keys(f.keepers, 'perYear saved perTeam rookies others points');
for (const field of [f.gain, f.mid]) Object.values(field).forEach(number);
for (const key of ['par','flexBack','allenLow','allenHigh','allenAt24','dollarsPerPoint','allenBonus']) number(f[key]);
for (const key of ['perYear','saved','points','perTeam']) number(f.keepers[key]);
for (const key of ['rookies','others']) tuple(f.keepers[key], 2);
for (const rows of Object.values(f.shapes)) {
  assert.ok(rows.length);
  for (const row of rows) {
    assert.equal(row.length, 2);
    assert.match(row[0], /^(?:\$\d+ and \$\d+|(?:One star|Two|Ladder|Even|Cheap): \d+(?:, \d+)+)$/);
    number(row[1]);
  }
}
assert.ok(f.flex.length);
for (const row of f.flex) tuple(row, 2);

// Seed the partial teams for repeatable CI. Buy a shuffled subset of an
// affordable roster at market, so spending all remaining dollars is feasible.
let seed = 17;
function random(n) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 2**32 * n);
}
function check(roster, left) {
  const spots = SKILL - roster.length;
  const {points, buys} = math.best(roster, left, spots);
  assert.equal(buys.length, spots);
  assert.equal(buys.reduce((sum,[,price]) => sum+price, 0), left);
  const full = roster.concat(buys);
  [2,4,5].forEach((min,g) => assert.ok(full.filter(([pos]) => pos === g).length >= min));
  assert.ok(Math.abs(points - math.score(full)) < 1e-8);
  for (const pos of positions) {
    const player = [math.group(pos), math.price(pos, 1 + random(data.curves[pos].length))];
    const bid = math.ceiling(roster, left, spots, player);
    assert.ok(Number.isInteger(bid) && bid >= 0 && bid <= left-spots+1);
  }
  return buys;
}
const full = check([], start);
for (let i = 0; i < 10; i++) {
  const pool = full.slice();
  const roster = Array.from({length: 1 + random(SKILL-1)}, () => pool.splice(random(pool.length), 1)[0]);
  check(roster, start - roster.reduce((s,[,v]) => s+v, 0));
}
console.log('Auction data, privacy, points, prizes, rosters and ceilings passed.');

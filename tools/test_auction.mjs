import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAP, MIXES, SKILL, model, likelyPrice, stopPrice, priceGap, relink } from '../auction/model.mjs';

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
keys(data, 'points base slope average curves top prize sales priceYears plan typical bands seasons allen allenGain asOf projected through sheet formula facts room');
assert.match(data.asOf, /^\d{4}-\d\d-\d\d$/);
assert.ok(Number.isInteger(data.projected) && data.projected >= 0);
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
  assert.deepEqual(years.map(row => row[0]), [...new Set(data.sales.map(r => r[3]))].sort());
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
  // One row for every rank the league pays $2 or more for. The historical sheet uses the original rank-only calculation.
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
  assert.equal(rows.length, rows === data.allen ? data.seasons.years.length : 7);
  for (const row of rows) tuple(row, 3);
  increasing(rows.map(r => r[0]), true);
}
const f = data.facts;
keys(f, 'priceMiss real wins gain trust gaps versus par shapes flex flexBack te allenLow allenHigh allenStop allenBonus dollarsPerPoint fit keepers dollar priceGaps money forced follow');
const room = data.room;
keys(room, 'overall overallWeight moneyWeight ratio teams reserve slots quarterbacks miss keepers');
keys(room.keepers, 'count paid usual');
number(...Object.values(room.keepers));
assert.ok(room.keepers.count > 0 && room.keepers.count <= 3 * room.teams);
assert.ok(room.keepers.paid > 0 && room.keepers.paid < room.keepers.usual && room.keepers.usual <= CAP);
keys(room.overall, positions.join(' '));
for (const coefficients of Object.values(room.overall)) {
  tuple(coefficients, 3);
  assert.ok(coefficients.every(x => x > 0));
}
keys(room.miss, 'usual likely');
for (const error of Object.values(room.miss)) {
  tuple(error, 2);
  assert.ok(error.every(v => v >= 0 && v < CAP));
}
number(room.overallWeight, room.moneyWeight, room.ratio);
assert.ok(room.ratio > 0 && [room.overallWeight, room.moneyWeight].every(v => v >= 0 && v <= 1));
assert.equal(room.teams, 12);
assert.equal(room.slots, room.teams * SKILL);
assert.ok(Number.isInteger(room.quarterbacks) && room.quarterbacks >= 2 * room.teams && room.quarterbacks <= 3 * room.teams);
assert.ok(Number.isInteger(room.reserve) && room.reserve >= room.teams && room.reserve < CAP);

const board = JSON.parse(readFileSync(new URL('../auction/board.json', import.meta.url)));
keys(board, 'season asOf players');
assert.match(board.asOf, /^\d{4}-\d\d-\d\d$/);
assert.equal(board.season, Number(board.asOf.slice(0, 4)));
assert.ok(Number.isFinite(Date.parse(board.asOf)));
const seen = new Set();
for (const [pos, rank, overall, name, ...rest] of board.players) {
  assert.ok(!rest.length && positions.includes(pos));
  assert.ok(Number.isInteger(rank) && rank >= 1 && rank <= data.curves[pos].length);
  assert.ok(!seen.has(pos + rank));
  seen.add(pos + rank);
  assert.ok(overall === null || Number.isInteger(overall) && overall > 0);
  assert.match(name, /^\p{L}[\p{L} .’'-]*$/u);
}
assert.equal(seen.size, positions.reduce((n, pos) => n + data.curves[pos].length, 0));

number(f.follow);
assert.ok(f.follow >= 0 && f.follow <= 1);
assert.equal(f.dollar.length, 3);
assert.ok(f.forced.length);
for (const [label, points, ...rest] of [...f.dollar, ...f.forced]) {
  assert.ok(!rest.length);
  number(points);
  assert.match(label, /^(?:A higher-ranked player|More than usual for the same rank|One the overall ranking likes more|Star receiver, good back|Star back|Two star backs|Star receiver|No back over \$\d+|A star at each|Nobody over \$\d+)$/);
}
assert.deepEqual(f.money.map(r => r[0]), data.priceYears.QB.map(r => r[0]));
for (const row of f.money) {
  tuple(row, 3);
  assert.ok(row.slice(1).every(v => Math.abs(v) < 1));
}
assert.equal(f.priceGaps.length, 5);
// The page says overpays lost every season.
assert.ok(f.priceGaps.slice(-2).every(row => row[2] === 0));
for (const [label, points, ahead, buys, ...rest] of f.priceGaps) {
  assert.ok(!rest.length);
  assert.match(label, /^(?:Within \$5|\$(?:5–10|10\+) (?:over|under))$/);
  number(points);
  assert.ok(label === 'Within $5' ? ahead === null : Number.isInteger(ahead) && ahead >= 0 && ahead <= f.money.length);
  assert.ok(Number.isInteger(buys) && buys > 0);
}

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
  assert.ok(Number.isInteger(ahead) && ahead >= 0 && ahead <= data.seasons.years.length && !rest.length);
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
assert.ok(s.years.length >= 7);
assert.deepEqual(s.years, s.years.map((_,i) => 2020 + i));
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
assert.deepEqual(s.te.map(r => r[1]), s.years.map(y => +(y <= 2022)));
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

// Two keepers leave $112 above the minimum for QB2, RB1, RB2 and TE1.
// The quarterback limit excludes QB3 and the second receiver just misses the cut.
const sample = model({...data, curves: {QB:[24,16,10], RB:[33,23,7], WR:[40,18,9], TE:[19,8]},
  room: {...room, keepers:{count:2, paid:10, usual:21}, teams:1, reserve:2, slots:6, quarterbacks:2, ratio:1, overallWeight:0.25, moneyWeight:0.8,
    overall: {...room.overall, RB:[50,0.1,2]}}});
const list = {players:[['RB',1,3,'Back']]};
const own = [{pos:'QB', rank:1, paid:12, keeper:true}];
const theirs = [{pos:'WR', rank:1, paid:20, keeper:true}];
const market = sample.market(list, own, theirs);
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, `${a} vs ${b}`);
close(sample.market(list).m, 1);
// With one keeper in, price the five open ranks before subtracting the
// missing keeper's $20 above minimum. His assumed salary is $10.
close(sample.market(list, own).m, (148-12-10-4)/(15+39+32+22+18-20));
close(market.m, 112/(15+32+22+18));
const expected = 1 + (32 + 0.25 * (50 * Math.exp(-0.4) - 33)) * (1 + 0.8 * (112/87-1));
close(market.all.RB[0].likely, expected);
close(market.all.TE[0].likely, 1 + 18 * (1 + 0.8 * (112/87-1)));
const missing = {pos:'RB',rank:1,paid:null,order:2};
const later = {pos:'QB',rank:2,paid:37,order:3};
const replayed = sample.market(list, [...own, later], [...theirs, missing]);
close(replayed.all.RB[0].paid, expected);
const opening = 112/87;
const late = (148 - 12 - 20 - expected - 37 - 2) / (22 + 18);
close(replayed.m, opening * 47/87 + late * 40/87);
// Unknown second sale uses the already damped price after the first sale.
const afterQB = opening * 15/87 + (148-12-20-37-3)/72 * 72/87;
const next = sample.market(list, [...own, later], [...theirs, {...missing, order:4}]);
close(next.all.RB[0].paid, 1 + (expected-1) * (1 + 0.8*(afterQB-1)) / (1 + 0.8*(opening-1)));
close(sample.market(list, own, [...theirs, {...missing,paid:1}]).m, opening*32/87 + 1.4*55/87);

// Eighteen $16 players. Each real keeper costs $15, assumed ones cost $7.
// The stand-ins stay all draft: eleven keepers need three and twelve need two.
const flat = model({...data, curves:{RB:Array(18).fill(16)}, room:{...room, teams:2, reserve:12,
  slots:18, quarterbacks:0, ratio:1, keepers:{count:14, paid:7, usual:11}}});
const twelve = Array.from({length:12}, (_,i) => ({pos:'RB', rank:i+1, paid:15, keeper:true}));
const sale = {pos:'RB', rank:13, paid:30, keeper:false};
close(flat.market(null, [], twelve).m, 90/70);
close(flat.market(null, [], [...twelve.slice(0,11), sale]).m, (98/75)*15/75 + (69/60)*60/75);
close(flat.market(null, [], [...twelve, sale]).m, (90/70)*15/70 + (61/55)*55/70);
close(flat.market(null, [], [...twelve, {...sale,paid:null}]).all.RB[12].paid,
  1 + 15 * (1 + room.moneyWeight * (90/70 - 1)));

// A minimum-price sale once cut a star by $8, because the stand-ins vanished with it.
const dozen = Array.from({length:12}, (_,i) => ({pos:'RB', rank:i+10, paid:10, keeper:true, order:i+1}));
const dollar1 = {pos:'WR', rank:data.curves.WR.length, paid:null, keeper:false, order:13};
const [before, after] = [dozen, [...dozen, dollar1]].map(others => math.market(board, [], others, start));
assert.ok(Math.abs(before.all.RB[0].likely - after.all.RB[0].likely) < 0.1);
assert.ok(Math.abs(before.stops('RB').get(before.all.RB[0]) - after.stops('RB').get(after.all.RB[0])) <= 0.5);

// Saved players follow their names to a new list, and no two share a rank.
{
  const curves = {QB:[9,5,1], RB:[60,40,20,1]};
  const list = {players: [['RB',1,1,'B Back'], ['RB',2,2,'A Back'], ['RB',3,9,'C Back'], ['RB',4,20,'D Back'], ['QB',1,30,'Josh Allen']]};
  const saved = [{pos:'RB',rank:2}, {pos:'RB',rank:1,name:'A Back'}, {pos:'RB',rank:2,name:'Gone Back'}, {pos:'QB',rank:3,allen:true}];
  relink(saved, curves, list);
  assert.deepEqual(saved.map(p => p.rank), [3, 2, 5, 1]);
  assert.deepEqual(curves.RB, [60,40,20,1,1]);
  assert.deepEqual(list.players.at(-1), ['RB',5,null,'Gone Back']);
}
// With the names missing, a saved rank past the end once froze the page.
{
  const curves = {RB:[60,40]}, saved = [{pos:'RB',rank:4,name:'Gone Back'}];
  relink(saved, curves, undefined);
  assert.equal(saved[0].rank, 4);
  assert.deepEqual(curves.RB, [60,40,1,1]);
}

assert.deepEqual(priceGap(30,23,31,true), {});
assert.deepEqual(priceGap(34,23,31,true), {aboveStop:3});
assert.deepEqual(priceGap(30,23,27,false), {over:7});
assert.deepEqual(priceGap(25,23,22,false), {aboveStop:3});
assert.deepEqual(priceGap(18,23,17,false), {aboveStop:1});
assert.deepEqual(priceGap(18,23,19,false), {under:5});
assert.deepEqual([0.1,1.49,1.5,17.32,17.75].map(likelyPrice), [1,1,2,17,18]);
assert.deepEqual([0,0.5,1.5,12.5,13.5].map(b => stopPrice(b,13.5)), [0,0.5,1,12,13.5]);
assert.equal(market.all.RB[0].cost, Math.round(expected));

// Eight paid players, four open spots and only four half dollars.
const short = ['QB','QB','RB','RB','RB','WR','WR','WR'].map((pos,i) =>
  ({pos, rank:i+1, paid:i ? 18 : 20, keeper:false}));
const broke = math.market(board, short, [], 2);
const last = broke.best();
assert.equal(last.buys.length, 4);
assert.ok(last.buys.every(p => p.filler && p.cost === 0.5));
close(last.points, math.score(short.map(p => [math.group(p.pos),math.price(p.pos,p.rank)])) -
  2 * data.slope + (broke.all.QB[0].allen ? f.allenBonus : 0));
for (const pos of positions) {
  const candidate = broke.all[pos].find(p => !p.taken);
  assert.equal(broke.stops(pos).get(candidate), 0.5);
}
assert.equal(sample.market(list, [], [{...theirs[0],paid:145}]).m, 0.7);
assert.equal(sample.market(list, [{...own[0],paid:1}], [{...theirs[0],paid:1}]).m, 1.4);
for (const source of [undefined, null, {}, {players:[]}]) {
  const fallback = math.market(source);
  assert.equal(fallback.m, 1);
  assert.equal(fallback.best().buys.length, SKILL);
  for (const pos of positions) {
    const first = fallback.all[pos][0];
    assert.equal(first.name, undefined);
    assert.equal(first.likely, first.usual);
    assert.ok(fallback.stops(pos).get(first) > 0);
  }
}

// Enumerate distinct sets of actual players, including all mandatory players.
// For every completed set, any member could have been on the block. Its
// highest affordable price is the cash left after buying all the others.
function bruteForce(snapshot, cash) {
  const players = Object.values(snapshot.all).flat();
  const have = players.filter(p => p.mine);
  const left = players.filter(p => !p.taken);
  const score = team => math.score(team.map(p => [math.group(p.pos), p.allen ? data.top[0] : p.usual])) +
    (team.some(p => p.allen) ? f.allenBonus : 0);
  const cost = buys => buys.reduce((sum,p) => sum + Math.round(p.likely), 0);
  // For each subset of real purchases, fill every legal empty spot
  // for 50 cents. All such completions have the same score and cost.
  const pass = left.map(() => -Infinity), choices = left.map(() => []);
  let top = -Infinity;
  function visit(i, picked) {
    const team = have.concat(picked);
    const counts = [0,1,2].map(g => team.filter(p => math.group(p.pos) === g).length);
    if (!MIXES.some(mix => mix.every((n,g) => n >= counts[g]))) return;
    const empty = SKILL - team.length;
    const points = score(team) - empty * data.slope / 2;
    const spare = cash - cost(picked) - empty / 2;
    if (spare >= 0) top = Math.max(top, points);
    left.forEach((p,j) => {
      if (picked.includes(p)) {
        const bid = spare + Math.round(p.likely);
        if (bid > 0) choices[j].push([points, bid]);
      } else if (spare >= 0) pass[j] = Math.max(pass[j], points);
    });
    if (empty) for (let j = i; j < left.length; j++) visit(j+1, [...picked,left[j]]);
  }
  visit(0, []);
  const best = snapshot.best();
  if (top === -Infinity) assert.equal(best, null);
  else {
    const real = best.buys.filter(p => !p.filler);
    const fills = best.buys.length - real.length;
    close(best.points, top);
    close(best.points, score(have.concat(real)) - fills * data.slope/2);
    assert.equal(new Set(best.buys).size, SKILL-have.length);
    assert.ok(cost(real) + fills/2 <= cash && real.every(p => left.includes(p)));
    // The page must never list a target at more than the stop price it shows for him.
    assert.ok(real.every(p => p.cost === likelyPrice(p.likely) && stopPrice(snapshot.stops(p.pos).get(p), cash) >= p.cost));
    const counts = [0,1,2].map(g => have.concat(best.buys).filter(p => p.g === g).length);
    assert.ok(MIXES.some(mix => mix.every((n,g) => n === counts[g])));
  }
  left.forEach((p,i) => {
    let stop = 0;
    for (const [points,bid] of choices[i]) {
      if (points + data.slope/2 + 1e-9 >= pass[i]) stop = Math.max(stop, bid);
    }
    assert.equal(snapshot.stops(p.pos).get(p), stop, p.pos + p.rank);
  });
}
for (let trial = 0; trial < 90; trial++) {
  const curves = {}, players = [], mine = [], others = [];
  const sizes = [3, 4+random(2), 3+random(2), 2];
  for (const [i,pos] of positions.entries()) {
    const curve = curves[pos] = Array.from({length:sizes[i]}, () => 1+random(17)).sort((a,b) => b-a);
    for (const rank of curve.keys()) {
      const allen = pos === 'QB' && !rank && trial % 2 === 0;
      players.push([pos, rank+1, random(3) ? random(200)+1 : null, allen ? 'Josh Allen' : 'Player']);
      const entry = {pos, rank:rank+1, paid:1+random(7), allen};
      if (trial && random(3) === 0 && mine.length < 10) mine.push(entry);
      else if (trial && random(9) === 0 && others.length < 3) others.push(entry);
    }
  }
  const cash = trial ? (10 + random(260))/2 : start;
  const snapshot = model({...data, curves}).market({players}, mine, others, cash);
  bruteForce(snapshot, cash);
}
console.log('Auction data, privacy, prices, prizes, rosters and live bids passed.');

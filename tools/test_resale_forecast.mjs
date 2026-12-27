// Independent predictions from the research fit, using synthetic players.
// All outcomes are nominal next-December prices, before discounting.
import assert from 'node:assert/strict';
import { forecastExit, spreadError } from '../dynasty/resale-forecast.mjs';

const examples = [
  ['QB', 28, [3, 2.1, 2, .5, .4], 200, 197.76878769, 183.01212840],
  ['WR', 23, [2, 1.5, 1, .75, .5], 240, 216.53518822, 220.81233036],
  ['RB', 26, [2, 1.5, 1, .6, .2], 130, 104.38272119, 109.74314016],
  ['TE', 29, [1, .8, .75, .5, .25], 100, 79.96480421, 89.17146845],
  ['TE', 23, [0, 0, 0, 0, 0], 3, 2.40584460, 2.91321975],
  ['QB', 22.25, [.2, .2, .1, .1, .05], 12.5, 11.52270253, 14.16524158],
  ['WR', 23.25, [.1, .1, .05, .05, .01], 25, 22.04627371, 25.02606731],
  ['RB', 26.25, [.45, .17, .1, .03, .01], 37.5, 23.01106956, 28.51088031],
  ['TE', 23.25, [.4, .2, .2, .1, .05], 49.5, 19.68811713, 28.59830169],
  ['TE', 23.25, [.4, .2, .2, .1, .05], 50, 19.92723667, 28.86598300],
  ['QB', 39, [2, 1, .3, .2, .1], 300, 91.99739211, 60.10010963],
];
for (const [p, age, t, market, sf, one] of examples) {
  const input = Object.freeze({ p, age, t: Object.freeze(t) });
  for (const [league, expected] of [['sf', sf], ['1qb', one]]) {
    const result = forecastExit(league, input, market);
    assert.ok(Number.isFinite(result) && Math.abs(result - expected) < 1e-6, league + ' ' + p);
    for (const position of ['QB', 'RB', 'TE', 'WR']) {
      assert.ok(spreadError(league, p, position) > 0);
      assert.equal(spreadError(league, p, position), spreadError(league, position, p));
    }
  }
}

// Hold player quality fixed. A better opening quote should never cost a
// low-price player future resale value, even when the two fits disagree.
for (const lg of ['sf', '1qb']) {
  for (const p of ['QB', 'WR', 'RB', 'TE']) {
    for (const age of [20, 25, 29, 32, 39]) {
      for (const t of [[0, 0, 0, 0, 0], [.3, .2, .1, 0, 0], [1, 2, 1, .5, .2]]) {
        const quote = market => forecastExit(lg, { p, age, t }, market);
        const first = quote(1e-8);
        assert.ok(Number.isFinite(first) && first >= 0 && first < 1e-6);
        let prior = first;
        for (let j = 1; j <= 500; j++) {
          const value = quote(j / 10);
          assert.ok(Number.isFinite(value) && value >= prior - 1e-10);
          prior = value;
        }
        for (const k of [25, 50]) {
          const h = 1e-6;
          const left = (quote(k) - quote(k - h)) / h;
          const right = (quote(k + h) - quote(k)) / h;
          // A negative legacy slope above $50 would contradict monotonicity
          // below $50. Stop at a flat tangent in this extreme age case.
          assert.ok(Math.abs(left - Math.max(0, right)) < .001, [lg, p, age, k, left, right]);
        }
      }
    }
  }
}

const player = { p: 'QB', age: 24, t: [1, 1, 1, 1, 1] };
for (const bad of [{ p: 'PICK' }, { p: 'DEF' }, { age: null }, { age: 0 }, { t: [] },
  { t: [1, 2, 3, 4, NaN] }, { t: [1, 2, null, 4, 5] }, { extra: 0.1 }]) {
  assert.equal(forecastExit('sf', { ...player, ...bad }, 150), null);
}
for (const price of [undefined, null, 0, -1, Infinity, '10']) {
  assert.equal(forecastExit('sf', player, price), null);
}
assert.equal(forecastExit('other', player, 150), null);
assert.equal(forecastExit('sf', null, 150), null);
assert.equal(spreadError('1qb', 'WR', 'QB'), 78.17);
assert.equal(spreadError('sf', 'RB', 'WR'), 82.54);
assert.equal(spreadError('sf', 'WR', 'PICK'), null);
assert.equal(spreadError('other', 'WR', 'QB'), null);
console.log('Both formats match resale fixtures and historical error scales.');

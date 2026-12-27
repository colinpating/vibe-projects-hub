// Independent predictions from the research fit, using synthetic players.
// All outcomes are nominal next-December prices, before discounting.
import assert from 'node:assert/strict';
import { forecastExit, spreadError } from '../dynasty/resale-forecast.mjs';

const examples = [
  ['QB', 28, [3, 2.1, 2, .5, .4], 200, 197.76878769, 183.01212840],
  ['WR', 23, [2, 1.5, 1, .75, .5], 240, 216.53518822, 220.81233036],
  ['RB', 26, [2, 1.5, 1, .6, .2], 130, 104.38272119, 109.74314016],
  ['TE', 29, [1, .8, .75, .5, .25], 100, 79.96480421, 89.17146845],
  ['TE', 23, [0, 0, 0, 0, 0], 3, 0, 0],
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

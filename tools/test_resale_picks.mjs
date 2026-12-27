import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickExit } from '../dynasty/resale-picks.mjs';

const pick = x => ({ p: 'PICK', season: 2027, rd: Number(x[0]), x });
for (const league of ['1qb', 'sf']) {
  const read = f => JSON.parse(readFileSync(new URL('../ktc-redux/' + f + '-' + league + '.json', import.meta.url)));
  const { assets } = read('values');
  const [first] = read('insights').years;
  const next = assets.filter(a => a.p === 'PICK' && a.season === first);
  assert.equal(next.length, 60);
  for (const asset of assets) {
    const value = pickExit(league, Object.freeze(asset), first);
    if (next.includes(asset)) assert.ok(Number.isFinite(value) && value >= 0);
    else assert.equal(value, null);
  }
  let previous = Infinity;
  for (let rank = 0; rank < 60; ++rank) {
    const slot = (1 + Math.floor(rank / 12)) + '.' + String(1 + rank % 12).padStart(2, '0');
    const value = pickExit(league, pick(slot), 2027);
    assert.ok(Number.isFinite(value) && value > 0 && value <= previous);
    if (rank % 4) assert.equal(value, previous);
    previous = value;
  }
  for (const invalid of [null, {}, pick('0.12'), pick('1.00'), pick('1.13'), pick('3.8'),
    pick('6.01'), { ...pick('3.06'), rd: 4 }, { ...pick('3.06'), generic: true }]) {
    assert.equal(pickExit(league, invalid, 2027), null);
  }
}
assert.equal(pickExit('other', pick('2.10'), 2027), null);
for (const slot of ['3.06', '3.07']) {
  const gap = pickExit('1qb', pick('2.10'), 2027) - pickExit('1qb', pick(slot), 2027);
  assert.ok(Math.abs(gap - 10.7474124) < 1e-6);
}

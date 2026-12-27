// Run after copy_redux.py and tools/build_resale_play.py. No external data or dependencies.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { annualPlay } from '../dynasty/resale-play.mjs';
import plays, { season } from '../dynasty/resale-play-data.mjs';

for (const league of ['sf', '1qb']) {
  const read = stem => JSON.parse(readFileSync(new URL('../ktc-redux/' + stem + '-' + league + '.json', import.meta.url)));
  const values = read('values'), basis = read('basis');
  assert.equal(basis.run, values.run);
  assert.equal(basis.review, values.review);
  assert.equal(basis.years[0], season);
  const evidence = Object.values(basis.rows);
  let count = 0;
  for (const p of values.assets) {
    const row = evidence.find(q => p.n === q.n && p.o === q.o && p.p === q.p);
    const play = annualPlay(league, p, row, season);
    if (!p.t || p.p === 'PICK') {
      assert.equal(play, null);
      continue;
    }
    assert.ok(Number.isFinite(play) && play >= 0, league + ' · regenerate pre-sale play for ' + p.n);
    assert.equal(annualPlay(league, p, row, season + 1), null);
    assert.equal(annualPlay(league, p, { ...row, o: -1 }, season), null);
    const t = [...p.t];
    t[4] += .01;
    assert.equal(annualPlay(league, { ...p, t }, row, season), null);
    count++;
  }
  assert.equal(count, Object.keys(plays[league]).length);
  console.log(league, count, 'priced players matched the pre-sale forecast');
}

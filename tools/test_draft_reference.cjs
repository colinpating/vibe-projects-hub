// Compare the old public dashboard's own calculations, not checked-in expected totals.
// Instrument only the browser's test response. No ballots, private inputs or new network calls.
const { chromium } = require('playwright'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const read = (name) => JSON.parse(fs.readFileSync('nfl-prospect-model/' + name + '.json'));
const errors = [],
  counts = {};
function compare(field, a, b, tag) {
  counts[field] = (counts[field] || 0) + 1;
  if (
    (a == null && b == null) ||
    a === b ||
    (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-8)
  )
    return;
  const id = field + ' failures';
  if ((counts[id] = (counts[id] || 0) + 1) <= 2) errors.push([tag, field, a, b]);
}
(async () => {
  const { years, positions, prices, catalog, payoutDepth, legacy, strength } =
    await import('../dynasty/class-data.mjs');
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const p = await browser.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/nfl-prospect-model/', (route) => {
      const body = fs
        .readFileSync('nfl-prospect-model/index.html', 'utf8')
        .replace(
          'const both = (wr, rb, te, qb, part)',
          'window.compareClass=build; const both = (wr, rb, te, qb, part)',
        )
        .replace(
          'function depth(list, reference, metric, year) {',
          'window.priceBoard=players; window.depth=depth; function depth(list, reference, metric, year) {',
        )
        .replace(
          'const max = Math.max(1, ...cols.flatMap',
          'if(window.examine)return cols; const max = Math.max(1, ...cols.flatMap',
        );
      return route.fulfill({ contentType: 'text/html', body });
    });
    await p.goto(process.env.DESK_URL + 'nfl-prospect-model/');
    for (const k of ['sf', '1qb']) {
      const db = catalog(read('classes-' + k), read('profiles/index'));
      const league = k === 'sf' ? 'superflex' : '1qb';
      const originals = await p.evaluate((lg) => {
        window.examine = true;
        const groups = Array.from({ length: 20 }, (_, i) => 2027 - i);
        return groups.map((y) => {
          const b = compareClass(
            ...['wr', 'rb', 'te', 'qb'].map((t) => FILES[t + '_players']),
            lg,
            lg === 'superflex' ? 'on' : 'off',
            y,
          );
          const board = priceBoard('all', y, lg),
            past = groups.filter((t) => t !== y && t < 2027).map((t) => priceBoard('all', t, lg));
          return { ...b, board, units: ['money', 'points', 'par'].map((u) => depth(board, past, u, y)) };
        });
      }, league);
      for (const [pos, validation] of [
        ['RB', 'rb_validation'],
        ['WR', 'validation'],
      ]) {
        const check = await p.evaluate(
          (v) => dash.data(v).data.find((row) => row.measure === 'full'),
          validation,
        );
        const [n, accuracy] = db.accuracy(pos);
        assert.equal(n, check.n);
        assert.equal(+accuracy.toFixed(2), check.spearman);
      }
      const positionBoards = await p.evaluate(
        (lg) => ['qb', 'rb', 'wr', 'te'].map((pos) => priceBoard(pos, 2027, lg)),
        league,
      );
      for (const [i, pos] of positions.entries()) {
        const sorted = prices(db.pool(2027, pos));
        assert.deepEqual(
          sorted.map((t) => [t.n, t.points, t.value, t.par]),
          positionBoards[i].map((t) => [t.player, t.points, t.money, t.par]),
        );
      }
      // Live prices move. Exercise both tie breaks independently of this week's class.
      const tied = [
        { n: 'Earlier pick', p: 'WR', slot: 45, price: 0.01, par: 13, projected: 10 },
        { n: 'Higher projection', p: 'WR', slot: 60, price: 0.01, par: 14, projected: 11 },
      ];
      for (const pair of [tied, tied.slice().reverse()]) {
        const fixture = {
          pool: (year, pos = 'All') => year === 2027
            ? pair.filter((r) => pos === 'All' || r.p === pos)
            : db.pool(year, pos),
        };
        assert.deepEqual(prices(pair).map((t) => t.n), ['Earlier pick', 'Higher projection']);
        assert.deepEqual(legacy(fixture, 2027).rows.map((t) => t.n), ['Higher projection', 'Earlier pick']);
      }
      const grouped = await p.evaluate(
        (lg) =>
          FILES.rookie_mocks
            .filter((r) => r.format === lg)
            .map((r) => [r.cls, r.n, r.player, r.pos, r.note === 'left for 2028']),
        league,
      );
      for (const [y, i, n, pos, deferred] of grouped) {
        const t = db.consensus(y)[i - 1];
        assert.deepEqual([t.rank, t.n, t.p, t.later], [i, n, pos, deferred]);
        if (t.player) assert.equal(t.player.year, deferred ? 2028 : y);
      }
      console.log(
        k,
        grouped.length,
        'consensus ranks, 87 position ranks, prices and validation scores agree',
      );
      years.forEach((year, i) => {
        const old = originals[i],
          board = prices(db.pool(year)),
          view = legacy(db, year);
        assert.equal(board.length, old.board.length);
        assert.equal(view.rows.length, old.players.length);
        const tag = k + ' ' + year;
        old.board.forEach((o, j) => {
          const t = board[j];
          for (const [a, b] of Object.entries({
            n: 'player',
            p: 'pos',
            value: 'money',
            points: 'points',
            par: 'par',
            slot: 'pick',
          }))
            compare(a, t[a], o[b], tag + j);
        });
        ['value', 'points', 'par'].forEach((u, j) =>
          payoutDepth(db, year, u).forEach((t, z) => {
            const r = old.units[j][z];
            compare('amount', t.amount, r.value, tag);
            compare('median', t.median, r.mid, tag);
          }),
        );
        old.players.forEach((o, j) => {
          const t = view.rows[j];
          for (const [a, b] of Object.entries({
            n: 'player',
            rank: 'n',
            price: 'title',
            par: 'par',
            hit: 'hit',
            projected: 'value',
            actual: 'nfl',
            typical: 'typical_slot',
            returned: 'returned_slot',
            slot: 'rank',
          }))
            compare('detail ' + a, t[a], o[b], tag + ' ' + o.player);
          compare('place', t.p + t.posRank, o.place, tag);
        });
        old.places.forEach((o) => {
          const t = view.places[o.pos],
            r = t.ref[o.k - 1];
          compare('place value', t.today[o.k - 1]?.projected, o.board_value, tag);
          for (const key of ['typical', 'returned']) compare('place ' + key, r[key], o[key], tag);
        });
        old.rounds.forEach((o) => {
          const d = view.depth(o.to === 36 && o.from === 1 ? 0 : o.to / 12);
          compare('round median', d.average('mean'), o.typical, tag);
          compare('rank correlation', d.r, o.r_test, tag);
          old.depth
            .filter((t) => o.group === t.group)
            .forEach((t) => {
              const m = d.series.find((v) => v.y === t.cls);
              for (const [a, b] of Object.entries({
                mean: 'mean',
                rank: 'rank',
                base: 'slot',
                actual: 'produced',
                before: 'rank_slot',
                gain: 'prod',
                capOnly: 'slot_only',
              }))
                compare('depth ' + a, m[a], t[b], tag + ' ' + t.cls);
              for (const pos of positions) {
                const a = m.composition[pos];
                compare('mix', a.count, t['n_' + pos], tag);
                compare('mix base', a.base, t['ns_' + pos], tag);
                compare('mix gain', a.gain, t['pr_' + pos], tag);
              }
            });
        });
      });
      for (const pos of positions) {
        const tag = pos.toLowerCase() + '_class_strength';
        const [a, b] = await p.evaluate((key) => [dash.data(key).data, dash.data(key + '_r').data], tag);
        for (const metric of ['college', 'score']) {
          const variant =
            (metric === 'college' ? 'coll' : pos === 'QB' ? 'college_score' : 'career') +
            '|' +
            (pos === 'QB' ? league : pos === 'TE' ? (k === 'sf' ? 'on' : 'off') : '');
          const v = strength(db, pos, metric);
          const r = b.by[variant];
          ['college', 'capital', 'nodraft'].forEach((f, i) => compare('history r', v.r[i], r[f], tag));
          for (let i = 0; i < a.length; i++) {
            const o = a[i].by[variant],
              t = v.series[i];
            for (const [f, g] of Object.entries({
              strength: 'strength',
              college: 'coll',
              actual: 'nfl_value',
              capital: 'capital',
            }))
              compare('history ' + f, t[f], o[g], tag);
            o.scores.forEach((v, j) => {
              compare('score', t.leaders[j]?.[metric], v, tag);
              compare('leader', t.leaders[j]?.n, o.names[j], tag);
            });
            o.pscores.forEach((v, j) => compare('by place', t.full[j]?.full, v, tag));
          }
        }
      }
    }
    console.log(counts);
    if (errors.length) console.error(errors.slice(0, 35));
    assert.equal(errors.length, 0);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

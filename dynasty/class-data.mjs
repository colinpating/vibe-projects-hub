// Pure calculations over the versioned public class projection. No DOM or price fitting.
export const positions = ['QB', 'RB', 'WR', 'TE'];
export const years = Array.from({ length: 20 }, (_, i) => 2027 - i);
export const present = Number.isFinite;
const clean = (a) => a.filter(present);
export function mean(a) {
  const v = clean(a);
  return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null;
}
function total(a) {
  const v = clean(a);
  return v.length ? v.reduce((t, x) => t + x, 0) : null;
}
export function quantile(a, q = 0.5) {
  const v = clean(a).sort((a, b) => a - b);
  if (!v.length) return null;
  const i = q * (v.length - 1),
    lo = Math.floor(i);
  return v[lo] + (v[Math.ceil(i)] - v[lo]) * (i - lo);
}
function ranks(a) {
  const order = a.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]);
  const pct = [];
  for (let i = 0; i < a.length; ) {
    let j = i + 1;
    while (j < a.length && order[j][0] === order[i][0]) ++j;
    const value = (i + j + 1) / 2 / a.length;
    for (; i < j; ++i) pct[order[i][1]] = value;
  }
  return pct;
}
function correlation(a, b) {
  if (a.length < 4) return null;
  const x = mean(a),
    y = mean(b);
  let xy = 0,
    xx = 0,
    yy = 0;
  for (let i = 0; i < a.length; i++) {
    xy += (a[i] - x) * (b[i] - y);
    xx += (a[i] - x) ** 2;
    yy += (b[i] - y) ** 2;
  }
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}
function rho(rows, a, b) {
  const ok = rows.filter((r) => present(r[a]) && present(r[b]));
  return correlation(ranks(ok.map((r) => r[a])), ranks(ok.map((r) => r[b])));
}
const sorted = (list, k) => list.filter((r) => present(r[k])).sort((a, b) => b[k] - a[k]);
export const top = (list, n, k) => mean(list.slice(0, n).map((r) => r[k]));
export function prices(list) {
  return list
    .filter((r) => present(r.price) && present(r.par))
    .sort((a, b) => b.price - a.price || a.slot - b.slot);
}
// Class strength and the two scouting views use the same five-year grades.
// Rank the two fits independently. Equal grades share a rank, including zeroes.
function ranksFor(pool, k) {
  const rows = sorted(pool, k);
  let rank;
  return new Map(rows.map((r, i) => {
    if (!i || r[k] !== rows[i - 1][k]) rank = i + 1;
    return [r.id, rank];
  }));
}
export function scoutingRanks(pool) {
  const without = ranksFor(pool, 'college'), withPick = ranksFor(pool, 'full');
  return sorted(pool, 'college').map(r => ({
    ...r, rank: without.get(r.id), withPick: withPick.get(r.id), count: without.size,
  }));
}
// Grade every class on the same fit, never its NFL results or its held-out fit.
// Filtering to the latest class happens after ranking the combined pool.
export const stackYears = years.slice(0, -4);
export function stackedRanks(db, end, pos, metric = 'full') {
  if (!positions.includes(pos) || !stackYears.includes(end) || !['full', 'college'].includes(metric)) return [];
  const pool = years.filter(y => y <= end && y > end - 5).flatMap(y => {
    const rows = db.pool(y, pos);
    const ranks = ranksFor(rows, metric);
    return rows.filter(r => present(r[metric])).map(r => ({ ...r, grade: r[metric], classRank: ranks.get(r.id) }));
  });
  const ranks = ranksFor(pool, metric);
  return pool.map(r => ({ ...r, rank: ranks.get(r.id) }))
    .sort((a, b) => a.rank - b.rank || a.n.localeCompare(b.n));
}
// One observation per other completed class, at the same spot on its board.
// A short class contributes only to the spots it actually fills.
export function gradeBands(db, year, pos, players) {
  const boards = years.filter(y => y < 2027 && y !== year).map(y => sorted(db.pool(y, pos), 'college'));
  return players.map(({ rank }, i) => {
    const grades = clean(boards.map(list => list[rank - 1]?.college));
    return [i + 1, grades.length, ...[.25, .5, .75, .9].map(q => quantile(grades, q))];
  }).filter(r => r[1]);
}
// Insert this grade into each other completed draft. Each class gets one vote,
// even when more players were graded in some years than others.
export function historicalRank(db, player) {
  if (!present(player.college)) return null;
  const places = years.filter(y => y < 2027 && y !== player.year).flatMap(y => {
    const peers = db.pool(y, player.p).filter(r => present(r.college));
    return peers.length ? [1 + peers.filter(r => r.college > player.college).length] : [];
  });
  return places.length ? {
    median: quantile(places), first: places.filter(n => n === 1).length, count: places.length,
  } : null;
}
// Compare position ranks even on the combined board. Re-number the matched
// rookie order within position so unmatched and later-class names don't shift it.
export function rankGaps(db, year, position) {
  const order = db.consensus(year);
  const rows = (position === 'All' ? positions : [position]).flatMap(p => {
    const pool = db.pool(year, p).filter(r => present(r.college));
    const ids = new Set(pool.map(r => r.id));
    const market = new Map();
    for (const r of order) {
      const id = r.player?.id;
      if (!r.later && ids.has(id) && !market.has(id)) market.set(id, market.size + 1);
    }
    const payouts = ranksFor(pool, 'price');
    return scoutingRanks(pool).map(r => {
      const priceRank = payouts.get(r.id), mock = market.get(r.id);
      const available = clean([r.rank, r.withPick, priceRank, mock]);
      const spread = available.length > 1 ? Math.max(...available) - Math.min(...available) : null;
      return { ...r, priceRank, mock, spread };
    });
  });
  return rows.sort((a, b) => (b.spread ?? -1) - (a.spread ?? -1) || a.rank - b.rank || a.n.localeCompare(b.n));
}
export function catalog(doc, index) {
  if (doc.schema !== 1 || doc.rev !== index.rev) throw Error('Class and profile revisions differ');
  const all = doc.rows.map((values) => {
    const r = Object.fromEntries(doc.columns.map((c, i) => [c, values[i]]));
    const [n, p, year, school, slot, round] = index.index[r.id];
    const points = present(r.price) ? r.price * 100 : null;
    return {
      ...r,
      n,
      p,
      year,
      school,
      slot,
      round,
      points,
      value: points == null ? null : r.price * 3700,
      gain: p !== 'TE' && present(r.base) && present(r.projected) ? r.projected - r.base : null,
    };
  });
  const pools = new Map();
  for (const r of all) {
    if (!pools.has(r.year)) pools.set(r.year, []);
    pools.get(r.year).push(r);
  }
  function pool(y, p = 'All') {
    return (pools.get(y) || []).filter((r) => p === 'All' || p === r.p);
  }
  function accuracy(pos) {
    if (doc.accuracy[pos]) return doc.accuracy[pos];
    const groups = years
      .filter((y) => y <= 2021)
      .map((y) => pool(y, pos).filter((r) => r.held && [r.base, r.projected, r.result].every(present)));
    const pct = (k) => groups.flatMap((list) => ranks(list.map((r) => r[k])));
    return [
      pct('result').length,
      correlation(pct('projected'), pct('result')),
      correlation(pct('base'), pct('result')),
    ];
  }
  const byName = new Map(all.map((r) => [[r.year, r.p, r.n].join('|'), r]));
  function consensus(y) {
    const group = doc.mocks[y];
    return (group?.order || []).map(([n, p, later], i) => ({
      n,
      p,
      later,
      rank: i + 1,
      player: byName.get([later ? 2028 : y, p, n].join('|')),
    }));
  }
  return { all, pool, accuracy, consensus, mocks: doc.mocks };
}
export function payoutDepth(db, year, unit) {
  const selected = prices(db.pool(year));
  const past = years.filter((y) => y < 2027 && y !== year).map((y) => prices(db.pool(y)));
  const groups = [
    ...positions.map((p) => [p, 6, (a) => a.filter((r) => r.p === p).slice(0, 6)]),
    ...[0, 1, 2].map((i) => ['Round ' + (i + 1), 12, (a) => a.slice(12 * i, 12 * i + 12)]),
  ];
  return groups.map(([name, count, subset]) => {
    const value = (list) => {
      const group = subset(list);
      return group.length === count ? mean(group.map((r) => r[unit])) : null;
    };
    const ref = clean(past.map(value));
    return { name, amount: value(selected), median: quantile(ref), n: ref.length };
  });
}
function reference(typical, held, length) {
  return Array.from({ length }, (_, i) => {
    const past = typical.map((list) => list[i]?.full);
    const returns = held.flatMap((list) =>
      list.slice(Math.max(0, i - 1), Math.min(length, i + 2)).map((r) => r.result),
    );
    return {
      typical: quantile(past),
      lo: quantile(past, 0.25),
      hi: quantile(past, 0.75),
      returned: mean(returns),
      count: clean(past).length,
    };
  });
}
export function legacy(db, year) {
  const others = years.filter((y) => y < 2027 && y !== year).reverse();
  const selected = db.pool(year);
  const places = {};
  for (const pos of positions) {
    const today = sorted(db.pool(year, pos), 'projected');
    const ref = reference(
      others.map((y) => sorted(db.pool(y, pos), 'full')),
      others
        .filter((y) => y <= 2021)
        .map((y) =>
          sorted(
            db.pool(y, pos).filter((r) => r.held && present(r.result)),
            'projected',
          ),
        ),
      12,
    );
    const mean6 = today.length >= 6 ? top(today, 6, 'projected') : null;
    places[pos] = { today, ref, mean6, median6: top(ref, 6, 'typical') };
  }
  const classes = years
    .slice()
    .reverse()
    .map((y) => {
      const chosen = y === year || y === 2027;
      const list = sorted(db.pool(y), chosen ? 'projected' : 'full').map((r) => {
        const v = chosen ? r.projected : r.full;
        return { ...r, v, capital: (chosen ? r.base : r.capital) ?? v };
      });
      const held =
        y > 2021
          ? []
          : sorted(
              list.filter((r) => (chosen || r.held) && present(r.result)),
              'projected',
            );
      return { y, list, held };
    });
  const other = classes.filter((c) => others.includes(c.y));
  // The detailed comparison sheet breaks equal prices by the legacy projection.
  const ordered = sorted(selected, 'projected').sort(
    (a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity),
  );
  const at = reference(
    other.map((c) => c.list),
    other.map((c) => c.held),
    ordered.length + 1,
  );
  const counters = {};
  const rows = ordered.map((r, i) => ({
    ...r,
    ...at[i],
    rank: i + 1,
    posRank: (counters[r.p] = (counters[r.p] || 0) + 1),
  }));
  function depth(group) {
    const start = group === 0 ? 0 : (group - 1) * 12,
      end = group === 0 ? 36 : start + 12;
    const series = classes.map(({ y, list, held }) => {
      const slice = list.slice(start, end),
        complete = slice.length === end - start;
      const before = complete ? sorted(list, 'capital').slice(start, end) : [];
      const tested = held.slice(start, end);
      const fullTest = tested.length === end - start;
      const gains = (s) => mean(s.map((r) => r.v - r.capital));
      const composition = {};
      for (const p of positions) {
        const members = slice.filter((r) => r.p === p);
        composition[p] = {
          count: members.length,
          base: before.filter((r) => r.p === p).length,
          gain: gains(members),
        };
      }
      return {
        y,
        composition,
        leaders: slice.slice(0, 3),
        mean: complete ? top(slice, slice.length, 'v') : null,
        base: complete ? mean(slice.map((r) => r.capital)) : null,
        gain: complete ? gains(slice) : null,
        capOnly: mean(before.map((r) => r.capital)),
        actual:
          complete && y <= 2021 && slice.every((r) => present(r.result))
            ? mean(slice.map((r) => r.result))
            : null,
        test: fullTest ? mean(tested.map((r) => r.projected)) : null,
        earned: fullTest ? mean(tested.map((r) => r.result)) : null,
      };
    });
    const ranked = sorted(series, 'mean');
    ranked.forEach((r, i) => (r.rank = i + 1));
    sorted(series, 'capOnly').forEach((r, i) => (r.before = i + 1));
    const past = ranked.filter((r) => others.includes(r.y));
    const average = (k) => quantile(past.map((r) => r[k]));
    return {
      series,
      ranked,
      prior: past,
      selected: series.find((c) => c.y === year),
      average,
      r: rho(series, 'test', 'earned'),
      tests: series.filter((r) => present(r.test)).length,
    };
  }
  return { places, rows, depth };
}
export function gaps(rows, consensus) {
  const model = new Map(rows.map((r) => [r.n, r])),
    market = new Map(consensus.map((r) => [r.n, r]));
  const up = rows
    .slice(0, 24)
    .map((r) => ({ player: r, mock: market.get(r.n), size: (market.get(r.n)?.rank ?? 99) - r.rank }));
  const down = consensus
    .slice(0, 24)
    .filter((m) => model.has(m.n))
    .map((m) => ({ player: model.get(m.n), mock: m, size: model.get(m.n).rank - m.rank }));
  const take = (a) =>
    a
      .filter((r) => r.size >= 6)
      .sort((a, b) => b.size - a.size)
      .slice(0, 6);
  return {
    up: take(up),
    down: take(down),
    shared: rows.slice(0, 12).filter((r) => market.get(r.n)?.rank <= 12).length,
  };
}
export function strength(db, pos, metric) {
  const n = pos === 'WR' ? 10 : 5;
  const series = years
    .slice()
    .reverse()
    .map((y) => {
      const pool = db.pool(y, pos);
      const leaders = sorted(pool, metric);
      return {
        y,
        leaders,
        strength: top(leaders, n, metric),
        actual: y <= 2021 ? total(pool.map((r) => r.result)) : null,
        capital: total(pool.map((r) => r.capital)),
        college: total(pool.map((r) => r.college)),
        produced: sorted(pool, 'result'),
        full: sorted(pool, 'full'),
      };
    });
  return { series, n, r: ['strength', 'capital', 'college'].map((k) => rho(series, k, 'actual')) };
}

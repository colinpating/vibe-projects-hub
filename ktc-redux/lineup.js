// Shared by the offline Desk exporter and the standalone Redux build.
const HAIRCUT = 0.03; // Maximum quick-sale concession on adjusted KTC.
// Adds KTC's star premium. Same power as market_price.py.
const KTC_PRICE_POWER = 1.9;
function ktcPricer(players, price) {
  const quoted = players.filter(p => p.t && p.k > 0);
  if (!quoted.length) return () => null;
  const add = f => quoted.reduce((s, p) => s + f(p), 0);
  const rate = add(price) / add(p => p.k ** KTC_PRICE_POWER);
  return k => k == null ? null : rate * k ** KTC_PRICE_POWER;
}
const ktcNear = (x, y) => { x = Math.max(0, x); y = Math.max(0, y); return !(Math.round(10 * Math.min(100, Math.abs(x - y) / (x + y) * 100)) / 10 > 5); };
function ktcCalc(one, two, top) {
  const T1 = one.reduce((a, b) => a + b, 0), T2 = two.reduce((a, b) => a + b, 0);
  let a1 = 0, a2 = 0;
  if (one.length && two.length) {
    const t = top + 100, r = Math.max(...one, ...two);
    const pv = p => (0.1 * Math.pow(p / t, 1.4) + 0.7 * Math.pow(p / (1.05 * r), 1.25) + 0.2) * p;
    const inv = s => {
      let x = 5 * s;
      for (let i = 0; i < 50; i++) {
        const d = 0.24 * Math.pow(x / t, 1.4) + 1.575 * Math.pow(x / (1.05 * r), 1.25) + 0.2, n = x - (pv(x) - s) / d;
        if (Math.abs(n - x) < 1e-8) return Math.round(n);
        x = n;
      }
      return Math.round(x);
    };
    const e = one.reduce((a, p) => a + pv(p), 0), f = two.reduce((a, p) => a + pv(p), 0), c = Math.floor(Math.abs(e - f));
    const toHigher = () => {
      if (e > f) { const b = T2 + inv(c) - T1; if (b > 0) a1 = b; else a2 = -b; }
      else if (f > e) { const b = T1 + inv(c) - T2; if (b > 0) a2 = b; else a1 = -b; }
    };
    if (ktcNear(T1, T2) && ktcNear(e, f)) toHigher();
    else if (e / T1 > f / T2 ? e > f : f > e) toHigher();
    else {
      const g = T1 < T2 ? 1 : T2 < T1 ? 2 : -1, w = inv(Math.abs(e - f));
      if (w > 0 && g > 0) {
        if (e / T1 > f / T2) {
          if (g === 2) a2 = w - (T1 - T2);
          else { const T = w - (T2 - T1); if (T > 0) { if (T <= 1e4) a2 = T; } else a1 = -T; }
        } else {
          if (g === 1) a1 = w - (T2 - T1);
          else { const T = w - (T1 - T2); if (T > 0) { if (T <= 1e4) a1 = T; } else a2 = -T; }
        }
      }
    }
  }
  return {t1: Math.max(0, T1 + a1), t2: Math.max(0, T2 + a2), a1, a2};
}
// One-for-ones use the Desk's $37 five-year minimum for NFL players.
// Quoted picks and the standalone finder's package pieces have no such floor.
function finderAsset(p, blocked = false, single = true) {
  return !!(p && !blocked && !p.check && p.k > 0 && p.t &&
    (!single || p.p === 'PICK' || p.t.slice(0, 5).reduce((s, v) => s + v, 0) >= 1));
}
const finderLimit = (value, haircut = HAIRCUT) => Math.round(value * (1 - haircut));
function finderPrice(give, get, top, haircut = HAIRCUT) {
  const a = give[0], b = get[0];
  if (give.length === 1 && get.length === 1 && a.generic && b.generic &&
      a.season === b.season && a.rd === b.rd) return null;
  const q = ktcCalc(get.map(p => p.k), give.map(p => p.k), top);
  const floor = finderLimit(q.t2, haircut);
  if (!ktcNear(q.t1, q.t2) || q.t1 < floor) return null;
  return {...q, floor, priceOK: q.t2 >= finderLimit(q.t1, haircut)};
}
function finderSingles(mine, theirs, top, visit) {
  for (const a of mine) for (const b of theirs) {
    const price = finderPrice([a], [b], top);
    if (price) visit(a, b, price);
  }
}
// Rank on full-precision discounted dollars. Resale and starter gaps are
// separate diagnostics. A warning always goes behind the clear offers.
function finderTier(priceOK, gain, partner) {
  if (![gain, partner].every(Number.isFinite) || gain < 1) return 3;
  return Number(!priceOK) + Number(partner < 1);
}
function finderRank(players, priceOK, gain, partner, asset) {
  const warnings = [];
  if (players.some(p => p.s)) warnings.push('Check status');
  if (players.some(p => p.provisional)) warnings.push('Provisional projection');
  if (players.some(p => p.flag)) warnings.push('Review RB flag');
  const tier = warnings.length ? 4 : finderTier(priceOK, gain, partner);
  if (!priceOK) warnings.push('Below their KTC limit');
  if (gain < 1) warnings.push('You gain less than $1');
  if (partner < 1) warnings.push('Partner gains less than $1');
  return {tier, gain, asset, priceOK, reason: warnings.join(' · ')};
}
const finderOrder = (a, b) => a.tier - b.tier || b.gain - a.gain || b.asset - a.asset;
const BENCH_SHARE = 0.25, BENCH_N = 4, SF_START = 0.1;
function fillSuper(fill, used, v, n) {
  const n0 = used.size;
  fill(p => p.p === 'QB' && v(p) >= SF_START, n);
  fill(() => true, n - (used.size - n0));
}
// Keep price rows immutable. A traded third right follows the originating
// roster's distribution. Later drafts belong to the team being scored,
// even when a calculator scenario has removed all of its original players.
function lineupRoster(L, roster, team) {
  if (!L.future?.length || team == null) return roster;
  const player = (lag, t) => ({p:'PICK', season:L.years[lag], t:Array(lag).fill(0).concat(t)});
  const pool = roster.map(p => p.generic
    ? {...player(2, L.future[0][p.frm][p.rd]), right:p} : p);
  for (let j = 1; j < L.future.length; j++)
    for (const t of L.future[j][team].slice(1)) pool.push(player(j+2, t));
  return pool;
}
function teamValue(L, roster, h, parts = null, team = null, starters = null) {
  if (h >= 2) roster = lineupRoster(L, roster, team);
  const lu = L.lineup, v = p => (p.t ? p.t[h] : 0);
  const pool = roster.slice().sort((a, b) => v(b) - v(a)), used = new Set();
  let start = 0;
  // Trace the exact same assignments for the needs report. Unfilled slots
  // remain at replacement. The two superflex passes share one slot counter.
  const fill = (ok, n, role = 'SF') => {
    for (const p of pool) {
      if (n <= 0) return;
      if (used.has(p) || !ok(p)) continue;
      used.add(p);
      start += v(p);
      if (parts) parts[p.p] += v(p);
      if (starters) starters[role].push(v(p));
      n--;
    }
  };
  for (const pos of ['QB', 'RB', 'WR', 'TE']) fill(p => p.p === pos, lu[pos], pos);
  fill(p => p.p === 'RB' || p.p === 'WR' || p.p === 'TE' || p.p === 'PICK', lu.FLEX, 'FLEX');
  fillSuper(fill, used, v, lu.SFLEX);
  let bench = 0, k = 0;
  for (const p of pool) { if (used.has(p)) continue; if (k++ >= BENCH_N) break; bench += v(p); if (parts) parts[p.p] += BENCH_SHARE * v(p); }
  return start + BENCH_SHARE * bench;
}
// Rank all rosters on the calculator basis. Annual values are already above
// replacement, so a freely available starter adds exactly zero. Include only
// positive projections, then supply enough replacement bodies for every slot.
// Pick forecasts can play flex from their entry season, never a fixed position.
function windowValue(L, roster, h, parts = null, team = null) {
  const pool = roster.filter(p => p.t?.[h] > 0 && (p.p !== 'PICK' || p.season <= L.years[h]));
  const lu = L.lineup;
  for (const p of ['QB', 'RB', 'WR', 'TE']) {
    const n = lu[p] + (p === 'RB' ? lu.FLEX : 0) + (p === 'QB' ? lu.SFLEX : 0);
    for (let i = 0; i < n; i++) pool.push({p});
  }
  return teamValue(L, pool, h, parts, team);
}
// A group is worth its occupied starting slots, once. A superflex fallback
// belongs to the QB/SF group even when the starter isn't a quarterback.
// Benchmark whole groups, not a sum of independent slot medians.
function starterReport(L, rosters, me, horizon, start = 0) {
  const groups = ['QB', 'RB', 'WR', 'TE', 'FLEX'].map(pos => {
    const slots = Array.from({length: L.lineup[pos]}, (_, i) => pos + (i + 1));
    if (pos === 'QB') {
      for (let i = 1; i <= L.lineup.SFLEX; i++) slots.push('SF' + i);
    }
    return {pos, slots};
  }).filter(g => g.slots.length);
  function totals(roster, owner) {
    const result = {};
    for (let h = start; h < start + horizon; h++) {
      const slots = {QB: [], RB: [], WR: [], TE: [], FLEX: [], SF: []};
      teamValue(L, roster, h, null, owner, slots);
      for (const [role, list] of Object.entries(slots)) {
        const group = role === 'SF' ? 'QB' : role;
        list.forEach((v, i) => {
          const slot = role + (i + 1);
          result[slot] = (result[slot] || 0) + v;
          result[group] = (result[group] || 0) + v;
          if (h === start) result['first' + group] = (result['first' + group] || 0) + v;
        });
      }
    }
    return result;
  }
  const teams = rosters.map(totals);
  const dollars = v => Math.round(v * 3700) / 100;
  const stats = key => {
    const values = teams.map(t => t[key] || 0).sort((a, b) => a - b);
    const own = teams[me][key] || 0, i = values.length >> 1;
    const median = (values[i] + values[(values.length - 1) >> 1]) / 2;
    return {median, gap: median - own, rank: 1 + values.filter(x => x > own + 1e-9).length};
  };
  const baseline = groups.map(g => ({...g, ...stats(g.pos)})).sort((a,b) => b.gap - a.gap);
  const needs = baseline.map(({pos, slots, gap, rank}) => ({
    pos, count: slots.length, rank, cost: dollars(teams[me][pos] || 0),
    gap: dollars(gap), first: dollars(stats('first' + pos).gap),
    slots: slots.map(role => {
      const s = stats(role);
      return {role, rank: s.rank, gap: dollars(s.gap)};
    }),
  }));
  // Freeze the pre-trade league. Count new holes as losses and cap credit
  // at each shortfall. Explain the change without ranking by it or adding it to value.
  function fit(out, incoming) {
    const after = totals(rosters[me].filter(p => !out.includes(p)).concat(incoming), me);
    let net = 0, focus = null, best = 0;
    const changes = {};
    for (const {pos, median, gap} of baseline) {
      const delta = Math.max(0, gap) - Math.max(0, median - (after[pos] || 0));
      net += delta;
      changes[pos] = dollars(delta);
      if (changes[pos] > best) { focus = pos; best = changes[pos]; }
    }
    return {focus, relief: dollars(net), changes};
  }
  const roles = baseline.map(({pos, gap}) => [pos, Math.round(gap * 10000) / 10000]);
  return {needs, roles, fit};
}

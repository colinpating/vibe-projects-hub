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
function teamValue(L, roster, h, parts = null, team = null) {
  if (h >= 2) roster = lineupRoster(L, roster, team);
  const lu = L.lineup, v = p => (p.t ? p.t[h] : 0);
  const pool = roster.slice().sort((a, b) => v(b) - v(a)), used = new Set();
  let start = 0;
  const fill = (ok, n) => { for (const p of pool) { if (n <= 0) return; if (!used.has(p) && ok(p)) { used.add(p); start += v(p); if (parts) parts[p.p] += v(p); n--; } } };
  fill(p => p.p === 'QB', lu.QB); fill(p => p.p === 'RB', lu.RB); fill(p => p.p === 'WR', lu.WR); fill(p => p.p === 'TE', lu.TE);
  fill(p => p.p === 'RB' || p.p === 'WR' || p.p === 'TE' || p.p === 'PICK', lu.FLEX);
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

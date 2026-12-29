// Roster math for the auction. A player's quality is what the league usually pays for his rank, in dollars.
// Points are lineup points a week from the seven-season replays (README.md).
export const CAP = 150;
export const SKILL = 12; // auction spots left after a kicker and a defense
const NEED = [2, 4, 5]; // QB, RB, receivers (WR and TE share a spot)
const DEPTH = [2, 5, 7]; // how deep each position counts
const FIRST = [0, 2, 7]; // where each position starts in the points table

export function model(data) {
  const { points, top } = data;
  const group = (pos) => ({ QB: 0, RB: 1 })[pos] ?? 2;
  const price = (pos, rank) => {
    const c = data.curves[pos];
    return c[Math.min(Math.max(1, Math.round(rank)), c.length) - 1];
  };

  // One position's share of the lineup: the best player counts most, each one behind him less.
  function depth(g, values) {
    const v = values.slice().sort((a, b) => b - a);
    let sum = 0;
    for (let i = 0; i < v.length && i < DEPTH[g]; i++) sum += points[FIRST[g] + i][Math.min(60, Math.round(v[i]))];
    return sum;
  }
  // players: [group, value] pairs
  const score = (players) =>
    data.base + [0, 1, 2].reduce((s, g) => s + depth(g, players.filter((p) => p[0] === g).map((p) => p[1])), 0);

  // Move dollars between open spots while that adds points. gap: [group, low, high] is a price tier
  // that is gone, and `above` how many of that position are bought from above it.
  function solve(have, cash, spots, gap, above, quick) {
    const owned = [0, 1, 2].map((g) => have.filter((p) => p[0] === g).map((p) => p[1]));
    const need = NEED.map((n, g) => Math.max(0, n - owned[g].length));
    const free = spots - need[0] - need[1] - need[2];
    if (free < 0 || cash < spots) return null;
    const over = gap ? Math.max(0, above - need[gap[0]]) : 0; // of those, how many use a spot open to any position
    if (over && (!gap[0] || over > free)) return null;
    let win = null;
    for (const [shape, first] of quick ? [[1, 1], [0, 2]] : [[1, 1], [0, 2], [2, 1], [3, 2]]) {
      const kind = [], low = [], high = [], val = [];
      const add = (g, forced) => {
        kind.push(g);
        low.push(forced ? gap[2] : 1);
        high.push(!forced && gap && gap[0] === g ? gap[1] : top[g]);
      };
      for (let g = 0; g < 3; g++) for (let i = 0; i < need[g]; i++) add(g, gap && gap[0] === g && i < above);
      for (let i = 0; i < over; i++) add(gap[0], true);
      for (let i = 0; i < free - over; i++) add(i % 2 ? 3 - first : first, false);
      const seen = [0, 0, 0];
      const want = kind.map((g) => {
        const k = seen[g]++;
        if (shape === 0) return [2, 6, 5][g] / (1 + k * 1.5); // a ladder
        if (shape === 1) return g === 1 && k < 2 ? 8 : [2, 1.5, 1.5][g]; // two backs
        if (shape === 2) return 1; // even
        return [1, 1.5, 5][g] / (1 + k * 0.5); // receivers
      });
      const all = want.reduce((a, b) => a + b, 0);
      kind.forEach((_, i) => val.push(Math.max(low[i], Math.min(high[i], 1 + Math.floor(((cash - spots) * want[i]) / all)))));
      let left = cash - val.reduce((a, b) => a + b, 0);
      for (let pass = 0; left !== 0 && pass < 300; pass++) {
        const before = left;
        for (let i = 0; i < spots && left !== 0; i++) {
          if (left > 0 && val[i] < high[i]) { val[i]++; left--; }
          else if (left < 0 && val[i] > low[i]) { val[i]--; left++; }
        }
        if (before === left) break;
      }
      if (left < 0) continue;
      const part = (g) => depth(g, owned[g].concat(val.filter((_, i) => kind[i] === g)));
      const now = [part(0), part(1), part(2)];
      for (const step of [8, 4, 2, 1]) {
        for (let turn = 0; turn < 60; turn++) {
          let gain = 1e-9, move = null;
          for (let a = 0; a < spots; a++) {
            const g = kind[a];
            if (val[a] - step >= low[a]) {
              val[a] -= step;
              const lost = part(g);
              for (let b = 0; b < spots; b++) {
                if (a === b || val[b] + step > high[b]) continue;
                val[b] += step;
                const h = kind[b];
                const d = g === h ? part(g) - now[g] : lost - now[g] + part(h) - now[h];
                val[b] -= step;
                if (d > gain) { gain = d; move = [a, b]; }
              }
              val[a] += step;
            }
            if (free && g && low[a] === 1 && kind.filter((x) => x === g).length > need[g]) {
              const cap = gap && gap[0] === 3 - g ? gap[1] : top[3 - g];
              if (val[a] <= cap) {
                kind[a] = 3 - g;
                const d = part(g) + part(3 - g) - now[g] - now[3 - g];
                kind[a] = g;
                if (d > gain) { gain = d; move = [a, -1, cap]; }
              }
            }
          }
          if (!move) break;
          const [a, b, cap] = move;
          if (b < 0) { kind[a] = 3 - kind[a]; high[a] = cap; }
          else { val[a] -= step; val[b] += step; }
          for (let g = 0; g < 3; g++) now[g] = part(g);
        }
      }
      const total = data.base + now[0] + now[1] + now[2];
      if (!win || total > win.points + 1e-9)
        win = { points: total, buys: kind.map((g, i) => [g, val[i]]).sort((x, y) => x[0] - y[0] || y[1] - x[1]) };
    }
    return win;
  }

  // The best way to spend `cash` on `spots` more players at the usual prices.
  function best(have, cash, spots, gap, quick) {
    if (!spots) return { points: score(have), buys: [] };
    if (!gap) return solve(have, cash, spots, null, 0, quick);
    let win = null;
    for (let k = 0; k <= (gap[2] <= top[gap[0]] ? spots : 0); k++) {
      const r = solve(have, cash, spots, gap, k, true);
      if (r && (!win || r.points > win.points)) win = r;
    }
    return win;
  }

  // The most to pay: the price where owning him ties the best roster you can build once everyone
  // in his price tier (within a quarter below, a third above) is gone.
  function ceiling(have, cash, spots, player) {
    const [g, v] = player;
    const pass = best(have, cash, spots, [g, Math.max(1, Math.ceil(v * 0.75) - 1), Math.floor(v * 1.33) + 1]);
    if (!pass) return null;
    const worth = (x) => {
      const r = best(have.concat([player]), cash - x, spots - 1, null, true);
      return r && r.points >= pass.points - data.slope / 2; // within half a dollar counts as a tie
    };
    if (!worth(1)) return 0;
    let lo = 1, hi = cash - (spots - 1);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (worth(mid)) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  // Forecast points a week over a typical team. Extra quality counts in full. How the money is split counts
  // only as far as it held up on seasons the plan hadn't seen. extra: points a named player adds beyond his rank.
  function expected(players, extra = 0) {
    const worth = (list) => list.reduce((s, p) => s + p[1], 0);
    const value = data.slope * (worth(players) - worth(data.typical));
    const split = score(players) - score(data.typical) - value;
    return value + data.trust * split + extra;
  }

  // Expected prize money for a team this many points a week better than average.
  function prize(edge) {
    const p = data.prize;
    const e = Math.max(p[0][0], Math.min(p.at(-1)[0], edge));
    const i = Math.max(1, p.findIndex((x) => x[0] >= e));
    const [a, b] = [p[i - 1], p[i]];
    return a[1] + ((b[1] - a[1]) * (e - a[0])) / (b[0] - a[0]);
  }
  return { group, price, score, best, ceiling, expected, prize };
}

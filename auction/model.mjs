// Roster math for the auction. A player's quality is what the league usually pays for his rank, in dollars.
// Points are lineup points a week from the seven-season replays (README.md).
export const CAP = 150;
export const SKILL = 12; // auction spots left after a kicker and a defense
export const MIXES = [[2, 4, 6], [2, 5, 5], [3, 4, 5]]; // QB, RB, receivers (WR and TE share a spot): three ways to use the open spot
const SLOTS = [3, 5, 6];
const FIRST = [0, 2, 7]; // where each position starts in the points table
const DEPTH = [2, 5, 7]; // how deep each position counts
const UNIT = 2; // money is counted in half dollars

export function model(data) {
  const { points, top } = data;
  const group = (pos) => ({ QB: 0, RB: 1 })[pos] ?? 2;
  const price = (pos, rank) => {
    const c = data.curves[pos];
    return c[Math.min(Math.max(1, Math.round(rank)), c.length) - 1];
  };
  // Points a week from the i-th best player at a position. Value 0 is a fifty-cent filler, used only when money runs out.
  const slot = (g, i, value) => {
    if (!value) return -data.slope / 2;
    return i < DEPTH[g] ? points[FIRST[g] + i][Math.min(60, Math.round(value))] : 0;
  };

  // players: [group, value] pairs. The best player at a position counts most, each one behind him less.
  function score(players) {
    let sum = data.base;
    for (const g of [0, 1, 2]) {
      const v = players.filter((p) => p[0] === g).map((p) => p[1]).sort((a, b) => b - a);
      v.forEach((x, i) => { sum += slot(g, i, x); });
    }
    return sum;
  }

  // Exact answer for one position: the most points from n players, owned ones included, for every n and every
  // amount of money. Values run from high to low, so each player lands in his depth slot. `buys` packs the
  // values bought into one number. gap: [group, low, high], a price tier with nobody left.
  function position(g, owned, cash, gap) {
    const blank = () => new Float64Array(cash + 1).fill(-Infinity);
    let most = Array.from({ length: SLOTS[g] + 1 }, blank), buys = Array.from({ length: SLOTS[g] + 1 }, blank);
    most[0][0] = buys[0][0] = 0;
    for (let v = top[g]; v >= 0; v--) {
      for (const o of owned) {
        if (o !== v) continue;
        // he's already paid for, so everyone cheaper moves down a slot
        most = [blank(), ...most.slice(0, -1).map((row, i) => row.map((p) => p + slot(g, i, v)))];
        buys = [blank(), ...buys.slice(0, -1)];
      }
      if (gap?.[0] === g && v > gap[1] && v < gap[2]) continue;
      const cost = v * UNIT || 1;
      for (let i = 0; i < SLOTS[g]; i++) {
        const gain = slot(g, i, v);
        for (let c = 0; c + cost <= cash; c++) {
          const p = most[i][c] + gain;
          if (p > most[i + 1][c + cost]) {
            most[i + 1][c + cost] = p;
            buys[i + 1][c + cost] = buys[i][c] * 128 + v + 1;
          }
        }
      }
    }
    for (let n = 0; n <= SLOTS[g]; n++) {
      for (let c = 1; c <= cash; c++) {
        if (most[n][c] > most[n][c - 1]) continue;
        most[n][c] = most[n][c - 1]; // more money never hurts
        buys[n][c] = buys[n][c - 1];
      }
    }
    return { most, buys };
  }

  const units = (cash) => Math.max(0, Math.round(cash * UNIT));
  const tables = (have, cash, gap) =>
    [0, 1, 2].map((g) => position(g, have.filter((p) => p[0] === g).map((p) => p[1]), units(cash), gap));

  // Split the money between the positions.
  function finish(t, cash) {
    const all = units(cash);
    let win = { points: -Infinity };
    for (const mix of MIXES) {
      const [q, r, w] = mix.map((n, g) => t[g].most[n]);
      for (let x = 0; x <= Math.min(all, SLOTS[0] * top[0] * UNIT); x++) {
        for (let y = 0; x + y <= all; y++) {
          const p = q[x] + r[y] + w[all - x - y];
          if (p > win.points) win = { points: p, mix, spend: [x, y, all - x - y] };
        }
      }
    }
    return win;
  }

  // The best way to spend `cash` on the rest of a 12-man roster at the usual prices. Null if it can't be filled.
  function best(have, cash, gap) {
    const t = tables(have, cash, gap);
    const { points: p, mix, spend } = finish(t, cash);
    if (p === -Infinity) return null;
    const list = [];
    spend.forEach((c, g) => {
      const bought = [];
      for (let n = t[g].buys[mix[g]][c]; n > 0; n = Math.floor(n / 128)) bought.unshift([g, (n % 128) - 1]);
      list.push(...bought);
    });
    return { points: data.base + p, buys: list };
  }

  // The most to pay: the price where owning him ties passing, if he's the last one left in his price tier
  // (within a quarter below, a third above). extra: points he adds beyond his rank.
  function ceiling(have, cash, [g, v], extra = 0) {
    const tier = [g, Math.max(1, Math.ceil(v * 0.75) - 1), Math.floor(v * 1.33) + 1];
    const pass = finish(tables(have, cash, tier), cash).points;
    if (pass === -Infinity) return null;
    const own = tables([...have, [g, v]], cash, tier);
    const worth = (bid) => finish(own, cash - bid).points + extra >= pass - data.slope / 2; // half a dollar is a tie
    let low = 0, high = units(cash) - (SKILL - have.length - 1); // in half dollars, one kept for each other spot
    while (low < high) {
      const bid = Math.ceil((low + high) / 2);
      if (worth(bid / UNIT)) low = bid;
      else high = bid - 1;
    }
    return low / UNIT;
  }

  // Forecast points a week over the league's average team, keepers included.
  const expected = (players, extra = 0) => score(players) + extra - data.average;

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

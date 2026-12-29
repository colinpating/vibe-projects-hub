// Roster math for the auction. A player's quality is what the league usually pays for his rank, in dollars.
// Points are lineup points a week from the seven-season replays (README.md).
export const CAP = 150;
export const SKILL = 12; // auction spots left after a kicker and a defense
export const MIXES = [[2, 4, 6], [2, 5, 5], [3, 4, 5]]; // QB, RB, receivers (WR and TE share a spot): three ways to use the open spot
const SLOTS = [3, 5, 6];
const FIRST = [0, 2, 7]; // where each position starts in the points table
const DEPTH = [2, 5, 7]; // how deep each position counts
const UNIT = 2; // money is counted in half dollars

// Every price on record is a whole dollar, so forecasts and quotes are too. Half-dollar bids are legal, and the math allows them.
export const likelyPrice = value => Math.max(1, Math.round(value));
export const stopPrice = (bid, max) => bid < 1 || bid === max ? bid : Math.floor(bid);

export function priceGap(paid, usual, stop, allen) {
  if (!allen && paid >= usual + 5) return {over: paid - usual};
  if (paid > stop) return {aboveStop: paid - stop};
  if (paid <= usual - 5) return {under: usual - paid};
  return {};
}

// A new list moves players, so follow each saved name to his rank today. The names may not have loaded.
export function relink(saved, curves, board) {
  const seats = new Set();
  for (const p of saved) if (p.allen) p.name ??= 'Josh Allen';
  for (const p of [...saved].sort((a, b) => Boolean(b.name) - Boolean(a.name))) {
    const curve = curves[p.pos];
    const row = p.name && board?.players.find(([pos,,,name]) => pos === p.pos && name === p.name);
    if (row) p.rank = row[1];
    // Anyone who fell off the list joins the end at $1, without taking a real player's place.
    else if (p.name && board) p.rank = curve.length + 1;
    // Only an entry saved without a name can clash. Move him over, and keep what was paid.
    while (seats.has(p.pos + p.rank)) p.rank++;
    seats.add(p.pos + p.rank);
    while (curve.length < p.rank) {
      const rank = curve.push(1);
      board?.players.push([p.pos, rank, null, p.name]);
    }
  }
}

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
  function finish(t, cash, maxQB = SLOTS[0] * top[0] * UNIT) {
    const all = units(cash);
    let win = { points: -Infinity };
    for (const mix of MIXES) {
      const [q, r, w] = mix.map((n, g) => t[g].most[n]);
      for (let x = 0; x <= Math.min(all, maxQB); x++) {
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

  // Set the opening prices from keepers, then replay the sales in entry order.
  function market(board, mine = [], others = [], cash = CAP - 2, allenRank) {
    const room = data.room;
    const ranks = new Map(board?.players?.map(([pos, rank, overall, name]) => [pos + rank, {overall, name}]));
    const all = {};
    const knownAllen = mine.find(p => p.allen)?.rank ?? allenRank;
    for (const [pos, curve] of Object.entries(data.curves)) {
      all[pos] = curve.map((usual, i) => {
        const rank = i + 1, {overall, name} = ranks.get(pos + rank) ?? {};
        const [a, b, c] = room.overall[pos];
        const h = overall ? Math.max(1, a * Math.exp(-b * (overall - 1) ** c)) : usual;
        const allen = pos === 'QB' && (knownAllen ? rank === knownAllen : name === 'Josh Allen');
        return {pos, rank, name, usual, allen, g: group(pos), value: allen ? top[0] : usual,
          premium: Math.max(0, usual + room.overallWeight * (h - usual) - 1)};
      });
    }
    const players = Object.values(all).flat().sort((a,b) => b.usual - a.usual);
    let dollars = room.teams * CAP - room.reserve, open = room.slots, qbs = room.quarterbacks;
    function money(missing) {
      let talent = 0, remaining = open;
      for (const qb of [true, false]) {
        let limit = qb ? Math.min(qbs, remaining) : remaining;
        for (const p of players) {
          if (limit <= 0) break;
          if (p.taken || (p.g === 0) !== qb) continue;
          talent += p.usual - 1;
          remaining--;
          limit--;
        }
      }
      // Price the best open slots first. The missing keepers occupy some
      // of those slots and take their share of both money and talent.
      talent = Math.max(0, talent - missing * (room.keepers.usual - 1));
      const left = dollars - missing * room.keepers.paid - (open - missing);
      const m = talent && open !== room.slots ? Math.min(1.4, Math.max(0.7, left / talent / room.ratio)) : 1;
      return {talent, m};
    }
    const adjust = m => 1 + room.moneyWeight * (m - 1);
    function take(entry, m) {
      const p = all[entry.pos][entry.rank - 1];
      p.paid = entry.paid ?? 1 + p.premium * adjust(m);
      dollars -= p.paid;
      p.taken = true;
      p.mine = mine.includes(entry);
      open--;
      if (!p.g) qbs--;
    }
    const entries = [...mine, ...others];
    const kept = entries.filter(p => p.keeper);
    const sales = entries.filter(p => !p.keeper).sort((a,b) => (a.order ?? 0) - (b.order ?? 0));
    for (const entry of kept) take(entry, 1);
    // Average keepers stand in for the ones not entered, all draft long. Dropping
    // them at the first sale would move every price at once.
    const missing = Math.max(0, room.keepers.count - kept.length);
    const start = money(missing);
    let m = start.m;
    for (const sale of sales) {
      take(sale, m);
      const now = money(missing);
      const weight = start.talent ? Math.min(1, now.talent / start.talent) : 0;
      m = start.m + (now.m - start.m) * weight;
    }
    for (const p of players) {
      p.likely = 1 + p.premium * adjust(m);
      p.cost = likelyPrice(p.likely);
    }
    const pool = players.filter(p => !p.taken || p.mine).sort((a,b) => b.value - a.value);
    return {all, m, missing, adjustment: adjust(m) - 1, ...live(pool, cash)};
  }

  // One pass per group, best first. Each row holds the most points from
  // exactly n players for every budget, in half dollars. Owned players must
  // be included. Keep the prefixes for both backtracking and pricing.
  function live(pool, cash) {
    const end = units(cash);
    const blank = g => Array.from({length: SLOTS[g] + 1}, () => new Float64Array(end + 1).fill(-Infinity));
    const gain = (p, n) => slot(p.g, n, p.value) + (p.allen ? data.facts.allenBonus : 0);
    const cost = p => p.mine ? 0 : units(p.cost);
    let tables;
    function build() {
      return [0, 1, 2].map(g => {
        const list = pool.filter(p => p.g === g);
        // Last-resort buys always sort behind real players in the lineup.
        for (let i = 0; i < SLOTS[g]; i++) list.push({g, filler:true, value:0, cost:1/UNIT});
        let most = blank(g);
        most[0].fill(0);
        const before = [];
        for (const p of list) {
          before.push(most);
          const next = p.mine ? blank(g) : most.map(row => row.slice());
          const step = cost(p);
          for (let n = 0; n < SLOTS[g]; n++) {
            const src = most[n], dst = next[n+1], add = gain(p,n);
            for (let c = step; c <= end; c++) {
              if (src[c-step] + add > dst[c]) dst[c] = src[c-step] + add;
            }
          }
          most = next;
        }
        return {list, before, most};
      });
    }

    function best() {
      tables ??= build();
      const {mix, spend, points} = finish(tables, cash, end);
      if (!mix) return null;
      const buys = [];
      tables.forEach(({list, before, most}, g) => {
        let n = mix[g], c = spend[g];
        for (let i = list.length - 1; i >= 0; i--) {
          const p = list[i];
          if (most[n][c] !== before[i][n][c] || p.mine) {
            if (!p.mine) buys.push(p);
            n--;
            c -= cost(p);
          }
          most = before[i];
        }
      });
      return {points: data.base + points, buys: buys.sort((a,b) => a.g - b.g || b.value - a.value || a.rank - b.rank)};
    }

    // Combine the other two groups once. Work backwards through this group.
    // At each player the prefix and suffix exclude him, so passing and buying
    // compare exactly the same alternatives. No bid needs a new roster solve.
    const quotes = [];
    function stops(pos) {
      const g = group(pos);
      if (quotes[g]) return quotes[g];
      tables ??= build();
      const {list, before} = tables[g];
      const tail = blank(g);
      const [a,b] = [0,1,2].filter(i => i !== g);
      for (const mix of MIXES) {
        const x = tables[a].most[mix[a]], y = tables[b].most[mix[b]], row = tail[mix[g]];
        for (let c = 0; c <= end; c++) {
          for (let k = 0; k <= c; k++) row[c] = Math.max(row[c], x[k] + y[c-k]);
        }
      }
      const bids = new Map();
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i], prefix = before[i];
        if (!p.mine && !p.filler) {
          let pass = -Infinity, bid = 0;
          for (let n = 0; n <= SLOTS[g]; n++) {
            for (let c = 0; c <= end; c++) pass = Math.max(pass, prefix[n][c] + tail[n][end-c]);
          }
          for (let n = 0; n < SLOTS[g]; n++) {
            const add = gain(p,n), after = tail[n+1];
            // As the prefix gets more money, the cheapest sufficient
            // suffix can only get cheaper. Scan both rows in linear time.
            let k = end + 1;
            for (let c = 0; c < end; c++) {
              if (prefix[n][c] === -Infinity) continue;
              const need = pass - data.slope / 2 - prefix[n][c] - add - 1e-9;
              while (k > 0 && after[k-1] !== -Infinity && after[k-1] >= need) k--;
              bid = Math.max(bid, end - c - k);
            }
          }
          bids.set(p, bid / UNIT);
        }
        const step = cost(p);
        for (let n = 0; n < SLOTS[g]; n++) {
          const add = gain(p,n), row = tail[n], next = tail[n+1];
          if (p.mine) row.fill(-Infinity);
          for (let c = step; c <= end; c++) row[c] = Math.max(row[c], next[c-step] + add);
        }
        if (p.mine) tail[SLOTS[g]].fill(-Infinity);
      }
      quotes[g] = bids;
      return bids;
    }
    return {best, stops};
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
  return { group, price, score, best, ceiling, expected, prize, market };
}

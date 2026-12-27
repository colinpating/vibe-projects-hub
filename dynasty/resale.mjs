// Evaluate an actual exchange. Both lineups change, and resale proceeds on the
// transferred assets cancel across managers. Never add them to lifetime value.
import { priceCheck } from './gap-check.mjs';
import { forecastExit, spreadError } from './resale-forecast.mjs';
import { pickExit } from './resale-picks.mjs';
import { annualPlay } from './resale-play.mjs';

const boards = new WeakMap();
const nfl = p => p.p !== 'PICK';
const sum = (list, f) => list.reduce((s, p) => s + f(p), 0);
const stamp = p => JSON.stringify([p.n, p.p, p.o]);
const unavailable = reason => ({ reason, rank: 2 });
export function current(L) {
  return L?.comparable && L.signalRelease && L.evidence?.length && L.years?.[0] === 2027 &&
    ['sf', '1qb'].includes(L.league) && [L.built,L.rosters,L.market].every(date => {
      const age = Date.now() - Date.parse(date);
      return age >= -86400000 && age <= 8 * 86400000;
    });
}

// A later pick is still a pick at the exit. Use today's quote one draft
// closer for the same round and tier. This is an illustrative roll only.
function laterPick(L, p, price) {
  const tier = a => a.n.split(' (')[0].split(' ')[1];
  const quotes = new Set(L.assets.filter(a => !nfl(a) && a.rd === p.rd &&
    a.season === p.season - 1 && tier(a) === tier(p) && a.k > 0).map(a => a.k));
  if (quotes.size !== 1 || !['Early','Mid','Late'].includes(tier(p))) return null;
  return price([...quotes][0]);
}

function board(L) {
  if (boards.has(L)) return boards.get(L);
  const season = L.years[0], basis = new Map(L.evidence.map(row => [stamp(row), row]));
  const price = ktcPricer(L.assets.filter(nfl), modelDollars);
  const roster = L.teams.map(() => []), stats = new Map();
  for (const p of L.assets) {
    const rookie = !nfl(p) && p.season === season;
    const market = nfl(p) ? priceCheck(L.assets, p)?.nfl : null;
    const exit = nfl(p) ? forecastExit(L.league, p, market)
      : !L.draftSync ? null : rookie ? pickExit(L.league, p, season) : laterPick(L, p, price);
    // No rookie scoring in this scenario. Keep an unpriced roster spot at
    // replacement, but never silently drop a priced player's annual value.
    const play = nfl(p) && p.t ? annualPlay(L.league, p, basis.get(stamp(p)), season) : 0;
    const v = { p: p.p, t: [play], play, exit, market, rookie, later: !nfl(p) && !rookie, id: p.id };
    stats.set(p, v);
    roster[p.o]?.push(v);
  }
  const value = (team, o) => teamValue(L, team, 0, null, o) * 37;
  const before = roster.map((team,o) => team.every(a => Number.isFinite(a.play)) ? value(team, o) : null);
  const change = (o, out, incoming) => value(roster[o].filter(a => !out.includes(a)).concat(incoming), o) - before[o];
  const context = { stats, before, change };
  boards.set(L, context);
  return context;
}

const direction = amount => amount >= 1 ? 1 : amount <= -1 ? -1 : 0;
export function decision(hold, play, net, error) {
  const old = direction(hold), now = direction(net);
  const flip = direction(play) * now < 0;
  const close = now > 0 && error > 0 && net < error;
  const changed = old !== now || (close && hold >= error);
  const label = old > 0 && now < 0 ? 'Gain → loss' :
    old > 0 && !now ? 'Gain → even' : old < 0 && now > 0 ? 'Loss → gain' :
    !old && now > 0 ? 'Even → gain' : !old && now < 0 ? 'Even → loss' :
    old < 0 && !now ? 'Loss → even' : changed ? 'Gain → close call' :
    now < 0 ? 'Loss' : !now ? 'Even' : close ? 'Close call' : 'Gain';
  return { changed, flip, label, close, rank: now < 0 ? 3 : !now || close ? 1 : 0 };
}

export function evaluate(L, left, right, hold, otherHold) {
  if (!current(L)) return unavailable('Resale needs a current, matched roster and price release.');
  const all = [...left, ...right], partner = right[0]?.o;
  if (!left.length || !right.length || !Number.isInteger(partner) || !L.teams[partner] || partner === L.me ||
      new Set(all).size !== all.length || left.some(p => p.o !== L.me) || right.some(p => p.o !== partner) ||
      all.some(p => L.assets[p.id] !== p || !p.t || !(p.k > 0)) || ![hold, otherHold].every(Number.isFinite))
    return unavailable('Both sides need priced assets from one trade partner.');
  const { stats, change, before } = board(L);
  const give = left.map(p => stats.get(p)), get = right.map(p => stats.get(p)), rows = [...give, ...get];
  if (![before[L.me], before[partner]].every(Number.isFinite) || !rows.every(a => Number.isFinite(a.exit)))
    return unavailable('A matching play estimate or resale quote is missing. Check the next release.');
  const play = change(L.me, give, get), theirs = change(partner, get, give);
  const difference = f => (sum(get, f) - sum(give, f)) / 1.08;
  const resale = difference(a => a.exit), picks = difference(a => nfl(a) ? 0 : a.exit);
  const us = play + resale, them = theirs - resale;
  const a = give.filter(nfl), b = get.filter(nfl);
  const cheap = [...a, ...b].some(p => p.market < 50);
  const error = !cheap && a.length === 1 && b.length === 1 &&
    Math.min(a[0].market,b[0].market) >= .85 * Math.max(a[0].market,b[0].market)
    ? spreadError(L.league, a[0].p, b[0].p) : null;
  const own = decision(hold, play, us, error), other = decision(otherHold, theirs, them, error);
  return { play, theirs, resale, picks, us, them, hold, otherHold, own, other, error, cheap,
    rank: own.rank, swapPicks: !!a.length && !!b.length && give.length > a.length && get.length > b.length, later: rows.some(a => a.later), rookie: rows.some(a => a.rookie),
    sent: sum(give, a => a.exit), received: sum(get, a => a.exit) };
}

export function check(left, right, swap = compare(left, right, right[0].o)) {
  const hold = 37 * swap.mine, otherHold = 37 * swap.theirs;
  const sale = evaluate(data, left, right, hold, otherHold);
  return sale.reason ? { ...sale, hold, otherHold } : sale;
}

// Market limits and the other lineup determine feasibility. Within a tier,
// compare the full precision change in our estimated discounted winnings.
// Selling next year and closing starter gaps are separate diagnostics.
export function recommendation(priceOK, gain, partner) {
  if (![gain, partner].every(Number.isFinite) || gain < 1) return 3;
  return Number(!priceOK) + Number(partner < 1);
}

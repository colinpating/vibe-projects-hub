// One-for-ones use the Desk's $37 five-year minimum for NFL players.
// Quoted picks and the uneven package pieces have no such floor.
function finderAsset(p, blocked = false, single = true) {
  return !!(p && !blocked && (!p.check || (p.s === 'IR' && p.tradeIR)) && p.k > 0 && p.t &&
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
// separate diagnostics. IR is disclosed alongside the result, without a ranking penalty.
function finderTier(priceOK, gain, partner) {
  if (![gain, partner].every(Number.isFinite) || gain < 1) return 3;
  return Number(!priceOK) + Number(partner < 1);
}
function finderRank(players, priceOK, gain, partner, asset) {
  const warnings = [];
  if (players.some(p => p.s && p.s !== 'IR')) warnings.push('Check status');
  if (players.some(p => p.provisional)) warnings.push('Provisional projection');
  if (players.some(p => p.flag)) warnings.push('Review RB flag');
  const tier = warnings.length ? 4 : finderTier(priceOK, gain, partner);
  if (!priceOK) warnings.push('Below their KTC limit');
  if (gain < 1) warnings.push('You gain less than $1');
  if (partner < 1) warnings.push('Partner gains less than $1');
  return {tier, gain, asset, priceOK, reason: warnings.join(' · ')};
}
const finderOrder = (a, b) => a.tier - b.tier || b.gain - a.gain || b.asset - a.asset;

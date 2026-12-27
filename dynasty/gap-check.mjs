// The trade calculator covers all assets. The historical player study excludes picks.
// Within-position scaling is a sensitivity check, not a separate valuation model.
import results from './gap-results.mjs';

const cache = new WeakMap();
const side = (price, quote, line) =>
  Math.max(price, quote) < 50 ? '' : price >= line * quote ? 'buy' : quote >= line * price ? 'sell' : '';

export function priceCheck(pool, p, line = 1.2) {
  if (!pool || !p?.t || !(p.k > 0) || p.p === 'PICK') return;
  let scale = cache.get(pool);
  if (!scale) {
    const players = pool.filter(a => a.p !== 'PICK');
    scale = { all: ktcPricer(pool, modelDollars), nfl: ktcPricer(players, modelDollars), pos: {} };
    for (const pos of ['QB', 'RB', 'WR', 'TE'])
      scale.pos[pos] = ktcPricer(players.filter(a => a.p === pos), modelDollars);
    cache.set(pool, scale);
  }
  const ours = modelDollars(p), all = scale.all(p.k), nfl = scale.nfl(p.k), pos = scale.pos[p.p]?.(p.k);
  if (![ours, all, nfl, pos].every(Number.isFinite)) return;
  return { ours, all, nfl, pos, live: side(ours, all, line), players: side(ours, nfl, line), peers: side(ours, pos, line) };
}

export function sensitivity(c) {
  if (!c?.live) return '';
  if (c.live !== c.players) return 'Depends on including picks';
  if (c.live !== c.peers) return 'Depends on how we value the position';
  return '';
}

export function profileCheck(p) {
  const c = priceCheck(data.assets, p);
  if (!c || (!c.live && !c.players)) return '';
  const reason = !c.live ? 'A ' + c.players + ' signal appears when we exclude picks' :
    sensitivity(c) || 'The ' + c.live + ' signal survives both comparisons';
  return hint('<b>' + reason + '.</b> Our price stays at ' + usd(c.ours) +
    '. KTC is ' + usd(c.all) + ' including picks, ' + usd(c.nfl) + ' for players only and ' +
    usd(c.pos) + ' after matching the total for ' + esc(p.p) + 's.');
}

const dollars = v => Math.round(v) < 0 ? '(' + usd(-v) + ')' : usd(v);
export function evidence(league) {
  const r = results[league];
  if (!r) return '';
  const row = pos => {
    const x = r.positions[pos];
    return '<tr><th scope="row">' + pos + '</th><td>' + dollars(x.play) + '</td><td><b>' + dollars(x.total) +
      '</b></td><td>' + dollars(x.low) + ' to ' + dollars(x.high) + '</td></tr>';
  };
  return '<section class="gap-proof">' +
    '<details class="gap-table"><summary>What did a $100 gap mean within a position?</summary>' +
    hint('Among similarly priced RBs of similar age, a $100 higher Desk estimate relative to KTC went with <b>' +
      dollars(r.positions.RB.total) + '</b> more over one season, including ' + dollars(r.positions.RB.play) +
      ' from play. Most of the WR difference came from resale. QB and TE were inconclusive.') +
    '<table aria-label="One-year value per $100 of extra model premium"><thead><tr><th scope="col">Pos</th><th scope="col">Play</th>' +
    '<th scope="col">Total</th><th scope="col">95% range</th></tr></thead><tbody>' +
    ['RB','WR','QB','TE'].map(row).join('') + '</tbody></table>' +
    hint('Total counts replayed prizes plus next December’s KTC price discounted at 8%, less the opening price. Parentheses show losses. The range resamples players.') +
    hint('Before accounting for opening price and age, RB was ' + dollars(r.positions.RB.raw) +
      ' and WR was ' + dollars(r.positions.WR.raw) + '. Adjusted RB results were positive in ' + r.positions.RB.years +
      ' of 5 years. Adding draft history, experience and recent production left room for a loss at both positions.') +
    hint('We compared ' + add(Object.values(r.positions), a => a.n) + ' player-seasons at $50 or more in KTC dollars. We adjusted within each position and year, then averaged the five December boards from 2020–24. Some quotes came from weekly ranks. These years also informed the model.') +
    '</details>' +
    '<details><summary>Did Desk pick better WR and RB pairs?</summary>' +
    hint('The extra gain was uncertain. In ' + r.count + ' trades of a WR for a back taken in the first 64 NFL picks, Desk’s choices beat other similarly priced swaps by ' +
      dollars(r.price) + ' on average. Matching ages too left ' + dollars(r.age) + ', ahead in ' + r.ahead +
      ' of 5 years. The 95% range ran from a ' + usd(-r.low) + ' loss to a ' + usd(r.high) + ' gain when we varied player weights.') +
    hint('In 2023–24 Desk’s choices trailed those alternatives by ' + usd(-r.recent) + ' per swap. Check each player’s health and role before acting on a price gap.') +
    hint('These simulated trades used one season of prizes plus discounted KTC resale less the opening price difference. Each December from 2020–24 counts equally. We matched WR to WR and RB to RB within 15% of price and two years of age. At least one player had to change.') +
    '</details></section>';
}

export function currentGaps() {
  if (!data.comparable || !data.assets) return '';
  const rows = data.assets.map(p => ({ p, c: priceCheck(data.assets, p) })).filter(r => r.c);
  const sells = rows.filter(r => r.c.live === 'sell');
  if (!sells.length) return '';
  const removed = sells.filter(r => r.c.players !== 'sell');
  const newBuys = rows.filter(r => !r.c.live && r.c.players === 'buy');
  const examples = rows.filter(r => r.p.o === me && r.c.live && !r.p.s && !r.p.check && r.p.reviewed && !r.p.provisional && r.p.flag !== 'high')
    .sort((a,b) => b.c.all - a.c.all);
  const selected = [examples.find(r => r.c.live !== r.c.players),
    examples.find(r => r.c.live === r.c.players && r.c.live !== r.c.peers),
    examples.find(r => !sensitivity(r.c))].filter(Boolean);
  return '<details class="gap-scale"><summary>How do draft picks affect the price gaps?</summary>' +
    hint('Excluding picks removes <b>' + removed.length + ' of ' + sells.length + '</b> sell signals and adds ' +
      newBuys.length + ' buys before injury and role checks. The player forecasts stay fixed.') +
    (selected.length ? '<h4>On your roster</h4>' + selected.map(({p}) =>
      '<article><b>' + playerLink(p) + '</b>' + profileCheck(p) + '</article>').join('') : '') +
      hint('We convert KTC scores to match the total model dollars in each comparison. Trade packages still include picks. A signal requires a 20% gap and at least one price of $50.') + '</details>';
}

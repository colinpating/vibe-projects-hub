import { badge, scenarios } from './resale-view.mjs';
import { check, current as currentResale } from './resale.mjs';
// The Wednesday Desk export owns the shortlist. A mixed or stale release must
// never turn an old array index into an instruction to trade another player.
export { fit } from './insights.mjs';
import { callOf, tag } from './versus.mjs';
const safe = (p) => p && p.value != null && !p.check && !p.s && !p.flag && !p.provisional;
const change = (n) => Math.abs(n) < 0.5 ? 'Even' : usd(Math.abs(n)) + (n > 0 ? ' more' : ' less');
const prices = (p) =>
  'Desk ' + price(p.value) + ' · KTC ' + marketCash(p.k);
const history = (p) => {
  const call = callOf(data.record, p, data.evidence.find((r) => r.n === p.n && r.p === p.p && r.o === p.o));
  return call ? '<br>' + (call.side === 'sell' ? 'Sell' : 'Buy') + ' signal · ' + tag(call) : '';
};
const rank = (p) => data.comparisons.depth.find((r) => r.asset === p.id)?.rank;

function current(plan) {
  if (!data.comparable || !data.signalRelease || !plan || plan.owner !== me ||
      !data.finder || !data.evidence?.length || !data.quote || !Number.isFinite(data.haircut))
    return false;
  if (plan.ranks.length !== yrs.length || plan.ranks.some((v, i) => v !== windows[me][i].rank)) return false;
  if (![...plan.sell, ...plan.monitor].every((i) => assets[i]?.o === me && safe(assets[i]) && rank(assets[i]) > 12 &&
    assets[i].edge != null && plan.sell.includes(i) === (assets[i].edge <= -20))) return false;
  if (!plan.targets.every((t) => safe(assets[t.id]) && assets[t.id].o !== me && assets[t.id].edge != null && assets[t.id].edge >= 0))
    return false;
  if (!plan.caution.every((i) => assets[i]?.o === me && !safe(assets[i]))) return false;
  return plan.offers.every((t) => {
    const a = assets[t.out],
      b = assets[t.into],
      r = data.finder[t.index];
    if (
      !r ||
      !safe(a) ||
      !safe(b) ||
      a.o !== me ||
      b.o === me ||
      r.send !== a.n ||
      r.receive !== b.n ||
      data.teams[b.o] !== r.partner ||
      r.get < r.floor ||
      r.floor !== Math.round(r.give * (1 - data.haircut)) ||
      t.annual.length !== yrs.length || t.theirAnnual.length !== yrs.length
    )
      return false;
    const d = compare([a], [b], b.o);
    return (
      Math.abs(d.r - d.g - t.net) < 0.01 &&
      Math.abs(37 * d.mine - t.gain) < 0.01 &&
      Math.abs(37 * d.theirs - t.partner) < 0.01 &&
      d.ktc?.t1 === r.get && d.ktc.t2 === r.give &&
      d.ownSeasons.every(
        (n, i) =>
          Math.abs(37 * n - t.annual[i]) < 0.01 && Math.abs(37 * d.otherSeasons[i] - t.theirAnnual[i]) < 0.01,
      )
    );
  });
}

const fold = (heading, content, cls = '') =>
  '<details class="plan-more ' + cls + '"><summary>' + heading + '</summary>' + content + '</details>';

function timeline(series, display, peak = -3) {
  return '<div class="runway">' + series.map((v, i) =>
    '<div' + (i >= peak && i < peak + 3 ? ' class="active"' : '') + '><small>' +
      yrs[i] + '</small><b>' + display(v) + '</b></div>').join('') + '</div>';
}

function outlook({ ranks, peak, needs }) {
  const focus = needs.filter(n => n.rank > 6 && n.upgrade > 0).slice(0, 2).map(n => n.pos);
  return '<section class="outlook"><small>' + name(me) + ' · ' +
    (key === 'sf' ? 'Super Dynasty' : 'Die Nasty') + '</small><h2>' +
    (focus.length ? 'Prioritize ' + focus.join(' and ') : 'No clear position to prioritize') +
    '</h2><p>' + yrs[0] + ' lineup projects #' + ranks[0] + ' of ' + data.teams.length +
    ' · Best stretch ' + yrs[peak] + '–' + String(yrs[peak + 2]).slice(2) + '</p></section>';
}

function roster({ portfolio: p, ranks, peak, needs }) {
  const labels = { total: 'Total', starters: 'Starters', bench: 'Bench', picks: 'Picks' };
  return fold('Roster value · ' + price(p.total[0]) + ' · #' + p.total[1] + ' in the league',
    '<div class="holdings">' + Object.entries(labels).map(([k, v]) =>
      '<div><small>' + v + '</small><b>' + price(p[k][0]) + '</b><small>#' + p[k][1] +
        ' of ' + data.teams.length + '</small></div>').join('') + '</div>' +
    hint('We fill starter slots by career prize value and count picks through ' + yrs[2] +
      '. Your ' + yrs[0] + ' picks total ' + price(p.first[0]) + ' (#' + p.first[1] + '). ' +
      link('league/teams', 'Compare teams')) +
    '<div class="plan-ranks">' + head('Lineup rank', link('league/window', 'Contend window')) +
    timeline(ranks, x => '#' + x, peak) + '</div>' +
    hint('The highlighted three seasons have your best average rank. Each lineup includes future rookies and four reserves at 25% weight.') +
    head('Where a starter helps', action('See roles', 'needs', 'text')) +
    table(['Your best', 'Career value', 'Rank', '5-year gain'], needs.map(n =>
      row([n.count + ' ' + n.pos + (n.count > 1 ? 's' : ''), price(n.cost), '#' + n.rank, change(n.upgrade)])),
      'team-needs buyer-table') +
    hint('Rank compares your top players by career value. Gain adds a median starter at that position before trade cost. Test each position separately.'));
}

function hold(p) {
  if (p.check) return p.check;
  if (p.s) return 'Listed ' + p.s + '. Check availability.';
  if (p.provisional) return 'Check whether he’ll keep the starting job.';
  return 'Check workload and the running back projection.';
}

function watchlist({ sell, monitor, targets, caution }) {
  const sale = sell.map(i => {
    const p = assets[i];
    return '<article class="player-call"><div>' + playerLink(p) + '<small>KTC WR' + rank(p) +
      '</small></div><b>' + prices(p) + '</b><p>' + usd(-p.edge) +
      ' above Desk. Check his target share and what you could get back.' + history(p) + '</p></article>';
  }).join('');
  const buys = targets.map(t => {
    const p = assets[t.id];
    return '<article class="player-call"><div>' + playerLink(p) + '<small>' + p.p + ' · ' +
      change(t.gain) + ' before cost</small></div><b>' + prices(p) + '</b><p>' + name(p.o) +
      (p.reviewed ? '' : ' · Routine screen only') + history(p) + '</p></article>';
  }).join('');
  return fold('WR premiums of $20 or more · ' + sell.length,
    hint('We flag veterans outside KTC’s top 12 when the market pays at least $20 above our career price. A premium alone is no reason to sell.') +
    sale + monitor.map(i => '<p>' + playerLink(assets[i]) + ' · Below the $20 threshold<br>' +
      prices(assets[i]) + '</p>').join('') + link('insights', 'Market evidence')) +
    fold('Potential additions before trade cost · ' + targets.length,
      hint('These five-year lineup gains assume you give up nothing. Each player fills a need and costs no more on KTC than our career estimate. Check an actual offer above or in the ' +
        link('trades', 'calculator') + '.') + buys) +
    (caution.length ? fold('Under review · ' + caution.length + ' excluded',
      caution.map(i => '<p>' + playerLink(assets[i]) + ' · ' + esc(hold(assets[i])) + '</p>').join(''),
      'risk-list') : '');
}

// A weekly comparison can clear our KTC floor while asking the other manager
// for too much. Check the reverse price floor and both lineups separately.
function assess(t) {
  const a = assets[t.out], b = assets[t.into], r = data.finder[t.index];
  const v = check([a], [b]);
  const priceOK = r.give >= Math.round(r.get * (1 - data.haircut));
  const gains = t.gain >= 1 && t.partner >= 1 && v.us >= 1 && v.them >= 1;
  const priority = gains && priceOK ? v.rank : gains ? 2 : v.reason ? 3 : 4;
  return { a, b, r, t, v, priceOK, gains, priority };
}

function trade({ a, b, r, t, v, priceOK }) {
  const routine = [a, b].filter(p => p.p !== 'PICK' && !p.reviewed).map(label);
  const note = [
    !priceOK ? 'Partner gives up ' + ktcPoints(r.get - r.give) + ' extra KTC points.' : '',
    v.reason || (v.rookie ? 'Sale excludes rookie scoring.' : v.later ? 'Illustrative pick price.' :
      v.own.close ? 'Typical resale error ' + usd(v.error) + '.' : ''),
  ].filter(Boolean).join(' ');
  return '<article class="swap-card"><h3>' +
    action(label(a) + ' → ' + label(b), 'offer:' + a.id + ':' + b.id, 'text') + '</h3>' +
    '<small>With ' + name(b.o) + ([a, b].some(p => p.p === 'PICK' && !p.fixed && !p.generic) ? ' · * Projected pick' : '') + '</small>' +
    scenarios(v, t.gain, t.partner) +
    '<div class="exit-summary">' + badge(v) + (note ? ' · ' + note : '') + '</div>' +
    '<details><summary>Prices and annual lineup changes</summary>' +
    hint('You send ' + price(a.value) + ' for ' + price(b.value) +
      ' in expected career prizes. KTC values your side at ' + ktcPoints(r.give) + ' points and theirs at ' +
      ktcPoints(r.get) + '.' + (routine.length ? ' Routine screen only for ' + routine.join(' and ') + '.' : '')) +
    '<div class="returns"><span>Career value<b>' + change(t.net) +
    '</b></span><span>Your lineup<b>' + change(t.gain) +
    '</b></span><span>Their lineup<b>' + change(t.partner) + '</b></span></div>' +
    hint('Your lineup · Five-year hold') + timeline(t.annual, change) +
    hint('Their lineup · Five-year hold') + timeline(t.theirAnnual, change) +
    (v.reason ? '' : hint('Selling after ' + yrs[0] + ' gives you ' + edgeCash(v.play) +
      ' from play and ' + edgeCash(v.resale) + ' from resale, discounted one year at 8%. This replaces all later scoring.')) +
    '</details></article>';
}

function trades({ offers }) {
  const list = offers.map(assess).sort((a, b) => a.priority - b.priority);
  const first = list[0];
  const note = !first ? 'No one-for-one met the weekly filters.' :
    first.gains && !first.priceOK ? 'Both sides project a gain for ' + label(first.b) + ', but the offer falls below the other manager’s KTC limit.' :
    first.gains && (first.v.own.close || first.v.other.close) ? 'Both teams project a gain, but a small resale miss could erase it.' :
    first.gains ? 'Both sides project a gain for ' + label(first.b) + '. Check the players’ roles before acting.' :
    list.some(x => x.v.reason) ? 'Some resale estimates are unavailable.' :
    'Hold for now. None of these swaps helps both managers in both scenarios.';
  return head('One-for-one trades', link('trades/finder', 'All matches')) +
    hint(note) +
    (list.length ? hint((data.deadline ? 'Week ' + data.deadline + ' deadline passed.' : 'Check the deadline.') +
      ' You send the left side.') : '') +
    list.map(trade).join('') + hint(link('insights/signals', 'See where resale changes the call'));
}

export function insights() {
  if (!current(data.plan))
    return hint('Your team is paused until prices, rosters, the finder and the player review match. ' +
      link('insights', 'Market history is still available.'));
  return '<div class="action-plan">' + outlook(data.plan) +
    (currentResale(data) ? '' : hint('Archived comparison. Refresh prices and rosters before acting.')) +
    trades(data.plan) + roster(data.plan) + watchlist(data.plan) +
    head('Compare similar players and picks') +
    '<div class="fit-links">' + Object.keys(data.comparisons)
      .map(k => action({ depth: 'WR13+', D: 'Older QBs', TE: 'Tight ends', swap: 'RB or WR',
        QB: 'Quarterbacks', G: 'April firsts' }[k], 'fit:' + k, 'text'))
      .join('') +
    '</div></div>';
}

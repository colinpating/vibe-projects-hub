import { badge, scenarios } from './resale-view.mjs';
import { check, current as currentResale, recommendation } from './resale.mjs';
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

function matchesFit(t, out, incoming) {
  const fit = fitForTrade(out, incoming);
  // A target may improve several positions. A swap names its biggest improvement.
  return fit && (out.length ? fit.focus === t.focus : fit.changes[t.pos] > 0) &&
    Number.isFinite(t.relief) && Math.abs(fit.relief - t.relief) <= .01;
}

function current(plan) {
  if (!data.comparable || !data.signalRelease || plan?.method !== 'starters-v1' || plan.owner !== me ||
      !data.finder || !data.evidence?.length || !data.quote || !Number.isFinite(data.haircut))
    return false;
  // Roles use value points rounded to four decimals. The plan uses dollars.
  const roles = data.roles?.[5];
  if (JSON.stringify(plan.needs) !== JSON.stringify(starterProfile()) ||
      !roles?.length || plan.needs?.length !== roles.length || !plan.needs.every((n, i) =>
    n.pos === roles[i]?.[0] && Number.isFinite(roles[i][1]) && Number.isFinite(n.first) && Number.isFinite(n.gap) &&
    Number.isInteger(n.count) && n.count > 0 && Number.isInteger(n.rank) && n.rank > 0 && n.rank <= data.teams.length &&
    Math.abs(n.gap - 37 * roles[i][1]) <= .01 && (!i || plan.needs[i - 1].gap >= n.gap))) return false;
  if (plan.ranks.length !== yrs.length || plan.ranks.some((v, i) => v !== windows[me][i].rank)) return false;
  if (![...plan.sell, ...plan.monitor].every((i) => assets[i]?.o === me && safe(assets[i]) && rank(assets[i]) > 12 &&
    assets[i].edge != null && plan.sell.includes(i) === (assets[i].edge <= -20))) return false;
  if (!plan.targets.every((t) => safe(assets[t.id]) && assets[t.id].o !== me && assets[t.id].edge != null &&
      assets[t.id].edge >= 0 && matchesFit(t, [], [assets[t.id]])))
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
      matchesFit(t, [a], [b]) &&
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

const amount = x => Math.abs(x) < 1 ? '&lt;$1' : usd(Math.abs(x));
const vsMedian = x => !x ? 'Even' : amount(x) + (x > 0 ? ' below' : ' above');
const group = pos => esc(starterLabel(pos));

function outlook({ ranks, peak, needs }) {
  const [first, next] = needs.filter(n => n.gap > 0);
  return '<section class="outlook"><small>' + name(me) + ' · ' +
    (key === 'sf' ? 'Super Dynasty' : 'Die Nasty') + '</small><h2>' +
    (first ? 'Prioritize ' + group(first.pos) : 'No clear position to prioritize') +
    '</h2><p>' + (first ? 'Your starters rank #' + first.rank + ' at ' + group(first.pos) + ', ' + vsMedian(first.gap) +
      ' the league median over five years.' + (next ? ' Next is ' + group(next.pos) + ' (#' + next.rank + ', ' + vsMedian(next.gap) + ').' : '') :
      'Every starting group projects at or above the league median over five years.') +
    '</p><p>' + yrs[0] + ' lineup projects #' + ranks[0] + ' of ' + data.teams.length +
    ' · Best stretch ' + yrs[peak] + '–' + String(yrs[peak + 2]).slice(2) + '</p></section>' +
    fold('Starting lineup by position',
      table(['Starters', 'Rank', yrs[0], '5 years'], needs.map(n =>
        row([n.count + ' ' + group(n.pos), '#' + n.rank, vsMedian(n.first), vsMedian(n.gap)])), 'team-needs buyer-table') +
      hint('We compare projected winnings for the same starting slots against the league median. Rank uses the five-year total. ' +
        'FLEX counts separately. Bench players are excluded.' +
        (data.lineup.SFLEX ? ' QB/SF includes superflex, even when another position fills it.' : '')) +
      hint('A trade can fix one gap and open another. We show the net change across all positions. It adds no extra dollars to the trade.') +
      action('See roles', 'needs', 'text'));
}

function roster({ portfolio: p, ranks, peak }) {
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
    hint('The highlighted three seasons have your best average rank. Each lineup includes future rookies and four reserves at 25% weight.'));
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
      change(t.gain) + ' before cost</small></div><b>' + prices(p) + '</b><p>' +
      starterFit(t.pos, t.relief) + '</p><p>' + name(p.o) +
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
  const priority = recommendation(v, priceOK, t.gain, t.partner);
  return { a, b, r, t, v, priceOK, gains, priority };
}

function starterFit(focus, relief) {
  return (focus ? 'Helps ' + group(focus) + ' · ' : '') + (relief ?
    'Total starter gap ' + (relief > 0 ? 'shrinks by ' : 'grows by ') + amount(relief) : 'No net change to starter gaps');
}

function trade({ a, b, r, t, v, priceOK }) {
  const routine = [a, b].filter(p => p.p !== 'PICK' && !p.reviewed).map(label);
  const note = [
    t.partner < 1 ? 'No five-year gain for them.' : '',
    !priceOK ? 'Partner gives up ' + ktcPoints(r.get - r.give) + ' extra KTC points.' : '',
    v.reason || (v.rookie ? 'Sale excludes rookie scoring.' : v.later ? 'Illustrative pick price.' :
      v.own.close ? 'Typical resale error ' + usd(v.error) + '.' : ''),
  ].filter(Boolean).join(' ');
  return '<article class="swap-card"><h3>' +
    action(label(a) + ' → ' + label(b), 'offer:' + a.id + ':' + b.id, 'text') + '</h3>' +
    '<small>With ' + name(b.o) + ([a, b].some(p => p.p === 'PICK' && !p.fixed && !p.generic) ? ' · * Projected pick' : '') + '</small>' +
    '<p>' + starterFit(t.focus, t.relief) + '</p>' +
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

// The exporter screens player-only pairs for needs and both lineups.
// Recheck actual owners, all four players, adjusted prices and both sale
// outcomes on this exact release, independently of the historical signals.
function packageIdeas(plan) {
  if (!currentResale(data) || !Array.isArray(plan.packages)) return '';
  const eligible = p => safe(p) && p.p !== 'PICK' && p.k > 0 &&
    data.evidence.some(e => e.n === p.n && e.o === p.o && e.p === p.p);
  const results = [];
  for (const t of plan.packages) {
    if (t.out?.length !== 2 || t.into?.length !== 2 || new Set([...t.out, ...t.into]).size !== 4) continue;
    const left = t.out.map(i => assets[i]), right = t.into.map(i => assets[i]);
    if (![...left, ...right].every(eligible) || !left.every(p => p.o === me) ||
        !right.every(p => p.o === right[0].o && p.o !== me && data.teams[p.o])) continue;
    const swap = compare(left, right, right[0].o);
    if (!swap.ktc || swap.r + .001 < swap.g) continue;
    const {t1, t2} = swap.ktc;
    const priceOK = Math.min(t1,t2) >= Math.round(Math.max(t1,t2) * (1 - data.haircut));
    const v = check(left, right, swap);
    if (recommendation(v, priceOK, v.hold, v.otherHold) > 1 || t.relief <= 0 ||
        !matchesFit(t, left, right)) continue;
    const ids = [t.out[0], t.into[0], t.out[1], t.into[1]];
    const title = left.map(label).join(' + ') + ' → ' + right.map(label).join(' + ');
    const basic = [...left, ...right].filter(p => !p.reviewed).map(label);
    results.push({t, v, basic, title, ids, partner: right[0].o});
  }
  if (!results.length) return '';
  results.sort((a,b) => b.t.relief - a.t.relief || b.v.hold - a.v.hold);
  const displayed = results.slice(0, 3);
  const focuses = [...new Set(displayed.map(x => group(x.t.focus)))];
  return fold('Two-for-two ideas (' + displayed.length + ') · ' + focuses.join(' / '),
    hint('Both price limits clear. Both teams gain over five years and after resale. You send the left side. Small margins can disappear. These packages have no separate backtest.') +
    displayed.map(({t, v, basic, title, ids, partner}) =>
      '<article class="package-idea"><h3>' + action(title, 'offer:' + ids.join(':'), 'text') + '</h3>' +
      '<small>' + name(partner) + '</small><p>' + starterFit(t.focus, t.relief) + '</p>' +
      scenarios(v, v.hold, v.otherHold) +
      (basic.length ? hint('Routine screen only for ' + basic.join(', ') + '.') : '') + '</article>').join(''),
    'package-ideas');
}

function trades({ offers }) {
  const list = offers.map(assess).sort((a, b) =>
    a.priority - b.priority || b.t.relief - a.t.relief || b.t.gain - a.t.gain);
  const first = list[0];
  const note = !first ? 'No one-for-one met the weekly filters.' :
    !list.some(x => x.priceOK && x.gains) && !first.v.reason ? 'No clear one-for-one. Each misses a price limit or leaves one side without a gain.' :
    first.gains && (first.v.own.close || first.v.other.close) ? 'Both teams project a gain, but a small resale miss could erase it.' :
    first.gains && first.t.relief <= 0 ? 'Both teams project a gain, but this leaves your total starter gap ' +
      (first.t.relief < 0 ? 'larger.' : 'unchanged.') :
    first.gains ? 'Both sides project a gain for ' + label(first.b) + '. Check the players’ roles before acting.' :
    first.v.reason ? 'Hold for now. Some resale estimates are unavailable.' :
    'Check both managers’ gains before making an offer.';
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
    packageIdeas(data.plan) + trades(data.plan) + roster(data.plan) + watchlist(data.plan) +
    head('Compare similar players and picks') +
    '<div class="fit-links">' + Object.keys(data.comparisons)
      .map(k => action({ depth: 'WR13+', D: 'Older QBs', TE: 'Tight ends', swap: 'RB or WR',
        QB: 'Quarterbacks', G: 'April firsts' }[k], 'fit:' + k, 'text'))
      .join('') +
    '</div></div>';
}

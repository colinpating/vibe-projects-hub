import { badge, scenarios, prizeCheck, prizeReady } from './resale-view.mjs';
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

function outlook({ ranks, peak, needs }, best) {
  const first = needs.find(n => n.gap > 0);
  const prize = best?.r?.prize ?? best?.t?.prize;
  const warning = best && !best.v.reason && (best.v.us < 1 || best.v.them < 1) ?
    '<p>2027 resale · You ' + edgeCash(best.v.us) + ' · Partner ' + edgeCash(best.v.them) + '</p>' : '';
  return '<section class="outlook"><small>' + name(me) + ' · ' +
    (key === 'sf' ? 'Super Dynasty' : 'Die Nasty') + '</small><h2>' +
    (best ? 'Top lineup gain · ' + edgeCash(best.v.hold) : currentResale(data) ? 'No clear two-sided trade' : 'Archived lineup') +
    '</h2>' + (best ? '<p>' + best.title + '</p>' : '') +
    (prizeReady(prize) ? '<p>Prize test · You ' + edgeCash(prize.us) + ' · Partner ' + edgeCash(prize.them) + '</p>' : '') +
    warning +
    '<p>' + (first ? 'Largest starter gap · ' + group(first.pos) + ' (#' + first.rank + ', ' + vsMedian(first.gap) +
      ' median)' : 'Every starter group projects at or above the five-year median.') +
    '</p><p>' + yrs[0] + ' lineup projects #' + ranks[0] + ' of ' + data.teams.length +
    ' · Best stretch ' + yrs[peak] + '–' + String(yrs[peak + 2]).slice(2) + '</p></section>' +
    fold('Starting lineup by position',
      table(['Starters', 'Rank', yrs[0], '5 years'], needs.map(n =>
        row([n.count + ' ' + group(n.pos), '#' + n.rank, vsMedian(n.first), vsMedian(n.gap)])), 'team-needs buyer-table') +
      hint('We compare projected winnings for the same starting slots against the league median. Rank uses the five-year total. ' +
        'FLEX counts separately. Bench players are excluded.' +
        (data.lineup.SFLEX ? ' QB/SF includes superflex, even when another position fills it.' : '')) +
      hint('We rank by your change in discounted lineup winnings. Five annual forecasts include career weights and exclude pick seasons after ' + yrs.at(-1) +
        '. We count the first year in full and discount each later year at 8%. Starter gaps add no bonus. Resale replaces future play in a separate scenario.') +
      action('See roles', 'needs', 'text'));
}

function scheduleComparison() {
  const players = mine().filter(p => p.p !== 'PICK' && p.t).map(p => {
    const evidence = data.evidence.find(r => r.n === p.n && r.p === p.p && r.o === p.o);
    return { p, test: scheduleTrial(evidence?.schedule) };
  }).filter(r => r.test).sort((a, b) => b.test.size - a.test.size);
  if (!players.length) return '';
  return fold('Schedule test · ' + yrs[0] + ' games',
    hint(scheduleNote) +
    table(['Player', 'Current → test', 'Career Δ'], players.map(({p, test}) =>
      row([playerLink(p), test.games, test.change])), 'buyer-table') +
    hint('Career Δ is the change in discounted career value. The largest changes appear first.'),
    'schedule-trial');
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
  const priority = recommendation(priceOK, v.hold, v.otherHold);
  return { a, b, r, t, v, priceOK, priority, title: label(a) + ' → ' + label(b) };
}

function starterFit(focus, relief) {
  return (focus ? 'Helps ' + group(focus) + ' · ' : '') + (relief ?
    'Total starter gap ' + (relief > 0 ? 'shrinks by ' : 'grows by ') + amount(relief) : 'No net change to starter gaps');
}

function trade({ a, b, r, t, v, priceOK, title }) {
  const routine = [a, b].filter(p => p.p !== 'PICK' && !p.reviewed).map(label);
  const note = [
    v.otherHold < 1 ? 'No clear lineup gain for them.' : '',
    !priceOK ? 'Partner gives up ' + ktcPoints(r.get - r.give) + ' extra KTC points.' : '',
    v.reason || (v.rookie ? 'Sale excludes rookie scoring.' : v.later ? 'Illustrative pick price.' :
      v.own.close ? 'Typical resale error ' + usd(v.error) + '.' : ''),
  ].filter(Boolean).join(' ');
  return '<article class="swap-card"><h3>' +
    action(title, 'offer:' + a.id + ':' + b.id, 'text') + '</h3>' +
    '<small>With ' + name(b.o) + ([a, b].some(p => p.p === 'PICK' && !p.fixed && !p.generic) ? ' · * Projected pick' : '') + '</small>' +
    '<p>' + starterFit(t.focus, t.relief) + '</p>' +
    scenarios(v, v.hold, v.otherHold) +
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
    '</details>' + prizeCheck([r]) + '</article>';
}

// Independently recheck the exporter’s two-sided price and lineup tests.
function packages(plan) {
  if (!currentResale(data) || !Array.isArray(plan.packages)) return [];
  const eligible = p => safe(p) && p.p !== 'PICK' && p.k > 0 &&
    data.evidence.some(e => e.n === p.n && e.o === p.o && e.p === p.p);
  const results = [];
  for (const t of plan.packages) {
    if (t.out?.length !== 2 || t.into?.length !== 2 || new Set([...t.out, ...t.into]).size !== 4) continue;
    const left = t.out.map(i => assets[i]), right = t.into.map(i => assets[i]);
    if (![...left, ...right].every(eligible) || !left.every(p => p.o === me) ||
        !right.every(p => p.o === right[0].o && p.o !== me && data.teams[p.o])) continue;
    const swap = compare(left, right, right[0].o);
    if (!swap.ktc) continue;
    const {t1, t2} = swap.ktc;
    const priceOK = Math.min(t1,t2) >= Math.round(Math.max(t1,t2) * (1 - data.haircut));
    const v = check(left, right, swap);
    if (recommendation(priceOK, v.hold, v.otherHold) !== 0 ||
        !matchesFit(t, left, right)) continue;
    const ids = [t.out[0], t.into[0], t.out[1], t.into[1]];
    const title = left.map(label).join(' + ') + ' → ' + right.map(label).join(' + ');
    const basic = [...left, ...right].filter(p => !p.reviewed).map(label);
    results.push({t, v, basic, title, ids, partner: right[0].o});
  }
  results.sort((a,b) => b.v.hold - a.v.hold);
  const best = results.filter(({t}) => prizeReady(t.prize) && t.prize.us >= 1 && t.prize.them >= 1)
    .sort((a,b) => b.t.prize.us - a.t.prize.us)[0];
  const displayed = results.slice(0, 3);
  if (best) {
    best.leads = true;
    if (!displayed.includes(best)) displayed.push(best);
  }
  return displayed;
}

function packageIdeas(displayed) {
  if (!displayed.length) return '';
  const lead = displayed.findIndex(x => x.leads);
  return fold('Two-for-two ideas (' + displayed.length + ')' +
    (lead >= 0 ? ' · Prize test favors #' + (lead + 1) : ''),
    hint('Both lineups gain and both KTC limits clear. You send the left side. Resale can change the result. These packages have no separate backtest.') +
    displayed.map(({t, v, basic, title, ids, partner, leads}, i) =>
      '<article class="package-idea"><h3>' + (i + 1) + '. ' + action(title, 'offer:' + ids.join(':'), 'text') + '</h3>' +
      '<small>' + name(partner) + '</small><p>' + starterFit(t.focus, t.relief) + '</p>' +
      scenarios(v, v.hold, v.otherHold) +
      '<div class="exit-summary">' + badge(v) + ' after ' + yrs[0] + ' resale</div>' +
      (leads ? hint('Highest simulated gain for you among packages where both teams gain at least $1 in the simulation.') : '') +
      prizeCheck([t]) +
      (basic.length ? hint('Routine screen only for ' + basic.join(', ').replace(/\.$/, '') + '.') : '') + '</article>').join(''),
    'package-ideas');
}

function trades(list) {
  const note = !list.length ? 'No one-for-one met the weekly filters.' :
    list[0].priority ? 'These examples miss a price limit or leave one side without a clear gain.' :
      'Both sides clear KTC and gain at least $1 in discounted lineup value. Resale is a separate scenario.';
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
  const fresh = currentResale(data);
  const doubles = packages(data.plan);
  const singles = data.plan.offers.map(assess).sort((a,b) => a.priority - b.priority || b.v.hold - a.v.hold);
  const best = fresh && [...doubles, ...singles.filter(x => !x.priority)].sort((a,b) => b.v.hold - a.v.hold)[0];
  return '<div class="action-plan">' + outlook(data.plan, best) +
    (fresh ? '' : hint('Archived comparison. Refresh prices and rosters before acting.')) +
    packageIdeas(doubles) + trades(singles) + roster(data.plan) + scheduleComparison() + watchlist(data.plan) +
    head('Compare similar players and picks') +
    '<div class="fit-links">' + Object.keys(data.comparisons)
      .map(k => action({ depth: 'WR13+', D: 'Older QBs', TE: 'Tight ends', swap: 'RB or WR',
        QB: 'Quarterbacks', G: 'April firsts' }[k], 'fit:' + k, 'text'))
      .join('') +
    '</div></div>';
}

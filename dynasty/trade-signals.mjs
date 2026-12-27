// Keep the two comparisons on one valuation model. Picks enter only in the calculator.
import { priceCheck } from './gap-check.mjs';
import evidence from './trade-evidence.mjs';

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('trade-signals.css' + new URL(import.meta.url).search, import.meta.url);
document.head.append(css);

const line = 1.2;
const groups = ['QB', 'RB', 'WR', 'TE'];
const signed = n => '<b class="' + (n > 0 ? 'up' : n < 0 ? 'down' : '') + '">' + edgeCash(n) + '</b>';
const fold = (title, content) => '<details><summary>' + title + '</summary>' + content + '</details>';
const spread = r => edgeCash(r.low) + ' to ' + edgeCash(r.high);
const pctGap = x => sign(100 * (x - 1), 1) + '%';
const ready = p => p.reviewed && !p.check && !p.provisional && p.flag !== 'high' && (!p.s || p.s === 'Questionable');
const owns = p => Number.isInteger(p.o) && p.o >= 0 && !!data.teams[p.o];
const live = () => data.comparable && data.signalRelease && data.evidence?.length && data.quote &&
  Number.isFinite(data.haircut) && [data.market, data.rosters, data.built].every(d =>
    Number.isFinite(Date.parse(d)) && Date.now() - Date.parse(d) <= 8 * 86400000);

// The 20% within-position test uses a common player-only price floor on both sides.
// The profile's $50 display floor can hide an individual quote below that level.
export function classify(a, b) {
  if (![a, b].every(c => c && c.nfl >= 50 && c.pos > 0 && c.ours >= 0 &&
    [c.nfl, c.ours, c.pos].every(Number.isFinite))) return;
  if (Math.min(a.nfl, b.nfl) < 0.85 * Math.max(a.nfl, b.nfl)) return;
  const position = b.pos / b.nfl >= line * (a.pos / a.nfl);
  const player = a.pos >= line * a.ours && b.ours >= line * b.pos;
  return position && player ? 'both' : position ? 'position' : player ? 'player' : undefined;
}

function outcome(left, right) {
  const { mine, theirs, ktc, ownSeasons, otherSeasons } = compare(left, right, right[0].o);
  if (!ktc || ![mine, theirs, ktc.t1, ktc.t2].every(Number.isFinite)) return;
  const ok = (x, y) => x >= Math.round(y * (1 - data.haircut));
  return {
    left, right, us: mine * 37, them: theirs * 37, first: ownSeasons[0] * 37, other: otherSeasons[0] * 37,
    oursOK: ok(ktc.t1, ktc.t2), theirsOK: ok(ktc.t2, ktc.t1),
  };
}

// Look for a small next-draft adjustment only when both lineups benefit.
// Reprice the full package. Never count the pick swap in the research sample.
function adjusted(r) {
  if (r.them < 1 || (r.oursOK && r.theirsOK) || !data.draftSync) return;
  const rights = o => assets.filter(p => p.o === o && p.p === 'PICK' && p.t && p.k > 0 &&
    p.season === yrs[0] && !p.generic && p.rd >= 2 && p.rd <= 4 && !p.check && !p.provisional);
  const fits = [];
  for (const x of rights(me)) for (const y of rights(r.right[0].o)) {
    const v = outcome([...r.left, x], [...r.right, y]);
    if (v?.oursOK && v.theirsOK && v.us >= 1 && v.them >= 1) fits.push(v);
  }
  return fits.sort((a, b) => Math.min(b.us, b.them) - Math.min(a.us, a.them) ||
    Number(!!b.left[1].fixed) - Number(!!a.left[1].fixed) || a.left[1].id - b.left[1].id)[0];
}

function screen() {
  const tilts = {}, eligible = [], offers = [];
  for (const p of assets) {
    if (!groups.includes(p.p)) continue;
    const c = priceCheck(assets, p);
    if (!c || !(c.nfl > 0 && c.pos > 0)) continue;
    tilts[p.p] = c.pos / c.nfl;
    if (c.nfl < 50 || !owns(p) || !ready(p)) continue;
    if (!data.evidence.some(e => e.n === p.n && e.p === p.p && e.o === p.o)) continue;
    const call = c.ours >= line * c.pos ? 'buy' : c.pos >= line * c.ours ? 'sell' : '';
    eligible.push({ p, c, call });
  }
  for (const a of eligible.filter(x => x.p.o === me)) for (const b of eligible.filter(x => x.p.o !== me)) {
    const kind = classify(a.c, b.c);
    if (!kind) continue;
    const result = outcome([a.p], [b.p]);
    if (!result || result.us < 1) continue;
    offers.push({ a, b, kind, result, package: adjusted(result) });
  }
  const fit = x => x.package || x.result;
  const mutual = x => fit(x).them >= 1 && fit(x).oursOK && fit(x).theirsOK;
  offers.sort((x, y) => Number(mutual(y)) - Number(mutual(x)) || y.result.us - x.result.us);
  return { tilts, eligible, offers, balanced: offers.filter(mutual) };
}

const display = r => action(r.left.map(label).join(' + ') + ' → ' + r.right.map(label).join(' + '),
  'offer:' + [r.left[0], r.right[0], ...r.left.slice(1), ...r.right.slice(1)].map(p => p.id).join(':'), 'text');
const caution = ({ a, b }) => [
  a.call === 'buy' ? 'You would give up a player we like at ' + a.p.p + '.' : '',
  b.call === 'sell' ? 'We prefer other ' + b.p.p + 's at this price.' : '',
  a.p.p === 'QB' ? 'Check your QB depth first.' : '',
  a.p.s || b.p.s ? 'Check injury status.' : '',
  a.p.flag || b.p.flag ? 'Review workload risk.' : '',
].filter(Boolean).join(' ');

function deal(x, usePicks = false) {
  const { a, b } = x, r = (usePicks && x.package) || x.result;
  const status = !r.oursOK ? 'Below your KTC floor' : !r.theirsOK ? 'Below their KTC floor' :
    r.them < 1 ? 'Costs them lineup value' : 'Both clear KTC';
  const leg = z => z.p.p + ' ' + playerLink(z.p) + ' · ' + usd(z.c.ours) + ' vs ' + usd(z.c.pos) +
    ' (' + (z.call || 'neutral') + ')';
  return '<article data-kind="' + x.kind + '"><h3>' + display(r) + '</h3>' +
    '<div class="ts-line">' + name(b.p.o) + ' · ' + status + '</div>' +
    '<div class="ts-gain"><span>You ' + signed(r.us) + '</span><span>Partner ' + signed(r.them) + '</span></div>' +
    (caution(x) ? '<div class="ts-warn">' + caution(x) + '</div>' : '') +
    fold('Price and lineup details', hint('Next season you ' + signed(r.first) + ' · partner ' + signed(r.other) + '.') +
      hint('Desk vs KTC within each position<br>' + leg(a) + '<br>' + leg(b)) +
      hint('Relative position gap ' + pctGap((b.c.pos / b.c.nfl) / (a.c.pos / a.c.nfl)) + '. The position signal requires +20%.') +
      hint('KTC points before adjustments · ' + num(add(r.left, p => p.k)) + ' sent for ' + num(add(r.right, p => p.k)) +
        ' received. The calculator checks the full package.') +
      (r.left.length > 1 ? hint('An asterisk marks a projected slot. Sent from ' + name(r.left[1].frm) +
        ', received from ' + name(r.right[1].frm) + '. Picks are outside the backtest.') : '')) + '</article>';
}

function proposals(list, empty, count = 1) {
  if (!list.length) return hint(empty);
  return list.slice(0, count).map(x => deal(x)).join('') +
    (list.length > count ? fold('See ' + (list.length - count) + ' more', list.slice(count).map(x => deal(x)).join('')) : '');
}

function opportunities(s) {
  const both = s.offers.filter(x => x.kind === 'both');
  const when = data.deadline ? 'Closed after Week ' + data.deadline + '. Recheck at reopening.' :
    data.deadline == null ? 'Check the trade window first.' : 'Review current prices before offering.';
  const shared = both.filter(x => x.result.them >= 1 && x.result.oursOK && x.result.theirsOK);
  return '<section class="ts-board" id="ts-swaps">' + hint('<b>' + when + '</b> KTC ' + shortDate(data.market) +
    ' · Rosters ' + shortDate(data.rosters) + '.') +
    (s.balanced.length ? head('Fits both lineups') + hint('Both sides clear the adjusted KTC minimum. ' +
      'Five-year lineup changes below. Tap a deal to open the calculator.') + s.balanced.map(x =>
      '<div class="ts-tag">' + ({ position: 'Position only', player: 'Players only', both: 'Both signals' })[x.kind] +
      (x.package ? ' · Pick swap added' : '') + '</div>' + deal(x, true)).join('') : '') +
    head('Both signals agree', '<span>' + both.length + (both.length === 1 ? ' match' : ' matches') + '</span>') +
    hint('We favor the incoming position. We also rate the return as a buy and your player as a sell among their peers. ' +
      (both.length && !shared.length ? '<b>None clears both KTC floors and helps both lineups.</b> ' : '') +
      'Five-year changes use your actual rosters. Tap a swap to model it.') +
    proposals(both, 'No reviewed match at comparable prices.', 2) +
    fold('How trades qualify', hint('Each side must be worth at least $50 on the player-only KTC scale. The cheaper side must be worth at least 85% of the other. ' +
      'Both players must be on different rosters and have passed review. We exclude unresolved checks, provisional values, high workload risk and injury designations beyond questionable.') +
      hint('Your lineup must gain at least $1. The calculator checks a ' + num(100 * data.haircut) +
      '% limit on adjusted KTC points for each side. For mutual gains we also try swapping one pick each in rounds 2–4 of the next draft. ' +
      'These are alternatives. Repeated players can only be traded once.')) + '</section>';
}

function individual(s, e) {
  const onTeam = s.eligible.filter(x => x.p.o === me && x.call);
  const targets = groups.flatMap(p => s.eligible.filter(x => x.p.o !== me && x.p.p === p && x.call === 'buy')
    .sort((a, b) => (b.c.ours - b.c.pos) - (a.c.ours - a.c.pos)).slice(0, 3));
  const players = list => list.length ? table(['Player', 'Desk', 'Peer KTC', 'Lean'], list.map(x =>
    row([playerLink(x.p) + '<small>' + x.p.p + (x.p.o === me ? '' : ' · ' + name(x.p.o)) + '</small>',
      usd(x.c.ours), usd(x.c.pos), x.call === 'buy' ? (x.p.o === me ? 'Keep' : 'Buy') : 'Sell']))) : hint('No reviewed players qualify.');
  const singles = s.offers.filter(x => x.kind === 'player');
  return '<section id="ts-players">' + head('Within each position') +
    hint('Give KTC the same total dollars as the model at each position. A lean requires one price to be at least 20% higher. These are your reviewed players above the threshold.') +
    players(onTeam) + fold('Top targets by position', players(targets)) +
    hint('A player-only swap needs a sell and a buy without the position signal. Strictly same-position swaps returned ' +
      edgeCash(e.same.net) + ' in ' + e.same.n + ' historical matches.') +
    proposals(singles, 'No player-only trade passes the price, review and lineup checks.') + '</section>';
}

function positions(s) {
  const sorted = Object.entries(s.tilts).sort((a, b) => b[1] - a[1]);
  return '<section id="ts-positions">' + head('Positional value', link('insights/positions', 'Price gaps')) +
    hint('How much the model assigns to each position versus KTC. A positive gap means the model favors that position. A gap alone can reflect model error.') +
    '<div class="ts-scales">' + sorted.map(([p, t]) =>
      '<div><b style="color:var(--' + p.toLowerCase() + ')">' + p + '</b><span><i style="width:' + Math.min(50, Math.abs(t - 1) * 100) +
      '%;' + (t > 1 ? 'left' : 'right') + ':50%;background:var(--' + p.toLowerCase() + ')"></i></span>' + pctGap(t) + '</div>').join('') + '</div>' +
    hint('The incoming position’s model-to-market ratio must be at least 1.2 times the outgoing one. These deals lack the full player signal.') +
    fold('Position-only swaps (' + s.offers.filter(x => x.kind === 'position').length + ')',
      proposals(s.offers.filter(x => x.kind === 'position'), 'No qualifying swaps.', 3)) + '</section>';
}

function study(e) {
  const d = e.positionDelta, p = e.playerDelta, r = e.positions['WR-RB'], t = e.timing, a = e.actual;
  const roles = [['Both', e.both], ['Position only', e.position], ['Players only', e.player]];
  return '<section class="ts-history" id="ts-proof">' + head('Does agreement help?') +
    hint('Both signals had the best average. Against similar position-only trades the advantage shrank to <b>' +
      edgeCash(d.net) + '</b>. The range includes losses. Use agreement to narrow the list. Avoid paying extra for it.') +
    table(['Signal', 'Swaps', 'Won', 'Play', 'Net'], roles.map(([label, x]) =>
      row([label, x.n, x.win + '%', edgeCash(x.cash), signed(x.net)]))) +
    hint('Hypothetical one-for-one swaps, December 2020–24. Net counts one season of replayed prizes plus discounted KTC resale, after covering the initial price difference.') +
    fold('Compare similar trades', hint('For ' + d.n + ' swaps with both signals, we found alternatives in the same year, moving between the same two positions, with similar prices and ages on each side. ' +
      'Agreement added ' + edgeCash(d.net) + ' (' + spread(d) + '). In 2023–24 it added ' + edgeCash(e.recent) +
      '. Excluding alternatives with an opposing player signal left ' + edgeCash(e.neutral.net) + ' across ' + e.neutral.n + ' matches.') +
      hint('Against player-only alternatives the difference was ' + edgeCash(p.net) + ' (' + spread(p) + ', ' + p.n +
      ' matches). Position pairs must differ for this comparison. For WR to RB alone the raw averages were ' +
      edgeCash(e.wrToRB[0]) + ' with both signals and ' + edgeCash(e.wrToRB[1]) + ' with position alone.')) +
    fold('Year by year and sensitivity checks', table(['December', 'Both', 'Position only', 'Players only'],
      e.both.annual.map((_, i) => row([2020 + i, ...roles.map(([, x]) => edgeCash(x.annual[i]))]))) +
      hint('After removing the three players who helped agreement most, it returned ' + edgeCash(e.trimmed) +
      '. With direct opening quotes only, it returned ' + edgeCash(e.direct[0]) + ' versus ' + edgeCash(e.direct[1]) + ' for position alone.')) +
    head('Will the position edge last?') +
    hint('<b>RBs helped lineups more than resale.</b> At similar prices and ages, swapping WR for RB gained ' +
      edgeCash(r.cash) + ' from play and ' + edgeCash(r.resale) + ' from resale after cost. The net was ' + edgeCash(r.net) +
      ' (' + spread(r) + '). Just ' + r.win + '% of swaps won.') +
    table(['Send → get', 'Swaps', '2020–22', '2023–24', 'Net'], ['WR-RB','WR-QB','WR-TE','QB-RB','TE-RB','QB-TE'].map(k => {
      const x = e.positions[k];
      return row([k.replace('-', ' → '), x.n, edgeCash(x.first), edgeCash(x.last), signed(x.net)]);
    })) +
    hint('These swaps ignore player opinions and match ages within two years. All six player-resampling ranges include zero. Each row uses different matches.') +
    fold('Production, age and a longer hold', hint('RBs gained more replay prizes in all ' + e.raw.annual_wins +
      ' seasons and scored ' + e.raw.points + ' more half-PPR points on average. They already scored about 1.6 more points per game at entry.') +
      hint('Also matching prior scoring within 2 points per game and appearances within 3 games left ' +
        e.production.n + ' pairs and ' + edgeCash(e.production.net) + ' net. Across four boards with two years of results, the two-year edge moved from ' +
        edgeCash(e.baseTwo) + ' to ' + edgeCash(e.production.net2) + ' after that extra matching. Look for an immediate starter.')) +
    fold('Repeatability and accepted deals', hint('Using only completed prior seasons to choose the better side predicted WR versus RB correctly in ' +
      r.forward + ' of 3 later years. Restricting RBs to the first 64 NFL picks got ' + e.positions['WR-RB1-2'].forward +
      ' of 3. Three years give limited evidence.') +
      hint('Across positions in 2022–24, updating the position rule every year earned ' + edgeCash(t.net) +
        ' versus ' + edgeCash(t.first_rule_net) + ' keeping 2020 preferences. Little evidence of useful timing.') +
      hint('In ' + e.past.n_2015_20 + ' earlier ' + (key === 'sf' ? 'superflex startup' : 'one-QB mock draft') +
        ' pairs from 2015–20, backs earned ' + edgeCash(e.past.cash) + ' more in replay prizes. On 2015–19 boards they lost about ' +
        Math.abs(e.past.rank_gain) + ' draft slots relative to receivers by the next summer.') +
      hint('In ' + a.trades + ' accepted RB-for-WR packages, RBs gained ' + edgeCash(a.replay_cash) + ' in replay prizes. Including August 2026 DynastyProcess resale left ' +
        edgeCash(a.total_DP_close) + '. Weighting deals equally left ' + edgeCash(a.deal_weighted_total_DP_close) +
        '. These unequal packages span different holding periods and lack the original signals.')) +
    fold('Method and limits', hint('KTC points raised to 1.9 share the quoted player budget. Each year we take closest prices first, using each player once per strategy. Win rates count swaps. Dollar averages weight seasons equally, with next December’s resale divided by 1.08. Some gaps in KTC history use estimates.') +
      hint('For the separate position table we maximize the number of similar-age matches, then minimize price gaps. All comparisons use the 85% price rule and $50 floor. Matched alternatives can share a player and must match each age within two years.') +
      hint('Ranges cover 95% of 5,000 player resamples. Both formats reuse the same five NFL seasons. Some reconstructed draft estimates draw on later classes. The historical screens omit live review flags, roster constraints and acceptance. These results do not change player prices.')) + '</section>';
}

export function insights() {
  const e = evidence[key];
  const s = live() && screen();
  const nav = '<nav aria-label="Trade signal sections">' +
    [['swaps','Swaps'], ['positions','Positions'], ['players','Players'], ['proof','Backtest']]
      .map(([dest, text]) => action(text, 'signalJump:' + dest, 'text')).join('') + '</nav>';
  return '<div class="trade-signals">' + (s ? nav : '') +
    (s ? opportunities(s) : hint('Roster signals paused. Prices, reviews and rosters must be current and from matching releases. Historical results remain available.')) +
    (s ? positions(s) + individual(s, e) : '') + study(e) + '</div>';
}

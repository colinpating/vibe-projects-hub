// Price screens always run on the original board. Resale evaluates the resulting offer.
import { check, current, recommendation } from './resale.mjs';
import { badge, scenarios } from './resale-view.mjs';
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
const live = () => current(data) && data.quote && Number.isFinite(data.haircut);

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
  const { mine, theirs, ktc } = compare(left, right, right[0].o);
  if (!ktc || ![mine, theirs, ktc.t1, ktc.t2].every(Number.isFinite)) return;
  const ok = (x, y) => x >= Math.round(y * (1 - data.haircut));
  return {
    left, right, fit: fitForTrade(left, right), exit: check(left, right, { mine, theirs }), us: mine * 37, them: theirs * 37,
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
  // Prefer a workable deal for both managers over exploiting noisy pick
  // tier estimates. Keep the earlier, fixed selection when terms are equal.
  const weaker = r => Math.min(r.exit.us ?? 0, r.exit.them ?? 0);
  return fits.sort((a, b) => priority(a) - priority(b) ||
    b.fit.relief - a.fit.relief || weaker(b) - weaker(a) || Math.min(b.us, b.them) - Math.min(a.us, a.them) ||
    Number(!!a.left[1].fixed) - Number(!!b.left[1].fixed) || a.left[1].id - b.left[1].id)[0];
}

// Keep unavailable estimates visible and put a loss for either manager last.
const priority = r => recommendation(r.exit, r.oursOK && r.theirsOK, r.us, r.them);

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
  const shared = x => mutual(fit(x));
  offers.sort((x, y) => Number(shared(y)) - Number(shared(x)) ||
    priority(fit(x)) - priority(fit(y)) || fit(y).fit.relief - fit(x).fit.relief || fit(y).us - fit(x).us);
  return { tilts, eligible, offers, balanced: offers.filter(shared) };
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

const signalName = { both: 'Both signals', position: 'Position only', player: 'Players only' };
const identity = r => r.left.map(p => p.id).join(',') + '/' + r.right.map(p => p.id).join(',');
const fit = x => x.package || x.result;
const mutual = r => r.oursOK && r.theirsOK && r.us >= 1 && r.them >= 1;
function limits(r) {
  return [!r.oursOK && 'Below your KTC floor', !r.theirsOK && 'Below their KTC floor',
    r.them < 1 && 'No five-year gain for them'].filter(Boolean).join(' · ');
}

// Compare like-for-like outcomes for each manager. Detailed projections stay in
// the calculator. An unbalanced example never becomes a recommendation.
function comparison(r) {
  return scenarios(r.exit, r.us, r.them) + (r.exit.reason ? hint(r.exit.reason) : '');
}

function deal(x, usePicks = false) {
  const { a, b } = x, r = usePicks ? fit(x) : x.result;
  const leg = z => z.p.p + ' ' + playerLink(z.p) + ' · ' + usd(z.c.ours) + ' vs ' + usd(z.c.pos) +
    ' (' + (z.call || 'neutral') + ')';
  const note = r.exit.swapPicks && r.exit.us >= 1 && r.exit.us - r.exit.picks < 1 ?
    'Keep the pick upgrade. Without it your one-year net is ' + edgeCash(r.exit.us - r.exit.picks) + '.' : '';
  return '<article data-kind="' + x.kind + '">' +
    '<div class="ts-line">' + signalName[x.kind] + (r.left.length > 1 ? ' · Picks added' : '') + ' · ' +
      (mutual(r) ? badge(r.exit) : limits(r)) + '</div>' +
    '<h3>' + display(r) + '</h3>' +
    '<div class="ts-line">' + name(b.p.o) + ' · ' + gapNote(r.fit) + '</div>' + comparison(r) +
    (note ? '<div class="ts-warn">' + note + '</div>' : '') +
    (r.exit.rookie ? '<div class="ts-line">* Projected slot · Rookie scoring excluded from resale scenario.</div>' : '') +
    (caution(x) ? '<div class="ts-line">' + caution(x) + '</div>' : '') +
    fold('How the offer adds up', (!r.exit.reason ? hint('Your 2027 lineup ' + signed(r.exit.play) +
      ' plus discounted resale ' + signed(r.exit.resale) + '. ' + (r.exit.error ? 'Typical resale error for similar player swaps was ' +
      usd(r.exit.error) + ', before pick and lineup uncertainty.' : '') ) : '') +
      hint('Desk vs KTC within each position<br>' + leg(a) + '<br>' + leg(b)) +
      hint('Relative position gap ' + pctGap((b.c.pos / b.c.nfl) / (a.c.pos / a.c.nfl)) + '. The position signal requires +20%.') +
      hint('KTC points before adjustments · ' + num(add(r.left, p => p.k)) + ' sent for ' + num(add(r.right, p => p.k)) +
        ' received. The calculator checks the full package.') +
      (r.left.length > 1 ? hint('Send the pick from ' + name(r.left[1].frm) + ', receive the one from ' +
        name(r.right[1].frm) + '. Pick swaps are outside the backtest.') : '')) + '</article>';
}

// A two-player package can reverse even when neither individual swap qualifies.
// Screen independently for both teams' hold gains and price floors before
// testing the alternative exit. Keep these out of single-player signal counts.
function packageChanges(eligible) {
  const pairs = owner => {
    const list = eligible.map(r => r.p).filter(p => p.o === owner && !p.s);
    return list.flatMap((a,i) => list.slice(i + 1).map(b => [a,b]));
  };
  const own = pairs(me), changes = [];
  for (let i = 0; i < data.teams.length; i++) {
    if (i === me) continue;
    for (const right of pairs(i)) for (const left of own) {
      if (!data.lineup.SFLEX && left.some(p => p.p === 'QB') && !right.some(p => p.p === 'QB')) continue;
      const k = ktcCalc(right.map(p => p.k), left.map(p => p.k), data.top);
      if (Math.min(k.t1,k.t2) < Math.round((1 - data.haircut) * Math.max(k.t1,k.t2))) continue;
      const r = outcome(left, right);
      if (r?.us >= 1 && r.them >= 1 && r.oursOK && r.theirsOK && (r.exit.us < 1 || r.exit.them < 1))
        changes.push(r);
    }
  }
  return changes.sort((a,b) => a.exit.us - b.exit.us);
}

// A saved one-for-one can come from the weekly plan without meeting the
// signal screen. Only show the downgrade as a caution. Revalidate by identity,
// owner, position, price floor and current flags before using a saved index.
function savedChanges() {
  if (!data.plan || data.plan.owner !== me || !data.finder) return { onPlan: [], finder: [] };
  const onPlan = [], finder = [];
  const available = p => p.t && p.k > 0 && !p.s && !p.check && !p.provisional && !p.flag;
  for (const [index, row] of data.finder.entries()) {
    const left = assets.filter(p => p.o === me && p.n === row.send);
    const right = assets.filter(p => p.o !== me && p.n === row.receive && p.p === row.pos && data.teams[p.o] === row.partner);
    if (left.length !== 1 || right.length !== 1 || ![...left,...right].every(available)) continue;
    const [a] = left, [b] = right;
    const planned = data.plan.offers.some(t => t.index === index && t.out === a.id && t.into === b.id);
    if (!planned && ![a,b].every(p => p.p === 'PICK' || p.reviewed)) continue;
    const k = ktcCalc([b.k],[a.k],data.top);
    if (k.t1 !== row.get || k.t2 !== row.give || row.get < row.floor) continue;
    const r = outcome(left, right);
    if (!r?.oursOK || r.us < 1 || r.exit.reason || !(r.exit.own.changed || (r.them >= 1 && r.exit.them < 1))) continue;
    (planned ? onPlan : finder).push(r);
  }
  return { onPlan, finder };
}

function changedOffer(r, source) {
  const v = r.exit, o = r.right[0].o;
  const pick = r.left[0].p === 'PICK' ? r.left[0] : r.right[0].p === 'PICK' ? r.right[0] : null;
  return '<div class="ts-change ' + source + '">' + badge(v) + display(r) +
    '<div class="ts-line">' + name(o) + (limits(r) ? ' · ' + limits(r) : '') + '</div>' +
    comparison(r) +
    (pick ? '<small>Pick from ' + name(pick.frm) + (pick.fixed ? '' : ' · * Projected slot') +
      (v.later ? ' · Illustrative pick price' : ' · Rookie scoring excluded from resale scenario') + '</small>' : '') +
    (source === 'ts-package' ? '<small>Your lineup ' + edgeCash(v.play) + ' plus discounted resale ' +
      edgeCash(v.resale) + '. Both sides pass KTC. This package is outside the signal test.</small>' : '') + '</div>';
}

// One place per exact set of terms. Keep the unadjusted player comparison
// when an exchange of picks is what brings an offer inside both price limits.
function opportunities(s) {
  const pairs = packageChanges(s.eligible);
  const { onPlan, finder } = savedChanges();
  const listed = new Set(s.balanced.map(x => identity(fit(x))));
  const unseen = r => {
    const id = identity(r);
    if (listed.has(id)) return false;
    listed.add(id);
    return true;
  };
  const plan = onPlan.filter(unseen).sort((a,b) => b.exit.rank - a.exit.rank);
  const blocked = s.offers.filter(x => unseen(x.result));
  const extra = finder.filter(unseen).sort((a,b) => a.exit.us - b.exit.us);
  const when = data.deadline ? 'Closed after Week ' + data.deadline + ' ·' :
    data.deadline == null ? 'Check the trade window.' : 'Check prices before offering.';
  const fits = s.balanced.map(fit);
  const strong = fits.filter(r => !r.exit.reason && r.exit.us >= 1 && !r.exit.own.close && r.exit.them >= 1 && !r.exit.other.close);
  const intro = !fits.length ? 'No signal swap works for both teams.' :
    !strong.length ? 'No clear one-year trade.' :
    strong.length === 1 ? 'One swap is worth a closer look.' : strong.length + ' swaps are worth a closer look.';
  const both = s.offers.filter(x => x.kind === 'both');
  const joint = both.filter(x => mutual(x.result));
  const agreement = !both.length ? 'No player pair matches both signals.' :
    'The position and player signals agree on ' + both.length + (both.length === 1 ? ' pair. ' : ' pairs. ') +
    (joint.length ? joint.length + (joint.length === 1 ? ' works' : ' work') + ' before picks.' :
      both.length === 1 ? limits(both[0].result) + '.' : 'None clears both KTC limits and improves both lineups.');
  const shown = (rows, f, n) => rows.slice(0,n).map(f).join('') +
    (rows.length > n ? fold('Show ' + (rows.length - n) + ' more', rows.slice(n).map(f).join('')) : '');
  const byKind = ['both', 'position', 'player'].map(kind => {
    const group = blocked.filter(x => x.kind === kind);
    return group.length ? fold(signalName[kind] + ' (' + group.length + ')', group.map(x => deal(x)).join('')) : '';
  }).join('');
  return '<section class="ts-board" id="ts-swaps">' +
    '<div class="ts-intro"><small>' + when + ' KTC ' + shortDate(data.market) + ' · Rosters ' + shortDate(data.rosters) +
    '</small><h2>' + intro + '</h2>' + hint(agreement) + '</div>' +
    (fits.length ? head('Fits both teams over five years') +
      hint('Both sides pass KTC. A close call means the gain is smaller than the typical resale error.') +
      shown(s.balanced, x => deal(x, true), 2) : '') +
    (plan.length || pairs.length ? head('What resale changes', link('insights/team', 'Your team')) +
      hint('You send the left side. The second row counts 2027 scoring plus a December sale.') +
      shown([...pairs, ...plan], r => changedOffer(r, pairs.includes(r) ? 'ts-package' : 'ts-plan'), 2) : '') +
    (extra.length ? fold('More changes in Finder (' + extra.length + ')',
      hint('Other saved comparisons from ' + link('trades/finder', 'Trade Finder') + '. Check both sides before negotiating.') +
      extra.map(r => changedOffer(r, 'ts-finder')).join('')) : '') +
    (blocked.length ? fold('Why other swaps fall short (' + blocked.length + ')',
      hint('These swaps miss a KTC limit or leave the other team without a five-year lineup gain. They show which signals agreed before adding picks.') + byKind) : '') +
    fold('How trades and resale are checked',
      hint('The cheaper player must be worth at least 85% of the other and both at least $50 on the player-only KTC scale. Both must pass review. We exclude open questions, provisional prices, high workload risk and injury statuses beyond questionable.') +
      hint('Your lineup must gain at least $1. For a mutual match, the other lineup must also gain $1 and each side must clear the ' +
        num(100 * data.haircut) + '% limit on adjusted KTC points. We also try swapping picks in rounds 2–4. Repeated players are alternatives.') +
      hint('For a sale, we use only 2027 lineup winnings without the career adjustment, plus the projected December price difference divided by 1.08. The trade itself exchanges the assets, with no additional purchase cost. Rookie picks use historical resale tiers and exclude rookie play. Later picks use a comparable pick one draft closer.') +
      hint('The resale forecast uses price, age, position and Desk projections. Training covers December 2020–24 with results through 2025. Better price forecasts didn’t reliably improve trade selection. A close call uses the average resale error on comparable player pairs, excluding lineup and pick risk.')) +
    '</section>';
}

function individual(s, e) {
  const onTeam = s.eligible.filter(x => x.p.o === me && x.call);
  const targets = groups.flatMap(p => s.eligible.filter(x => x.p.o !== me && x.p.p === p && x.call === 'buy')
    .sort((a, b) => (b.c.ours - b.c.pos) - (a.c.ours - a.c.pos)).slice(0, 3));
  const players = list => list.length ? table(['Player', 'Desk', 'Peer KTC', 'Lean'], list.map(x =>
    row([playerLink(x.p) + '<small>' + x.p.p + (x.p.o === me ? '' : ' · ' + name(x.p.o)) + '</small>',
      usd(x.c.ours), usd(x.c.pos), x.call === 'buy' ? (x.p.o === me ? 'Keep' : 'Buy') : 'Sell']))) : hint('No reviewed players qualify.');
  return '<section id="ts-players">' + head('Within a position') +
    hint('Here each position has the same total price on both boards. A lean requires a 20% gap. These are player comparisons before trade cost.') +
    players(onTeam) + fold('Top targets by position', players(targets)) +
    hint('The player signal needs a sell and a buy relative to peers. They can play different positions. Strictly same-position swaps averaged ' +
      edgeCash(e.same.net) + ' in ' + e.same.n + ' historical matches.') + '</section>';
}

function positions(s) {
  const sorted = Object.entries(s.tilts).sort((a, b) => b[1] - a[1]);
  return '<section id="ts-positions">' + head('Across positions', link('insights/positions', 'Price gaps')) +
    hint('These gaps compare the model with player-only KTC prices. The Positions tab includes picks, which changes the scale. A gap can reflect model error.') +
    '<div class="ts-scales">' + sorted.map(([p, t]) =>
      '<div><b style="color:var(--' + p.toLowerCase() + ')">' + p + '</b><span><i style="width:' + Math.min(50, Math.abs(t - 1) * 100) +
      '%;' + (t > 1 ? 'left' : 'right') + ':50%;background:var(--' + p.toLowerCase() + ')"></i></span>' + pctGap(t) + '</div>').join('') + '</div>' +
    hint('The incoming position’s model-to-market ratio must be at least 1.2 times the outgoing ratio.') + '</section>';
}

function study(e) {
  const d = e.positionDelta, p = e.playerDelta, r = e.positions['WR-RB'], t = e.timing, a = e.actual;
  const matched = e.production.twoYear;
  const roles = [['Both', e.both], ['Position only', e.position], ['Players only', e.player]];
  return '<section class="ts-history" id="ts-proof">' + head('One season plus resale') +
    hint('Both signals had the best average. Against similar position-only trades the advantage shrank to <b>' +
      edgeCash(d.net) + '</b> (' + spread(d) + '). Agreement can narrow the list. There’s little evidence to pay extra for it.') +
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
    head('Is a running back worth a receiver?') +
    hint('Look for an immediate scoring upgrade. At similar ages and prices the back gained ' + edgeCash(r.cash) +
      ' from play and ' + edgeCash(r.resale) + ' from resale after cost. Only ' + r.win + '% of pairs won over one year.') +
    table(['Match on', 'One year', 'Two years'], [
      row(['Price and age', signed(r.net), signed(e.baseTwo)]),
      row(['Also scoring and games', signed(e.production.net), signed(e.production.net2)]),
    ]) +
    hint('The two-year comparison used four December boards through 2023. After matching recent production, ' +
      matched.n + ' pairs remained. The 95% range was ' + spread(matched) + '. Neither side had a reliable advantage.') +
    fold('All six position comparisons · One year',
    table(['Send → get', 'Swaps', '2020–22', '2023–24', 'Net'], ['WR-RB','WR-QB','WR-TE','QB-RB','TE-RB','QB-TE'].map(k => {
      const x = e.positions[k];
      return row([k.replace('-', ' → '), x.n, edgeCash(x.first), edgeCash(x.last), signed(x.net)]);
    })) +
    hint('These swaps ignore player opinions and match ages within two years. All six player-resampling ranges include zero. Each row uses different matches.')) +
    fold('Production, age and a longer hold', hint('RBs gained more replay prizes in all ' + e.raw.annual_wins +
      ' seasons and scored ' + e.raw.points + ' more half-PPR points on average. They already scored about 1.6 more points per game at entry.') +
      hint('We matched prior scoring within two points per game and appearances within three games. That left ' +
        e.production.n + ' pairs for one year and ' + matched.n + ' for two. Different filters select different players. The two-year windows overlap.')) +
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
      hint('Ranges resample players 5,000 times for one year and 3,000 times for two years. Both formats reuse the same five NFL seasons. Some reconstructed draft estimates draw on later classes. The historical screens omit live review flags, roster constraints and acceptance. These results do not change player prices.')) + '</section>';
}

export function insights() {
  const e = evidence[key];
  const s = live() && screen();
  return '<div class="trade-signals">' +
    (s ? opportunities(s) + fold('Position and player signals', positions(s) + individual(s, e)) :
      hint('Roster signals paused. Prices, reviews and rosters must be current and from matching releases. Historical results remain available.')) +
    (s ? fold('Backtest · Does agreement help?', study(e)) : study(e)) + '</div>';
}

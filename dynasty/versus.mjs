import { check, current, recommendation } from './resale.mjs';
import studies from './trade-evidence.mjs';
// Us or KTC? How our disagreements turned out, December boards 2020–24. Numbers come from MaxPF's fit/versus_ktc.
// Quarterbacks split at their fourth season, where our price stops using a job forecast. Backs split at NFL pick 64, even when the second round ends earlier.
import { priceCheck, sensitivity, evidence, currentGaps } from './gap-check.mjs';
const plural = { QB: 'Veteran quarterbacks', 'young QB': 'Quarterbacks in years one to three', RB: 'Backs taken in the first 64 NFL picks', 'late RB': 'Backs outside the first 64 NFL picks', WR: 'Receivers', TE: 'Tight ends' };
const short = { QB: 'veteran QBs', RB: 'early-round RBs', 'late RB': 'later-round RBs' };
const halves = { QB: 'Year 4 onward · ', 'young QB': 'Years 1–3 · ', RB: 'NFL picks 1–64 · ', 'late RB': 'Other backs · ' };
const verdicts = {
  trust: 'Desk’s call held up historically',
  ktc: 'KTC has done better on these',
  mixed: 'Promising, not proven',
  even: 'No clear edge on these',
  few: 'Too few to judge',
};

export async function versus(league) {
  const doc = await read('../dynasty/versus-' + league + '.json' + marketBuild);
  if (doc.schema !== 1 || doc.league !== league) throw Error('Record format mismatch');
  const calls = doc.calls.map(([side, pos, n, ktc, returned, years, each, season, status]) => ({
    side, pos, n, ktc, returned, each, season, status, right: add(years, (x) => x),
  }));
  return { ...doc, calls };
}

// The study's own line: 20% apart, with $50 or more at stake. who is his basis row: a quarterback's draft year, a back's pick.
export function callOf(doc, p, who) {
  if (!doc || p.p === 'PICK' || p.edge == null) return;
  // The December board precedes the first forecast season. A 2024 rookie
  // is in year three on the December 2026 board, even when viewed in January.
  let pos = p.p;
  if (pos === 'QB') {
    const first = data.years?.[0] ?? yrs[0];
    if (!Number.isInteger(who?.cls) || who.cls <= 0 || who.cls >= first) return;
    if (first - who.cls <= 3) pos = 'young QB';
  } else if (pos === 'RB') {
    if (!Number.isInteger(who?.pick) || who.pick < 1) return;
    if (who.pick > 64) pos = 'late RB';
  }
  const quote = priceCheck(data.assets, p, doc.line);
  if (!quote?.live || quote.live !== quote.players) return;
  const side = quote.live;
  return doc.calls.find((c) => c.side === side && c.pos === pos);
}
const span = (n) => (n === 5 ? 'all five years' : n ? ['one', 'two', 'three', 'four'][n - 1] + ' of five years' : 'none of the five years');
// For a heading over one position's gaps. Quarterbacks and backs get a line for each group.
export const verdict = (doc, side, pos) => doc.calls.filter((c) => c.side === side && c.pos.endsWith(pos))
  .map((c) => (halves[c.pos] || '') + verdicts[c.status] + ' · Desk’s direction held in ' + c.right + ' of 5 years').join('<br>');
export const tag = (c) => verdicts[c.status] + (c.status === 'trust' ? ', ' + c.right + ' of 5 years.' : '.');
export const past = (c) =>
  '<b>' + verdicts[c.status] + '.</b> ' + plural[c.pos] +
  (c.side === 'buy' ? ' we priced at least 20% above KTC' : ' KTC priced at least 20% above us') +
  ' returned ' + usd(c.returned) + ' on ' + usd(c.ktc) + ', ' + (c.side === 'buy' ? 'ahead in ' : 'behind in ') + span(c.right) + ' on the 2020–24 boards. Returns include estimated remaining value.';

function chart(groups) {
  const all = groups.flatMap(([, calls]) => calls),
    top = Math.max(...all.flatMap((c) => [c.ktc, c.returned])),
    max = [200, 300, 400, 500, 600, 800, 1000].find((v) => v >= top) || top,
    x = (v) => ((100 * v) / max).toFixed(1) + '%';
  const line = (c) =>
    `<tr><th scope="row">${c.side === 'buy' ? 'Buy' : 'Sell'} ${short[c.pos] || c.pos + 's'}<small>KTC ${usd(c.ktc)} · Returned ${usd(c.returned)}</small></th>
    <td><span class="span" aria-hidden="true"><i style="left:${x(Math.min(c.ktc, c.returned))};width:${x(Math.abs(c.ktc - c.returned))}"></i><b class="ktc" style="left:${x(c.ktc)}"></b><b class="ours" style="left:${x(c.returned)}"></b></span></td>
    <td>${c.right} of 5</td></tr>`;
  return `<table class="gaps"><thead><tr><th scope="col">Past call</th>
    <th scope="col"><span class="key"><b class="ktc"></b>KTC <b class="ours"></b>Returned</span><span class="scale"><span>$0</span><span>${usd(max)}</span></span></th>
    <th scope="col">Years right</th></tr></thead>${groups
      .map(([name, calls]) => `<tbody>${name ? `<tr class="group"><th scope="rowgroup" colspan="3">${name}</th></tr>` : ''}${calls.map(line).join('')}</tbody>`)
      .join('')}</table>`;
}

// A player can be named as an example only when nothing about him needs a check first: health, role or a thin forecast.
export const settled = (p) => !!p.reviewed && !p.check && p.flag !== 'high' && !p.provisional && (!p.s || p.s === 'Questionable');

// Examples of the historical screen. Similar player quotes can still fail
// the adjusted calculator or reduce what the other lineup is worth.
function swaps(doc) {
  const who = (p) => data.evidence.find((r) => r.n === p.n && r.p === p.p && r.o === p.o);
  const ready = (p, side) => {
    if (!settled(p)) return false;
    const basis = who(p);
    const c = basis && callOf(doc, p, basis);
    return c && c.side === side && c.status === 'trust' && priceCheck(data.assets, p).nfl >= 50;
  };
  const backs = assets.filter(p => p.o !== me && data.teams[p.o] && p.p === 'RB' && ready(p, 'buy'))
    .sort((a, b) => b.value - a.value);
  const choices = [];
  for (const give of mine().filter(p => ready(p, 'sell'))) for (const get of backs) {
    if (get.k > 1.05 * give.k || get.value - get.edge < 0.85 * (give.value - give.edge)) continue;
    const swap = compare([give], [get], get.o);
    const sale = check([give], [get], swap);
    if (sale.hold < 1 || !swap.ktc) continue;
    const { t1, t2 } = swap.ktc;
    const balanced = Math.min(t1, t2) >= Math.round(Math.max(t1, t2) * (1 - data.haircut));
    const tier = recommendation(balanced, sale.hold, sale.otherHold);
    choices.push({ give, get, sale, balanced, tier, fit: fitForTrade([give], [get]) });
  }
  // Deduplicate after sorting so a larger market premium cannot displace
  // the swap that improves our lineup more for the same return.
  choices.sort((a, b) => a.tier - b.tier || b.sale.hold - a.sale.hold);
  const used = new Set();
  return choices.filter(({give, get}) => {
    if (used.has(give) || used.has(get)) return false;
    used.add(give).add(get);
    return true;
  }).slice(0, 3);
}

function today(list) {
  if (!list.length) return '';
  const example = ({ give, get, sale, balanced, fit }) => {
    const note = sale.otherHold < 1 ? 'No clear lineup gain for the partner.' :
      sale.reason ? 'Both lineups gain. Resale unavailable.' :
      sale.us < 1 || sale.them < 1 ? 'Both lineups gain. A sale could erase the benefit.' :
      sale.own.close || sale.other.close ? 'Small margin for error.' : 'Both sides gain.';
    return '<article><h5>' + action(label(give) + ' → ' + label(get), 'offer:' + give.id + ':' + get.id, 'text') + '</h5>' +
      '<p><b>' + note + '</b>' + (balanced ? '' : ' The adjusted KTC prices are too far apart.') + '</p>' +
      '<p>' + gapNote(fit) + '</p><p>Five years ' + edgeCash(sale.hold) + ' · Partner ' + edgeCash(sale.otherHold) +
      '<br>Sell after 2027 ' + edgeCash(sale.us) + ' · Partner ' + edgeCash(sale.them) + '</p>' +
      '<p>KTC ' + marketCash(give.k) + ' → ' + marketCash(get.k) + ' · Desk ' + price(give.value) + ' → ' + price(get.value) +
      (give.p === 'QB' ? '<br>Check QB depth.' : '') +
      (sensitivity(priceCheck(data.assets, give)) ? ' The sell signal fades within the position.' : '') +
      (give.s || get.s ? ' Check injury status.' : '') + '</p></article>';
  };
  return '<details class="swaps"><summary>Examples from your roster</summary>' +
    hint('KTC ' + shortDate(data.market) + ' · Rosters ' + shortDate(data.rosters) + '. ' + link('insights/signals', 'Review trade signals')) +
    (data.deadline ? hint('Trading closed after Week ' + data.deadline + '. Recheck roles and prices when trading reopens.') : '') +
    '<h4>Similar prices · Compare both sides</h4>' + list.map(example).join('') + '</details>';
}

export function card(doc) {
  const size = c => Math.abs(Math.log(c.returned / c.ktc));
  const of = status => doc.calls.filter(c => c.status === status).sort((a, b) => size(b) - size(a));
  const t = doc.trade.WR, q = doc.trade.QB, two = doc.rounds, trend = studies[doc.league];
  const find = (side, pos) => doc.calls.find(c => c.side === side && c.pos === pos);
  const buy = find('buy', 'RB'), sell = find('sell', 'WR'), missed = two.missed.map(esc);
  const rest = [['KTC has done better', 'ktc'], ['Promising, not proven', 'mixed'], ['No clear edge', 'even'], ['Too few to judge', 'few']]
    .map(([title, status]) => [title, of(status)]).filter(([, calls]) => calls.length);
  const live = current(data) && data.quote && Number.isFinite(data.haircut);
  return '<section class="us-ktc">' + head('WR or RB?', link('insights/signals', 'Trade signals')) +
    '<h3>Look for a scoring upgrade before trading receivers for backs.</h3>' +
    hint('At similar ages and prices, the RB side averaged <b>' + edgeCash(trend.baseTwo) +
      '</b> over two years including resale. Matching recent scoring and games played too gave <b>' +
      edgeCash(trend.production.net2) + '</b>. Both estimates are uncertain.') +
    '<h4>Career returns on gaps of 20% or more · 2020–24</h4>' +
    chart([['', of('trust')]]) +
    hint('Early-round means NFL picks 1–64.' + (q ? ' Veteran quarterbacks were in year four or later.' : '') +
      ' Only <b>' + buy.each + '%</b> of these RB buys beat their KTC price individually.') +
    hint('Career returns include prizes through Week 15 of 2026 and an estimate of remaining value from Desk and KTC.') +
    '<details class="market-tests"><summary>Compare the studies and roster examples</summary>' +
    '<details class="rb-comparison"><summary>What changes the WR vs RB result?</summary>' +
    hint('<b>Two years with resale.</b> We paired players within two years of age and 15% in KTC dollars on December 2020–23 boards. The tighter test also matched scoring within two points per game and appearances within three games. Both tests count prizes plus discounted KTC resale less the opening price difference. ' +
      link('insights/signals', 'See the position backtest')) +
    hint('<b>Earlier career study.</b> This test selected early-round RB buys and WR sells at similar KTC prices, without matching age or scoring. The backs returned ' +
      usd(t.career[0]) + ' more on average, ahead in ' + span(t.career[1]) + '. After one season with KTC resale the difference was ' +
      usd(t.season[0]) + ' on that study’s price scale.' +
      (q ? ' Against veteran QB sells the differences were ' + usd(q.career[0]) + ' and ' + usd(q.season[0]) + '.' : '')) +
    hint('Ignoring Desk’s calls, early-round backs averaged ' + usd(t.any[0]) + ' more than similarly priced receivers over their careers. Other backs averaged ' + usd(t.late[0]) + ' more.') +
    hint('Holding each position’s share of prizes at 2015–19 levels gave the selected WR trade ' + usd(doc.held[0]) + ' instead of ' + usd(t.career[0]) +
      ', ahead in ' + span(doc.held[1]) + '.') +
    hint('<b>Two backs at similar prices.</b> We compared a back taken in the first 64 NFL picks with backs outside that group. He returned ' +
      usd(two.career[0]) + ' more, ahead in ' + span(two.career[1]) + '. Removing the three biggest winners cut that to ' + usd(two.rest) + '.') +
    hint('Among early-round backs Desk would have sold, ' + find('sell', 'RB').each + '% fell short of KTC, but ' +
      missed.slice(0, 2).join(', ') + ' and ' + missed[2] + ' returned far more than their price.') + '</details>' +
    evidence(doc.league) +
    (live ? today(swaps(doc)) + currentGaps() : hint('Roster examples paused until current prices and rosters match.')) +
    '<details class="other-calls"><summary>All other calls and study limits</summary>' + chart(rest) +
    hint('A buy means Desk priced a player at least 20% above KTC. A sell means the reverse. At least one price had to reach $50. A year counted as right when the group beat the KTC price on buys or fell short on sells.') +
    hint('These career estimates share seasons and use Desk in the closing price. We chose the groups after seeing results. Their records may overstate what will repeat.') +
    hint('<b>One season through 2025.</b> With prizes and KTC resale alone, the early-round RB buys beat the market average by ' +
      buy.season[0] + '% and WR sells trailed by ' + -sell.season[0] + '%, both in ' + span(Math.min(buy.season[1], sell.season[1])) +
      '. Substituting fantasy points above replacement for prizes gave +' + buy.season[2] + '% and −' + -sell.season[2] + '%.') +
    hint('By August 28, the relative KTC price of the selected backs versus receivers had risen ' + doc.waiting['August 28'][0] +
      '% on average. The separate August screen earned ' + usd(t.august[0]) + ' more on the career measure.') +
    '</details></details></section>';
}

import { check, current } from './resale.mjs';

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('resale.css' + new URL(import.meta.url).search, import.meta.url);
document.head.append(css);

export function badge(v) {
  if (v.reason) return '<span class="exit-tag">Resale unavailable</span>';
  const style = v.own.changed ? ' change' : v.own.flip || v.own.close ? ' watch' : '';
  const text = v.own.changed ? v.own.label : v.otherHold >= 1 && v.them < 1 ? 'Partner gain disappears' :
    v.own.close ? 'Close call' : v.own.flip ? (v.us < 0 ? 'Resale wipes out points' : 'Resale covers the loss') :
    v.later ? 'Pick scenario' : v.own.label;
  return '<span class="exit-tag' + style + '">' + text + '</span>';
}

// One definition of the two horizons for both Insights views.
export function scenarios(v, hold, partner) {
  const cash = n => '<b class="' + (n > 0 ? 'up' : n < 0 ? 'down' : '') + '">' + edgeCash(n) + '</b>';
  return table(['Scenario', 'You', 'Partner'], [
    row(['Hold five years', cash(hold), cash(partner)]),
    row([yrs[0] + ' + resale', v.reason ? '—' : cash(v.us), v.reason ? '—' : cash(v.them)]),
  ], 'plan-scenarios');
}

export function summary(v) {
  if (v.reason) return '<div class="exit-summary">' + badge(v) + ' ' + v.reason + '</div>';
  return '<div class="exit-summary">' + badge(v) + ' <b>' + edgeCash(v.us) +
    '</b> after 2027 · Partner ' + edgeCash(v.them) +
    (v.later ? ' · Illustrative pick price' : '') + '</div>';
}

function explanation(v) {
  const flags = [];
  if (v.own.flip) flags.push(v.us < 0 ? 'The resale loss outweighs your 2027 lineup gain.' :
    'The expected sale covers your 2027 lineup loss.');
  else if (v.hold >= 1 && v.us < 1) flags.push('The longer hold looks better. Keep your side if you plan to sell in a year.');
  if (v.otherHold >= 1 && v.them < 1) flags.push('Your partner loses the benefit of the longer hold.');
  if (v.swapPicks && v.picks > 0 && v.us >= 1 && v.us - v.picks < 1)
    flags.push('Keep the pick upgrade. Without it you are at ' + edgeCash(v.us - v.picks) + '.');
  if (v.own.close) flags.push('A ' + usd(Math.ceil(v.us * 1.08)) + ' shift in the December price difference erases your edge.');
  if (v.cheap) flags.push('Under $50, resale blends the current KTC price with evidence from lower-priced players. Pair error is unavailable.');
  if (v.later) flags.push('Later pick prices are illustrative. We use today’s KTC price one draft closer in the same round and tier.');
  if (v.rookie) flags.push('2027 picks use rookie resale by tier. Rookie points are excluded.');
  return flags.join(' ');
}

export function card(v) {
  if (v.reason) return summary(v);
  const note = explanation(v);
  const item = (label, n) => '<span>' + label + '<strong>' + edgeCash(n) + '</strong></span>';
  return '<div class="exit-card" data-change="' + (v.own.changed ? 'yes' : 'no') + '">' +
    '<div class="exit-top">' + badge(v) + '<span>If sold after 2027</span></div>' +
    '<div class="exit-math">' + item('Lineup', v.play) + item('Resale', v.resale) + item('Your net', v.us) + '</div>' +
    '<div class="exit-partner">Partner net ' + edgeCash(v.them) + ' · Your five-year lineup ' + edgeCash(v.hold) + '</div>' +
    (note ? '<div class="exit-note">' + note + '</div>' : '') +
    '<details><summary>How resale changes this offer</summary>' +
    hint('Next December the assets you receive could trade for ' + usd(v.received) +
      ' versus ' + usd(v.sent) + ' for those you give up. Discounting the difference by one year at 8% gives ' +
      edgeCash(v.resale) + '.' + (v.picks ? ' Picks account for ' + edgeCash(v.picks) + ' of that difference.' : '')) +
    hint('We count only 2027 lineup winnings before the sale. Your partner gets ' + edgeCash(v.theirs) +
      ' from play and ' + edgeCash(-v.resale) + ' from resale. Both sides give up all later scoring. Totals use unrounded amounts.') +
    (v.error ? hint('The average miss on the resale difference for similar player pairs was ' + usd(v.error) +
      ' in 2022–24. A smaller gain is a close call. This excludes pick and lineup uncertainty.') : '') +
    hint('A future KTC price is an estimate. The five-year view and player prices are unchanged.') +
    '</details></div>';
}

// Both one-for-ones and multi-asset calculator packages use the same evaluation.
export function offerCard(left, right, swap) {
  return card(check(left, right, swap));
}

// Keep the payout replay separate from the lineup estimate and one-year
// sale. Only show results attached to a matching, current release.
export function prizeReady(p) {
  const c = data.plan?.prizes;
  return current(data) && data.plan?.method === 'starters-v1' && data.plan.owner === me && c?.method === 'paired-v1' &&
    c.primary === 'lineup' && c.rate === .08 && c.years === 5 && Number.isInteger(c.paths) && c.paths > 1 &&
    p && [p.us,p.them,p.se,p.otherSe,p.finish,p.weekly,p.tail].every(Number.isFinite) &&
    p.se >= 0 && p.otherSe >= 0 && Math.abs(p.us - p.finish - p.weekly - p.tail) <= .021;
}

export function prizeCheck(rows) {
  if (!rows.length || !rows.every(({prize}) => prizeReady(prize))) return '';
  const config = data.plan.prizes;
  const single = rows.length === 1 && !rows[0].title;
  const p = rows[0].prize;
  const heading = single ? 'Prize test · You ' + edgeCash(p.us) + ' · Partner ' + edgeCash(p.them) : 'Prize simulations for these swaps';
  const item = ({title, prize:p}) => hint((title ? '<b>' + title + '</b><br>' : '') +
    'You <b>' + edgeCash(p.us) + '</b> · Partner <b>' + edgeCash(p.them) + '</b><br>' +
    'Your finishes ' + edgeCash(p.finish) + ' · Weekly highs ' + edgeCash(p.weekly) +
    ' · Later value ' + edgeCash(p.tail) + '<br>' +
    'Simulation error (1 SE) · You ' + cash(p.se) + ' · Partner ' + cash(p.otherSe));
  return '<details class="prize-check' + (single ? '' : ' review') + '"><summary>' + heading + '</summary>' +
    hint('Experimental. We compare the same ' + num(config.paths) +
      ' scenarios with and without each trade. Draft slots adjust to results. We count five seasons of prizes and remaining value once, discounted 8% per year after ' + yrs[0] + '.') +
    rows.map(item).join('') +
    hint('Standard errors measure simulation noise only. Forecasts can miss by more. The default ranking uses lineup gains. Resale is separate.') +
    '</details>';
}

// Load the detailed player and pick breakdown only on demand.
function fitNote(p) {
  if (!p.t) return '';
  const owned = p.o === me;
  const fit = data.comparable && (!p.check || p.tradeIR) && !p.provisional && !p.flag &&
    (owned ? fitForTrade([p], []) : fitForTrade([], [p]));
  const impact = fit?.relief ?? 0;
  const amount = Math.abs(impact) < 1 ? '&lt;$1' : usd(Math.abs(impact));
  const caution = owned && impact < 0
    ? ' This would widen your five-year starter shortfalls by ' + amount + '. Check the replacement before selling.'
    : !owned && impact > 0
      ? ' This would close ' + amount + ' of your five-year starter shortfalls' +
        (fit.focus ? ', mainly at ' + starterLabel(fit.focus) : '') + '.'
      : '';
  return hint(
    (owned ? 'Removing this asset' : 'Adding this asset') +
      ' changes your roster’s discounted 2027–31 lineup value by ' +
      lineCash(rosterImpact(p)) +
      ' before the return.' +
      (owned && p.p === 'QB' && data.lineup.QB && office.league === 'sf'
        ? ' Keep two starters and check bye weeks. Removing him alone changes 2027 by ' +
          lineCash(teamValue(data, mine().filter(x => x !== p), 0) - teamValue(data, mine(), 0)) + '.' : '') +
      caution,
  );
}
// MaxPF publishes first. Keep live rights distinct from last week's prices.
export function playerSheet(p, back) {
  const pick = p.p === 'PICK',
    flag = p.flag,
    low = flag === 'low',
    sf = key === 'sf';
  const study = 'https://github.com/colinpating/MaxPF/blob/ca41e5889898aacb2b92e93885afd8014dc7fb24/fit/';
  const jeanty = p.n === 'Ashton Jeanty' && p.p === 'RB' && p.value != null &&
    ranked.filter(a => a.p === 'RB' && a.value > p.value).length === 1;
  const caution = flag
    ? '<div class="warning"><b>' +
      flagText(p) +
      '.</b> ' +
      (low
        ? 'In years two and three, backs drafted in rounds 1–3 earned about ' +
          (sf ? '$87' : '$85') +
          ' more than projected on average. That’s forecast error, not a comparison with KTC.'
        : 'Late or undrafted backs with strong rookie years earned ' +
          (sf
            ? '$64 less on average. Only 11 backs qualified and the range includes zero.'
            : '$149 less on average. Only seven backs qualified.')) +
      ' Prices don’t include this 2016–23 finding.<details><summary>Study and limits</summary><p>We compared rookie Week 14 prices with payouts in years two and three. The 95% range for price minus payouts was ' +
      (low
        ? (sf ? '−$160 to −$12' : '−$166 to −$5') + ' across 55 backs.'
        : (sf ? '−$57 to +$182.' : '+$17 to +$290.') +
          ' A strong rookie had at least eight games with stats and positive total points above replacement by Week 14.') +
      ' We hide the early-round note when the usual KTC quote for our model value is at least 20% above the actual market quote. Less certain entering year three. This flag says nothing about market demand.</p><a href="' +
      study +
      'rb_retention/RESULTS4.md#what-is-mispriced">Price study</a> / <a href="' +
      study +
      'market/rb_capital/RESULTS.md">Draft history</a></details></div>'
    : '';
  const context = pick
    ? (p.o === p.frm ? 'Original pick of ' + name(p.frm) : 'Owned by ' + name(p.o) + '. Originally ' + name(p.frm)) + '. ' +
      (p.generic
        ? 'Generic-class estimate. All 12 slots in the round are equally likely. No team order forecast. KTC uses the Mid quote where available.'
        : p.fixed ? ''
        : 'Projected slot ' + p.x + ' with a central 80% range of ' + p.lo + ' to ' + p.hi + '.')
    : blurb(p) + '<br>Rostered by ' + name(p.o);
  openSheet(
    pos(p.p) + label(p),
    '<div class="facts"><span>' +
      context +
      '</span>' +
      action('Start trade', 'start:' + p.id, 'primary') +
      '</div>' +
      (p.tradeIR ? hint(irTag(p) + ' · Included in trades. Check his return date.') : p.check ? hint(modelCheck(p)) : '') +
      (p.provisional ? hint('Provisional QB starts forecast. Sustained starts can soften later declines. Recheck in January 2027.') : '') +
      (jeanty ? '<div class="warning">Already priced as our RB2. His receiving workload supports that price, but there\'s limited evidence for another increase.</div>' : '') +
      caution +
      table(['Our price', 'KTC $', 'Gap'], [row([price(p.value), marketCash(p.k), edgeCash(p.edge)])]) +
      (pick && p.season === yrs[0] ? hint('Pick prices average who goes at each slot across simulated rookie drafts. ' +
        'The NFL draft can change both player values and rookie order. You may value the pick more if you have a target. ' +
        link('draft/rookies/current', 'Compare rookie prices')) : '') +
      hint(
        (p.edge == null ? 'No KTC price to compare.' :
          (p.t && p.ktcRank ? 'We rank him #' + p.rank + ' and KTC has him #' + p.ktcRank + '. ' : '') +
          'KTC $ includes the star premium from KTC’s trade calculator.') +
          (p.check ? ' Verify the forecast before using this gap.' : ''),
      ) +
      (pick ? '' : '<div class="built"></div>') +
      (p.extra != null ? hint('Price includes $' + num(p.extra * 37) + ' for ' + (p.generic ? '2032–33' : '2032') + '. The lineup and chart stop in 2031.') : '') +
      (p.generic ? hint('Price uses the whole round. For lineups, the original team’s expected slot is ' + data.future[0][p.frm][0].toFixed(1) + ' out of 12.') : '') +
      (pick && !p.generic && p.o === me ? '<div id="pick-odds">Checking slot odds…</div>' : '') +
      fitNote(p) +
      (pick ? career(p) : '<div class="annual"></div>' + (p.t ? '' : hint('Too little playing time to price this player.'))) +
      (pick ? '' : '<div class="history-placeholder"></div>') +
      '<div class="section">' +
      action('How prices work', 'method', 'text') +
      action('Find trades for this ' + (pick ? 'pick' : 'player'), 'pin:' + p.id, 'text') +
      '</div>',
  );
  const slot = $('#pick-odds');
  if (slot) {
    const model = data;
    import('./season.mjs').then(ui => ui.pickOdds(slot, model, p, back)).catch(() => {
      slot.innerHTML = hint('Slot odds unavailable.');
    });
  }
}

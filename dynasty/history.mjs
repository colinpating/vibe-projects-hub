export function completed() {
  const list = Object.entries(data.study.types).filter(([, r]) => r.n);
  return (
    head('Payouts in the first full season', 'Unconfirmed') +
    hint(
      'We replayed trades from ' +
        num(data.study.availability.pairedHistories) +
        ' histories with your scoring. Seasons count equally, then leagues, then deals. A plus favors the first side. Future picks earn $0 before entry. No resale or later years. ' +
        link('insights', 'See lifetime comparisons.'),
    ) +
    table(
      ['Trade', 'Deals', 'Extra payout', '95% range'],
      list.map(([k, r]) =>
        row([
          action(categories[k][0] + '<small>vs ' + categories[k][1] + (r.small ? ' / Small sample' : '') + '</small>', 'study:' + k, 'text study'),
          r.n,
          signedCash(r.margin) + (r.rawMargin * r.margin < 0 ? '<small>Per trade ' + signedCash(r.rawMargin) + '</small>' : '') +
            (k === 'picks' && r.entered?.n ? '<small>Draft-ready<br>' + signedCash(r.entered.margin) + '</small>' : ''),
          range(r.season95),
        ]),
      ),
      'results',
    ) +
    hint(
      'Extra payout weights seasons equally. Where the sign flips, we also show equal weight per trade. Draft-ready means all picks could play that season. The range shows how it varied when we resampled seasons. Tap a trade type for both payouts. A trade can count in several rows.',
    ) +
    head('Anonymous deals', data.study.examples.length + ' examples') +
    data.study.examples
      .map((x, j) =>
        action(
          '<span>' +
            esc(x.label) +
            '<small>' +
            esc(x.teamA.received.join(' + ')) +
            ' for ' +
            esc(x.teamB.received.join(' + ')) +
            '</small></span>View deal',
          'sample:' + j,
          'option text',
        ),
      )
      .join('')
  );
}
export function studySheet(k) {
  const r = data.study.types[k],
    [a, b, why] = categories[k];
  const pair = (name, s) => row([name, usdSigned(s.sideA), usdSigned(s.sideB)]);
  openSheet(
    a + ' vs ' + b,
    hint(
      'Provisional. ' +
        why +
        ' ' +
        num(r.n) +
        ' trades across ' +
        r.histories +
        ' league histories.' +
        (r.small ? ' Small sample.' : ''),
    ) +
      table(
        ['First full season', a, b],
        [
          pair('Forecast', r.sides.first),
          pair('Replay payout', r.sides.real),
          row(['Extra payout', signedCash(r.margin), signedCash(-r.margin)]),
        ],
      ) +
      hint(
        'With equal season weight, the first side won ' +
          val(r.winPct, 1) +
          '%, counting ties as half. Equal weight per trade gives ' + signedCash(r.rawMargin) + ' and ' + val(r.rawWinPct,1) +
          '% wins. Excludes trading costs and later deals.',
      ) +
      table(
        ['95% ranges', 'First side’s extra payout'],
        [
          ['Season', r.season95],
          ['League', r.league95],
          ['Player', r.player95],
        ].map(([t, x]) => row([t, range(x)])),
      ) +
      hint(
        'We weight seasons equally, then leagues within each season. Ranges vary one group at a time. Sparse samples can look more certain because some draws omit a season and are excluded.',
      ) +
      (k === 'picks' && r.entered?.n
        ? hint(
            'If all picks were entering the NFL by that season, the extra payout was ' +
              signedCash(r.entered.margin) +
              ' across ' +
              r.entered.n +
              ' trades. The 95% season range was ' +
              range(r.entered.season95) +
              '.',
          )
        : '') +
      hint(
        'A future pick pays zero before entry. One season cannot settle a rebuild. Different players, prices and team goals could reverse the result. Study updated ' +
          shortDate(data.study.asOf) +
          '.',
      ),
  );
}
const usdSigned = (x) => (x < 0 ? '−' : '') + '$' + val(Math.abs(x), 1);
export function sampleSheet(j) {
  const x = data.study.examples[j],
    a = x.teamA,
    b = x.teamB;
  openSheet(
    esc(x.label),
    hint('Provisional. ' + esc(data.study.types[x.type].label) + '.') +
      '<div class="prose"><p><b>A received</b> ' +
      esc(a.received.join(' + ')) +
      '</p><p><b>B received</b> ' +
      esc(b.received.join(' + ')) +
      '</p></div>' +
      table(
        ['First full season', 'Side A', 'Side B'],
        [
          row(['Market share', a.marketSharePct + '%', b.marketSharePct + '%']),
          row(['Forecast', usdSigned(a.first), usdSigned(b.first)]),
          row(['Replay', usdSigned(a.real), usdSigned(b.real)]),
          row(['Replay margin', signedCash(a.real - b.real), signedCash(b.real - a.real)]),
        ],
      ) +
      hint(
        'Approximate margins from rounded figures. These are replayed prizes for the assets, before trading costs. Future picks can contribute nothing in year one.',
      ) +
      '<div class="section">' +
      action('See the whole category', 'study:' + x.type, 'text') +
      '</div>',
  );
}

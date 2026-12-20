import { assessment, rule } from './assessment.mjs';
// Margins belong to the named receiving side. Preserve negative replay dollars.
export const categories = {
  consolidation: [
    'One player or pick',
    'Two or three',
    'One asset priced above each of the two or three assets on the other side.',
  ],
  picks: [
    'Picks',
    'Players',
    'All picks for all players. A future pick earns zero until its rookie enters the NFL.',
  ],
  younger: ['Younger', 'Older', 'Players only. The average ages differ by at least three years.'],
  qb: ['Got a QB', 'No QB', 'Only one side received a quarterback in a superflex league.'],
  te: [
    'Got a TE (premium only)',
    'No TE',
    'Only one side received a tight end. These are TE premium trades, even when viewing 1QB.',
  ],
  rb: ['RBs', 'WRs', 'Only running backs for only wide receivers. No picks.'],
  contender: [
    'Top third in standings',
    'Bottom third',
    'Standings at the time of the deal, after at least four full weeks.',
  ],
  drop: [
    'Bought after drop',
    'Other side',
    'Only one side got a player whose DynastyProcess price fell at least 20% in 30 days. He had to start in the top 180.',
  ],
  full_call: [
    'Our full price',
    'Market',
    'At the trade, our discounted career forecast favored one package and the market favored the other.',
  ],
  disagree: [
    'Next season only',
    'Market',
    'The old forecast chose by next season alone. We now follow those packages over their lifetimes.',
  ],
};

// Same trades and entry call across all three columns. Only the closing mark changes.
const usdSigned = (x) => (x < 0 ? '−' : '') + '$' + val(Math.abs(x), 1);
const total = (r, end = 'left') => r.real + r[end];

export function completed() {
  const { types, examples } = data.study;
  const r = types.full_call;
  return (
    head('Lifetime margin per trade', 'Market confidence') +
    hint(
      'A plus favors the first side. Lifetime adds our August 2026 value to prizes replayed through 2025. Earned counts prizes alone. Market uses the same prizes plus the market’s estimate instead. All three discount 8% a year.',
    ) +
    table(
      ['Trade / deals', 'Lifetime', 'Earned', 'Market'],
      Object.entries(types).map(([k, item]) => {
        const [a, b] = categories[k];
        return row([
          action(a + '<small>vs ' + b + ' · ' + num(item.n) + (item.small ? ' deals, small sample' : ' deals') + ' · ' + esc(item.grade) +
            '</small>', 'study:' + k, 'text study'),
          '<strong>' + signedCash(item.margin) + '</strong>',
          signedCash(item.cash),
          signedCash(item.market),
        ]);
      }),
      'results',
    ) +
    hint('Tap a row for both sides and 95% ranges. We weight seasons equally, then leagues, then trades. Categories can overlap.') +
    hint('Grades use only deals with at least five full seasons of replayed prizes. We compare the forecast difference between packages with the earned difference. Market prices use the same dollars. No resale or closing estimate counts.') +
    '<details class="review"><summary>How confidence works</summary>' + hint(rule) +
    hint('A miss within 10% of the average package price counts as close. We screen both sides for thin records, injury, role changes, young QBs and early draft weight.') + '</details>' +
    head('When our price disagreed with the market') +
    hint(
      'On ' + num(r.n) + ' deals, the side we preferred was ' + signedCash(r.cash) + ' on prizes alone. ' +
      'It reached ' + signedCash(r.margin) + ' with our remaining value and ' + signedCash(r.market) +
      ' with the market’s. Each source favors its own picks. Check what the other manager still owns before calling a winner.',
    ) +
    hint('The last row tests the old one-season forecast on the same lifetime basis. It asks a different question from the first row.') +
    head('Anonymous deals', examples.length + ' examples') +
    examples.map((x, j) => action(
      '<span>' + categories[x.type][0] + ' vs ' + categories[x.type][1] +
      '<small>' + esc(x.teamA.received.join(' + ')) + ' for ' + esc(x.teamB.received.join(' + ')) + '</small></span>View deal',
      'sample:' + j, 'option text',
    )).join('') +
    hint('We hold each package, follow picks to the selected rookies and ignore later trades. Actual motives, injuries and roster needs vary. These averages can’t price a specific offer. ' + link('trades', 'Check an offer'))
  );
}

function settlementTable(a, b, left, right, margin) {
  const pair = (name, x, y) => row([name, usdSigned(x), usdSigned(y)]);
  return table(
    ['Per side', a, b],
    [
      ...(left.opening != null ? [pair('Opening model', left.opening, right.opening)] : []),
      pair('Earned through 2025', left.real, right.real),
      pair('Our value left', left.left, right.left),
      pair('Lifetime', total(left), total(right)),
      row(['Lifetime margin', signedCash(margin), signedCash(-margin)]),
      pair('Market value left', left.marketLeft, right.marketLeft),
      pair('Total with market', total(left, 'marketLeft'), total(right, 'marketLeft')),
    ],
  );
}

export function studySheet(k) {
  const r = data.study.types[k],
    [a, b, why] = categories[k];
  const side = (name) => Object.fromEntries(Object.entries(r.sides).map(([field, s]) => [field, s[name]]));
  openSheet(
    a + ' vs ' + b,
    head('Who priced the margin better?') +
    assessment(r.audit, true) +
    head('All deals · estimated lifetime') +
    hint(why + ' ' + num(r.n) + ' trades across ' + r.histories + ' league histories and ' + r.years +
      ' entry years. ' + r.excluded + ' more lacked complete results.' + (r.small ? ' Small sample.' : '')) +
      settlementTable('First', 'Second', side('sideA'), side('sideB'), r.margin) +
      hint(
        'First means ' + a + '. With equal season weights this side won ' + val(r.winPct, 1) +
        '%, counting ties as half. Equal weight per trade gives ' + signedCash(r.rawMargin) + ' and ' + val(r.rawWinPct, 1) +
        '% wins.' + (r.rawMargin * r.margin < 0 ? ' Weighting alone reverses the result.' : ''),
      ) +
      table(
        ['95% ranges', 'Lifetime margin'],
        [['Season', r.season95], ['League', r.league95], ['Player or pick', r.player95]].map(([t, x]) => row([t, range(x)])),
      ) +
      hint(
        'We vary one group at a time. A year with very few trades counts as much as a busy one. Some samples omit a whole year and are excluded, which can narrow the ranges.',
      ) +
      hint(
        'Each full season after the trade through 2025 uses your league’s prize rules. A pick earns nothing before entry. We discount prizes and one August 28, 2026 estimate back to the trade date at 8% a year. Unlisted players count as $0 at the close. No trade fees. Market values come from DynastyProcess. Recheck after another season.',
      ),
  );
}

export function sampleSheet(j) {
  const x = data.study.examples[j],
    a = x.teamA,
    b = x.teamB;
  openSheet(
    categories[x.type][0] + ' vs ' + categories[x.type][1],
    '<div class="prose"><p><b>A received</b> ' + esc(a.received.join(' + ')) +
      '</p><p><b>B received</b> ' + esc(b.received.join(' + ')) + '</p></div>' +
      settlementTable('Side A', 'Side B', a, b, total(a) - total(b)) +
      hint(
        'This example cannot establish a pattern. Opening model is the forecast at the trade. Lifetime adds ' + x.seasons +
        (x.seasons === 1 ? ' full season' : ' full seasons') +
        ' of replayed prizes to our August 2026 estimate. Both are discounted to the trade date. Totals can differ by rounding.',
      ) +
      '<div class="section">' + action('See the whole category', 'study:' + x.type, 'text') + '</div>',
  );
}

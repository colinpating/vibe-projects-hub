export function method() {
  openSheet(
    'Reading the prices',
    '<div class="prose"><h3>Model dollars</h3><p>These estimate the extra prizes a player could earn for an average roster. A payout unit is $37. Lineup dollars estimate roster fit, not a guaranteed prize. Prices discount five seasons at 8% a year and include an adjustment for later years. Your lineup fit can change the result. First pays $3,700, second $1,250 and third $500. The weekly high score pays $40 in the regular season only.</p><h3>Future drafts</h3><p>For lineups, weaker projected teams have a better chance of picking early the following spring. That applies to the original team even after a 2029 pick is traded. Its price still uses the whole round. From 2030 each team drafts five rookies a year. They compete for flex and backup spots, with no trade price or credit toward lifetime totals. Trade examples hold expected slots fixed.</p><h3>KTC gap</h3><p>We compare KeepTradeCut (KTC) with the usual KTC price of veterans at the same model value. A minus sign means cheaper. A plus sign means pricier. Neither proves the market is wrong.</p><h3>RB flags</h3><p>These describe past forecast errors. We hide the early-round note when the usual KTC quote for a player’s model value is at least 20% above his market price. This is a display choice.</p><h3>Offseason watchlist</h3><p>Check shows the largest discount that adds at least $37 in lineup value over five seasons before trade costs. This cutoff is a browsing aid. Shop shows the largest premium on your roster. Only reviewed gaps qualify. We count players with at least $37 in value, a market quote and no listed injury or other status. For a quick sale, the calculator allows a 3% discount on the adjusted KTC price. That allowance is untested.</p><p>Top need tests adding a league median starter for 2027–31. The trade calculator checks the actual cost to each lineup.</p><p>Market ' +
      shortDate(data.market) +
      '. Rosters ' +
      shortDate(data.rosters) +
      '.</p></div>',
  );
}

export function needs() {
  const rolesByYear = (y) => Object.fromEntries(data.roles[y]);
  openSheet(
    'Team needs',
    hint(
      'Adding a median starter at each spot, before costs. Discounted lineup dollars show when you need help. Check the lifetime price of the actual trade.',
    ) +
      table(
        ['Upgrade', '2027', '2027–29', '2027–31'],
        data.roles[5].map(([k]) =>
          row([
            roles[k],
            ...[1, 3, 5].map((v) => {
              const x = rolesByYear(v)[k];
              return x == null ? '—' : lineCash(x);
            }),
          ]),
        ),
      ) +
      positionPlot() +
      '<div class="section">' +
      link('trades/finder', 'Find a trade') +
      action('Browse players', 'browse:' + data.roles[5][0][0].slice(0, 2), 'text') +
      '</div>',
  );
}

function positionPlot() {
  const w = chartWidth(),
    l = 40,
    r = w - 106,
    b = 176,
    high = Math.max(10, ...data.positions.flatMap((p) => [37 * p.me, 37 * p.median])),
    x = scale(high, l, r).nice(4),
    ticks = x.ticks(4);
  let svg = txt(w - 60, 13, 'You', 'end', 'exact') + txt(w - 1, 13, 'Median', 'end');
  svg += ticks.map((t) => ln(x(t), 23, x(t), b) + txt(x(t), 13, t)).join('');
  let marks = data.positions.map(({ pos, me, median }, i) => {
    me *= 37;
    median *= 37;
    const y = 39 + i * 30,
      name = pos === 'PICK' ? 'Picks' : pos;
    svg +=
      txt(0, y + 4, name, 'start', 'exact') +
      box(l, y - 6, x(me) - l, 12, colors(pos)) +
      ln(x(median), y - 10, x(median), y + 10, '', 'stroke="var(--bg)" stroke-width="5"') +
      ln(x(median), y - 10, x(median), y + 10, 'ink', 'stroke-width="2"') +
      txt(w - 60, y + 4, usd(me), 'end', 'strong') +
      txt(w - 1, y + 4, usd(median), 'end');
    return {
      x: x(me),
      y,
      info: [name + ' lineup value', 'cpdodger  ' + cash(me), 'League median  ' + cash(median)],
    };
  });
  return frame(
    'positions',
    'Lineup value by position',
    '2027–31',
    'Discounted dollars ($)',
    'Tick = league median',
    w,
    177,
    svg,
    marks,
    'Includes expected rookies from future drafts. Four backups count at 25% each.',
    true,
  );
}

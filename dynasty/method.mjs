export function method() {
  openSheet(
    'Reading the prices',
    '<div class="prose"><h3>Model dollars</h3><p>These estimate the extra prizes a player could earn for an average roster. Lifetime prices discount future seasons 8% a year after 2027. Lineup dollars show roster fit through 2031. For past decisions we discount replayed prizes and our estimate of remaining value back to the decision date. Player charts show past seasons at face value. First pays $3,700, second $1,250 and third $500. The weekly high score pays $40 in the regular season only.</p><h3>How we price players</h3><p>Four logistic fits per position estimate participation, games, the chance a season beats replacement and the margin when it does. A bad week offsets a good one. The season surplus bottoms out at zero. The per-game bars for QB, RB, WR and TE are 15.31, 8.44, 9.08 and 8.22 in Super Dynasty and 17.64, 9.11, 9.87 and 7.54 in Die Nasty.</p><p>Draft and NFL forecasts have separate dollar rates. Recent starts for young quarterbacks and snaps for young tight ends are provisional inputs. The five annual amounts already include 75% of the adjustment for years 6–10. With the forecast fixed, age alone can cut that multiplier by at most 5% a year.</p><h3>Future drafts</h3><p>For lineups, weaker projected teams have a better chance of picking early the following spring. That applies to the original team even after a 2029 pick is traded. Its price still uses the whole round. We price 2027–29 picks. For 2030 and 2031 each team drafts five rookies a year. They compete for flex and backup spots, with no trade price or credit toward lifetime totals. Trade examples hold expected slots fixed.</p><h3 id="past-picks">Past picks</h3><p>Through 2020 each rookie sits at his average slot in real rookie drafts on MyFantasyLeague held after the NFL draft. Super Dynasty uses superflex leagues and Die Nasty uses one-quarterback leagues. Too few superflex leagues drafted in time in 2011, so only the quarterbacks’ places come from them that year. From 2021 both use FantasyPros consensus.</p><p>His dollars are the prizes he added in replays of the league, discounted 8% a year to his rookie season. We convert 2026 and the seasons before 2015 from fantasy points. Those winnings can cover a whole career, so we divide them by 1.19 in Super Dynasty and 1.18 in Die Nasty to match the five-season scale of our prices. Then we add what’s left of his career, half at our price and half at KTC $, so neither grades itself. Season $ on player pages has no discount or scaling, so the same seasons add up to more there.</p><p>A hit returned at least $50. A line at $0 would pass almost half the busts among 1sts. A pick paid off when it returned more than KTC charges now for a 2027 pick at that spot. Both rates stop at the 2021 class, because a young player still carries an estimate that would pass for a hit. The dollars cover a whole career, even for a player you would have cut before he broke out. For the player comparison we rank each summer’s start-up drafts without the new rookies, take the players within 15 spots of the KTC rank that matches a 1st in KTC $, and follow both. Those are real superflex drafts for Super Dynasty and mock drafts for Die Nasty. Insights has a separate test of 1sts bought each April at that year’s market prices.</p><h3>KTC $ and Gap</h3><p>KeepTradeCut (KTC) scores can’t be added up. Its calculator says two players at 5,600 are a fair price for one at 8,000, because the best player in a deal earns a premium. Raising each score to the power 1.9 reproduces that premium. On random two-for-one trades KTC calls even, our KTC $ for the two sides differ by about half a percent. Four-for-ones differ by about 3%.</p><p>Super Dynasty pays tight ends double a receiver’s catch, so it uses KTC’s TE+ setting. Die Nasty has no tight end bonus and uses the standard list.</p><p>We then scale KTC $ so all quoted players and picks add up to the same total as our lifetime prices. Gap is our price minus KTC $. Plus means we value him more than KTC does. Trade pages show KTC’s own points from its full calculator. Check for missing injuries, role or workload changes before acting on a gap.</p><h3>RB flags</h3><p>These describe past forecast errors. We hide the early-round note when the usual KTC score of veterans at the same model value is at least 20% above his market price. This is a display choice.</p><h3>Offseason watchlist</h3><p>Check shows the largest discount that adds at least $37 in lineup value over five seasons before trade costs. This cutoff is a browsing aid. Review shows the largest premium on your roster. Only reviewed gaps qualify. We count players with at least $37 in value, a market quote and either no listed status or a questionable designation. For a quick sale, the calculator allows a 3% discount on the adjusted KTC price. That allowance is untested.</p><p>Top need tests adding a league median starter for 2027–31. The trade calculator checks the actual cost to each lineup.</p><p>Market ' +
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

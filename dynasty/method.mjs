export function method() {
  openSheet(
    'Reading the prices',
    '<div class="prose"><h3>Model dollars</h3><p>These estimate the extra prizes a player could earn for an average roster. A payout unit is $37. Lineup dollars estimate roster fit, not a guaranteed prize. Prices discount five seasons at 8% a year and include an adjustment for later years. Your lineup fit can change the result. First pays $3,700, second $1,250 and third $500. The weekly high score pays $40 in the regular season only.</p><h3>KTC gap</h3><p>We compare KeepTradeCut (KTC) with the usual KTC price of veterans at the same model value. A minus sign means cheaper. A plus sign means pricier. Neither proves the market is wrong.</p><h3>RB flags</h3><p>These describe past forecast errors. We hide the early-round note when the usual KTC quote for a player’s model value is at least 20% above his market price. This is a display choice.</p><h3>Offseason watchlist</h3><p>Check shows the largest discount that adds at least $37 in lineup value over five seasons before trade costs. This cutoff is a browsing aid. Shop shows the largest premium on your roster. Only reviewed gaps qualify. We count players with at least $37 in value, a market quote and no listed injury or other status. For a quick sale, the calculator allows a 3% discount on the adjusted KTC price. That allowance is untested.</p><p>Top need tests adding a league median starter for 2027–31. The trade calculator checks the actual cost to each lineup.</p><p>Market ' +
      shortDate(data.market) +
      '. Rosters ' +
      shortDate(data.rosters) +
      '.</p></div>',
  );
}

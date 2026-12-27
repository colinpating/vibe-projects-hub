# What resale changes

The [trade evaluator](../dynasty/resale.mjs) compares a five-season lineup change with a separate sale after 2027. It prices the assets in the offer on both sides of the actual rosters. First recompute the two 2027 lineups with the career adjustments removed. Add the estimated December price of assets received less those sent, divided by 1.08. Reverse that sale difference for the other manager. No additional opening-price charge applies to an actual offer and no future production survives the sale. The KTC check remains separate. Player prices, trade history and holding values are unchanged.

- The sale forecast uses December 2020–24 openings with outcomes through 2025. It fits next December's player-only KTC dollars with position, age, opening market price, Desk price and first-year allocation. Use the appropriate league throughout. The quote is an estimate of what a manager could receive. A close call is a positive gain smaller than the average absolute error in the resale difference for a similar-price pair at those positions. The error estimates use 2022–24 tests, each trained on openings through two years earlier. A pick swap's player comparison is subject to additional pick uncertainty. No empirical error is assigned to two-for-twos, cheap players or unmatched pairs.
- In each scenario a gain or loss needs at least $1 in magnitude. Flag a direction change or a drop from at least the typical error to a smaller gain. A separate warning identifies a loss of mutual fit. The calculator shows when the sale itself outweighs a season of points. Shortening the horizon can also change the call.
- The default finder ranks by discounted lineup gain within the price and partner-fit tiers. Select 2027 + resale to sort by that estimate alone. The filter then requires both managers to gain at least $1 in this scenario. Raw price, long lineup and next-season lineup sorts remain available.
- When adjusting a signal with picks, favor positive resale for both, then maximize the smaller after-sale gain. Keep a fixed pick on a tie. Upcoming picks use 2021–25 first-December quoted rookie values grouped by four preseason ranks, with noisy inverted tiers constrained to decline. The estimate excludes the rookies' 2027 playing contribution. A later right remains a pick. Use its current KTC tier one draft closer as a clearly labeled illustration. Suppress a missing price. Two-player packages are checked for reversals when both sides meet both price floors and gain over five seasons. Weekly plan cautions and reviewed Finder comparisons are separate from the signal classifications.
- Rolling tests improved resale forecasts but failed to establish a durable improvement in trade selection. The price-check scenario informs decisions without repricing the league. The central risks are uncertain player roles, incomplete or imputed market observations, repeated players, correlated seasons and the need for a willing partner.

## Resale below $50

The opening price is KTC converted to player-only dollars in the selected league. The original fit used openings of at least $50. Extrapolating it all the way down could give a player with a $1 quote more than $20 at sale. A simple blend between fits could also lower the resale estimate as KTC rose.

The low-price curve starts at zero with slope one. Zero or missing opening quotes remain unavailable. At $25 we average carrying that price forward with a separate regression trained on positive openings under $50 using the same features and regularization. A smooth minimum of this target and 95% of the standard forecast at $50 leaves room to meet the higher curve. Two monotone rational quadratics connect these three anchors, with a common slope at $25. At $50 we match the standard fit and its nonnegative slope. In the exceptional case of a negative standard slope for an old RB, the lower curve meets it with a flat tangent. A zero forecast at $50 implies zero below that level. The entire standard forecast from $50 up and all standard spread estimates are unchanged. Low-price pairs have no calibrated error band.

Each 2022–24 test trains only on openings through two years earlier. Exits end in 2025. Unquoted exits count as zero. These years informed the design, so the results are retrospective. Averaging annual errors equally gives the following next-December prices in nominal dollars.

| Under-$50 opening | Player-seasons | Previous RMSE | Smooth RMSE | Carry RMSE | Previous MAE | Smooth MAE | Carry MAE |
|---|---:|---:|---:|---:|---:|---:|---:|
| Die Nasty | 784 | 26.13 | 20.67 | 21.00 | 17.94 | 10.35 | 11.31 |
| Super Dynasty | 794 | 23.92 | 21.33 | 20.51 | 13.80 | 10.89 | 12.13 |

Both formats improved on the previous RMSE in all three years. Carrying the current price forward did better on Super Dynasty RMSE, while the smooth curve had lower mean absolute error in each league. No current Finder or plan offer contained such a player on the December 24 price board. These figures measure price error, not future trade profits.

### Would points per game predict the sale better?

Under $50 refers to the opening market quote. Lineup value already depends on projected production above replacement, including the probability of a usable week. The resale fit uses first-year and career prices as well as the market, age and position. We also reconstructed projected points per game (PPG) with earlier seasons only, using the same three test years. The target was next December's quote. Lower RMSE is better.

| Forecast in dollars | Die Nasty | Super Dynasty |
|---|---:|---:|
| Positive part of projected PPG above replacement × expected games, converted to dollars | 26.55 | 26.39 |
| Expected production dollars including upside | 23.95 | 23.31 |
| Remaining career production after the first year, in next December's dollars | 22.69 | 22.10 |
| Smooth resale forecast | 20.67 | 21.33 |
| Smooth forecast with PPG, games and converted points added to the low-price fit | 20.65 | 21.31 |

The simple PPG conversion gave zero to almost every player. Among those with directly observed opening prices who got zero, 487 of 606 and 449 of 566 had directly observed positive quotes a year later. The 2-cent gain from adding the PPG inputs to the smooth forecast falls within sampling noise. Resampling players together across years gave 95% intervals for the change in RMSE that included zero in both formats. These are reconstructed forecasts with only three test seasons. Market quotes are estimates of trade value, not executed trades or winnings.

### Schedule comparison

Insights → Your team → Schedule test and each matched player's Price tab show the current and trial counts of games with stats, plus the change in discounted career value. Both use the same weekly MaxPF comparison. A missing comparison is omitted. A trial cannot reprice assets or change sale proceeds. Run `node tools/test_schedule.cjs` against the served release to check the two rosters and profile links.

## Refresh and verify

After copying the latest MaxPF release, regenerate the play-only file and stamp the module graph. The release check rejects an unmatched price path. Runtime guards withhold comparisons if prices or identities disagree. The current forecast season is 2027. Revisit the coefficients, rookie quotes, play export and guard together before rolling seasons.

```sh
python3 -I tools/build_resale_play.py ../MaxPF
python3 -I tools/research_study.py --copy
python3 -I tools/check_desk.py
node tools/test_resale_play.mjs
node tools/test_resale_forecast.mjs
node tools/test_resale_picks.mjs
```

If the prospect file changes, include `--prospects ../NFL-prospect-model` on the first command to regenerate the draft multipliers. This requires NumPy, pandas and SciPy. The annual play reconstruction handles the draft and NFL weights separately. Refresh the [historical player fit](fit_resale.py) and [rookie tiers](fit_resale_picks.py) only after reviewing a new study. Both take the external research panel, and the latter also takes the prospect project path. Only aggregate fit parameters and publicly priced player estimates belong here.

To check the low-price coefficients and rolling tests against the external study panel, run the following. Add `--write` only for a reviewed refit. The lower block has a separate marker to leave the existing positions and error scales intact. The full fit can pair equal quotes differently across numerical libraries.

```sh
python3 tools/fit_resale.py /path/to/research/panel.csv.gz --lower
```

With Playwright and a served hub at DESK_URL, run `node tools/test_resale.cjs` and `node tools/test_trade_signals.cjs`. These check both formats at phone and desktop widths, recompute example trades, verify unchanged prices, reject stale combinations, and open real calculator packages and counters.

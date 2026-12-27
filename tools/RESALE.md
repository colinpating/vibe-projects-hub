# What resale changes

The [trade evaluator](../dynasty/resale.mjs) compares a five-season lineup change with a separate sale after 2027. It prices the assets in the offer on both sides of the actual rosters. First recompute the two 2027 lineups with the career adjustments removed. Add the estimated December price of assets received less those sent, divided by 1.08. Reverse that sale difference for the other manager. No additional opening-price charge applies to an actual offer and no future production survives the sale. The KTC check remains separate. Player prices, trade history and the backtest above are unchanged.

- The sale forecast uses December 2020–24 openings with outcomes through 2025. It fits next December's player-only KTC dollars with position, age, opening market price, Desk price and first-year allocation. Use the appropriate league throughout. The quote is an estimate of what a manager could receive. A close call is a positive gain smaller than the average absolute error in the resale difference for a similar-price pair at those positions. The error estimates use 2022–24 tests, each trained on openings through two years earlier. A pick swap's player comparison is subject to additional pick uncertainty. No empirical error is assigned to two-for-twos, cheap players or unmatched pairs.
- In each scenario a gain or loss needs at least $1 in magnitude. Flag a direction change or a drop from at least the typical error to a smaller gain. A separate warning identifies a loss of mutual fit. The calculator shows when the sale itself outweighs a season of points. Shortening the horizon can also change the call.
- The default finder places packages that help both lineups at both horizons first. Unvalidated price assumptions remain secondary. Select 2027 + resale to sort by that estimate alone. The filter then requires both managers to gain at least $1 in this scenario. Raw price, long lineup and next-season lineup sorts remain available.
- When adjusting a signal with picks, favor positive resale for both, then maximize the smaller after-sale gain. Keep a fixed pick on a tie. Upcoming picks use 2021–25 first-December quoted rookie values grouped by four preseason ranks, with noisy inverted tiers constrained to decline. The estimate excludes the rookies' 2027 playing contribution. A later right remains a pick. Use its current KTC tier one draft closer as a clearly labeled illustration. Suppress a missing price. Two-player packages are checked for reversals when both sides meet both price floors and gain over five seasons. Weekly plan cautions and reviewed Finder comparisons are separate from the signal classifications.
- Rolling tests improved resale forecasts but failed to establish a durable improvement in trade selection. The price-check scenario informs decisions without repricing the league. The central risks are uncertain player roles, incomplete or imputed market observations, repeated players, correlated seasons and the need for a willing partner.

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

With Playwright and a served hub at DESK_URL, run `node tools/test_resale.cjs` and `node tools/test_trade_signals.cjs`. These check both formats at phone and desktop widths, recompute example trades, verify unchanged prices, reject stale combinations, and open real calculator packages and counters.

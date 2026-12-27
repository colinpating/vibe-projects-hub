# Insights → Trade signals

[Super Dynasty](https://colinpating.github.io/vibe-projects-hub/dynasty/?league=sf#insights/signals) · [Die Nasty](https://colinpating.github.io/vibe-projects-hub/dynasty/?league=1qb#insights/signals)

The market and the model can disagree on an entire position or on a player within that position. The [screen](../dynasty/trade-signals.mjs) uses a single model and the [profile price comparison](../dynasty/gap-check.mjs). The [historical results](../dynasty/trade-evidence.mjs) are a fixed study of five December decisions. Weekly releases refresh the live comparisons only.

## What each label requires

1. Compute player-only KTC dollars by distributing the model's quoted NFL budget in proportion to KTC points raised to 1.9. Exclude picks. Each position's ratio is its total model dollars divided by its total player-only KTC dollars.
2. For the position signal, require the incoming ratio divided by the outgoing ratio to reach 1.20. For the player signal, multiply each player-only KTC price by that position's ratio. The incoming player must be worth at least 1.20 times this reset price and the outgoing reset price at least 1.20 times his model value.
3. Require player-only KTC dollars of $50 or more on both sides, with the lower at least 85% of the higher. Apply the price floor before the position reset. Both, position only and players only are exclusive labels. A player-only trade can cross positions. The same-position result is a separate comparison.
4. The live screen adds roster, role review, availability and positive lineup checks. Deals that miss one side's adjusted KTC floor remain labeled for research. For deals helping both lineups, the calculator also checks exchanges of one round 2–4 pick each from the next draft. These adjustments cannot change a signal or enter the historical sample. Projected slots can change. No offers are sent.

## How much did agreement add?

The table measures hypothetical next-season gains in replay prize dollars plus next December's KTC resale divided by 1.08, net of the initial price difference, at zero trading cost. Each December from 2020 through 2024 has equal weight. Win rates count swaps. Within a strategy and season, take the smallest absolute log price gap first with stable identifier tie breaks and no player reuse. Strategies and seasons can share players.

| Screen | Super Dynasty | Die Nasty |
|---|---:|---:|
| Both | +$82, 70 swaps | +$73, 83 swaps |
| Position only | +$46, 298 | +$49, 326 |
| Players only | +$24, 181 | +$19, 136 |
| Both minus comparable position-only alternatives | +$9, 61 | +$13, 72 |
| Same comparison in the last two years | −$1 | −$2 |
| Five years excluding alternatives with a contrary player flag | −$1, 51 | −$1, 65 |

For each agreement swap with alternatives, average all qualifying alternatives in the same format, year and position direction. Match each leg within two years of age and the 85% price band. An alternative can keep one player. The player-only comparison cannot also hold both positions fixed. In 5,000 resamples, give each player an independent Poisson weight with mean one, reused across all appearances. Weight each trade by the product across players. Count a shared leg only once in a matched comparison. Omit empty comparisons and years within a draw. The middle 95% of matched gains over position only ran from −$92 to +$91 and −$76 to +$115. These ranges describe player variation within five shared seasons. Repeated analysis, reconstructed draft priors and imperfect quote histories limit conclusions.

## What might persist?

On the [historical price boards](https://github.com/colinpating/MaxPF/blob/a9a18cad2a3c740d61961a4b68ca0c13ba1cae84/fit/versus_ktc/boards.py), match receivers to backs within two years and the price band, maximizing match count and then minimizing total relative price distance. Ignore player alerts. Replayed prizes favored backs in all five years. Net including resale was +$38 for both formats, with 54% and 56% wins. The backs were already scoring 1.6 more points per game. Requiring previous scoring within two points per game and appearances within three games changes the selected pairs. On four completed two-year windows, net fell from +$51 and +$40 to −$9 and −$15. The tighter two-year comparison retained 103 and 109 pairs. For the four December starts in 2020–23, 95% ranges ran from −$129 to +$109 and −$146 to +$104. We held the pairs fixed and drew 3,000 sets of player weights, keeping each player’s weight the same across appearances. The ranges exclude uncertainty about new seasons and reconstructed quotes. The 2022–24 position strategy barely differed from freezing the 2020 preferences.

Earlier 2015–20 superflex startup ranks and one-QB mock drafts give a smaller play advantage, with worse draft rank retention. [Accepted trade results](https://github.com/colinpating/MaxPF/blob/a9a18cad2a3c740d61961a4b68ca0c13ba1cae84/fit/market/v2/trades_lifetime/family.csv) cover unequal packages, mixed horizons and a DynastyProcess resale price. They cannot identify both signals at entry. The market close is important because using the original model again can reward its own preferences.

## Next test

The December 24, 2026 KTC board from the December 27 release is frozen separately for 2027. There are 16 agreement swaps in each format across the league-wide quoted pool. Use all frozen pairs, including exits, and report actual lineup prizes and closing prices separately. Compare the same position direction and the same age and price bands. Count accepted trades separately. Do not optimize the thresholds on the next result. No completed 2026 outcome or production price was changed. Frozen entry and decision file SHA-256 digests are below.

- Entries `212d541da8f28f23e6b259c5fdb7047339c35df357f09fd9dc76f2f6af1a6a99`
- Decisions `612d7af80f50111f24b23acec77efca81df05bb8bdbb89fcd3cddeb43ac3d86d`

Run `python3 -I tools/research_study.py --copy` when changing the modules. Run `node tools/test_trade_signals.cjs` with Playwright and DESK_URL set to the local hub root. The browser checks thresholds, account and price agreement, full package handoff, stale release behavior, themes and narrow layouts.

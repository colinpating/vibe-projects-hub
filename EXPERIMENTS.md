# Hub validation log

December 29 · [Auction Desk player targets](auction/README.md). Keeper money (dollars left over talent left, known before the first bid) explains most of whether a year's prices run high or low, and with a 30% nudge toward overall rank it cuts the price miss from $3.41 to $3.26 a player. Overpays of $5 or more lost in all five seasons. Rejected: player-by-player adjustments to rank (shuffled versions did nearly as well), treating $2 to $5 discounts as bargains, and any claim that a budget shape beats another once prices are right. Shuffle a model's adjustments before crediting them. Two first drafts overstated results: price accuracy was graded on the study's arithmetic instead of the page's, and "nobody over $28" banned players worth more than $28 instead of bids over $28, which turned a 1-point cost into 3.

December 29 · [Auction Desk](auction/README.md), rescored. The first version took its scoring from a 2014 rules file with nothing for a catch, and its replay averaged about 90 points a week. The real standings said 115 to 118. With a point a catch the replay averages 112 to 115, and an extra point a week buys 0.22 wins a season in both. Backs over receivers at $24–35 went from +1.3 in all seven seasons to even, the flex went from a back to a receiver, and Josh Allen's break-even from $45 to $33. The best split of the budget still gains 3 points looking back and nothing blind. Check a replay's level against real scores before trusting its comparisons.

December 22 · [Receiver tiers](dynasty/mature-1qb.json). The top 12 averaged $265 worse and still trailed by $39 without three influential players, but the player range ran from $565 worse to $29 better. State the average and the uncertainty together. All three lower groups stayed behind on both checks. The comparison excluded picks.

December 22 · [Market and Your team](tools/test_explicit.cjs). The Super Dynasty WR13–24 lean uses the mean KTC premium over the usual quote at each Desk price. Historical Die Nasty evidence does not establish a Super Dynasty rule. All three Super Dynasty proposals help Colin’s best stretch but hurt the partner over five years. All three Die Nasty examples help both lineups. The alternatives use the same starting roster, so avoid counting a player twice.

December 22 · [Mature evidence](https://github.com/colinpating/MaxPF/blob/codex/insights-explicit/fit/market/v2/EXPLICIT.md). The $21 Die Nasty gap compares WR prices with prizes alone. About $20 remained. Individual sales reversed after screening, so the card separates historical confidence from trade confidence. [Browser coverage](tools/test_explicit.cjs) checks the partner, both assets and stale-data handling.

December 20 · [Price-error review](https://github.com/colinpating/MaxPF/blob/master/fit/market/v2/CONFIDENCE-RESULTS.md). Compare earned money to both opening prices before calling a gap a market mistake. Grades and the model-review list carry no remaining-value component. Existing lifetime amounts and statistical ranges stay visible.

December 20 · [Second MaxPF review](https://github.com/colinpating/MaxPF/blob/master/fit/young_qb/SECOND.md). Withhold only specific forecast risks. Verified 34/39 and 27/35 otherwise eligible offer comparisons remain on the dated snapshots. A large gap or a cleared check alone cannot tell a manager both lineups gain.

December 19 · [Research update](README.md#desk-research-leads) from MaxPF `481903f`. No grade changed after removing research trading costs. The 1QB disagreement result clears Holm but misses the player range. Young WR resale in 1QB is an additional exploratory lead only.

## December 19 · [Desk research leads](README.md#desk-research-leads)

MaxPF `9264cb9` reports 24 pooled archetype comparisons. No Medium or High result. Keep suggestive findings and earlier model-disagreement and relative-age comparisons separate from actionable recommendations. Review payouts Jan 31, 2027 and resale Aug 31, 2027.

December 19 · [Redux](ktc-redux/index.html) updates annual draft forecasts with games and elapsed NFL time. Copied with MaxPF's Redux and Desk tools. Checked both leagues at 390 and 1280 pixels, including the prospect preview, the same input dates and unchanged pick values. The source study is in MaxPF under `fit/blend`.

December 19 · career prices from annual transitions. Rebuilt the dashboard, slim boards and all six Redux reports against the December 18 Week 14 snapshot. Verified both leagues at 390 and 1280 px in Redux, Dynasty Desk, MaxPF and the dashboard. Only the linked tank values changed in the saved simulation. The age limit applies at fixed production and playing time.

December 19 · Dynasty Desk on money-weighted pricing. Rebuilt both prospect boards, all six Redux reports and the MaxPF Desk files against the same Week 14 snapshot. Both leagues passed the release checks at 390 and 1280 px. Keep legacy simulation units until the next run.

December 18 · local payout pricing. MaxPF 9917179 records paired dollar tests in fit/money. The class intervals include zero in both leagues. Carry the payout prices without the extra tier correction. The [prospect snapshot](nfl-prospect-model/index.html) excludes source mock picks and private annual fields. The [trade page](ktc-redux/index.html) matches its source.

Record changes to the published experience here. Keep model fitting results in the source project.

| Date | Check or decision | Result |
| --- | --- | --- |
| 2026-12-12 | [#8](https://github.com/colinpating/vibe-projects-hub/pull/8) followed the preseason role update in [MaxPF #10](https://github.com/colinpating/MaxPF/pull/10). | Page explanation updated. The weekly data refresh runs separately. |
| 2026-12-13 | At `eeb8c2d`, checked index IDs, HTTPS URL format, statuses, JavaScript syntax and the two league records in the December 12 snapshot. | Six distinct IDs. Both leagues reported 12 current rows and no errors. Browser behavior and live deployment were outside this check. |
| 2026-12-13 | [#9](https://github.com/colinpating/vibe-projects-hub/pull/9) follows [MaxPF #11](https://github.com/colinpating/MaxPF/pull/11) (squash `c285eb3`): MaxPF page "How it works" text (game scatter, own injury rates, deep-bench roles, stat-line games, season-wide swing, players coming back from a miss, reserve lists; ranges 76–82% in season, replay 12 / 15 points). Checked `node --check` (index, MaxPF), `data/projects.json`, and the page at 390 px and 1280 px: new text present, no horizontal overflow, no console errors. | Merged after MaxPF #11; MaxPF page workflow dispatched for the numbers. |
| 2026-12-18 | MaxPF `73ad850` joined December 17 Redux values to both December 16 tank reports on hub `ea108f6`. | Later-season ladder totals moved from 38.9 to 45.7 and 73.8 to 70.1 value points. All 47 available player values matched. One player has no estimate. Odds, picks, net, dates of simulation and history are unchanged. Local checks at 390 and 1280 px passed. |
| 2026-12-18 | Local [Redux](ktc-redux/index.html) matches MaxPF `6d232f1`. The [draft board](nfl-prospect-model/index.html) shows annual PAR pricing. Both formats checked at 390 and 1280 px. | Ty Simpson changes from 4.2 to 6.1 in superflex and 0.9 to 1.6 in 1QB. The December 16 simulation, history and workflow stay in place. Only Adam Randall’s later values change in the snapshot. Awaiting approval. |

## For a new change

Record the question, source version, page, build date, evidence before and after, and the release decision. For a data change include a representative comparison and the checks for stale data. For a layout change include the viewports tested. Link the PR or workflow run and leave any outstanding verification in [HANDOFF.md](HANDOFF.md).
| 2026-12-18 | Super Dynasty SF scoring review. Compared the public and preview prospect pages, [Redux](ktc-redux/index.html) and [MaxPF](maxpf/index.html) at 390 and 1280 px in Chromium. | Both leagues passed. Standard KTC SF prices, 22 dashboard datasets with per-source mock picks and annual streams excluded, synchronized TE rule controls, unchanged simulation and dates. |

## December 25 · Do KTC's stars earn back their price?

[Price check](tools/test_ktc_price.cjs). KTC scores to the power 1.9 match its calculator within about 1% on typical even 2-for-1s. Raw scores miss by 26%. The first study used KTC's archive alone, which drops players who later washed out, and it's gone. [MaxPF's December 26 study](https://github.com/colinpating/MaxPF/blob/master/fit/versus_ktc/RESULTS.md) fills them in. Each $1 paid for KTC's top 12 returned $0.83 → $0.87 in Super Dynasty and $1.10 → $1.20 in Die Nasty, and ranks 13–36 $1.07 → $1.17 and $1.02 → $1.03. A top-12 star beat a fair pair in one of five years in Super Dynasty (was none) and all five in Die Nasty (was four). Both headlines stand. Ranks 151–300 returned $0.91 and $1.13. The Die Nasty figure rests on the 2020 board. Limits: today's calculator applied to old scores, and overlapping years.

## December 27 · Us or KTC?

[Study](https://github.com/colinpating/MaxPF/blob/master/fit/versus_ktc/RESULTS.md) and [browser test](tools/test_versus.cjs). When we and KTC disagree by 20% or more, trust us on backs drafted in the NFL's first two rounds to buy and on receivers to sell in both leagues, and on veteran quarterbacks to sell in Super Dynasty. Between any two backs at the same KTC price, the early-round one returned $157 more in Super Dynasty and $143 in Die Nasty, five of five years. Backs drafted later aren't proven. The Market card, Price gaps, player pages and Your team read `dynasty/versus-*.json`. The card also lists today's trades that fit: his own sell for an early-round back we'd buy, within 5% on KTC and good for his lineup, with a note once the trade deadline has passed. The team page no longer says there's only 2021 to check, and the warning about expensive quarterbacks now quotes five boards.

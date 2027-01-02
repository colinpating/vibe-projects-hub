# Projects hub handoff

## January 2, 2027 · starter points and draft impact

The paired `codex/roster-forecast` branches add [starter scoring and draft impact](README.md#season-and-draft-order) to Dynasty Desk and the original MaxPF page. This reader can land before the MaxPF producer. Existing forecasts still display, and published data is unchanged. Both reports matched the paired fixture totals and weekly averages for both leagues at 320, 390 and 1280 px. Before release, verify the saved assumptions and repeat the [combined checks](README.md#refresh-ownership) on the full refresh. See MaxPF’s [lineup and rookie replay](https://github.com/colinpating/MaxPF/blob/codex/roster-forecast/fit/ROOKIE_LIFT.md) for the evidence.

## January 2, 2027 · Dynasty Desk consolidation and five-class rankings

Use [Dynasty Desk](dynasty/index.html) for the two dynasty leagues. Both original URLs stay available. Draft includes pick availability, single-rookie effects and position studies. League includes player, group and waiver scenarios. Use the [combined release procedure](README.md#refresh-ownership) for the next refresh. It supersedes the old separate publication steps. The rebuilt December 30 dashboard embeds the corresponding Week 16 prices. During the Tuesday gap, Draft labels historical prices Run $ and pauses current player links until the roster dates match. No forecast, schedule, season or league settings changed.

The [stacked board](README.md#draft-room) uses NFL draft capital by default with an optional scouting comparison. Practice is retired. Old links open My picks. The paired MaxPF source change is [#96](https://github.com/colinpating/MaxPF/pull/96). The original pick pricing method is unchanged.

Before a league rollover, confirm both new IDs and scoring, roster order, current and next draft years, and history continuity. Check the two-league allowlist, current simulation and pick rights in both formats before promoting any changed setup. Keep this work separate from the pending rollover.

## December 30 · tight end grade excluding draft capital

Pairs with [prospect #44](https://github.com/colinpating/NFL-prospect-model/pull/44). The grade now averages a tight end's best and last seasons, as his price does.

## December 29 · Auction Desk, rescored with a point a catch

A separate project for his keeper auction league, not a third league inside Dynasty Desk: it has no trades, no future picks and no KTC prices. [Findings, evidence and the August steps](auction/README.md).

- **The first version was scored wrong.** It used the league's 2014 rules file, which gives nothing for a catch. Colin's screenshots of the real standings showed 115 to 118 points a week against about 90 in the replay, and he confirmed a full point a catch. `standings.py` now compares the two on every run, and the test fails if they drift 8 points apart.
- The real 2022 auction is in, from two workbooks. Only 2020 and 2021 use estimated prices, starred on the page.
- **Rerun after Week 18** with the final standings in `standings.csv`. The Giants and Lions had no player stats for Week 16 yet, so their projections stand in. The study needs the private files and runs by hand.
- **Open:** the replay still runs about 3 points a week low. Four points a passing touchdown and more for long field goals would close most of it, if the league has changed those since 2014. Neither moves the advice much. Colin hasn't confirmed the $3,000 prize pool either, which only scales the dollars. The standings confirm 18 weeks.
- **Player targets.** The Prices tab lists every player with a usual price, a likely price and a stop price, and the Draft room tracks keepers and sales. Names come from `board.json`, still the September 4, 2026 rankings. Colin was told the 2027 names arrive in August: rerun `ranks.py` and `board.py 2027` then (README, Before the draft). He enters the league's keepers on the page, so they never reach the repo.
- **Settled with Codex:** the gain is in forecasting the room and not overpaying, not in out-guessing the rankings on players. No strategy can be shown to beat a typical team with five auctions, so the page doesn't promise points.
- The page is public. Keep the league, owners and teams out of it. `node tools/test_auction.mjs` runs in the checks workflow.

## December 28 · when to trade and changed teams, live

Pairs with [MaxPF #94](https://github.com/colinpating/MaxPF/pull/94) and its [notes](https://github.com/colinpating/MaxPF/blob/master/HANDOFF.md).

- **Insights / Market** gets "When to trade" (`dynasty/timing.mjs`): how KTC's price for the same players moves from January to August, and a fold on players who changed teams, naming only those the site calls a sell and the weekly review has cleared.
- **Player pages** get one line on when players like him usually cost most and least, shown only when five of six offseasons agree. The price chart gets a step for a player off his first team, or for a back or quarterback whose team has drafted another one early since and hasn't extended him. Receivers and tight ends lost that second cut the same evening (MaxPF #95), and Die Nasty's young quarterbacks to buy left the trusted calls.
- **WR or RB?** quotes the study rerun on today's method with those two signs in. The numbers for both cards are still `dynasty/versus-*.json`, copied by hand from MaxPF's `fit/versus_ktc/site-*.json`.
- `tools/check_desk.py` holds the claims in the cards, and now rounds KTC gaps to the cent before ranking them, the way MaxPF's audit does. A near tie had failed it. `test_season.cjs` and the last part of `test_curves.cjs` fail on the live version too.

## December 28 · the weekly copy finishes itself

MaxPF's `tools/copy_redux.py` now also runs `tools/build_resale_play.py` and `tools/research_study.py --copy` here, so one command leaves a hub that passes `tools/check_desk.py`. The draft multipliers come with MaxPF's prices, so the saved copy in `tools/` is gone. The first-load limit went up to 78,000 bytes because the published pages were already 94 over it. Stage `dynasty/resale-play-data.mjs`, `dynasty/index.html` and `ktc-redux/finder.js` with the usual weekly files.

## December 28 · IR in trade searches

[MaxPF #92](https://github.com/colinpating/MaxPF/pull/92) supplies the IR-only trade exceptions and keeps independent review holds. Both trade searches include these rows by default. Use `#trades/packages/ir`, `#trades/packages/ir/all` or `#trades/finder/ir` to isolate flagged terms. The badge date is the roster snapshot. With Dec 22 rosters and Dec 24 KTC, Die Nasty has 69 new packages, including 9 that pass all three checks. Super Dynasty has 6 new packages and no additional three-way matches. Test the warning, filters, restored calculator and counter with `node tools/test_ir.cjs` on a local preview.

## December 27 · one trade dashboard

Dynasty Desk is the only trade interface for Super Dynasty and Die Nasty. Keep `ktc-redux/index.html` as a static bookmark redirect. MaxPF produces both leagues’ package searches, prize simulations and recent trades on its regular refresh. Use the [refresh instructions](README.md#refresh-ownership) to copy the shared engine and data, stamp the lazy imports and check the release. Run `tools/test_packages.cjs` on a local preview after trade changes. Keep the anonymous trade study separate from the recent league transactions.

## December 27 · shared trade rules

MaxPF's [weekly exporter](https://github.com/colinpating/MaxPF/blob/master/fit/ktc/page/desk.cjs) and Dynasty Desk use the same one-for-one eligibility, price limits and review warnings. Copy both calculation scripts with `tools/copy_redux.py` in MaxPF, then refresh the module versions here with `python3 -I tools/research_study.py --copy`. The resale view checks the plan's saved packages and any additional low-flag candidates. Only the tests run an exhaustive two-for-two search in the browser. Use `tools/test_trade_signals.cjs` and `tools/test_starter_fit.cjs` to check both leagues.

## December 27 · a quarterback who won't start

MaxPF can mark down quarterbacks who won't start next season once someone fills in [its list](https://github.com/colinpating/MaxPF/blob/master/fit/ktc/README.md#a-quarterbacks-own-job). His "What builds the $…" chart then gets one more line, "Won’t start in 2027", so it still ends at his price. Nothing shows until a list is in. `tools/check_desk.py` checks that the last step matches the price. The "Us or KTC?" record on a player's page comes from prices without the list, so check how it reads for these players then.

## December 27 · college production by age

Draft → Classes → Age charts defaults to the first six players by projected NFL pick for 2027 and actual NFL pick in prior drafts. Players without a pick follow those with picks. When the whole group has no picks, the default is production. A direct player link keeps the selected player visible beside the leading six. The chart measure and sort are independent. Choose 12 or all players, change the order or edit individual names. College → Compare class carries the selected player into that comparison. Running backs start on Excluding draft capital when the matching `profiles/rb-scout.json` is available. Other positions retain their existing production measures. Run `tools/test_class_chart.cjs` against the served hub with Playwright. Keep the matching profile exporter in the prospect project for future releases.

## December 27 · us or KTC

When we and KTC disagree on an NFL player by 20% or more, who has been right? [The study](https://github.com/colinpating/MaxPF/blob/master/fit/versus_ktc/RESULTS.md) covers December boards from 2020 to 2024. No price changes.

- **Insights / Market** opens with "Us or KTC?": the calls to trust, which of two backs to take at the same KTC price, the trade that joins two calls, and today's version from Colin's roster. The other calls and the checks are folded underneath.
- **Price gaps, player pages and Your team** show the same record beside a big gap. Quarterbacks split at their fourth season. Before that our price uses a job forecast and hasn't beaten KTC's. Backs split after the NFL draft's second round (`pick` in `ktc-redux/basis-*.json`), because only the early ones have proven out.
- **Stars or depth?** uses corrected numbers. The old study left out players who later washed out, so `tools/ktc_star_study.py` is gone.
- The numbers are `dynasty/versus-*.json`, copied by hand from MaxPF's `fit/versus_ktc/site-*.json`. Nothing weekly rebuilds them. The wording in `dynasty/versus.mjs` assumes the calls in `tools/check_desk.py`, which fails if they change.
- `node tools/test_versus.cjs` checks every number against the file and each suggested trade against the live prices.

## December 26 · draft prices and grades excluding draft capital

Draft → Board opens on Prices. Quarterback prices drop college passing, back prices drop draft age, and tight ends and receivers already in the NFL mix in the current draft price. Kenyon Sadiq moves $325 → $301 in Super Dynasty and $208 → $188 in Die Nasty. On the 2027 Super Dynasty board, Peter Clarke moves $53 → $24, CJ Carr $258 → $247 and Reed Harris $160 → $168.

Draft → Classes → Class strength opens on **Excluding draft capital**. Both the class average and the position ranks leave out the player’s own actual or projected NFL pick. Backs get half weight on rushing, full weight on receiving and full teammate credit. Both production measures account for age. In Super Dynasty, Isaac Brown moves from RB6 to RB2 by this grade behind Ahmad Hardy. His $150 price ranks fourth among backs. The grade does not set prices.

## December 26 · what builds each price

- **NFL players.** "What builds the $543" on the Overview starts from a typical player at his position who scores what he does, then adds his own age, draft pick, catches, games, this season against last, and the starting job, usage and draft estimate where they apply. KTC $ is the last line. MaxPF's `fit/ktc/price_steps.py` writes the steps in the weekly refresh and `tools/copy_redux.py` puts them in `ktc-redux/basis-*.json`. A player with fewer than four games, or a build without the file, has no chart.
- **Rookies and draft prices.** The same chart from a typical player at his pick, on a rookie's Overview and on everyone's Price tab. The steps come from the prospect model with the profiles. Both are drawn by `dynasty/breakdown.mjs`.
- **My picks.** "Where we differ from the rankings" lists the four 2027 rookies our price likes most and least against the pick each is ranked at, with the main reason. The record above it is the archived 2010–2025 study in `dynasty/differs.json`. It uses actual NFL picks and earlier tight end inputs. The 2027 prices below use projected picks and updated inputs. Keep the archive label until the full historical inputs for MaxPF’s `fit/ktc/rookie_classes/differs.py` are available for a new run.
- **Board.** Each 2027 rookie shows his ranking.

`node tools/test_breakdown.cjs` checks that every player's steps add up to his price. `test_season.cjs` and `test_usability.cjs` were out of date and now match the page.

## December 26 · tight ends priced on college production, published

Tight end prices now come from the pick and college production, like the other positions. They average the best and last seasons. Trey'Dez Green moves $293 → $321 in Super Dynasty and $199 → $219 in Die Nasty, Jamari Johnson $230 → $148 and $156 → $90. A tight end's College tab shows the average his price uses. The grade and top-12 odds still use the pick alone. The method and evidence are in the prospect model.

## December 26 · a receiver's last college season, published

Early receivers move by up to 30% for whether their last college season was their best, and a sudden jump at an older age is cut. Jeremiah Smith moves $777 → $900 in Super Dynasty and $711 → $822 in Die Nasty. The rule and evidence are in the prospect model.

## December 26 · starter check for college receivers, published

Prices follow the prospect model's new count of college games played. Ryan Coleman-Williams moves $450 → $445 in Super Dynasty and $411 → $406 in Die Nasty. No other player moves $1.

## December 25 · 10% rookie raise and fourth-round backs, published

Draft prices for every class and 2027 picks use a 10% raise, no receiver discount and a cut for backs taken around the fourth round. Among current players only those backs move. Land the prospect model first, then MaxPF, then this.

## December 25 · rookie correction moved into points, published

Trade PAR for rookies now includes the correction that used to sit in a separate dollar rate, so it rises about 16% in Super Dynasty and 19% in Die Nasty. Every price is unchanged. Land the prospect model change first.

## December 25 · every NFL season on player pages, published

The NFL seasons card stopped after a drafted player's sixth season. The rebuilt profiles carry his whole career. Season $ was rebuilt with `tools/earned.py`, so the added seasons count snap-only games like the first six do. 19 past seasons moved by $43 or less in Super Dynasty and ten blank ones became $0. No current price changes.

## December 25 · One rate for played seasons, published

Season $ pays a player's first NFL season at the same rate as later ones. It had used the draft forecast rate, 16% high in Super Dynasty and 19% in Die Nasty. Pairs with MaxPF `tools/typical.py`, so both must be merged before Tuesday's job. `dynasty/earned-*.json` was rebuilt. The 2026 split was recalculated from its own points and games. No price moves.

## December 25 · Late rookies and light college receiving, published

New `nfl-prospect-model/` and `ktc-redux/` files from the matching prospect model and MaxPF branches, plus one sentence each on the rookie rankings and rookie sheet. The full dashboard page also catches up with Wednesday's NFL prices.

## December 25 · Hit rates on Pick values, published

`#draft/values` has two charts from `dynasty/returns-{sf,1qb}.json`. MaxPF's `fit/ktc/rookie_classes/study.py` writes both files. Copy them after a rerun, since the weekly job leaves them alone and the page prints their date. KTC prices and the share that paid off follow the live quote. Only classes through 2021 count toward the rates.

The styles for this section and for Price gaps load with their own scripts, which keeps the shell under its size budget. Run `node tools/test_returns.cjs` with DESK_URL, AXE_PATH and optional RETURN_SHOTS.

## December 25 · Price gap chart, published

Price gaps replaces the rank curves on `#insights/positions` with one row per player. Notes under a name come from the weekly review in `ktc-redux/insights-*.json`. Position history is folded, and its charts draw when it opens.

KTC values (PR #51) are live. With accessibility checks on, the sort, draft and review suites fail on main too (axe 4 label rule on the Details and Remove buttons).

## December 24 · local RB efficiency candidate

Pair with MaxPF codex/ev-release and review the two rosters in its fit/ev/MOVERS.md before publishing. Regenerate with MaxPF tools/copy_redux.py and check with tools/check_desk.py. Only the next-season tank price labels in MaxPF latest changed. The simulations and picks are unchanged.

## December 24 · Typical-team season values, local

Review the paired MaxPF season-dollar comparison before publishing. Land MaxPF `codex/typical-team-seasons` first. The display through Week 15 uses the December 22 roster snapshot and December 24 rebuilt projections. NFL, Overview, comparison players and first-five rows all use the same undiscounted Season $. The manager-specific replay only appears under Evidence for completed starts. The price toggle still affects 2027 onward only.

The Tuesday job stages `maxpf/data/season-{sf,1qb}.json` and rebuilds `dynasty/earned-{sf,1qb}.json` from MaxPF public scoring totals and published game counts. The new profile ignores old replay dollars. Rerun `python3 -I tools/earned.py ../maxpf --copy` after a historical profile correction and omit `--copy` to verify. Keep all 2026 display data outside grading, research and pricing. Check `tools/test_profile_units.cjs` and `tools/test_season_value.cjs` with DESK_URL, AXE_PATH and optional SEASON_SHOTS.

## December 22 · Two Insights views, local

Review the buyer wording and updated study files in both branches together. The top 12 trailed on average but could have come out ahead. The other three receiver groups in Die Nasty stayed behind in the player checks. The January review should repeat the deletion and player checks before keeping these headlines.

Review Market and Your team with Colin. MaxPF `codex/insights-two-layers` goes first, followed by the matching hub change. [Weekly copy and checks](README.md#refresh-ownership) include the plan in the finder files. Repeat them after any newer roster release. Keep historical grades separate from low-confidence offers. Recheck the mature study in January.

## December 21 · display review, local

Land `codex/philosophy-sweep` in MaxPF and the prospect source before the hub. Redux and Players now use the same annual stream, later pick years and dollar scaling for quoted players and picks. The gap compares the market quote with the veteran curve. The calculator still checks its original package values. Past replay bars stay at face value and 2027 onward shows discounted dollars. Keep 2026 display-only.

The saved MaxPF rookie prices can round a dollar differently from Draft. Widen the source precision on a later export if exact dollar parity is needed. Preserve the dated snapshots. No workflow, staging or data changes in this pass.

## December 21 · expected rookies through 2031, published

Pair with the MaxPF update on `codex/future-drafts` before refreshing. MaxPF produces the future draft rows for the lineup only. Its existing copy step matches the standalone and Desk forecasts. No changes to tradable rights, lifetime totals, odds or the player board. Players and trades still use a round average to price 2029. For lineup fit the slot follows the original team. Teams → roster → Future drafts shows the extra lineup value from the five picks in each of 2030 and 2031. The rank comparison in `fit/ktc/futures/WINDOW.md` is in the sibling MaxPF worktree.

Use `node tools/test_draft_window.cjs` against a local Pages root with DESK_URL, AXE_PATH and SHOTS. It compares both Redux charts against the Desk and checks the lineup-only gains in both formats and themes at phone and desktop widths. Keep class, needs and offer charts with their respective on-demand pages to stay within the first-load budget.

## December 20 · 2029 picks, published

Pair with MaxPF's `codex/picks-2029` first, before the next refresh. Its publisher owns `maxpf/data/latest.json`. Its `tools/copy_redux.py` checks every priced right against that inventory. Both leagues now have 180 picks and two simulated draft orders. Players → Picks, Draft → Pick tiers, the trade sheet and Teams show the generic third draft. The finder requires a KTC quote and defaults to improving both lineups. Fifth rounds can be traded manually. The projected lineup counts 2029 rookies in 2029–31 only.

Run `tools/test_future_picks.cjs` against the hub root with DESK_URL, AXE_PATH and SHOTS for ownership, prices, trade examples, window timing and screenshots in each format and theme. See MaxPF's `fit/ktc/futures/RESULTS.md` for the team reconciliation. No player prices or odds changed.

### Saved selections on #38

Asset numbers can shift even with the same build date. Use the roster join key (owner, position, name) or the pick's year, round and original team for saved selections. Profile URLs already use public IDs. Old comparisons and pins with only row numbers reset. Older offers can reopen when the release, identity, ownership and prices still match.

Run `tools/test_asset_state.cjs` at DESK_URL to move the 2029 rights through the list without changing dates, reopen a comparison and counter, and check Back and pins. The price guide now loads on demand to keep the Desk within its first-load budget.

## December 20 · #37 follow-up

Land MaxPF #48 first. This includes the QB and medical follow-up in the reviewed research pair and the four-start check even in weeks without a job forecast. Every rostered player gets screened, including players outside the top gaps. Verify the standalone holds against the Desk and run tools/test_review_fixes.cjs for an empty finder and the scoring and confidence controls. No price or schedule change.

## December 20 · model versus market evidence

The Insights, Positions and Trades panels use the six paired MaxPF research exports. [Method and reproduction](https://github.com/colinpating/MaxPF/blob/master/fit/market/v2/CONFIDENCE.md). Keep all three study copy gates in sync. Review research after January scoring, outside weekly prices. The historical review list and individual holds have different purposes.

## December 20 · review a price gap before recommending a trade

Stage with the matching MaxPF model-flags release. Use its tools/copy_redux.py for both flag files and matching price and suggestion data. The public flags contain player IDs. The first view receives the same warnings in the small insights file. A mismatched review pauses recommendations. Compare flagged players manually and keep them out of suggested offers and roster examples. Run tools/check_desk.py and tools/test_flags.cjs on loopback after a copy. The second review distinguishes hard holds from evidence on the player sheet. Position-wide patterns never withhold by themselves. Keep the basis file and its audit digest paired. Show Colin the provisional QB and TE changes before publishing. Recheck both in January.

## December 20 team values and player history

Hub only, after the lifetime Desk. League → Teams values owned rights and bench players in full. Fit still calls the lineup engine. Multiply its discounted units by $37 once, before rounding. In individual season charts the discount is optional and only applies to forecasts.

The annual replay is a frozen join, separate from weekly pricing. Run `python3 -I tools/earned.py ../maxpf --copy` and then the same command without `--copy` when expanding the roster crosswalk or republishing approved replay data. Ship both earned JSONs. The last included season is 2025. Preserve negative amounts and missing years. Run `tools/test_teams.cjs` with the same preview settings as the other browser checks.

## December 20 lifetime Desk

After header sort and MaxPF’s lifetime trade and Desk updates, review the six frozen exports with tools/{trade,research,position}_study.py. Full career entry and next-season entry are separate historical cohorts. Keep the model, cash and market columns paired. These files stay outside weekly refresh. Current price and odds snapshots are unchanged.

## December 20 rookie age refresh

Local `codex/birthdates-desk` follows hub #30 and #31. Land the paired MaxPF board first. The December 20 prospect snapshot and December 18 roster replay belong together. No new scoring week. Becker is fifth at $440 SF and $400 in 1QB. In 1QB a possible third-round TE changes the simulation’s row count and resamples the isolated rookie table. Treat the small odds shifts as noise. If a weekly run lands first, regenerate the data and matching reports from the newer inputs. The profile check reads Smith’s gain from the class export and the draft check exercises a controlled tie.

## December 20 League and draft order

Local Phase 3 starts from hub 9ac6ad6. Land MaxPF's history exporter first. League reads the existing snapshots and keeps all three full tools linked. No rerun or price update. The weekly job already stages the MaxPF directory. See [League checks](README.md#season-and-draft-order) for current and archived browser cases.

## December 20 draft room

Local work from d49804e on `codex/parity-2`. Stage the two class JSON files with the dashboard, both boards and profiles at every prospect refresh. See [refresh ownership](README.md#refresh-ownership). Keep all full tools linked pending approval. Tests and entry points are in [Draft room](README.md#draft-room). Land the prospect builder before the hub. The MaxPF producer is unchanged.

## December 20 · player sheet parity

Local work from 9e6e74c. Keep the three full tools live through final approval. Read [refresh ownership](README.md#refresh-ownership) for the new paths to stage. Land the prospect and MaxPF producers before this consumer. The sheet has comparison navigation and a single-slot scenario. Full draft-room practice and the other parity phases remain separate. Test the player flows with [journeys](tools/test_profiles.cjs), [source comparisons](tools/test_profile_reference.cjs) and [edge cases](tools/test_profile_edges.cjs).

## December 20 release corrections

The December 18 roster and consensus run was replayed on December 20 with career payout prices for Colin’s selections. The matching source changes are MaxPF #41 and prospect #22. Land both before hub #27. The public snapshot reports remaining cash prizes separately from draft gains and the later production a return must cover. Five years of pick value includes 2032 for a 2028 pick. Lineup projections end in 2031.

Check both themes using [the review regression tests](tools/test_review.cjs) and [Desk](tools/test_desk.cjs). Keep the same refresh commands. The projects landing page remains out of scope. Its screen-reader suffix still describes a new tab.

## December 19 lineup ranks and system fonts

The local Desk and League windows rank 12 lineups each year against the same Redux basis. Current players, owned 2027–28 picks and replacement fill count. The sheet explains the gap to the sixth-best rival. The 2027 simulated probabilities are separate. Both 390 and 1280 checks compare every displayed rank with Redux. System styles are shared with the two standalone builds.

Land MaxPF and the prospect source before this hub change between refreshes. The standard trade copy carries the early-round RB warning exclusions in needs. The prospect build embeds public draft keys and the hosted dashboard checks for a later list. Rebuild both paired pages if changing office assets. Keep the hub front page independent.

## December 19 roster follow-up

The local Insights preview includes the same [lifetime leads](README.md#desk-research-leads) plus roster matches, close calls and two study summaries. Weekly roster data and the dated research update independently. Keep both league-specific name lists in sync with MaxPF and keep trade research anonymous. The public team names supersede the previous numbered labels in this handoff. No changes to the project index, non-football pages or schedules.

Land the paired MaxPF branch before this page, between scheduled runs. The existing refresh commands are sufficient. Update the old restriction on manager names in the trade task to allow the two approved display lists. Use the new Redux HTML for the standalone copy too.

## Dec 19 · Lifetime Insights

Local `codex/clear-insights` follows MaxPF `4756628`. [Desk research leads](README.md#desk-research-leads) compare estimated lifetime winnings for similarly priced choices. Keep the August 2026 exit fixed until the January review. Any newer payout must replace the corresponding part of the earlier market estimate. Review with Colin before publishing. The front page stays separate. The office test checks the catalog and follows its published football links through a loopback redirect.

## December 19 position history

Local `codex/positional-insights` adds [Position prices](dynasty/index.html#insights/positions) under Insights. Review the two source PRs first. Confirm the two aggregates with `python3 tools/position_study.py ../maxpf/fit/market/v2`. This is a December 18 study, independent of weekly player prices. The Projects cards now rebuild their links after a theme toggle, including with browser storage blocked. The two embedded dashboards changed only in the shared office script. Show Colin before publication.

## December 19 integration

Local `codex/publish-dec19` combines the football review rules with the reviewed Desk. The two producers regenerated the public snapshots. The reviewed trade aggregates match MaxPF byte for byte. The December 18 prices and odds are unchanged. The standings, historical odds and projected picks use roster labels. All current trade categories remain provisional because a first-season replay can understate a future pick's contribution.

Land MaxPF and the private prospect integration first, then this branch before the next scheduled run. The weekly job paths are in the [Desk guide](README.md#refresh-ownership). Both branches of the release check, browser tests at 390 and 1280, and automated accessibility checks passed locally. No changes to schedules or live pages.

## Dynasty Desk, December 19

Local review on `codex/desk5`. Pair the MaxPF and private prospect sources with this hub in a single gap between refreshes. The public snapshot relabels other teams by roster order in every view and in past MaxPF rows. No price, result or simulation inputs changed. The [release checks and update commands](README.md#dynasty-desk) cover all six sections and both standalone builds. No push, publication or workflow change.

The Wednesday trade task must stage `ktc-redux/lineup.js` and both `values-*.json` files along with its existing outputs. The prospect task still stages the page and two boards. Update private page documents once on approval. Source copies of the shared header and type rules should always match the hub.

The [research leads](README.md#desk-research-leads) use zero friction. The calculator keeps its 3% assumption. The paired trade study is a separate provisional replay of one season. No medium or high confidence rule qualified.

## December 19 · Desk metrics

Local `codex/desk-metrics` pairs the MaxPF export with the prospect dashboard. Stage the source changes and this snapshot together. The same six reports now supply RB flags and the blend display. Both slim boards, the legacy Redux page and the saved simulation are unchanged. See [refresh and browser checks](README.md#dynasty-desk). No deployment or workflow changes.

## December 19 · draft forecasts after NFL evidence

Local `codex/prospect-blend` follows the published hybrid. Pair the Week 14 Redux page and all six Desk reports with the same MaxPF update. The saved simulation and draft prices remain fixed. Only linked comparison prices change in MaxPF data. The rebuilt public prospect dashboard was byte-identical. Publish the MaxPF source before this copy.

## December 19 · annual transitions and career prices

Local `codex/longrun-final` pairs the four refreshed prospect datasets and both boards with the December 18 Week 14 Redux and Desk reports. Publish the prospect source and MaxPF first. The historical MaxPF simulation retains its original board and date. Only its linked tank figures use refreshed prices. Regenerate the paired copy if the source snapshot advances.

## December 19 · money-weighted Dynasty Desk

Local `codex/moneyweighted` includes main a04837e. Both prospect boards and the public dashboard were generated together. The December 18 Week 14 simulation and historical board units are preserved. MaxPF tools/copy_redux.py copied the new page and all six Desk reports and rejoined the sale annotations. Regenerating the two MaxPF Desk files produced identical bytes. Recheck the [paired copy procedure](README.md#dynasty-desk) before publishing if the snapshot advances. Land prospect and MaxPF before this checkout. No push or workflow change.

## Super Dynasty at 1.00 per TE catch · December 18, 2026

Local review, `codex/sf-te-2028-rules` in all three projects. Redux matches MaxPF `5db9b4f`. The prospect snapshot uses its companion branch, with the TE switch linked to the selected league. Publish all three together. The MaxPF simulation is still dated December 16. Only the linked SF player prices and ladder in the next-season sell list were updated. Die Nasty data is unchanged. Neither draft rollover nor the locked forecast scorer was released.

## Annual prospect pricing · December 18, 2026

Local `codex/prospect-par` prepares the [prospect board](nfl-prospect-model/index.html), [Redux](ktc-redux/index.html) and two later-value annotations in the [MaxPF snapshot](maxpf/data/latest.json). Nothing published. The December 16 simulation used the older draft order and stays dated to that run. December 18 Redux uses Week 14, December 16 rosters and December 17 market values. Both formats passed at 390 and 1280 px. Redux matches the engine HTML blob `1129c6d`. All 22 prospect datasets passed the export check with no additional rows or private inputs.

After approval update the source first, then MaxPF `6d232f1`, then this branch. Rebuild on fresh data. Preserve newer simulations and recheck the tank annotations. Coordinate any date and template overlap with rollover drafts MaxPF #27 and hub #17. Verify the deployed pages after release. No workflow changes.

## MaxPF · December 18, 2026

Local `codex/consistency-maxpf` from `ea108f6`. Land MaxPF `codex/consistency-method` (`73ad850`) first. Its `tools/refresh_tank_values.py` joined the December 17 Redux build to the December 16 run. Only the tank report's later values, related player fields and source date changed. If a newer simulation lands, preserve it and recheck its Redux date. No workflow change or deployment.

Both leagues passed the [snapshot checks](PLAN.md). History ends at the same timestamp, and all 24 simulated team rows match Redux. Index and MaxPF syntax, JSON, both league views, links and prospect tabs passed locally at 390 and 1280 px. Redux matched MaxPF HTML blob `49bf87d`. Verify the deployed page after approval.

## KTC Redux · December 17, 2026

- Veterans now use one aging method for every position, with a discount on low-value seasons (MaxPF `fit/ktc/one_method.py`). The page is a copy of MaxPF's `fit/ktc/current/index.html`, rebuilt December 17 on Week 14 data. Picks are unchanged. Evidence and how to go back: MaxPF `fit/ktc/README.md`.

## KTC Redux · December 16, 2026 (superseded snapshot)

- [MaxPF #17](https://github.com/colinpating/MaxPF/pull/17) separates the annual lineup index, discounted trade points and pre-trade championship odds. The optional [five-season simulator](https://github.com/colinpating/MaxPF/pull/16) remains experimental.
- The [KTC Redux page](https://colinpating.github.io/vibe-projects-hub/ktc-redux/) pairs December 9 roster and market values with the [December 16 MaxPF simulation](https://github.com/colinpating/vibe-projects-hub/blob/e9b7d493689191beab000b34fb7b4b98a6086622/maxpf/data/latest.json). The source and [hub #13](https://github.com/colinpating/vibe-projects-hub/pull/13) share HTML blob `953fde2`. Both formats passed at 390 and 1280 pixels and passed the Node trade checks. Rebuild from the latest inputs on the next refresh.

## Last checked 2026-12-13 (evening)

- **Baseline** · `main` with [#9](https://github.com/colinpating/vibe-projects-hub/pull/9) (MaxPF page explanation), merged right after [MaxPF #11](https://github.com/colinpating/MaxPF/pull/11) (`c285eb3`) on Colin's approval.
- **Refresh** · The **MaxPF page** workflow is dispatched after the merge so the numbers come from the merged engine. Check both leagues' current and next-season rows in [latest](maxpf/data/latest.json) for errors before calling the page current.
- **Checks on #9** · JavaScript syntax (index, MaxPF) and `data/projects.json` passed; the page loaded at phone and desktop widths with the new text, no overflow and no console errors (local server, checked-in snapshot).

## Rookie draft display · Dec 13, 2026

- Branch `codex/rookie-draft-consistency` pairs with [MaxPF #13](https://github.com/colinpating/MaxPF/pull/13). Merge the engine first, then this display, then run **MaxPF page**. The existing snapshot still loads, with the new percentages hidden until a refresh supplies `fav_if_available`. Leave the scheduled job unchanged.
- The keys in the unchanged league configuration are sorted to trigger the existing MaxPF page workflow on merge. No simulation settings changed.
- After refresh verify both leagues, the timestamp, first-round trade-back percentages and next-season results. Check phone and desktop layouts. No generated data was edited.

## Next handoff

Replace the relevant entry with the date, branch or PR, source and tested commits, affected page, checks run or skipped and next action. List any refresh or deployment still outstanding.

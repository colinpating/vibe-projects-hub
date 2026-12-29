# Auction Desk

Bid sheet, roster planner and keeper math for a 12-team keeper auction league: $150, 14 auction spots, then a 9-round snake. The lineup is QB, 2 RB, 3 receivers (WR or TE), flex, K and DEF. A point a catch, 3 for a passing touchdown. Free agents only after Weeks 4, 8 and 12.

The page is public. Keep the league's name, its site, owners and teams out of this folder. Sales appear by position rank and year, never by player. The draft workbooks stay outside Git.

## What we found

Prices are close to fair. Seven seasons, 2020 to 2026 (through Week 16), at equal budgets. Two setups price players: **sales** uses what was really paid in 2022–26, **rank** lets a roster buy any ranked player, kept or not, at the usual price of his rank. Points are lineup points a week.

| Claim | Evidence | Trust |
| --- | --- | --- |
| The replay matches the league | Its average team scored 114.0, 112.4 and 114.5 a week in 2024–26, against 117.7, 115.2 and 117.4 in the real standings. An extra point a week is worth 0.22 wins a season in both | High |
| Rank sets the price | Explains 92% of RB prices, 92% WR, 78% TE, 77% QB. The usual price misses an auction left out by $3 a player | High |
| No split of the budget wins by much | The best split gained 3.6 (rank) and 3.1 (sales) looking back. Rebuilt without the season it was scored on it gained nothing, ahead in 3 of 7. The best simple shape, picked the same way, lost 0.1, and the ten best averaged 0.1 | High |
| Backs and receivers are priced about evenly, with a lean to receivers | Receivers +0.8 at $12–23, 6 of 7 seasons, and +1.7 at $36–47, 5 of 7. Without the two best receivers +0.7 and +1.0. Within 0.3 elsewhere. In the five seasons with real prices +0.2 and +2.2 | Medium |
| One star back beats five at $10 to $19 | +1.4, 6 of 7. Two strong backs come within 0.4 | Medium |
| The flex is a receiver | 77% of weeks on the plan. Ahead of a back by 0.1 to 1.2 at every price tested up to $25, behind by 0.3 at $32 | Medium |
| Don't punt quarterback | $14 beat $3 by 1.5, 6 of 7, without Josh Allen. $9 to $20 are close | Medium |
| Josh Allen is the exception | 21.7 to 25.1 points a week seven years running, +3.5 over the plan at $24, ahead in all 7. Break-even is about $33 with a point a start and two more games lost to age and injury | High on the past, medium on 2027 |
| No steady tight end bargain | Within 0.7 of a receiver at the same price up to $9, usually behind. The top one beat the five receivers nearest in price by 4.3 in Kelce's 2020–22 and by 0.2 since | Medium |
| Three average keepers are worth 2.9 points | Real keepers against a matched buyer with none, 2022–26: 4.2 at usual prices, 1.6 at real ones. The average team holds 2.6 | Medium |
| A second kicker can wait | Byes began in Week 5 or later every year but 2020, so the Week 4 pickups cover them. Drafting one gained 0.0 in Codex's separate replay, not in `research/` | High |

Codex rebuilt 43 comparisons with its own code and draws, on the run before the last small fixes. The average difference was 0.1 points a week and the largest 0.3.

**One formula runs the page.** It starts from a fair market: how often each depth slot starts, times one value curve set so a dollar buys the same everywhere on a typical roster. Then it adds 57% of the differences fitted to 12,000 random rosters, the weight that best predicted seasons left out. The plan, the bids and the forecast all read that table, and `model.mjs` solves it exactly. The forecast treats the plan as an average split, because its edge didn't survive the blind test. Most to bid is the price where getting a player ties passing, if he's the last one left in his price range.

**Withdrawn or rejected**

- The first published version. It took its scoring from the league's written rules, which date from 2014 and give nothing for a catch. The replay averaged about 90 points a week and the real standings 115 to 118. The league does give a point a catch. "Buy the back from $24 to $35", a back at flex, two star backs and a $45 stop on Josh Allen all came from the old scoring.
- "The plan is worth a point a week." An earlier blind test shared price curves across seasons and didn't hold budgets equal. The strict version found nothing for the exact plan.
- A bid sheet that trusted the fitted formula in full. It had $32 receivers stopping at $23 and $35 backs going to $41. Its first version, a search that could get stuck, bid $12 for a $2 receiver.
- "Pay up for any top quarterback" and "look for a runner". The edge was Allen. Quarterbacks who ran a lot the year before did not beat their price.
- Three $16 tight ends, and a pile of $10 backs: artifacts of buying players who weren't there to buy.
- A second kicker in the snake (+0.7 at first): that model never let a team add one after Week 4.

## Prize money

About $25 a year for each extra point a week, and $22 to $27 with teams closer or further apart, calmer or wilder weeks, or a shorter season. The gap between teams comes from the real standings and the weekly swing from the replay. It assumes $3,000 is left in the championship pool, two divisions, a bye for division winners, and playoff rounds that are coin flips because rosters are redrafted every week.

## Files

- `index.html`, `app.mjs`, `auction.css`: the page. `model.mjs`: the roster math. `data.json`: everything it reads, written by `research/export.py`.
- `research/`: the study, one script per step, written by Claude and Codex and checked by both. `../tools/test_auction.mjs` checks the data and compares the roster math with plain enumeration.

## Next August

1. Add the season's final standings to `$AUCTION_WORK/standings.csv`: year, weeks, wins and points for each team, no names. `standings.py` holds the replay up against them. If the gap grows past about 5 points a week, a scoring rule has changed.
2. Put the new workbook in `$AUCTION_WORK/boards`, and add its year, sheet name and colors at the top of `research/boards.py`.
3. Update the ranks archive (`dynastyprocess/data`) in `$AUCTION_WORK/ranks` and the nflverse files in `$AUCTION_WORK/nfl`.
4. Run `bash auction/research/run.sh`. It takes about twelve minutes on two cores. `AUCTION_QUICK=1` is a one-minute trial that leaves `data.json` alone.
5. `node tools/test_auction.mjs`, then check the sentences on the Plan tab against the new `data.json`.

Week 16 of 2026 used projections for the Giants and Lions, whose player stats weren't out yet on December 28. Rerun after the season. Thirteen of the 123 season-weeks had no expert rankings, so lineups there use the latest earlier page.

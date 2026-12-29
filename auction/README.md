# Auction Desk

Bid sheet, roster planner and keeper math for a 12-team keeper auction league: $150, 14 auction spots, then a 9-round snake. The lineup is QB, 2 RB, 3 receivers (WR or TE), flex, K and DEF. No points for catches, 3 for a passing touchdown. Free agents only after Weeks 4, 8 and 12.

The page is public. Keep the league's name, its site, owners and teams out of this folder. Sales appear by position rank and year, never by player. The draft workbooks stay outside Git.

## What we found

Prices are close to fair. Seven seasons, 2020 to 2026 (through Week 16), at equal budgets. Two setups price players: **sales** uses what was really paid in 2023–26, **rank** lets a roster buy any ranked player, kept or not, at the usual price of his rank. Points are lineup points a week.

| Claim | Evidence | Trust |
| --- | --- | --- |
| Rank sets the price | Explains 93% of RB prices, 92% WR, 79% TE, 76% QB | High |
| No split of the budget wins by much | The best split gained 1.9 (rank) and 3.2 (sales) looking back. Rebuilt without the season it was scored on it lost 0.2, ahead in 4 of 7. The best simple shape, picked the same way, kept 0.4, and the ten best averaged 0.8 | High |
| From $24 to $35 buy the back | +2.9 against +1.6 for the receiver, 7 of 7 seasons. Without the two best backs he leads by 0.9, 5 of 7 | High on the past, medium on 2027 |
| One star back or two strong ones beat five at $10 to $19 | +1.5 and +1.4 against 0.0 | Medium |
| The flex is a back | About 80% of weeks. Ahead of a receiver at every price tested except $18 | Medium |
| Don't punt quarterback | $3 and $2 lost 0.3, $14 and $2 gained 1.3, $20 and $2 gained 1.2, without Josh Allen | Medium |
| Josh Allen is the exception | 21.7 to 25.0 points a week seven years running, +4.4 over the plan at $24. Break-even is about $45 with a point a start and two more games lost to age and injury | High on the past, medium on 2027 |
| No tight end discount | 0.3 to 0.5 behind a receiver at the same price up to $9. The gain above $15 is Kelce, 2020–22 | Medium |
| Three average keepers are worth 2.6 points | Real keepers against a matched buyer with none, 2023–26. The average team holds 2.65 | High |
| A second kicker can wait | Byes began in Week 5 or later every year but 2020, so the Week 4 pickups cover them. Drafting one gained 0.0 in Codex's separate replay, not in `research/` | High |

**One formula runs the page.** It starts from a fair market: how often each depth slot starts, times one value curve set so a dollar buys the same everywhere on a typical roster. Then it adds 48% of the differences fitted to 12,000 random rosters, the weight that best predicted seasons left out. The plan, the bids and the forecast all read that table, and `model.mjs` solves it exactly. The forecast treats the plan as an average split, because its edge didn't survive the blind test. Most to bid is the price where getting a player ties passing, if he's the last one left in his price range.

**Withdrawn or rejected**

- "The plan is worth a point a week." An earlier blind test shared price curves across seasons and didn't hold budgets equal. The strict version found nothing for the exact plan.
- A bid sheet that trusted the fitted formula in full. It had $32 receivers stopping at $23 and $35 backs going to $41. Its first version, a search that could get stuck, bid $12 for a $2 receiver.
- "Pay up for any top quarterback" and "look for a runner". The edge was Allen. Quarterbacks who ran a lot the year before did not beat their price.
- Three $16 tight ends, and a pile of $10 backs: artifacts of buying players who weren't there to buy.
- A second kicker in the snake (+0.7 at first): that model never let a team add one after Week 4.

## Prize money

About $32 a year for each extra point a week. It assumes $3,000 is left in the championship pool, two divisions, a bye for division winners, and playoff rounds that are coin flips because rosters are redrafted every week.

## Files

- `index.html`, `app.mjs`, `auction.css`: the page. `model.mjs`: the roster math. `data.json`: everything it reads, written by `research/export.py`.
- `research/`: the study, one script per step, written by Claude and Codex and checked by both. `../tools/test_auction.mjs` checks the data and compares the roster math with plain enumeration.

## Next August

1. Put the new workbook in `$AUCTION_WORK/boards`, and add its year, sheet name and colors at the top of `research/boards.py`.
2. Update the ranks archive (`dynastyprocess/data`) in `$AUCTION_WORK/ranks` and the nflverse files in `$AUCTION_WORK/nfl`.
3. Run `bash auction/research/run.sh`. It takes about eight minutes on two cores. `AUCTION_QUICK=1` is a one-minute trial that leaves `data.json` alone.
4. `node tools/test_auction.mjs`, then check the sentences on the Plan tab against the new `data.json`.

Week 16 of 2026 used projections for the Giants and Lions, whose player stats weren't out yet on December 28. Rerun after the season. Thirteen of the 123 season-weeks had no expert rankings, so lineups there use the latest earlier page.

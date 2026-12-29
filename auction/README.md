# Auction Desk

Bid sheet, roster planner and keeper math for a 12-team keeper auction league: $150, 14 auction spots, then a 9-round snake. The lineup is QB, 2 RB, 3 receivers (WR or TE), flex, K and DEF. No points for catches, 3 for a passing touchdown. Free agents only after Weeks 4, 8 and 12.

The page is public. Keep the league's name, its site, owners, teams and player-level prices out of this folder. The draft workbooks stay outside Git.

## What we found

Seven seasons, 2020 to 2026 (through Week 16). Two setups price players: **sales** uses what was really paid in 2023–26, **rank** lets a roster buy any ranked player, kept or not, at the usual price of his rank. Claude and Codex built separate engines and then tested each other's claims. Points are lineup points a week.

| Claim | Evidence | Trust |
| --- | --- | --- |
| Rank sets the price | Explains 93% of RB prices, 92% WR, 79% TE, 76% QB | High |
| From $24 to $35 buy the back | +3.0 against +1.7 for the receiver, 7 of 7 seasons. Still +2.6 without the two best backs. Codex: 7 of 7 in both setups | High |
| Two strong backs beat five at $10 to $19 | +1.2 against −0.1 for the even split. Codex: 7 of 7 (sales) and 5 of 7 (rank). They edged one star by 0.6 to 0.7, but in only 4 of 7 | High on the even split, medium on the star |
| The flex is a back | About 80% of weeks in the plan. An $8 back beat an $8 receiver in 7 of 7 (Codex, sales) | High |
| About $14 is enough at quarterback | +1.3 against −0.5 for two cheap ones, without Josh Allen. Against $20 it's a wash: Codex had $14 ahead by 0.5 in sales and behind by 0.3 in rank | Medium |
| Josh Allen is the exception | 21.7 to 25.0 points a week seven years running. With him in the pool a $21 quarterback gained 2.3 over a $2 one, without him 0.9, in both engines. Break-even was above $50. With a point a start and two more games lost to age and injury it's about $36 | High on the past, medium on 2027 |
| No tight end discount | About even with receivers up to $9. The gain above $15 is Kelce, 2020–22 | Medium |
| Three average keepers are worth 2 to 3 points | 2.8 from the formula, 2.2 from Codex's replay of real keepers | High |
| A second kicker can wait | Byes start in Week 5, so the Week 4 pickups cover it. Drafting one gained 0.0 | High |
| The plan beats a typical team | +2.4 (rank) and +3.7 (sales) looking back, 6 of 7 seasons in each. Picked blind, simple shapes gained about 1.0 (Codex 0.9 to 1.6) | The shape, yes. The exact dollars, no |

**Withdrawn or rejected**

- "Pay up for any top quarterback" and "look for a runner". The edge was Allen. At the same rank, quarterbacks who ran a lot the year before did not beat their price, and adding rushing made Codex's forecasts worse.
- "A $50 star always hurts." True on average, not every season. A $50 back is close to fair. A $50 receiver isn't.
- Plans tuned to the dollar. Without Allen they gained 0.0 to 0.9 blind and won 4 of 7 seasons.
- Three $16 tight ends, and a pile of $10 backs: artifacts of buying players who weren't there to buy.
- A second kicker in the snake (+0.7 at first): that model never let a team add one after Week 4.

## Prize money

About $30 a year for each extra point a week. It assumes $3,000 is left in the championship pool, two divisions, a bye for division winners, and playoff rounds that are coin flips because rosters are redrafted every week. Claude's estimate was $31 to $35 and Codex's $28.

## Files

- `index.html`, `app.mjs`, `auction.css`: the page. `model.mjs`: the roster math. `data.json`: everything it reads, written by `research/export.py`.
- `research/`: the study, one script per step. `../tools/test_auction.mjs` checks the data and the math (`node tools/test_auction.mjs`).

Most to bid is the price where owning a player ties the best roster you could build after his whole price tier is gone. The Draft room and Keepers forecasts count extra talent in full and the split of the money at a third (`trust` in `data.json`), because that's how much of the plan's gain survived the blind test.

## Next August

1. Put the new workbook in `$AUCTION_WORK/boards`, and add its year, sheet name and colors at the top of `research/boards.py`.
2. Update the ranks archive (`dynastyprocess/data`) and nflverse files in `$AUCTION_WORK`.
3. Run `bash auction/research/run.sh`. It takes about an hour on one core.
4. `node tools/test_auction.mjs`, then check the sentences on the Plan tab against the new `data.json`.

Week 16 of 2026 used projections for the Giants and Lions, whose player stats weren't out yet on December 28. Rerun after the season.

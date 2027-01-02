# Projects hub

A one-page index of Colin's projects, served by GitHub Pages at https://colinpating.github.io/vibe-projects-hub/.

## What it shows
- Projects grouped by subject (`group`), each group ordered by its latest change, with "Other" last
- Within a group, the most recently changed project first
- Each project's last-changed date, in yellow when it is under two weeks old
- Night mode only: deep blue background; Source Serif 4 for the heading and project titles, Source Sans 3 for the rest
- Dynasty Desk (`dynasty/`) and its football tools (`maxpf/`, `nfl-prospect-model/`) are one project among others and keep their own look; this front page does not use their shell

## Dynasty Desk shared navigation and styles

These apply only to the fantasy football pages, never to this front page. Edit only `office/office.css` and `office/office.js` here. The brand links back to this projects page. All destinations open in the current tab. Desk sections use a hash. All pages accept `?league=sf` or `?league=1qb`. Explicit links take priority over saved preferences. Scoped GitHub dates still fall back to the cached or catalog date.

For a design change, set `PROSPECT_ROOT` to the absolute path of the prospect checkout and run these commands from the hub. Substitute the real snapshot date, keeping the data date independent of styling changes.

```sh
python3 tools/office.py --sync --prospect-root "$PROSPECT_ROOT"
python3 -I "$PROSPECT_ROOT/tools/build_public.py" "$D3" "$PWD/nfl-prospect-model/index.html" "$SNAPSHOT"
python3 tools/office.py --prospect-root "$PROSPECT_ROOT"
python3 tools/check_desk.py
```

The prospect builder inlines the matching navigation assets. Commit those copies with the builder. Check the installed copy with `python3 tools/office.py --hub-only`. The old trade URL redirects into Desk and needs no separate build.

With a loopback preview running, run `node tools/test_office.cjs`, `node tools/test_desk.cjs` and `node tools/test_metrics.cjs`. Set `DESK_URL` to the base with a trailing slash. The office test also covers unavailable browser storage, missing GitHub metadata and system fonts. The football pages use system fonts. The Desk, metrics and position tests reject font downloads.

## Files
- `index.html` - page structure
- `styles.css` - colors, type and layout
- `app.js` - loads the projects, looks up their dates and renders the groups
- `data/projects.json` - the projects
- `nfl-prospect-model/` - a public copy of the NFL prospect model dashboard, built by `tools/build_public.py` in the
  private nfl-prospect-model repo
- `ktc-redux/` holds the Desk trade engine and weekly data. Its index only redirects old bookmarks to the corresponding Desk section.
- `maxpf/` - the MaxPF draft-order page; `.github/workflows/maxpf.yml` refreshes `maxpf/data/` every Tuesday (and on
  demand from the Actions tab) by running `tools/publish.py` from colinpating/MaxPF for the leagues in `maxpf/config.json`

## Add or edit a project
Add an object to `data/projects.json`:

```json
{
  "id": "unique-project-slug",
  "title": "Project name",
  "description": "One sentence on what it is.",
  "url": "https://your-project-url.example",
  "tags": ["tag-one", "tag-two"],
  "status": "active",
  "group": "Fantasy football",
  "updated": "2026-11-27",
  "repo": "colinpating/project-repo"
}
```

- `status`: `active`, `paused` or `archived`; paused and archived projects say so next to their date
- `group`: the heading it appears under (`Other` if left out)
- `updated`: the day it last changed, shown until GitHub answers
- `repo`: its GitHub repository; the page shows that repository's last commit date, looked up in the browser and cached
  for six hours, with `updated` as the fallback
- `path`: with `repo`, only commits to this folder count (for a project hosted inside this repo, like `nfl-prospect-model`)
- `paths`: like `path`, but the newest commit to any of these folders counts (for a page that reads data from other folders, like Dynasty Desk)
- `tags`: kept for reference; the page doesn't show them

## Local preview
The page fetches JSON, so serve the folder rather than opening the file:

```
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Dynasty Desk

Dynasty Desk is the single project entry for these two leagues. Use it for current prices and decisions. MaxPF supplies simulations and the trade engine. The prospect model supplies the rookie board and studies. Both original reports stay available from Desk and through existing bookmarks.

Open `dynasty/?league=sf#desk` or `dynasty/?league=1qb#draft/rookies`. The mobile header links to Insights above five bottom tabs. All six sections share the desktop navigation. The league and theme persist when storage is available. The former Redux trade URL opens Desk. Everything on Pages is public, including cpdodger's strategy. Colin approved Sleeper team and owner display names for Super Dynasty and Die Nasty only. Team names follow roster order, including historical odds. All other leagues in the trade study remain anonymous.

| View | Data loaded as needed |
| --- | --- |
| Desk | One league's MaxPF summary, trade values and insights. The watchlist uses reviewed price gaps, no listed status and at least $37 of model value. A player to check must add at least one gross lineup point. This is a display filter. |
| Players | The same files, including unresolved price reviews, the RB cautions and up to four prior KTC quotes. Current model estimates include the years-six-and-later adjustment. |
| Trades | Calculator and one-for-ones share the lineup and pricing engine with [Packages](dynasty/index.html#trades/packages). [Recent](dynasty/index.html#trades/recent) reprices each league’s trades. Research uses its separate anonymous study. |
| Draft | Owned picks, availability and trade-back odds, rookie roster effects, model validation, historical and projected boards, class depth, consensus and player profiles. |
| League | Full MaxPF snapshot on demand, including removal scenarios and waiver effects. History loads separately for pick, playoff and title trends. Desk and League rank all 12 lineups for each season. A team sheet compares that lineup with its sixth-best rival. MaxPF simulates odds separately. |
| Insights | [Market](dynasty/index.html#insights) keeps the dated league evidence and [Position prices](dynasty/index.html#insights/positions). [Your team](dynasty/index.html#insights/team) uses the weekly finder and portfolio, including model-risk exclusions. |

Use the weekly review in MaxPF before calling a market gap a trading opportunity. Suspected model flaws and missing information appear under “Check model” on the Desk. Manual comparisons stay available. Suggested trades and roster matches omit both flagged names and flagged alternatives. Player identity and the same review digest must match across files. Run `node tools/test_flags.cjs` on the loopback preview with DESK_URL, AXE_PATH and optionally SHOTS.

### Trades

Packages checks one-for-twos, two-for-ones and two-for-twos against both adjusted KTC limits and both lineups. The base ranking uses five-year lineup gain. Each exchange groups one partner and the highest KTC asset on each side. Filters apply before grouping. The prize simulation and one-year resale are independent checks. Choose **All three** to require at least $1 for each manager in each scenario. Open any variant in the calculator to edit or counter it.

Recent keeps current rosters fixed except for the assets in the selected trade. It shows the projected change for each manager, marks subsequent moves and withholds a verdict on any incomplete exchange. Use `node tools/test_packages.cjs` with the local DESK_URL to check both leagues and the old bookmarks.

### Refresh ownership

| Paths | Producer |
| --- | --- |
| `maxpf/data/{desk-sf,desk-1qb,latest,history}.json` | The existing Tuesday Action runs MaxPF's publisher. Keep the two-league allowlist in `maxpf/desk.json` alongside the unchanged config. |
| `maxpf/data/season-{sf,1qb}.json` and `dynasty/earned-{sf,1qb}.json` | Tuesday MaxPF supplies the display-only split and optional manager evidence. The same job runs `tools/earned.py` for typical-team history through 2025. Keep these separate from Insights outcomes. |
| `ktc-redux/{lineup.js,finder.js}` and `{values,basis,insights,needs,trades,flags}-{sf,1qb}.json` | Wednesday MaxPF trade refresh and copy. Needs also supplies replacement levels, blend prices and draft keys for hidden RB warnings to Prospects. |
| `nfl-prospect-model/{index.html,board-sf.json,board-1qb.json,classes-sf.json,classes-1qb.json,profiles/}` | Wednesday prospect public builder. Release the full set with the matching prices and stats below. |
| `dynasty/resale-play-data.mjs` | The same Wednesday copy, from the prices it just wrote. |
| `dynasty/positional-*.json` | Reviewed aggregate studies from MaxPF. Copy and verify as described below. |
| `dynasty/trades-*.json`, `dynasty/research-*.json` | Separate reviewed studies. Keep their own dates. |

A Tuesday simulation can arrive before Wednesday prices. Keep the League results dated. Pause links and comparisons that require matching rosters. The finder and watchlist also require roster and market dates less than a week apart. The original MaxPF report shows the prices at simulation time as **Run $**. Draft uses current verified prices.

#### Wednesday release

1. Rebuild the prospect data and keep its intermediate files. In MaxPF follow the [rookie refresh and weekly review](https://github.com/colinpating/MaxPF/blob/master/tools/ROOKIE_SYNC.md). Confirm the source lists, annual values, 60 slot prices per league and roster run before copying anything.
2. From the hub, use Bash with the paths below. Set `D3` to the full D3 7.9.0 bundle (SHA-256 starts with `f2094bbf`) and `SNAPSHOT` to the actual prospect data date. The prospect builder reads the **new** MaxPF reports directly, so the embedded prices match the release even offline. Build the boards before the copier checks them. The college command includes scouting. If intermediate files live elsewhere pass `--work` to the pick value command.
3. Review the complete diff and release it together. The copy also rebuilds the resale scenarios and stamps the Desk page. The scoped check verifies the boards, slot prices and embedded quotes even during the Tuesday roster gap. It cannot approve a new board with stale prices.

```bash
set -euo pipefail
HUB="$PWD"
export MAXPF_ROOT="${MAXPF_ROOT:-$HUB/../MaxPF}"
export PROSPECT_ROOT="${PROSPECT_ROOT:-$HUB/../NFL-prospect-model}"
python3 -I "$PROSPECT_ROOT/tools/build_public.py" "$D3" "$HUB/nfl-prospect-model/index.html" "$SNAPSHOT" \
  --reports "$MAXPF_ROOT/fit/ktc/current/desk"
python3 -I tools/production.py --college "$PROSPECT_ROOT/data/espn"
python3 -I tools/pick_values.py "$PROSPECT_ROOT"
python3 -I "$MAXPF_ROOT/tools/copy_redux.py" "$HUB"
python3 -I tools/check_desk.py --prospects-only
python3 -I tools/check_desk.py
git add -- nfl-prospect-model/{index.html,board-{sf,1qb}.json,classes-{sf,1qb}.json,profiles/} \
  dynasty/stats/{college-*,pick-values-*}.json dynasty/{index.html,resale-play-data.mjs} \
  ktc-redux/{lineup,finder}.js ktc-redux/{flags,insights,needs,trades,values,basis}-{sf,1qb}.json maxpf/data/latest.json
```

For a trade-only refresh, build the dashboard with the unchanged prospect date and new reports, then copy and check. The college and pick scenario steps can be skipped when their inputs are unchanged. Keep model inputs and history in their source repositories.

The full check compares the release digests, public field selections, rosters, rights, timestamps and calculations. Budgets include 185 KB raw for the shell with the D3 subset and 78 KB gzip for its files plus the three first-view data files. No bundler runs on Pages. The vendored charts use D3 7.9. Regenerate the subset and its licenses with `node tools/chart_vendor.cjs` where D3 and esbuild are installed. Serve the hub over loopback for browser checks. Also run `node tools/test_review.cjs` for history, full-tool links, archived deals, mobile tables and navigation hit tests. Set `DESK_THEME=light` for the second pass of `node tools/test_desk.cjs`. Set AXE_PATH to a local axe-core script for automated accessibility checks and DESK_SHOTS to an external directory for captures.

### Season and draft order

Open `#league/removals` to compare the prize and pick effects of one removal, a group or skipping waivers. Results are paired against keeping the roster in the same simulated seasons. Run `node tools/test_removals.cjs` for both leagues.

Open `#league` for next season or `#league/standings` for the current season. The original slot follows the team's finish even when it sold its first. `#league/order/now/grid` and `#league/order/next/grid` show the two draft distributions. Use the team selector for exact odds or arrow across a row. Read `#league/about` for roster dates, rules and the model's historical checks. The League module reads the saved results only. A missed release disables links to mismatched lineups and prices.

Sort next season by **Starter PF** for the points that decide matchups or **MaxPF** for the best legal lineup each week in hindsight. Both pages show regular-season averages per week beneath each projected total. When `next.learn_starters` is true, managers adjust their pregame choices using earlier results in each simulated season. Older runs without `next.rows[].starter_pf` keep the MaxPF-only view.

Tap a team in Dynasty Desk for its middle 80% MaxPF range and **Draft impact**, or choose a team under Next season on the original MaxPF page. The comparison replays the same seasons with waivers and removes the incoming class from every team. The difference measures the net points from picks after replacing other players. Starter PF can fall if a rookie starts ahead of a better scorer. Both reports [read the saved comparison](dynasty/scoring.mjs) and omit the split on older runs or when no board was available.

Both reports use the saved simulation notes for roster and waiver assumptions. Draft availability distinguishes runs that adjust opponents’ rankings for projected NFL draft position using `now.board.nfl_adjusted`.

The weekly publisher appends playoff and title probabilities to the existing four history values (mean slot, top three, first and projected MaxPF). Each run carries a season. A missing value creates a gap. For the initial backfill, both leagues matched by ID, roster position, timestamp and all four values at each of 13 dates. Title odds first appeared December 12. The old MaxPF chart still reads the first value.

Serve the hub locally. Set `DESK_URL` to the root with a trailing slash, `AXE_PATH` to a local axe-core script and optionally `SEASON_SHOTS` to a directory outside this repo. Run `node tools/test_season.cjs` for both formats, themes and widths. Run `node tools/test_season_edges.cjs` from a clone containing 994103e, 8f6f310 and 1baf201 for the archived live races and missing-data cases. Neither test starts a simulation.

### Draft room

Open `#draft/odds` for every owned pick. Availability and selection are shares of all simulated drafts. Trade-back odds condition on the favorite reaching that pick. `#draft/odds/fit` adds each rookie alone to a league without rookies. Current prices come from the verified board by player and position. A missing match shows a dash. When fresh odds precede the next trade refresh, both tables use only the simulation’s saved Run $ and omit player links. Failed or conflicting runs link to the original report.

`#draft/research` compares held-out position grades with NFL results and links each group to individual profiles. Expand the full studies to load the existing public dashboard on demand. Run `node tools/test_desk_integration.cjs` for these routes, including failed refreshes, league switching and historical charts.

My picks shows a shortlist assuming consensus order. Tap a pick to see slot odds and follow it to the availability simulation for that right. Picks in the following draft link to their own slot distribution. A 2027 pick price averages simulated selections after the NFL draft. A manager targeting a specific player may value the right differently, even with a certain slot.

`#draft/rookies` ranks by draft payout. The rank chart changes units without reordering. The compact order breaks ties by earlier NFL pick. Detailed preserves the dashboard comparison order, which breaks identical prices by higher legacy projection. `#draft/classes` compares complete price groups and legacy production separately. Its view selector opens consensus, position tables, age charts, strength by year or the filterable `#draft/explorer`. Cohorts after 2027 have college information only. Model payouts are distinct from legacy fantasy points and NFL results so far.

**Draft → Board → Stacked ranks** puts five consecutive classes in one position ranking. The [QB stack](dynasty/?league=sf#draft/rookies/stack/QB/2027) starts with 2023–27. Choose 2022–26 for five completed drafts. The newest class is highlighted. Filtering to that class keeps the original ranks. A player’s class label also shows his rank within that year. Tap his name for his college record.

The default uses the same five-year production grade with each player’s actual or projected NFL pick as the Board’s With pick rank. For tight ends this grade uses draft position alone. Without NFL pick uses the scouting grade and keeps teammate credit. Both use a common fit across years, preserve ties and skip missing grades. Neither uses actual NFL results to order the players. These are grade points. Use Prices for lifetime dollars.

The class files load on demand for one format. Both use the profile revision and IDs. The reader checks the 2027 price list and mock ordering against the smaller board. The explorer exports only the filtered public columns, with snapshot and scoring format. No source ballots or private charting rows are used.

With a local server and `DESK_URL` set to the site root including its trailing slash, run `node tools/test_draft_reference.cjs` against the standalone dashboard and `node tools/test_draft.cjs` in each theme (`DESK_THEME=dark` and `DESK_THEME=light`). Set `AXE_PATH` for accessibility checks and `DRAFT_SHOTS` for captures.

### Player research

Start from a player, an offer or the 2027 board. All prospects also searches older classes. The phone sheet opens one player at a time, with more space for the age plot and season table on desktop. Use the season selector or arrow keys for exact values. A comparison opens a new history entry. Changing views replaces that entry. For example, `dynasty/?league=sf#trades/profile/d2025-6/college` opens Ashton Jeanty's production. The URL carries no offer. Browser history carries the offer, selection and scroll locally. Restore requires the same league, build, run and current ownership.

The on-demand index keys drafted players by class and overall pick. Board players use projected class, position and a normalized name independent of school and rank. Roster identities use public player IDs. Where a pick is unknown, only an unambiguous position, entry year and normalized name can link a record. Separate NFL-only sheets cover unmatched players. Each pick key includes league, year, round and original roster. The owner is checked independently. Review any class or name changes before rollover. The index revision must match the class and chart files. Dates differ between the prospect and roster runs and are shown independently.

Prices come straight from the existing annual values, approved board estimates and current blends. Quotes are KTC points. Earlier quotes stay dated. No earlier model price is inferred. Historical projections, contribution scores and hit rates remain separate from payout points and do not reprice an asset.

In the College and NFL tabs, **Season totals** shows the box scores. **Points by source** switches among season points, points per game and share of scoring. RB college rates also follow the chart’s schedule and games setting per 100 plays. Expand a year for the points from each stat. The college points use half-PPR on FBS vs. FBS games. The NFL tables use the selected league’s published points. Other includes two-point plays, fumbles, occasional passes, weekly floors and differences between nflverse and the league log. Missing values stay blank or show a dash.

The [paired release](#refresh-ownership) refreshes the extra college columns from the same ESPN player boxes and team information used for the prospect build. The generator needs pandas and pyarrow. It checks name, school, season, shared stats and athlete identity and reports conflicts for review. Keep the source boxes outside the hub.

The college command also builds the QB, WR and TE scouting charts. To rebuild just these charts from the installed prospect snapshot, run `python3 -I tools/scouting.py`. The prospect exporter supplies the RB series. The check compares all four against the matching profile revision. The season charts show age-adjusted inputs. Draft Board and College both use the five-year grades from the league’s class file.

**Draft → Board → Excluding draft capital** shows the top 12 by grade in both leagues. Each position opens By age. By rank compares each spot with the median, middle half and 90th percentile in other completed drafts from 2008–26. Tap or drag across the line or use arrow keys to inspect players. By age overlays the same leaders’ qualifying college seasons for a single position. The combined board offers rank only because the positions use different production units. The readout opens College. A profile link keeps a player outside the top 12 or without qualifying seasons visible on By rank.

**Typical rank** places the scouting grade in each other completed draft at the same position, then takes the median. Tied grades share a rank. **Rank gaps** compares scouting, grade with the pick, draft price and rookie consensus within each position. Consensus is renumbered among matched graded players after excluding later classes. Missing ranks stay blank and are ignored in the spread.

**Value by NFL pick** runs the prospect model at six known selections with the player's college record, age and available pre-draft rankings held fixed. Use the same offline build and working files as the public export. Pass `--work` if the intermediate directory is outside the checkout. The generator excludes scenario rows from training and checks every unmodified price against the league's class file. The profile loads only rounded scenario dollars for its selected league and revision. These are display-only draft estimates. They never enter player prices, NFL blends or trades. Before 2027, some WR and RB adjustments could give a later pick a higher price. The chart flags those reversals and preserves the original formulas.

The NFL history comes from the same nflverse players and weekly parquet files as the annual point totals. Use `python3 -I tools/production.py --nfl "$RAW_STATS"` to rebuild it. The existing weekly `tools/earned.py --copy` step also refreshes `maxpf/data/production.json` when the week changes. A delayed file or an in-progress week leaves that split unavailable. Use `--nfl "$RAW_STATS" --current` to rebuild only the active season from local files.

For browser checks set DESK_URL to the local Pages base including its trailing slash. AXE_PATH and PROFILE_SHOTS are optional. Both themes run by default. To split longer runs set DESK_THEME to dark or light.

```sh
node tools/test_profile_reference.cjs
node tools/test_profiles.cjs
node tools/test_profile_edges.cjs
node tools/test_production.cjs
node tools/test_scouting.cjs
node tools/test_pick_values.cjs
```

### Trades that happened

Use the public aggregates from MaxPF `58acb4a`. From the hub, point STUDY at the reviewed `fit/market/v2` directory. The digest allowlist requires fresh review before a study update. Never copy raw trade files.

```bash
python3 -I tools/trade_study.py "$STUDY" --copy
python3 -I tools/trade_study.py "$STUDY"
python3 -I tools/check_desk.py
```

Each side receives the listed assets. The signed margin is the first side's simulated extra prizes less the second side's in the first full season. This horizon favors immediate contributors. The anonymized examples are rounded. All categories are provisional.

## Desk research leads

Insights pairs `dynasty/research-{sf,1qb}.json` with `dynasty/mature-{sf,1qb}.json`. The mature comparison observes at least five seasons. The market is DynastyProcess, with prices within 5% on the same board. Count discounted prize contributions through 2025 and the midpoint of the two August 2026 estimates for remaining value. Check the market alone. The Full study sheet inside Evidence also keeps the earlier full-period, Desk-only close. Historical confidence compares the two group prices with earned prizes alone. The trade test separately asks what happened when the model favored the named direction and the market disagreed. All offer examples have low confidence. No historical margin changes a price.

Market compares KTC with its usual quote at each player’s Desk price. Each league has one receiver card. The Super Dynasty headline averages that gap in dollars for WR13–24 and pairs it with the same tier on its own 2021 board. The pooled result for WRs outside the top 12 has a different comparison group. Rank cards by group confidence and then absolute career difference per purchase. Low and unresolved groups start collapsed. Earlier estimates without the full checks stay in a reference table. Historical grades stay fixed between study reviews.

Read the receiver table from the buyer’s side. Extra or less compares today’s asking price with the usual KTC price at the same Desk forecast. Over or under compares the historical cost with prizes earned through 2025. Better or worse compares career prizes after cost with players at similar prices outside that rank group. Picks were excluded from those comparisons. Before revising the headline, check both the player ranges and the results after removing one and three influential players.

Your team loads the plan in the two Wednesday finder files. The MaxPF generator ranks priced players and picks, finds the best three-year stretch, checks individual premiums and discounts, and chooses up to three independent swaps. Both the scaled market price and the premium over the usual quote must support each named sell inquiry or target. The Desk excludes review holds, provisional QB roles, flagged RBs and listed statuses. Each link opens the same-tab calculator. The release check verifies current ownership, offers and prices. A mismatched snapshot pauses the plan and leaves Market available. No separate job or hand-maintained player list is needed.

Review MaxPF’s `fit/market/v2/EXPLICIT.md` and four exports before updating the approved digests in `tools/research_study.py`. With `MAXPF` pointing to the paired worktree, run these from the hub.

```sh
python3 "$MAXPF/fit/market/v2/export_leads.py" --check
python3 -I tools/research_study.py "$MAXPF/fit/market/v2" --copy
python3 -I tools/research_study.py "$MAXPF/fit/market/v2"
python3 -I tools/check_desk.py
```

The copy command also stamps `dynasty/index.html` with a content hash of the Market code, stylesheet and four reviewed exports. For code-only changes run `python3 -I tools/research_study.py --copy` against the installed studies. Commit the generated index with the change. The Desk check rejects an out-of-date stamp. The shell uses that version for the Market module imports, stylesheet and JSON requests. Weekly roster and price files still revalidate on load and keep their independent release checks. No new Wednesday staging paths.

Repeat the browser checks above and run `node tools/test_explicit.cjs` against the same DESK_URL. The Desk checks cover the cards, arithmetic, grades, evidence and links to the trade calculator. Keep review dates fixed until the next study.

### Position history

The December 18 snapshot loads on demand under Insights. Rule selection applies to every model and realized point. The archive uses generic pick slots and includes a separate check against published prices. The 95% bands vary roster composition. Keep this descriptive view separate from trade grades.

Review MaxPF’s `fit/market/v2/POSITION-REVIEW.md` and the aggregate exports before updating the digests in `tools/position_study.py`. Run these from the hub, using the corresponding source worktree. The regular Desk check also validates the installed copies without a sibling checkout.

```sh
python3 tools/position_study.py ../maxpf/fit/market/v2 --copy
python3 tools/position_study.py ../maxpf/fit/market/v2
python3 tools/check_desk.py
node tools/test_positions.cjs
```

The browser check takes the same DESK_URL, and AXE_PATH as the Desk test. POS_SHOTS optionally saves the 390 and 1280 px screenshots. Check both scoring scenarios, both formats, both themes and the return to Insights.

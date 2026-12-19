# Projects hub

A one-page index of Colin's projects, served by GitHub Pages at https://colinpating.github.io/vibe-projects-hub/.

## What it shows
- Projects grouped by subject (`group`), fantasy football first and "Other" last
- Within a group, the most recently changed project first
- Each project's scoped last-change date, in gold when it is under two weeks old
- A dark, shared front office with a persistent league selector, Barlow Condensed headings and IBM Plex Sans tables

## Shared navigation and styles

Edit only `office/office.css` and `office/office.js` here. The brand returns to Projects. All destinations open in the current tab. Desk routes carry the league in the hash. Other pages use `?league=sf` or `?league=1qb`. Explicit links take priority over saved preferences. Scoped GitHub dates still fall back to the cached or catalog date. Fantasy project summaries in `app.js` describe how each tool fits into the front office.

For a design change, use sibling checkouts and run these commands from the hub. Substitute the real snapshot date, keeping the data date independent of styling changes.

```sh
python3 tools/office.py --sync
k=../maxpf/fit/ktc
python3 -I "$k/page/build.py" "$k/current/roster_titles.json" "$k/current/index.html"
python3 -I ../maxpf/tools/copy_redux.py "$PWD"
python3 -I ../nfl-prospect-model/tools/build_public.py "$D3" "$PWD/nfl-prospect-model/index.html" "$SNAPSHOT"
python3 tools/office.py
python3 tools/check_desk.py
```

The two source repos keep byte-identical local copies for standalone builds. Commit those copies with their respective builders. Coordinate the two sources and the paired hub before another refresh. Routine data updates use their normal commands. The two builders inline their local assets. The copy step and public builder reject a mismatch with the destination hub. The hub-only check is `python3 tools/office.py --hub-only`.

With a loopback preview running, run `node tools/test_office.cjs`, `node tools/test_desk.cjs` and `node tools/test_metrics.cjs`. Set `DESK_URL` to the base with a trailing slash. The office test also covers unavailable browser storage, missing GitHub metadata and system fonts. The metrics test accepts `FONT_DIR` pointing to a local cache of the three WOFF2 files named in the stylesheet.

## Files
- `index.html` - page structure
- `styles.css` - colors, type and layout
- `app.js` - loads the projects, looks up their dates and renders the groups
- `data/projects.json` - the projects
- `nfl-prospect-model/` - a public copy of the NFL prospect model dashboard, built by `tools/build_public.py` in the
  private nfl-prospect-model repo
- `ktc-redux/` - KTC Redux, the dynasty trade check: a copy of the page built by `fit/ktc/refresh.sh` in colinpating/MaxPF
  (`fit/ktc/current/index.html`), copied here by the weekly trade-check refresh on Wednesday mornings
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
- `tags`: kept for reference; the page doesn't show them

## Local preview
The page fetches JSON, so serve the folder rather than opening the file:

```
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Dynasty Desk

The source exports in `codex/desk-metrics` preserve the existing file list.
Copy the paired MaxPF reports first for the initial build. Each report
includes per-league RB cautions. Needs carries the live replacement levels
and current blend prices by NFL class and overall pick. The public prospect
builder includes a dated copy with its own RB classifications. Over HTTP
the dashboard also checks the subsequent Wednesday Needs reports, keeping
the old date if new prices cannot be read. Older fantasy comparisons are
under Legacy. Trade PAR, payout points and dollars are separate units.

Run `node tools/test_metrics.cjs` against the local preview in addition to
the Desk checks. Set `METRIC_SCREENSHOTS` to a directory outside the hub
to save both widths. The checks cover repeat league changes, TE prices,
draft and current values, the three rounds, flag membership and links.

Open `dynasty/#/sf/insights` or `dynasty/#/1qb/draft/6`. The league and tab
are in the link. Only the preferred league is saved locally. All views,
including cpdodger's roster strategy, are public by owner choice.
The three original tools accept `?league=sf` or `?league=1qb` and link back.

Each tab reads the selected league's MaxPF summary and one other file.
The schema version is 1. Serve paths relative to this project. Keep the
three producers in sync without changing their schedules.

| Files per league | Owner and timing | Data and raw size limit |
| --- | --- | --- |
| maxpf/data/desk-*.json | MaxPF tools/publish.py, existing Tuesday job | Run and attempt times, odds, format, owned rights, fixed vs projected, 10 KB |
| ktc-redux/insights-*.json | MaxPF fit/ktc/refresh.sh, Wednesday | Model and price dates, leading need, example swap, observed QB and pick gaps, 12 KB |
| ktc-redux/needs-*.json | Same Redux build | Upgrade points, partners, depth, qualifying swaps by window, 30 KB |
| ktc-redux/trades-*.json | Same Redux build | Adjusted costs, seller floor, price gaps and both lineup changes, 120 KB |
| nfl-prospect-model/board-*.json | Public prospect builder on publication | Class, snapshot and consensus dates, ranked public triples, 20 KB |

In the MaxPF checkout, use `python3 -I tools/copy_redux.py ../vibe-projects-hub`
after the weekly build. This copies the legacy page, its six reports and
matching tank price labels. The public prospect builder writes the dashboard
and two boards directly here. Never copy raw source data. Serve the dated
outlook and current picks while waiting for Redux. Pause personal comparisons
when the roster run differs or prices are a week apart. A dated market
snapshot can stand alone for eight days. The draft flags a week-old mismatch.
The hub keeps the original config unchanged. The existing Tuesday action
reads `maxpf/desk.json` from the same folder through the updated publisher.
Do not drop this file. It restricts publishing to the two approved leagues.
The hub card's date follows changes to the shell. Each tab shows data dates.

After the prospect build use `python3 tools/check_desk.py --prospects-only`
and include both board files with the dashboard, even during the Tuesday
to Wednesday gap.

Run `python3 tools/check_desk.py` on a paired release. It checks the public
assets, embedded rows, odds, rights, price arithmetic and cold-load budgets
(75 KB raw shell and 75 KB compressed with the first two files). Also run
the syntax checks in AGENTS.md. With Playwright and Chromium installed,
serve the hub as described above and run `node tools/test_desk.cjs`.
It uses local files, stubs external fonts and GitHub metadata, and tests
390 and 1280 pixels. The full historical tools load on explicit navigation.

## Desk research leads

The Insights page reads `dynasty/research-{sf,1qb}.json` separately for All insights and Market. Keep these study dates independent of weekly roster refreshes. The data are optional, so an unavailable research feed leaves the existing Desk usable. The study covers DynastyProcess quotes and simulated payouts. No verified trading claim qualified.

The checked-in data come from MaxPF `481903f`, under `fit/market/v2/no_cost`. The owner removed trading costs after reviewing the original research. Keep the disclosure and the study flag together. The separate offer calculator still uses its existing allowance. With those reviewed aggregates and the hub as working directory, run `python3 "$MAXPF/fit/market/v2/export_leads.py" "$PWD"`. Then run `python3 tools/check_desk.py` and the three browser checks above. The tests compare each lead and its player range with the generated payload, and check that Roster hides this material. Do not roll review dates forward until another study is complete.

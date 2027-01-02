# Projects hub release map

Use [README.md](README.md#refresh-ownership) for the paired board, price and stats release and [HANDOFF.md](HANDOFF.md) for the latest checkpoint.

| Change | Source of truth | Verify before reporting it live |
| --- | --- | --- |
| Project index | [Project list](data/projects.json), [renderer](app.js) and [styles](styles.css) | Check the group, destination, fallback date and path-specific commit date. The browser caches dates for six hours. |
| Dynasty Desk | [Main application](dynasty/app.js), [League](dynasty/season.mjs) and [Draft](dynasty/picks.mjs) | Keep a single project card. Compare both formats with the original reports at phone and desktop widths. Use current board prices alongside dated simulations. |
| Original MaxPF report | [Page](maxpf/index.html) and [renderer](maxpf/maxpf.js) | Check existing URLs, saved run prices and links back to the current Desk board. |
| MaxPF numbers | [Workflow](.github/workflows/maxpf.yml) runs the default branch of MaxPF with [hub settings](maxpf/config.json). | Inspect [latest](maxpf/data/latest.json) and [history](maxpf/data/history.json). Check errors, simulation dates and each tank report’s `ktc_asof` separately. MaxPF’s `tools/refresh_tank_values.py` can rejoin later-season values when the simulation matches. |
| NFL prospect dashboard | Public snapshot from the prospect project's `tools/build_public.py` | Check the snapshot date, tabs, board and embedded datasets. Keep individual mock picks out of the public dashboard. |
| Dynasty Desk trades | MaxPF’s `fit/ktc/refresh.sh` exports calculations and both leagues’ trades. | Verify release hashes, dates, ownership, one-for-ones, grouped packages and recent trades with the Desk checks. Keep old bookmarks working through the static redirect. |
| Auction Desk | [Page](auction/index.html), [roster math](auction/model.mjs) and [data](auction/data.json), written by [the study](auction/README.md). The draft workbooks stay outside Git. | Run `node tools/test_auction.mjs`. Check the Plan tab's sentences against the new data, a Draft room bid against the Prices table, and that no league, owner or team name is in the files. |

## Sequence for a linked change

1. Identify the affected pages. Prepare their changes in the same session as the model work. Link the source PR when it is public.
2. Land the source change before publishing any claims that depend on it. A docs-only change to agent instructions requires no data refresh.
3. When a MaxPF refresh is part of the task, use the **MaxPF page** workflow after the engine lands. It also runs on Tuesdays and changes to `maxpf/config.json` on `main`. Check each league for errors, including its next-season projection.
4. Check the [live hub](https://colinpating.github.io/vibe-projects-hub/) after deployment. Distinguish a prepared PR, a merged source, a completed data refresh and a verified live page.

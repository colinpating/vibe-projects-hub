# Projects hub release map

Use [README.md](README.md) for index fields and [HANDOFF.md](HANDOFF.md) for the latest checkpoint.

| Change | Source of truth | Verify before reporting it live |
| --- | --- | --- |
| Project index | [Project list](data/projects.json), [renderer](app.js) and [styles](styles.css) | Check the group, destination, fallback date and path-specific commit date. The browser caches dates for six hours. |
| MaxPF presentation | [Page](maxpf/index.html) and [renderer](maxpf/maxpf.js) | Check league switching, current and next seasons, draft order settings and the page explanation against the merged model. |
| MaxPF numbers | [Workflow](.github/workflows/maxpf.yml) runs the default branch of MaxPF with [hub settings](maxpf/config.json). | Inspect [latest](maxpf/data/latest.json) and [history](maxpf/data/history.json). Check errors, simulation dates and each tank report’s `ktc_asof` separately. MaxPF’s `tools/refresh_tank_values.py` can rejoin later-season values when the simulation matches. |
| NFL prospect dashboard | Public snapshot from the prospect project's `tools/build_public.py` | Check the snapshot date, tabs, board and embedded datasets. Keep individual mock picks out of the public dashboard. |
| KTC Redux | MaxPF's `fit/ktc/refresh.sh` builds `fit/ktc/current/index.html`. | Compare the hub copy in `ktc-redux/` with the successful source build. Compare HTML blobs, roster and market dates, both leagues’ 2027 odds, picks and a sample trade. The low-value adjustment applies only to veterans. |

## Sequence for a linked change

1. Identify the affected pages. Prepare their changes in the same session as the model work. Link the source PR when it is public.
2. Land the source change before publishing any claims that depend on it. A docs-only change to agent instructions requires no data refresh.
3. When a MaxPF refresh is part of the task, use the **MaxPF page** workflow after the engine lands. It also runs on Tuesdays and changes to `maxpf/config.json` on `main`. Check each league for errors, including its next-season projection.
4. Check the [live hub](https://colinpating.github.io/vibe-projects-hub/) after deployment. Distinguish a prepared PR, a merged source, a completed data refresh and a verified live page.

# Projects hub handoff

## Season rollover · December 18, 2026

Draft [#17](https://github.com/colinpating/vibe-projects-hub/pull/17) now includes main through [#18](https://github.com/colinpating/vibe-projects-hub/pull/18) in the local branch. Keep #18's annual prices, snapshots and generated pages. The tank label still derives the first discounted year from the league season. Land [MaxPF #27](https://github.com/colinpating/MaxPF/pull/27) first, after the January 6 scoring and Colin’s approval. No publication in this check.

Rechecked MaxPF syntax and both league values against the December 16 snapshot and a simulated 2027 opener, with Chromium at 390 and 1280 pixels. Links, labels, navigation and console passed. The Redux page matches the engine snapshot.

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

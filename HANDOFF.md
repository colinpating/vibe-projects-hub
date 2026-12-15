# Projects hub handoff

## KTC Redux · Dec 15, 2026

- The [source branch](https://github.com/colinpating/MaxPF/tree/codex/lineup-strength-and-trades) owns the view. The hub card distinguishes the annual lineup index, value points and simulated chances. Land the source before the hub. The [optional trade runner](https://github.com/colinpating/MaxPF/pull/16) stays in draft.
- [Browser verification](https://github.com/colinpating/MaxPF/actions/runs/49541941064) passed for both leagues at 390 and 1280 pixels on the initial build. Local checks covered the final date labels and odds, both paired results, the project catalog, scripts and page paths. The updated browser preview was unavailable.
- Check the PR for snapshot status. Confirm the generated page matches the approved MaxPF build before merging, especially if a weekly refresh arrives first. Scheduled jobs are unchanged.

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

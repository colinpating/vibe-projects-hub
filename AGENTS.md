# Projects hub work instructions

For the fantasy football pages (`dynasty/`, `ktc-redux/`, `maxpf/`, `nfl-prospect-model/`), read [Colin’s football principles](https://github.com/colinpating/MaxPF/blob/master/PRINCIPLES.md) first. In sibling worktrees use `../MaxPF/PRINCIPLES.md` or the lowercase checkout.

## Start or resume

- Read [HANDOFF.md](HANDOFF.md) and the relevant section of [PLAN.md](PLAN.md). Check the requested PR's **current** head, checks, open review threads and local changes. A dated note may be stale.
- Pick up from the latest pushed work on that branch. If the same task is still running elsewhere, review read-only until the other writer stops. Use separate branches for independent work. Preserve unrelated changes.
- For a review, examine the actual diff against the base. Try to disprove the main claim with a small counterexample or a test. Report the impact, evidence and a concrete fix. Keep edits separate from review unless asked to make them.

## Leave the next session ready

- Use a focused branch and PR against `main` for development. Push a useful checkpoint early and after meaningful milestones, including before switching agents. Use the PR description for the current goal, completed work, tests and next step.
- Update [HANDOFF.md](HANDOFF.md) when work spans sessions or leaves a decision open. Replace stale status for the same task and keep unrelated entries. Record lasting evidence and rejected alternatives in [EXPERIMENTS.md](EXPERIMENTS.md) with a source link. Skip empty bookkeeping.
- When monitoring a PR, check new review comments and failed checks against the latest commit. Fix verified problems, rerun the relevant checks and push together. Stop if feedback repeats or requires a decision. Leave merging to the owner unless requested.
- Give a short mobile update with the result, old → new numbers if relevant, what ran, what remains unverified and the PR link. Keep credentials and private session links out of commits and PR text.

## Checks

- Identify the owner of the affected page in [PLAN.md](PLAN.md). Change generated snapshots at the source and rebuild. Keep unrelated projects and scheduled refreshes intact.
- For index changes run `node --check app.js` and `python3 -m json.tool data/projects.json > /dev/null`. For MaxPF also run `node --check maxpf/maxpf.js` and inspect the league data. Run `python3 -m http.server 8000 --bind 127.0.0.1` from the root for previews.
- Test changed pages on a phone-width screen and desktop. Check navigation, dates, data loads, the console and a sample value against the source. Report any browser checks you could not run.

## Code Review Rules

- Keep the front page a general projects hub in its own style; Dynasty Desk is one project inside it and must not restyle or absorb the front page or non-football projects.
- Verify that project IDs are unique and URLs and assets work under the GitHub Pages subpath. Preserve the project grouping, dark theme, scoped update dates and fallback when GitHub is unavailable.
- Trace numbers and explanatory claims back to the correct model version. Flag stale successful data presented as a fresh run. Check per-league errors, next-season errors and history as well as the page timestamp.
- Public snapshots must exclude private source files, access tokens and restricted data. Check the embedded data as well as visible page text. Keep scheduled jobs and access permissions unchanged unless their behavior is part of the task.

### Football sense

For research results, model changes and PR reviews touching the fantasy football pages, raise these questions without waiting for Colin to ask.

- **Model first.** Before calling a model–market gap an inefficiency, have we checked the [weekly disagreement audit](https://github.com/colinpating/MaxPF/blob/master/fit/ktc/current/FLAGS.md) and ruled out a model flaw? What evidence would change the call? Investigate repeated misses and fix confirmed flaws proactively, without waiting for Colin. Which player-specific evidence undermines this price? Withhold suggestions for a material risk such as uncertain recovery, a recent change of starter, too little opportunity or an implausible projection. Treat position clusters, age, contract dates and routine workload changes as review prompts. Cite failed corrections and credible market explanations, then recheck old warnings against current evidence.
- **NFL context.** Why is the player here? Was he injured, blocked, benched or moved into a new scheme? What changed in coaching, contract, free agency or team investment? Would a scout or beat writer recognize this role and find the price plausible?
- **Manager psychology.** Could recency, rookie fever, name value, fear of age or a preference for consolidating explain the market price? What does the other manager gain, and would a leaguemate accept this offer?
- **Usefulness.** Which offseason or draft decision changes for Colin? What single sentence would belong on Dynasty Desk?
- **Surprises.** Which few player prices and recommended trades are hardest to believe? Show them before and after. Is each a real insight, missing information, a model flaw or a bug? Where the model disagrees with intuition, what evidence explains why?

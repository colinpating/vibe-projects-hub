# Projects hub

A one-page index of Colin's projects, served by GitHub Pages at https://colinpating.github.io/vibe-projects-hub/.

## What it shows
- Projects grouped by subject (`group`), each group ordered by its latest change, with "Other" last
- Within a group, the most recently changed project first
- Each project's last-changed date, in yellow when it is under two weeks old
- Night mode only: deep blue background; Source Serif 4 for the heading and project titles, Source Sans 3 for the rest

## Files
- `index.html` - page structure
- `styles.css` - colors, type and layout
- `app.js` - loads the projects, looks up their dates and renders the groups
- `data/projects.json` - the projects
- `nfl-prospect-model/` - a public copy of the NFL prospect model dashboard, built by `tools/build_public.py` in the
  private nfl-prospect-model repo
- `ktc-redux/` - KTC Redux, the dynasty trade check: a copy of the page built by `fit/ktc/refresh.sh` in colinpating/MaxPF
  (`fit/ktc/current/index.html`, refreshed Wednesday mornings); the copy here is updated by hand for now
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

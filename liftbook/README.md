# Liftbook

A dependency-free two-day strength log at [Liftbook](https://colinpating.github.io/vibe-projects-hub/liftbook/).

- Open the app once online. For an iPhone Home Screen installation, start from Safari and open the new icon before importing data.
- Pick a day, tap Start workout, and check each set as you finish it. Unchecked weights and reps are suggestions. Tapping a paired set opens its partner. The rest timer can be disabled in Settings.
- Tap Form for a movement guide and Notes for recurring setup cues or a session note. Use Swap before starting to change the routine or during a workout to change that session. Edit routine also supports custom exercises.
- History lets you correct a session. Progress charts the heaviest weight per session for a selected movement. A weight with unknown reps is kept as a weight-only record.
- Use Settings → Save full backup regularly, including before clearing browsing data, installing on another device, or changing browser. The JSON file contains your routines, notes, history, draft and any imported pictures. Import replaces that browser's log after confirmation. CSV is a separate spreadsheet export.

## Storage and privacy

The public app starts with empty records. No accounts, analytics or workout uploads. Backup files are plain JSON and should be kept private. Never commit them, screenshots of real logs or personal fixtures.

Data is stored in localStorage under `liftbook:v1` and `liftbook:v1:pictures`. Other pages on this GitHub Pages origin share storage access. The browser can evict site data. There is no cross-device synchronization. The HTTPS service worker has a directory-specific scope and cache prefix and only handles the listed app files.

## Checks

Run `node tools/test_liftbook.cjs` from the repository root. Use synthetic entries in an isolated browser profile to test mobile and desktop. Verify a reload during a workout, history correction, a paired exercise, zero extra cable weight, and a backup imported into a fresh profile. Check the hub link and the offline shell under the final subpath.

"""Build typical-team annual values through 2025 for the public Desk, without external IDs."""

import argparse
import csv
import json
import sys
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAST = 2025


def extract(maxpf, league, snapshot):
    from tools.typical import dollars
    from fit.ktc.one_method import LV, RULE
    # Sleeper player keys already appear in the public profile basis. Use the
    # union so a trade or a move between our two leagues cannot lose a season.
    players = {}
    for group in snapshot["leagues"]:
        for p in group["rosters"]:
            if p["pos"] not in {"QB", "RB", "WR", "TE"} or not p.get("gsis"):
                continue
            slug = "n" + p["pid"]
            if players.setdefault(p["gsis"], slug) != slug:
                raise ValueError("Conflicting player keys")
    if len(set(players.values())) != len(players):
        raise ValueError("Duplicate identity")
    directory = ROOT / "nfl-prospect-model/profiles"
    profiles = json.loads((directory / "index.json").read_text())["index"]
    counts, no_points = {}, set()
    for path in sorted(directory.glob("*-20*.json")):
        for draft, record in json.loads(path.read_text())["rows"].items():
            for r in record.get("nfl", []):
                if r["season"] <= LAST:
                    counts[draft, r["season"]] = r["played"]
                    if r["played"] and r.get("ppg") == 0:
                        no_points.add((draft, r["season"]))
    positions = {p["gsis"]: p["pos"] for group in snapshot["leagues"] for p in group["rosters"]
                 if p.get("gsis") and p["pos"] in LV[RULE[league][0]]}
    rows, points, aliases = {}, {}, {}
    with (maxpf / "tools/display_players.csv").open() as source:
        for r in csv.DictReader(source):
            draft, pid, y = r["draft"], r["gsis_id"], int(r["season"])
            if not 2008 <= y <= LAST:
                raise ValueError("Unsealed display year")
            # A profile may count snaps without a stat line. Use exactly
            # its games for both columns, including the linked roster bar.
            uid = players.get(pid)
            profile = profiles.get(draft)
            if not uid and not profile:
                continue
            if profile and uid:
                aliases[draft] = uid
            pos = positions.get(pid) or profile[1]
            total = float(r["full" if pos == "TE" and league == "sf" else "half"])
            games = counts.get((draft, y), int(r["games"]))
            if not games:
                continue
            if profile:
                points.setdefault(draft, {})[y] = total
            amount = round(float(dollars(league, pos, total, games)), 2)
            for link in (uid, draft if profile else None):
                if link:
                    years = rows.setdefault(link, {})
                    if y in years:
                        raise ValueError("Duplicate player season")
                    years[y] = amount
    # Some reserves played offensive snaps with no statistical row all
    # season. Fill only explicit zeroes, never an unknown season.
    for draft, y in no_points:
        if y not in points.get(draft, {}):
            points.setdefault(draft, {})[y] = 0.
            rows.setdefault(draft, {})[y] = 0.
            if draft in aliases:
                rows.setdefault(aliases[draft], {})[y] = 0.
    return dict(league=league, through=LAST, basis="typical", rows=rows, points=points)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("maxpf", type=Path)
    parser.add_argument("--copy", action="store_true")
    args = parser.parse_args()
    sys.path.insert(0, str(args.maxpf.resolve()))
    snapshot = json.loads((ROOT / "maxpf/data/latest.json").read_text())
    for key in ("sf", "1qb"):
        doc = extract(args.maxpf, key, snapshot)
        target = ROOT / f"dynasty/earned-{key}.json"
        content = (
            json.dumps(doc, allow_nan=False, sort_keys=True, separators=(",", ":"))
            + "\n"
        )
        if args.copy:
            target.write_text(content)
        if target.read_text() != content:
            raise SystemExit(f"Stale {target.name}")
        print(key, len(doc["rows"]), "players through", LAST)

    # The weekly job already stages maxpf/data. A lagging box score must
    # never block the league refresh or be shown for a different week.
    if args.copy:
        result = subprocess.run([sys.executable, "-I", str(ROOT / "tools/production.py"), "--current"])
        if result.returncode:
            print("Current box scores unavailable. Retaining their last completed week.", file=sys.stderr)


if __name__ == "__main__":
    main()

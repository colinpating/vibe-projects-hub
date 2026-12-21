"""Build a frozen annual replay series for the public Desk, without external IDs."""

import argparse
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAST = 2025


def extract(maxpf, league, snapshot):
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
    # Replay calibration stays frozen. Only these display rows receive the
    # corrections, after checking that the source fit still matches.
    profiles = json.loads((ROOT / "nfl-prospect-model/profiles/index.json").read_text())["index"]
    drafts, points = {}, {}
    with (maxpf / "tools/display_players.csv").open() as source:
        for r in csv.DictReader(source):
            draft, pid, y = r["draft"], r["gsis_id"], int(r["season"])
            if draft not in profiles:
                continue
            if drafts.setdefault(pid, draft) != draft:
                raise ValueError("Ambiguous draft identity")
            pos = profiles[draft][1]
            bonus = .5 * int(r["receptions"]) if pos == "TE" and league == "sf" else 0
            points.setdefault(draft, {})[y] = round(float(r["half"]) + bonus, 2)
    changes = {}
    with (maxpf / f"tools/display_{league}.csv").open() as source:
        for r in csv.DictReader(source):
            k = (r["pid"], int(r["season"]))
            if k in changes or not 2020 <= k[1] <= LAST:
                raise ValueError("Invalid replay correction")
            changes[k] = float(r["original"]), float(r["corrected"])
    rows = {}
    with (maxpf / f"fit/ktc/replay_payout_{league}.csv").open() as source:
        for r in csv.DictReader(source):
            pid, y, value = r["pid"], int(r["season"]), float(r["cash"])
            if (pid, y) in changes:
                original, value = changes.pop((pid, y))
                if abs(original - float(r["cash"])) > .000001:
                    raise ValueError("Replay baseline changed")
            for uid in (players.get(pid), drafts.get(pid)):
                if not uid or not 2015 <= y <= LAST:
                    continue
                years = rows.setdefault(uid, {})
                if y in years:
                    raise ValueError("Duplicate payout")
                years[y] = round(value, 2)
    if changes:
        raise ValueError("Unknown replay corrections")
    return dict(league=league, through=LAST, rows=rows, points=points)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("maxpf", type=Path)
    parser.add_argument("--copy", action="store_true")
    args = parser.parse_args()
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


if __name__ == "__main__":
    main()

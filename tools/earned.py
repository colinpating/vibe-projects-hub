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
    rows = {}
    with (maxpf / f"fit/ktc/replay_payout_{league}.csv").open() as source:
        for r in csv.DictReader(source):
            y = int(r["season"])
            uid = players.get(r["pid"])
            if not uid or not 2015 <= y <= LAST:
                continue
            years = rows.setdefault(uid, {})
            if y in years:
                raise ValueError("Duplicate payout")
            years[y] = round(float(r["cash"]), 2)
    return dict(league=league, through=LAST, rows=rows)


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

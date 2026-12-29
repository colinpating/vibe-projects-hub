"""Build supplemental, display-only season totals for Dynasty Desk.

College reads the same ESPN boxes as the prospect model. NFL reads nflverse
regular-season weekly rows. Publish only numbers keyed by existing profile IDs.
"""
import argparse
from collections import defaultdict
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
import sys
import unicodedata
from urllib.request import urlopen

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
PROFILES = ROOT / "nfl-prospect-model/profiles"
STATS = ROOT / "dynasty/stats"
CURRENT = ROOT / "maxpf/data/production.json"
NFLVERSE = "https://github.com/nflverse/nflverse-data/releases/download/"
# Fields for the extra box scores. Reuse the data already in the college log.
RUSH = ["rush_att", "rush_yds", "rush_td"]
REC = ["rec", "rec_yds", "rec_td"]
PASS = ["cmp", "att", "yds", "td", "int"]
NFL = PASS + RUSH + REC + ["targets", "lost", "two"]
COLLEGE = {"qb": ["rush_att"], "wr": RUSH + ["rec_td"], "te": RUSH}
# College display names different from the draft name. The season, school
# and all shared box-score fields also have to match.
ALIASES = {
    "d2008-97": "Andre Jerome Caldwell", "d2008-136": "Kenneth Moore",
    "d2008-239": "Michael Merritt", "d2010-182": "Nate Arthur Byham",
    "d2010-198": "David Alexander Gettis", "d2010-214": "Mickey Charles Shuler",
    "d2014-115": "Shaq Evans", "d2016-21": "William Fuller V",
    "d2016-238": "Devin Lewis Fuller", "d2019-25": "Hollywood Brown",
    "d2019-247": "Bisi Johnson", "d2021-56": "Dee Eskridge", "d2021-77": "Joshua Palmer",
}


def read(path):
    return json.loads(path.read_text())


def write(path, fields, rows, **meta):
    if not rows:
        raise ValueError("No box scores")
    doc = dict(schema=1, fields=fields, **meta, rows=rows)
    content = json.dumps(doc, allow_nan=False, sort_keys=True, separators=(",", ":")) + "\n"
    path.parent.mkdir(exist_ok=True)
    path.write_text(content)
    print(path.name, len(rows), "profiles,", len(content), "bytes")


def name(text):
    letters = re.sub("[^a-z]", "", unicodedata.normalize("NFD", str(text).lower()))
    return re.sub("(?:jr|sr|iii|iv|ii)$", "", letters)


def boxes(folder, year):
    fields = ["rushingAttempts", "rushingYards", "rushingTouchdowns", "receptions",
              "receivingYards", "receivingTouchdowns", "passingYards", "passingTouchdowns", "interceptions"]
    frame = pd.read_parquet(folder / f"player_box_{year}.parquet", columns=[
        "game_id", "team_id", "athlete_id", "athlete_name", "completions/passingAttempts", *fields])
    teams = pd.read_parquet(folder / f"cfb_team_info_{year}.parquet").drop_duplicates("team_id")
    # Keep exactly two FBS teams, as in the prospect pipeline.
    schools = teams[teams.classification == "fbs"].set_index("team_id").school
    pairs = frame[["game_id", "team_id"]].drop_duplicates()
    games = pairs.team_id.isin(schools.index).groupby(pairs.game_id).agg(["sum", "size"])
    data = frame[frame.game_id.isin(games[(games["sum"] == 2) & (games["size"] == 2)].index)].copy()
    data["college"] = data.team_id.map(schools)
    data["att"] = data["completions/passingAttempts"].str.split("/").str[1]
    stats = RUSH + REC + PASS[1:]
    for key, source in zip(stats, [*fields[:6], "att", *fields[6:]], strict=True):
        data[key] = pd.to_numeric(data[source], errors="coerce").fillna(0).astype(int)
    agg = data.groupby(["college", "athlete_id"]).agg({**dict.fromkeys(stats, "sum"), "athlete_name": "last"})
    return agg.reset_index().assign(season=year)


def college(folder, manifest):
    logs = {pos: [(pid, s) for path in sorted(PROFILES.glob(pos + "-20*.json"))
                  for pid, r in read(path)["rows"].items() for s in r["college"]] for pos in COLLEGE}
    years = {s["season"] for log in logs.values() for _, s in log}
    totals = pd.concat([boxes(folder, y) for y in sorted(years)], ignore_index=True)
    for pos, fields in COLLEGE.items():
        shared = {"qb": PASS[1:] + RUSH[1:], "wr": REC[:2], "te": REC}[pos]
        keys = ["season", "college", *shared]
        rows = pd.DataFrame([dict(pid=pid, **{k: s[k] for k in keys}) for pid, s in logs[pos]])
        matches = rows.merge(totals, on=keys, how="inner")
        names = {pid: {name(player), name(ALIASES.get(pid, player))}
                 for pid, (player, *_) in manifest["index"].items()}
        good = matches[[name(n) in names[pid] for pid, n in zip(matches.pid, matches.athlete_name)]]
        # A confirmed ID can resolve a nickname change in another season.
        ids = good[["pid", "athlete_id"]].drop_duplicates()
        if ids.pid.duplicated().any() or ids.athlete_id.duplicated().any():
            raise ValueError("Ambiguous college identity")
        verified = matches.merge(ids, on=["pid", "athlete_id"])
        if verified.duplicated(["pid", "season"]).any():
            raise ValueError("Ambiguous college season")
        output = defaultdict(dict)
        for row in verified.to_dict("records"):
            output[row["pid"]][row["season"]] = [int(row[k]) for k in fields]
        unmatched = sorted(set(rows.pid) - set(output))
        print(pos, len(verified), "of", len(rows), "college seasons. Unverified players:", unmatched)
        write(STATS / f"college-{pos}.json", fields, output, through=manifest["weeks"]["college_through_week"],
              last=max(years), unverified=unmatched)


def source(folder, file, release):
    if folder:
        return folder / file
    with urlopen(NFLVERSE + release + "/" + file, timeout=35) as response:
        return BytesIO(response.read())


def draft_ids(folder, manifest):
    players = pd.read_parquet(source(folder, "players.parquet", "players"),
                              columns=["gsis_id", "draft_year", "draft_pick"]).dropna()
    players = players[players.draft_year >= 2008].copy()
    players["pid"] = "d" + players.draft_year.astype(int).astype(str) + "-" + players.draft_pick.astype(int).astype(str)
    players = players[players.pid.isin(manifest["index"])]
    if players.pid.duplicated().any() or players.gsis_id.duplicated().any():
        raise ValueError("Ambiguous NFL identity")
    return players.set_index("gsis_id").pid


def nfl_year(folder, ids, year, through=None):
    raw = ["completions", "attempts", "passing_yards", "passing_tds", "passing_interceptions",
           "carries", "rushing_yards", "rushing_tds", "receptions", "receiving_yards", "receiving_tds",
           "targets", "fumbles_lost_total"]
    two = ["passing_2pt_conversions", "receiving_2pt_conversions", "rushing_2pt_conversions"]
    frame = pd.read_parquet(source(folder, f"stats_player_week_{year}.parquet", "stats_player"),
                            columns=["player_id", "season_type", "season", "week", *raw, *two])
    frame = frame[(frame.season_type == "REG") & (frame.season == year)]
    if through is not None:
        frame = frame[frame.week <= through]
        if set(frame.week) != set(range(1, through + 1)):
            raise ValueError("Weekly stats are behind the NFL log")
    if frame.duplicated(["player_id", "week"]).any():
        raise ValueError("Duplicate weekly stat line")
    frame = frame[frame.player_id.isin(ids.index)].copy()
    frame["two"] = frame[two].sum(axis=1)
    frame["pid"] = frame.player_id.map(ids)
    totals = frame.groupby("pid")[[*raw, "two"]].sum().astype(int)
    return {pid: values.tolist() for pid, values in totals.iterrows()}


def history(folder, manifest):
    ids = draft_ids(folder, manifest)
    groups = defaultdict(lambda: defaultdict(dict))
    for year in range(2008, 2026):
        for pid, values in nfl_year(folder, ids, year).items():
            pos = manifest["index"][pid][1].lower()
            groups[pos][pid][year] = values
    for pos, rows in groups.items():
        write(STATS / f"nfl-{pos}.json", NFL, rows)


def current(folder=None):
    manifest = read(PROFILES / "index.json")
    cuts = {manifest["weeks"]["nfl_through_week"]}
    for key in ("1qb", "sf"):
        data = read(ROOT / f"maxpf/data/season-{key}.json")
        if not data.get("failed") and data.get("season") == 2026:
            cuts.add(data["through"])
    if not folder and CURRENT.exists() and set(read(CURRENT)["weeks"]) == cuts:
        return
    ids = draft_ids(folder, manifest)
    rows = defaultdict(dict)
    for week in sorted(cuts):
        for pid, values in nfl_year(folder, ids, 2026, week).items():
            rows[pid][week] = values
    write(CURRENT, NFL, rows, season=2026, weeks=sorted(cuts))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--college", type=Path, help="ESPN college player boxes and team info")
    parser.add_argument("--nfl", type=Path, help="nflverse players and weekly parquet files")
    parser.add_argument("--current", action="store_true", help="Update the active NFL season only")
    args = parser.parse_args()
    manifest = read(PROFILES / "index.json")
    if args.college:
        college(args.college, manifest)
        subprocess.run([sys.executable, "-I", str(ROOT / "tools/scouting.py")], check=True)
    if args.nfl and not args.current:
        history(args.nfl, manifest)
    if args.current or args.nfl:
        current(args.nfl)

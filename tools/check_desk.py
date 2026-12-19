"""Offline release gate. Run python3 tools/check_desk.py with assertions enabled."""
import argparse
import gzip
import json
import math
import re
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--prospects-only", action="store_true",
                    help="Validate public prospect files during the Tuesday to Wednesday gap")
options = parser.parse_args()
ROOT = Path(__file__).resolve().parents[1]
IDS = {"sf": "1312929287795400704", "1qb": "1312235232723730432"}
if not __debug__:
    raise RuntimeError("Turn on assertions")


def read(path):
    return json.loads((ROOT / path).read_text())


def size(path):
    return len(gzip.compress((ROOT / path).read_bytes()))


def chunk(prefix, key, budget):
    name = f"{prefix}-{key}.json"
    doc = read(name)
    assert doc["schema"] == 1 and doc["league"] == key and (ROOT / name).stat().st_size < budget, name
    return doc


# Scan whole shipped files, including inlined HTML, JS, CSS and all JSON.
suspect = re.compile(rb'github_pat_|gh[pousr]_[\w]{20}|AKIA[0-9A-Z]{16}|Bearer [\w.-]{12}|'
                     rb'-----BEGIN [^\n]*PRIVATE KEY|claude\.ai/(?:artifact|chat)|'
                     rb'api[_-]?key["\x27 ]*[:=] *["\x27][\w-]{12}|title_points_|dynasty_mocks_\d{4}', re.I)
files = [p for p in ROOT.rglob("*") if p.is_file() and p.relative_to(ROOT).parts[0] not in
         (".git", ".github", "tools", "_maxpf") and p.suffix != ".md"]
for path in files:
    raw = path.read_bytes()
    assert not suspect.search(raw), path
    assert not (set(re.findall(r'(?<![\w.])\d{17,21}(?![\w.])', raw.decode())) - set(IDS.values())), path
    assert len(raw) < 10_000_000, path
print("Public assets scanned", len(files), sum(p.stat().st_size for p in files), "bytes")

projects = read("data/projects.json")
assert len(projects) == len({p["id"] for p in projects})
assert sum(p.get("path") == "dynasty" for p in projects) == 1
html = (ROOT / "nfl-prospect-model/index.html").read_text()
tables = json.JSONDecoder().raw_decode(html.split("const FILES = ")[1])[0]
assert len(tables) == 22 and all("picks" not in row for row in tables["rookie_mocks"])
assert all(set(r) == {"stat", "adds", "lo", "hi", "players"} and isinstance(r["players"], int)
           for r in tables["qb_pff_tests"])
for key in IDS:
    board = chunk("nfl-prospect-model/board", key, 20000)
    assert set(board) == {"league", "season", "board", "snapshot", "schema", "consensus"}
    assert board["season"] == max(r["cls"] for r in tables["rookie_mocks"]) and len(board["board"]) >= 60
    fmt = "superflex" if key == "sf" else "1qb"
    mocks = sorted((r for r in tables["rookie_mocks"] if r["format"] == fmt and r["cls"] == board["season"]),
                   key=lambda r: r["n"])
    assert len(mocks) == len(board["board"])
    for (player, pos, value), rank in zip(board["board"], mocks):
        assert player == rank["player"] and pos == rank["pos"]
        values = [r for r in tables[pos.lower()+"_players"] if r["player"] == player and r["draft_class"] == board["season"]]
        title = "title_tep_superflex" if pos == "TE" and key == "sf" else "title_" + fmt
        prediction = values[0][title] if values else None
        assert value == (round(100 * prediction, 4) if prediction is not None else None)
    assert board["snapshot"] in html
    print(key, "public consensus rows", len(mocks))
if options.prospects_only:
    raise SystemExit(0)

redux = json.loads((ROOT / "ktc-redux/index.html").read_text().split('id="data">')[1].split("</script>")[0])
latest = read("maxpf/data/latest.json")
history = read("maxpf/data/history.json")
config = read("maxpf/config.json")
assert latest["username"] == config["username"] == "cpdodger"
assert set(read("maxpf/desk.json")["leagues"]) == set(history) == set(IDS.values()) == {x["id"] for x in latest["leagues"]}
assert len(latest["leagues"]) == len(redux["leagues"]) == 2
shell = ["dynasty/" + f for f in ("index.html", "app.js", "style.css")]
assert sum((ROOT / p).stat().st_size for p in shell) <= 75000
for key, lid in IDS.items():
    lg, = [x for x in latest["leagues"] if x["id"] == lid]
    model, = [x for x in redux["leagues"] if x["key"] == key]
    names = lg["teams"]
    assert len(set(names)) == 12 and model["teams"] == names and names[lg["me"]] == "cpdodger"
    assert not lg["error"] and lg["updated"] == latest["generated"] == history[lid][-1]["at"]
    assert not any(k.endswith("_error") for d in (lg, lg["now"], lg["next"]) for k in d)
    assert "unavailable" not in str(lg["notes"]) + lg["next"]["note"]
    if "pending_draft_prices" in lg["next"]:
        assert lg["next"]["pending_draft_prices"] == lg["season"] + 1 and lg["next"]["tank"] == {}
        print(key, "First simulation needs the new draft prices. Run MaxPF again after Redux.")
    else:
        assert lg["next"]["tank"]["ktc_asof"] == redux["built"]
        assert lg["next"]["tank"]["season"] == lg["season"] + 2
    season = chunk("maxpf/data/desk", key, 10000)
    assert not season["failed"] and season["run"] == latest["generated"]
    assert season["season"] == lg["season"] and season["week"] == lg["last_scored"]
    assert season.get("noRookieBoard", False) == (lg["next"]["board"] is None)
    first = lg["season"] + 1
    assert model["years"] == list(range(first, first + 5)) and model["maxpf_next"]["season"] == first
    assert {p["season"] for p in model["players"] if p["p"] == "PICK"} == {first, first + 1}
    board = read(f"nfl-prospect-model/board-{key}.json")
    if board["season"] != first:
        print(key, "Practice board unavailable for", first)
    assert season["owner"] == lg["me"] and season["sims"] == config["sims"]
    rights = {(p["round"], p["from"]) for p in lg["pick_owners"]
              if p["owner"] == lg["me"] and p["season"] == lg["season"] + 1}
    assert {(p["round"], p["origin"]) for p in season["picks"]} == rights
    for p in season["picks"]:
        assert p["from"] == names[p["origin"]] and 1 <= p["exp"] <= 12
        if p["fixed"]:
            assert p["exp"].is_integer() and lg["now"]["rows"][p["origin"]]["playoffs"] == 0
    for period in ("now", "next"):
        rows = lg[period]["rows"]
        assert [r["team"] for r in rows] == names
        # Past labels may differ after a team renames. MaxPF preserves only
        # exact previously published snapshots for the same league.
        assert set(history[lid][-1][period]) == set(names)
        assert all(len(x.get(period, {})) <= len(names) for x in history[lid])
        for field, total in (("playoffs", lg["playoff_teams"]), ("title", 1)):
            assert abs(sum(r[field] for r in rows) - total) < .007
            assert season[period][field] == rows[lg["me"]][field]
    cards = chunk("ktc-redux/insights", key, 12000)
    needs = chunk("ktc-redux/needs", key, 30000)
    trades = chunk("ktc-redux/trades", key, 120000)
    for part in (cards, needs, trades):
        assert part["run"] == season["run"] and part["market"] == redux["ktc_asof"]
        assert part["built"] == redux["built"] and part["rosters"] == redux["asof"]
        assert part["week"] == redux["week"]
        assert part["discount"] == .08 and part["years"] == model["years"][:len(part["years"])] and 0 <= part["haircut"] < .1
    assert cards["lead"] == needs["needs"][str(len(cards["years"]))]["roles"][0]
    assert cards["trade"] == next(iter(trades["comparisons"]), None)
    assert cards["tiers"] == [{k: r[k] for k in ("n", "k", "t5", "gap")} for r in model["ktc_picks"]]
    for swap in trades["comparisons"]:
        assert swap["partner"] in names and swap["floor"] == math.floor(.5 + swap["give"] * (1-trades["haircut"]))
        assert all(math.isfinite(swap[k]) for k in ("mine", "other", "get"))
        for side, who in enumerate(("send", "receive")):
            owner = lg["me"] if not side else names.index(swap["partner"])
            player, = [x for x in model["players"] if x["n"] == swap[who] and x["o"] == owner]
            assert swap["raw"][side] == player["k"] and swap["gaps"][side] == player["gap"]
    for horizon in {1, 3, len(cards["years"])}:
        sub = needs["needs"][str(horizon)]
        assert all(x["team"] in names and x["gain"] > x["loss"] for x in sub["incoming"] + sub["outgoing"])
        assert all(min(x["mine"], x["other"]) >= .05 and x["get"] >= x["floor"] and x["partner"] in names
                   for x in sub["targets"] + sub["reverse"])
    entry = shell + [f"maxpf/data/desk-{key}.json", f"ktc-redux/insights-{key}.json"]
    assert sum(map(size, entry)) <= 75000
    print(key, "cold bytes / gzip", sum((ROOT / f).stat().st_size for f in entry), sum(map(size, entry)),
          "next", season["next"], "Sleeper max gap", lg["check"]["max_gap"])

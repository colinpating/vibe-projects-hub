"""Offline release gate. Run python3 tools/check_desk.py with assertions enabled."""
import argparse
import sys
import gzip
import hashlib
import json
import math
import re
from pathlib import Path
from statistics import median

parser = argparse.ArgumentParser()
parser.add_argument("--prospects-only", action="store_true",
                    help="Validate public prospect files during the Tuesday to Wednesday gap")
options = parser.parse_args()
ROOT = Path(__file__).resolve().parents[1]
# Use the existing league configuration. Keep an independent allowlist
# check so adding a league to a data file cannot silently authorize it.
IDS = dict(zip(("sf", "1qb"), json.loads((ROOT / "maxpf/desk.json").read_text())["leagues"], strict=True))
assert hashlib.sha256(json.dumps(IDS, separators=(",", ":")).encode()).hexdigest() == "c62b39c7bc58dc75ad4520f5646798a61d133101387a7ed3c152d3a8ef66a893"
if not __debug__:
    raise RuntimeError("Turn on assertions")


def read(path):
    return json.loads((ROOT / path).read_text())


def size(path):
    return len(gzip.compress((ROOT / path).read_bytes()))


def check_steps(pos, steps, age):
    """A typical player at his pick, one price per input, then the receiver and running back rules."""
    inputs = len(steps["ahead"])
    assert inputs in {"QB": (2, 3), "RB": (2, 3), "WR": (2,), "TE": (1,)}[pos]
    assert set(steps) <= {"sf", "1qb", "ahead", "age", "change"} and {"ahead"} < set(steps)
    assert all(0 <= x <= 1 for x in steps["ahead"]) and ("change" not in steps or pos == "WR")
    assert ("age" in steps) == (pos in ("QB", "WR") or pos == "RB" and inputs == 3) and age
    for k in {"sf", "1qb"} & set(steps):
        assert len(steps[k]) == 1 + inputs + (pos in ("RB", "WR")) and min(steps[k]) >= 0


def chunk(prefix, key, budget, schema=1):
    name = f"{prefix}-{key}.json"
    doc = read(name)
    assert doc["schema"] == schema and doc["league"] == key and (ROOT / name).stat().st_size < budget, name
    return doc


def check_scoring(lg):
    forecast = lg["next"]
    rows = forecast["rows"]
    fields = {"starter_pf_no_rookies", "maxpf_no_rookies", "rookie_starter_pf"}
    paired = "learn_starters" in forecast or any(fields.intersection(r) for r in rows)
    if not paired and not any("starter_pf" in r for r in rows):
        return
    # A legal pregame lineup cannot beat the hindsight optimum on the same draws.
    assert lg["reg_end"] > 0 and all(0 <= r["starter_pf"] <= r["proj"] for r in rows)
    if not paired:
        return
    assert isinstance(forecast["learn_starters"], bool)
    for r in rows:
        if not forecast["board"]:
            assert all(r[k] is None for k in fields | {"rookies"})
            continue
        assert 0 <= r["starter_pf_no_rookies"] <= r["maxpf_no_rookies"]
        # The producer subtracts rounded endpoints. A starter gain may be negative.
        assert math.isclose(r["starter_pf_no_rookies"] + r["rookie_starter_pf"], r["starter_pf"], abs_tol=1e-7)
        assert math.isclose(r["maxpf_no_rookies"] + r["rookies"], r["proj"], abs_tol=1e-7)


def check_starters(prices, plan):
    """Rebuild lineups from the public annual paths, independently of the JS exporter."""
    assert plan["method"] == "starters-v1"
    assets, me, slots = prices["assets"], prices["me"], prices["lineup"]
    future = prices["future"]
    groups = {p: [p + str(i + 1) for i in range(slots[p])] for p in ("QB", "RB", "WR", "TE", "FLEX")}
    groups["QB"] += ["SF" + str(i + 1) for i in range(slots["SFLEX"])]

    def score(owner, out=None, incoming=None):
        paths = []
        removed = out if isinstance(out, list) else [out]
        added = incoming if isinstance(incoming, list) else [incoming]
        for i, a in enumerate(assets):
            if (a["o"] != owner or i in removed) and i not in added:
                continue
            # Traded rights retain the original team's distribution.
            path = [0, 0] + future[0][a["frm"]][a["rd"]] if a.get("generic") else a.get("t")
            if path:
                paths.append((a["p"], path))
        for lag, draft in enumerate(future[1:], 3):
            paths.extend(("PICK", [0] * lag + path) for path in draft[owner][1:])
        years = []
        for h in range(5):
            pool = sorted(((p, path[h]) for p, path in paths), key=lambda x: -x[1])
            row = {}
            # Remove each selection before considering the next slot. Missing starters
            # contribute zero. A pick may play flex but never fills a fixed position.
            def take(positions, minimum=0):
                for idx, (p, value) in enumerate(pool):
                    if p in positions and value >= minimum:
                        return pool.pop(idx)[1]
                return 0

            for p in ("QB", "RB", "WR", "TE", "FLEX"):
                eligible = ("RB", "WR", "TE", "PICK") if p == "FLEX" else (p,)
                for i in range(slots[p]):
                    row[p + str(i + 1)] = take(eligible)
            for i in range(slots["SFLEX"]):
                row["SF" + str(i + 1)] = take(("QB",), .1) or (pool.pop(0)[1] if pool else 0)
            # Reserve credit belongs only in whole-lineup rankings and trade deltas.
            row["total"] = sum(row.values()) + .25 * sum(v for _, v in pool[:4])
            years.append(row)
        return years

    base = [score(i) for i in range(len(prices["teams"]))]

    def rank(values):
        return 1 + sum(v > values[me] + 1e-9 for v in values)

    def value(years, roles, horizon=5):
        return sum(row[role] for row in years[:horizon] for role in roles)

    def gap(roles, horizon=5):
        values = [value(years, roles, horizon) for years in base]
        return median(values) - values[me]

    def check_money(actual, expected):
        assert abs(actual - 37 * expected) <= .00500001, (prices["league"], actual, 37 * expected)

    assert plan["ranks"] == [rank([team[h]["total"] for team in base]) for h in range(5)]
    assert set(prices["roles"]) == {"1", "3", "5"}
    for horizon, rows in prices["roles"].items():
        assert sorted(p for p, _ in rows) == sorted(groups)
        assert rows == sorted(rows, key=lambda row: -row[1])
        for p, amount in rows:
            assert abs(amount - gap(groups[p], int(horizon))) <= .000050001, (prices["league"], horizon, p)
    # Recompute each benchmark from combined contributions over the whole
    # horizon. Taking separate medians per slot or year gives different results.
    needs = plan["needs"]
    assert sorted(n["pos"] for n in needs) == sorted(groups)
    assert needs == sorted(needs, key=lambda n: -n["gap"])
    for n in needs:
        roles = groups[n["pos"]]
        assert n["count"] == len(roles) and [s["role"] for s in n["slots"]] == roles
        assert n["rank"] == rank([value(team, roles) for team in base])
        check_money(n["cost"], value(base[me], roles))
        check_money(n["gap"], gap(roles))
        check_money(n["first"], gap(roles, 1))
        for s in n["slots"]:
            role = s["role"]
            assert s["rank"] == rank([value(team, [role]) for team in base])
            check_money(s["gap"], gap([role]))

    def impact(after, record):
        # Freeze pre-trade medians. Surplus above the benchmark earns no
        # extra relief, and newly opened holes count against the net.
        changes = {}
        for pos, roles in groups.items():
            before = value(base[me], roles)
            benchmark = median(value(team, roles) for team in base)
            changes[pos] = min(benchmark, value(after, roles)) - min(benchmark, before)
        check_money(record["relief"], sum(changes.values()))
        return changes

    assert len({t["id"] for t in plan["targets"]}) == len(plan["targets"])
    targets = [t["pos"] for t in plan["targets"]]
    assert targets == [n["pos"] for n in needs if n["gap"] > 0 and n["pos"] in targets]
    for t in plan["targets"]:
        after = score(me, incoming=t["id"])
        changes = impact(after, t)
        assert t["relief"] > 0 and t["closed"] > 0
        check_money(t["closed"], changes[t["pos"]])
        delta = [a["total"] - b["total"] for a, b in zip(after, base[me])]
        check_money(t["gain"], sum(delta))
        check_money(t["first"], delta[0])
        check_money(t["window"], sum(delta[plan["peak"]:plan["peak"] + 3]))
    previous = math.inf
    for t in plan["packages"]:
        after = score(me, t["out"], t["into"])
        impact(after, t)
        def gain(owner, new):
            return 37 * sum(x["total"] - y["total"] for x, y in zip(new, base[owner]))
        ours = gain(me, after)
        partner = assets[t["into"][0]]["o"]
        theirs = gain(partner, score(partner, t["into"], t["out"]))
        assert min(ours, theirs) >= 1 - 1e-8 and abs(ours - t["gain"]) <= .005001
        assert previous >= ours - 1e-8
        previous = ours
    for t in plan["offers"]:
        a, b = t["out"], t["into"]
        after = score(me, a, b)
        changes = impact(after, t)
        # Tied improvements at cent precision go to the larger existing need.
        cents = {n["pos"]: math.floor(changes[n["pos"]] * 3700 + .5) for n in needs}
        assert t["focus"] == (max(cents, key=cents.get) if max(cents.values()) > 0 else None)
        other = assets[b]["o"]
        for owner, years, field, total in ((me, after, "annual", "gain"),
                                           (other, score(other, b, a), "theirAnnual", "partner")):
            delta = [x["total"] - y["total"] for x, y in zip(years, base[owner])]
            check_money(t[total], sum(delta))
            for amount, expected in zip(t[field], delta, strict=True):
                check_money(amount, expected)


sys.path.insert(0, str(ROOT / "tools"))
sys.dont_write_bytecode = True
from draft_sync import check as check_draft_sync
from scouting import chart_data

# Scan whole shipped files, including inlined HTML, JS, CSS and all JSON.
suspect = re.compile(rb'github_pat_|gh[pousr]_[\w]{20}|AKIA[0-9A-Z]{16}|Bearer [\w.-]{12}|'
                     rb'-----BEGIN [^\n]*PRIVATE KEY|claude\.ai/(?:artifact|chat)|'
                     rb'api[_-]?key["\x27 ]*[:=] *["\x27][\w-]{12}|title_points_|dynasty_mocks_2027', re.I)
files = [p for p in ROOT.rglob("*") if p.is_file() and p.relative_to(ROOT).parts[0] not in
         (".git", ".github", "tools", "_maxpf") and p.suffix != ".md"]
for path in files:
    raw = path.read_bytes()
    assert not suspect.search(raw), path
    identifiers = re.findall(rb'(?<![\w.])\d{17,21}(?![\w.])', raw)
    assert not (set(identifiers) - {lid.encode() for lid in IDS.values()}), path
    assert len(raw) < 10_000_000, path
print("Public assets scanned", len(files), sum(p.stat().st_size for p in files), "bytes")

projects = read("data/projects.json")
assert len(projects) == len({p["id"] for p in projects})
desk, = [p for p in projects if p.get("path") == "dynasty"]
assert desk["id"] == "dynasty-desk" and desk["url"].endswith("/vibe-projects-hub/dynasty/")
assert {"dynasty", "ktc-redux", "maxpf/data", "nfl-prospect-model"} <= set(desk["paths"])
assert not any(p.get("path") in ("maxpf", "nfl-prospect-model", "ktc-redux") for p in projects)
html = (ROOT / "nfl-prospect-model/index.html").read_text()
for folder in ["nfl-prospect-model"]:
    built = (ROOT / folder / "index.html").read_bytes()
    for name in ("office.css", "office.js"):
        assert built.count((ROOT / "office" / name).read_bytes()) == 1, (folder, name)
for asset in files:
    if asset.suffix in (".html", ".js", ".mjs"):
        assert not re.search(rb"""target\s*=\s*['"]?_blank|window\.open\s*\(""", asset.read_bytes(), re.I), asset
tables = json.JSONDecoder().raw_decode(html.split("const FILES = ")[1])[0]
display = json.JSONDecoder().raw_decode(html.split("window.PAYOUT_DISPLAY=")[1])[0]
assert set(display) == set(IDS)
drafted = {f"{r['draft_class']}-{int(r['pick'])}": r for pos in ("qb", "rb", "wr", "te")
           for r in tables[pos + "_players"] if r.get("pick") and r["draft_class"] < 2027}
assert len(tables) == 22 and all("picks" not in row for row in tables["rookie_mocks"])
assert all(set(r) == {"stat", "adds", "lo", "hi", "players"} and isinstance(r["players"], int)
           for r in tables["qb_pff_tests"])
for key in IDS:
    extra = display[key]
    assert set(extra) == {"week", "built", "flags", "blends", "levels", "hiddenRB"}
    assert set(extra["levels"]) == {"QB", "RB", "WR", "TE"}
    assert all(0 < x < 40 for x in extra["levels"].values())
    assert 1 <= extra["week"] <= 18 and re.fullmatch(r"\d{4}-\d{2}-\d{2}", extra["built"])
    assert extra["blends"] and extra["blends"].keys() <= drafted.keys()
    assert all(math.isfinite(n) and n >= 0 for n in extra["blends"].values())
    assert all(extra["flags"].get(pick) == "low" for pick in extra["hiddenRB"])
    for pick, flag in extra["flags"].items():
        rb = drafted[pick]
        assert rb in tables["rb_players"] and rb["draft_class"] in (2025, 2026)
        assert flag == ("low" if rb["draft_round"] <= 3 else "high")
    board = chunk("nfl-prospect-model/board", key, 20000)
    assert set(board) == {"rankings", "league", "season", "board", "snapshot", "schema", "consensus"}
    assert board["season"] == 2027 and len(board["board"]) >= 60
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
    rank = {(n, p): i for i, (n, p, _) in enumerate(board["board"], 1)}
    expected = {}
    for pos in ("QB","RB","WR","TE"):
        field = "title_tep_superflex" if pos == "TE" and key == "sf" else "title_" + fmt
        for r in tables[pos.lower()+"_players"]:
            if r["draft_class"]==2027 and r.get(field) is not None and r.get("par_"+fmt) is not None:
                expected[r["player"],pos] = (round(r[field]*3700,5), r["par_"+fmt],r["college"],
                                                r["draft_age"],r.get("birth_date_estimated"),
                                                rank.get((r["player"],pos)),r.get("mdd_rank") or r.get("consensus_rank"))
    assert len(expected) == len(board["rankings"])
    for p in board["rankings"]:
        assert set(p)=={"n","p","school","age","est","value","par","cons","nfl","steps"}
        check_steps(p["p"], p["steps"], p["age"])
        # Past the 24th-ranked rookie the price leans toward the rankings, after the last step.
        assert (p["cons"] or 99) > 24 or abs(p["steps"][key][-1]-p["value"]) < .06, p["n"]
        assert (p["value"],p["par"],p["school"],p["age"],p["est"],p["cons"],p["nfl"])==expected.pop((p["n"],p["p"]))
    check_draft_sync(board, chunk("ktc-redux/values", key, 100000))
    assert f'<span id="snapshot"> from {board["snapshot"]}</span>' in html
    # The offline report must carry the reviewed prices, even if a hosted
    # browser can fetch a newer copy. This also runs in the scoped check.
    report = read(f"ktc-redux/needs-{key}.json")
    assert (extra["built"], extra["week"]) == (report["built"], report["week"]), (
        key, "Rebuild the prospect dashboard with the paired --reports directory")
    assert extra["levels"] == report["levels"]
    assert extra["hiddenRB"] == [k for k in report["hiddenRB"] if k in drafted]
    assert extra["blends"] == {k: v for k, v in report["blends"].items() if k in drafted}
    print(key, "public consensus rows", len(mocks))
# Reconcile every public profile with the standalone source, not just a sample.
def check_rb_scout(chart, plot, rows, index, reference):
    """Verify both weighted production and the scouting inputs against public season logs."""
    model = {r["key"]: r["value"] for r in tables["rb_model"]}
    assert chart["rushWeight"] == model["scout_rush_weight"] == .5
    assert chart["shrinkage"] == model["shrinkage_plays"]
    assert all(set(chart[k]) == set(rows) for k in ("series", "weighted", "career"))
    a, b, c = chart["ageFit"]
    assert all(math.isfinite(v) for v in (a, b, c))
    samples = {"r1": [], "hit": []}
    for pid, item in rows.items():
        src = reference[index["index"][pid][0]]
        assert chart["career"][pid] == src["scout_score"]
        numerator, plays = 0, chart["shrinkage"]
        for s, score, rate in zip(item["college"], chart["series"][pid], chart["weighted"][pid], strict=True):
            if not s.get("team_plays_gp") or s.get("fpp_gp_adj") is None:
                assert score is None and rate is None and not s["counted"]
                continue
            rush = 100 * (.1 * s["rush_yds"] * s["rush_scale"] + 6 * s["rush_td"]) / s["team_plays_gp"]
            assert abs(rate - (s["fpp_gp_adj"] - .5 * rush)) < .000006
            if not s["counted"]:
                assert score is None
                continue
            age = s["age_sep1"]
            x = max(17.5, min(24.5, age)) - 20
            assert abs(score - (s["season_score"] - .5 * (rush - (a*x*x + b*x + c)))) < .000006
            numerator += score * s["career_weight"]
            plays += s["career_weight"]
            if src["group"] == "r1":
                samples["r1"].append((age, score, rate))
            if src.get("nfl_hit") == 1:
                samples["hit"].append((age, score, rate))
        assert abs(numerator / plays - chart["career"][pid]) < .00101
    for col, key in enumerate(("bands", "weightedBands"), 1):
        assert chart[key].keys() == samples.keys()
        for group, pool in samples.items():
            assert [r[:2] for r in chart[key][group]] == [r[:2] for r in plot["bands"][group]]
            for age, count, q25, q50, q75, q90 in chart[key][group]:
                values = sorted(row[col] for row in pool if abs(row[0] - age) <= .5)
                assert len(values) == count >= 8
                for q, displayed in zip((.25, .5, .75, .9), (q25, q50, q75, q90)):
                    i = (count - 1) * q
                    lo, hi = values[int(i)], values[math.ceil(i)]
                    assert abs(displayed - (lo + (hi - lo) * (i % 1))) <= .05000001


def check_stat_lines(index):
    """Box scores are numeric supplements. Only existing profile keys can be published."""
    college = {"qb": ["rush_att"], "te": ["rush_att", "rush_yds", "rush_td"]}
    college["wr"] = college["te"] + ["rec_td"]
    pro = "cmp att yds td int rush_att rush_yds rush_td rec rec_yds rec_td targets lost two".split()

    def validate(name, pos, fields, extra, years):
        path = ROOT / name
        data = read(path)
        assert set(data) == {"fields", "schema", "rows", *extra} and path.stat().st_size < 200000
        assert data["schema"] == 1 and data["fields"] == fields and data["rows"]
        for pid, seasons in data["rows"].items():
            assert pid in index and (not pos or index[pid][1].lower() == pos)
            for season, line in seasons.items():
                assert int(season) in years and len(line) == len(fields)
                assert all(type(v) is int and abs(v) < 10000 for v in line)
        return data

    for pos, fields in college.items():
        data = validate(f"dynasty/stats/college-{pos}.json", pos, fields,
                        {"unverified", "through", "last"}, range(2004, 2027))
        assert all(pid in index and index[pid][1].lower() == pos and pid not in data["rows"]
                   for pid in data["unverified"])
        assert data["last"] == 2026 and 0 < data["through"] <= 25
    for pos in ("qb", "rb", "te", "wr"):
        validate(f"dynasty/stats/nfl-{pos}.json", pos, pro, set(), range(2008, 2026))
    current = validate("maxpf/data/production.json", None, pro, {"season", "weeks"}, range(1, 19))
    assert current["season"] == 2026
    assert {int(w) for log in current["rows"].values() for w in log} == set(current["weeks"])


def check_profiles():
    folder = ROOT / "nfl-prospect-model/profiles"
    index = read(folder / "index.json")
    check_stat_lines(index["index"])
    assert index["schema"] == 1 and len(index["rev"]) == 16
    assert set(index) == {"index", "snapshot", "weeks", "schema", "rev", "flags"}
    assert index["flags"] == {k: v["flags"] for k, v in display.items()}
    assert index["weeks"] == {r["key"]: r["value"] for r in tables["wr_model"]
                              if r["key"] in ("nfl_through_week", "college_through_week", "nfl_min_games")}
    assert index["snapshot"] == read("nfl-prospect-model/board-sf.json")["snapshot"]
    seen, expected_files = set(), {"index.json"}
    for pos in ("qb", "rb", "wr", "te"):
        def load_chunk(name, fields):
            expected_files.add(name + ".json")
            path = folder / (name + ".json")
            obj = read(path)
            assert obj["schema"] == 1 and obj["rev"] == index["rev"]
            assert set(obj) == {"schema", "rev", *fields} and path.stat().st_size < 280000
            return obj

        plot = load_chunk(pos, ["series", "bands", "metrics"])
        reference = {p["player"]: p for p in tables[pos + "_players"]}
        assert len(reference) == len(tables[pos + "_players"])
        logs = {n: {"college": [], "nfl": []} for n in reference}
        for field, suffix in (("college", "seasons"), ("nfl", "nfl")):
            for s in tables[pos + "_" + suffix]:
                logs[s["player"]][field].append(s)
        rows = {}
        for y in {p["draft_class"] for p in reference.values()}:
            chunk_rows = load_chunk(f"{pos}-{y}", ["rows"])["rows"]
            assert not seen.intersection(chunk_rows)
            assert all(index["index"][pid][2] == y for pid in chunk_rows)
            rows.update(chunk_rows)
            seen.update(chunk_rows)
        assert len(rows) == len(reference)
        assert {index["index"][i][0] for i in rows} == set(reference)
        assert set(plot["series"]) <= set(rows)
        for pid, item in rows.items():
            n, tag, year, school, slot, rd = index["index"][pid]
            src = reference[n]
            assert tag == pos.upper() and year == src["draft_class"] and school == src["college"]
            assert rd == src["draft_round"] and slot == (src["pick"] or src.get("mdd_rank") or src.get("consensus_rank"))
            slug = re.sub("[^a-z0-9]", "", n.lower())
            assert pid == (f"d{year}-{slot}" if rd else f"b{year}-{pos}-{slug}")
            assert item.keys() <= {"p", "college", "nfl", "comps", "steps"}
            if "steps" in item:
                check_steps(tag, item["steps"], src["draft_age"])
                for k, f in (("sf", "title_tep_superflex" if tag == "TE" else "title_superflex"), ("1qb", "title_1qb")):
                    assert year == 2027 or abs(item["steps"][k][-1] - 3700 * src[f]) < .06, n
            assert all(src[k] == v for k, v in item["p"].items())
            for k in ("draft_age", "career", "capcar_value3", "capcar_hit", "title_superflex", "title_1qb",
                      "title_tep_superflex", "par_superflex", "par_1qb", "value_superflex", "value_1qb"):
                assert src.get(k) == item["p"].get(k)
            for f in ("college", "nfl"):
                for row, old in zip(item[f], logs[n][f], strict=True):
                    assert all(old[k] == v for k, v in row.items())
                    assert row["season"] == old["season"]
            points = [[s.get("age", s.get("age_sep1")), *(s[k] for k in plot["metrics"]), i, s["counted"]]
                      for i, s in enumerate(logs[n]["college"])]
            assert points == plot["series"].get(pid, [])
            if "comps" in item:
                c = item["comps"]
                assert set(c) == {"ages", "near", "any"}
                assert all(points[i][-1] for i in c["ages"])
                for mode in ("near", "any"):
                    assert len(c[mode]) <= 6
                    for other, score, ids in c[mode]:
                        assert other in rows and 0 <= score <= 100 and len(ids) == len(c["ages"])
                        assert all(i is None or rows[other]["college"][i]["counted"] for i in ids)
        if pos == "rb":
            chart = load_chunk("rb-scout", ["ageFit", "rushWeight", "shrinkage", "series", "weighted",
                                            "career", "bands", "weightedBands"])
            check_rb_scout(chart, plot, rows, index, reference)
        else:
            name = f"dynasty/stats/college-scout-{pos}.json"
            chart = read(name)
            assert (ROOT / name).stat().st_size < 90000
            assert chart == chart_data(pos, tables, index, plot), f"Rebuild {name} with tools/scouting.py"
            assert chart["series"].keys() == plot["series"].keys()
            for pid, points in plot["series"].items():
                for point, score in zip(points, chart["series"][pid], strict=True):
                    if point[-1] and point[0] is not None:
                        assert math.isfinite(score)
                    else:
                        assert score is None
        print(tag, len(rows), "profiles, NFL and college seasons and series verified")
    assert seen == index["index"].keys()
    assert {f.name for f in folder.iterdir()} == expected_files


check_profiles()


def check_classes():
    directory = read("nfl-prospect-model/profiles/index.json")
    players = {(p, r["player"]): r for p in ("QB", "RB", "WR", "TE") for r in tables[p.lower() + "_players"]}
    fields = (
        "id par price age estimated capped score seasons projected base hit hit12 actual ppg games "
        "finish full capital college result held"
    ).split()
    for key, fmt in [("sf", "superflex"), ("1qb", "1qb")]:
        data = chunk("nfl-prospect-model/classes", key, 280000)
        assert set(data) == {"league", "rev", "schema", "columns", "rows", "mocks", "accuracy"}
        assert data["columns"] == fields and data["rev"] == directory["rev"]
        assert {r[0] for r in data["rows"]} == set(directory["index"])
        assert len(data["rows"]) == len(players)
        quotes = chunk("dynasty/stats/pick-values", key, 85000)
        assert set(quotes) == {"schema", "league", "rev", "picks", "rows"}
        assert quotes["rev"] == data["rev"] and quotes["picks"] == [16, 32, 64, 100, 150, 200]
        assert set(quotes["rows"]) == {r[0] for r in data["rows"] if r[fields.index("price")] is not None}
        for pid, amounts in quotes["rows"].items():
            assert len(amounts) == len(quotes["picks"]) and all(type(a) is int and a >= 0 for a in amounts)
            name, tag, year, _, slot, rd = directory["index"][pid]
            if year >= 2027:
                assert amounts == sorted(amounts, reverse=True), (pid, amounts)
            if rd and slot in quotes["picks"]:
                source = players[tag, name]
                field = "title_tep_superflex" if tag == "TE" and key == "sf" else "title_" + fmt
                assert abs(amounts[quotes["picks"].index(slot)] - 3700 * source[field]) <= .50001, (key, pid)
        assert set(data["accuracy"]) == {"QB", "TE"}
        for p, triple in data["accuracy"].items():
            model = {r["key"]: r["value"] for r in tables[p.lower() + "_model"]}
            assert triple == [
                int(model["n"]),
                model["pick_overall" if p == "TE" else "full_overall"],
                None if p == "TE" else model["cap_overall"],
            ]
        for values in data["rows"]:
            assert len(values) == len(fields)
            n, p, year, *rest = directory["index"][values[0]]
            r = players[p, n]
            t = dict(zip(fields, values))
            assert all(
                x is None or isinstance(x, (float, int)) and math.isfinite(x)
                for field, x in t.items()
                if field not in ("id", "finish")
            )
            assert t["par"] == r.get("par_" + fmt) and t["age"] == r["draft_age"]
            assert t["price"] == r["title_tep_superflex" if p == "TE" and key == "sf" else "title_" + fmt]
            assert t["score"] == r["college_score" if p == "QB" else "career"]
            assert t["estimated"] == r["birth_date_estimated"] and t["capped"] == r.get("beyond_range", False)
            assert t["seasons"] == r["n_seasons"] and t["held"] == (r.get("cap_source") == "held out")
            assert t["hit"] == r["hit_" + fmt if p == "QB" else "hit" if p == "TE" else "capcar_hit"]
            assert t["hit12"] == r.get("capcar_hit12")
            suffix = "" if p in ("QB", "TE") else "3" if r.get("nfl_value3") is not None else "_so_far"
            assert t["ppg"] == r.get("nfl_ppg" + suffix) and t["games"] == r.get("nfl_played" + suffix)
            assert t["finish"] == (
                r.get("nfl_tier" + ("_any" if not suffix else "" if suffix == "3" else suffix)) or None
            )
            if p == "QB":
                names = ["value_", "cap_value_", "full_", "cap_full_", "proj_full_", "nfl_value3_", "nfl_"]
                values = [r[q + fmt] for q in names]
            elif p == "TE":
                names = (
                    ["value_tep", "full_tep", "proj_full_tep", "nfl_value3_tep", "nfl_tep"]
                    if key == "sf"
                    else ["capcar_value3", "capcar_full", "proj_full", "nfl_value3", "nfl_value"]
                )
                forecast, full, college, outcome, actual = [r[q] for q in names]
                values = [forecast, forecast, full, full, college, outcome, actual]
            else:
                actual = r["nfl_value3"]
                if actual is None and r["nfl_seasons"]:
                    actual = r["nfl_value_so_far"]
                values = [
                    r[q]
                    for q in ("capcar_value3", "cap_value3", "capcar_full", "cap_full", "proj_full", "nfl_value3")
                ] + [actual]
            assert [
                t[q] for q in ("projected", "base", "full", "capital", "college", "result", "actual")
            ] == values
            if year > 2027:
                assert p in ("RB", "WR") and t["price"] is None and t["projected"] is None
        # Aggregate ranks only. This also catches extra keys, source identifiers and ballots.
        expected = {}
        for m in sorted(tables["rookie_mocks"], key=lambda t: t["n"]):
            assert not m.get("source") or (m["cls"] < 2027 and m["source"] == "FantasyPros")
            if m["format"] != fmt:
                continue
            part = expected.setdefault(
                str(m["cls"]), dict(count=m["mocks"] if m["cls"] == 2027 else None, order=[])
            )
            assert m["n"] == len(part["order"]) + 1
            part["order"].append([m["player"], m["pos"], m.get("note") == "left for 2028"])
        assert data["mocks"] == expected
        print(
            key,
            len(data["rows"]),
            "class rows and",
            sum(len(t["order"]) for t in expected.values()),
            "aggregate ranks",
        )


check_classes()

if options.prospects_only:
    raise SystemExit(0)

from trade_study import sync
from research_study import sync as check_leads
from position_study import sync as check_positions
sync()
check_positions()
check_leads()
redirect = (ROOT / "ktc-redux/index.html").read_text()
assert "location.replace" in redirect and "trades/packages" in redirect and 'id="data"' not in redirect
assert not any(p["id"] == "ktc-redux" for p in projects)
assert "function teamValue(" in (ROOT / "ktc-redux/lineup.js").read_text()
assert "function finderPrice(" in (ROOT / "ktc-redux/finder.js").read_text()
latest = read("maxpf/data/latest.json")
history = read("maxpf/data/history.json")
config = read("maxpf/config.json")
assert latest["username"] == config["username"] == "cpdodger"
assert set(read("maxpf/desk.json")["leagues"]) == set(history) == set(IDS.values()) == {x["id"] for x in latest["leagues"]}
assert len(latest["leagues"]) == 2
shell = ["office/office.js", "office/office.css"] + ["dynasty/" + f for f in ("index.html", "app.js", "style.css")]
shell += ["dynasty/charts.js","dynasty/vendor/d3.min.js","ktc-redux/lineup.js","ktc-redux/finder.js"]
assert sum((ROOT / p).stat().st_size for p in shell) <= 185000
play_module = (ROOT / "dynasty/resale-play-data.mjs").read_text()
play_only = json.loads(play_module.split("export default ", 1)[1].strip().removesuffix(";"))
assert set(play_only) == set(IDS)
for key, lid in IDS.items():
    lg, = [x for x in latest["leagues"] if x["id"] == lid]
    prices = chunk("ktc-redux/values",key,100000)
    cards = chunk("ktc-redux/insights",key,12000)
    basis = chunk("ktc-redux/basis",key,100000)
    # The publisher binds the exact inputs formerly checked against a second UI.
    filename = f"values-{key}.json"
    digests = prices.pop("files")
    expected = {f"{part}-{key}.json" for part in ("trades","insights","needs","basis","values")}
    assert set(digests) == expected | {"finder.js","lineup.js"}
    for part, expected_sha in digests.items():
        raw = ((json.dumps(prices, allow_nan=False, separators=(",", ":")) + "\n").encode()
               if part == filename else (ROOT / "ktc-redux" / part).read_bytes())
        assert hashlib.sha256(raw).hexdigest() == expected_sha, part
    players_full = [{**row, **a} for a,row in zip(prices["assets"],basis["rows"].values(),strict=True)]
    assert prices["lineup"] == dict(QB=1, RB=2, WR=2, TE=1, FLEX=3 if key=="sf" else 2, SFLEX=int(key=="sf"))
    names = lg["teams"]
    assert len(set(names)) == 12 and prices["teams"] == names and (names[lg["me"]] == "cpdodger" or names[lg["me"]].endswith(" (cpdodger)"))
    assert all(n.strip() and not re.search(r"^Team [0-9]+$|[<>|]|[0-9]{17,}",n) for n in names)
    # Only the two configured leagues publish display names. Study inputs stay anonymous.
    for study in ("trades", "research", "positional"):
        text = (ROOT / f"dynasty/{study}-{key}.json").read_text().lower()
        for n in names:
            owner = n.rsplit(" (", 1)[-1].rstrip(")").lower()
            assert not re.search(r"(?<!\w)" + re.escape(owner) + r"(?!\w)", text), (study, key)
    assert all(set(s.get(k,{}))<=set(names) for s in history[lid] for k in ("now","next"))
    assert not lg["error"] and lg["updated"] == latest["generated"] == history[lid][-1]["at"]
    assert not any(k.endswith("_error") for d in (lg, lg["now"], lg["next"]) for k in d)
    assert "unavailable" not in str(lg["notes"]) + lg["next"]["note"]
    assert lg["next"]["tank"]["ktc_asof"] == cards["built"]
    assert lg["board_unit"] == "payout37"
    tank = lg["next"]["tank"]
    assert tank["basis"] == "five-season-all-prizes" and tank["valued"]
    def pick_price(row):
        assert set(row["awards"]) == {"place1", "place2", "place3", "weekly"}
        assert abs(sum(row["awards"].values()) - row["prizes"]) < .001
        value = 0
        for identity, counts in row["slots"].items():
            start = (int(identity.split("-")[0]) - 1) * len(names)
            assert len(counts) == len(names) and sum(counts) == config["sims"]
            value += sum(tank["curve"][start+i]*n for i,n in enumerate(counts)) / sum(counts)
        return value
    kept = pick_price(tank["base"])
    assert abs(kept - tank["base"]["pick_value"]) < .00501
    for scenario in tank["ladder"] + tank["rows"]:
        change = pick_price(scenario) - kept
        cost = (tank["base"]["prizes"] - scenario["prizes"]) / 37
        assert abs(change - scenario["gain"]) < .00501
        assert abs(change * 37 - scenario["gain_cash"]) < .0001
        assert abs(change - cost - scenario["net"]) < .00501
    season = chunk("maxpf/data/desk", key, 10000)
    assert not season["failed"] and season["run"] == latest["generated"]
    assert season["owner"] == lg["me"] and season["sims"] == config["sims"]
    rights = {(p["round"], p["from"]) for p in lg["pick_owners"]
              if p["owner"] == lg["me"] and p["season"] == lg["season"] + 1}
    assert {(p["round"], p["origin"]) for p in season["picks"]} == rights
    board = lg["now"].get("board")
    if rights:
        assert board and board["season"] == lg["season"] + 1 and board["n"] > 0
        assert isinstance(board.get("nfl_adjusted", False), bool)
        assert len(board["picks"]) == len(rights)
        assert {(p["round"], p["from"]) for p in board["picks"]} == {
            (rd, names[origin]) for rd, origin in rights}
        for pick in board["picks"]:
            assert all(0 <= row["took"] <= row["avail"] <= 1 for row in pick["rows"])
            for estimate in pick.get("fav_if_available", {}).values():
                assert 0 <= estimate["n"] <= board["n"]
                assert not estimate["n"] or 0 <= estimate["p"] <= 1
    for p in season["picks"]:
        assert p["from"] == names[p["origin"]] and 1 <= p["exp"] <= 12
        if p["fixed"]:
            assert p["exp"].is_integer() and lg["now"]["rows"][p["origin"]]["playoffs"] == 0
    origin = lg["me"]
    fixed = (lg["last_scored"] >= lg["reg_end"] and lg["now"]["rows"][origin]["playoffs"] == 0
             and max(lg["now"]["probs"][origin]) == 1)
    assert season["originalFixed"] == fixed
    assert history[lid][-1]["season"] == lg["season"]
    check_scoring(lg)
    for period in ("now", "next"):
        rows = lg[period]["rows"]
        fields = ("exp_pick", "top3", "p1", "proj", "playoffs", "title")
        for field in ("exp_pick", "owner_1st", "proj", "record", "top3"):
            assert season[period].get(field) == rows[origin].get(field)
        # History stores each team's original slot, never the current pick owner's.
        assert history[lid][-1][period] == {r["team"]: [r[f] for f in fields] for r in rows}
        grid = lg[period]["probs"]
        assert len(grid) == 12 and all(len(v) == 12 for v in grid)
        # Each published probability is rounded to .001. Allow half a unit per cell.
        for axis in (grid, zip(*grid)):
            for values in axis:
                assert all(0 <= v <= 1 for v in values) and abs(sum(values) - 1) <= .006001
        for i, r in enumerate(rows):
            assert r["i"] == i and grid[i][0] == r["p1"]
            assert abs(sum(grid[i][:3]) - r["top3"]) <= .002001
            assert abs(sum(j * v for j, v in enumerate(grid[i], 1)) - r["exp_pick"]) <= .039501
            assert r["lo"] <= r["hi"]
            assert r["owner_1st"] is None or r["owner_1st"] in names
        assert [r["team"] for r in rows] == names
        # Earlier snapshots follow the current roster order.
        assert set(history[lid][-1][period]) == set(names)
        assert all(len(x.get(period, {})) <= len(names) for x in history[lid])
        for field, total in (("playoffs", lg["playoff_teams"]), ("title", 1)):
            assert abs(sum(r[field] for r in rows) - total) < .007
            assert season[period][field] == rows[lg["me"]][field]
    assert prices["teams"]==names and prices["run"]==season["run"]
    projection = prices["future"]
    # A price for every rookie slot, which the picks teams own have to agree with where their slot is settled.
    assert len(prices["slots"]) == 60 and all(x >= y > 0 for x, y in zip(prices["slots"], prices["slots"][1:]))
    for a in prices["assets"]:
        if a["p"] == "PICK" and a["season"] == 2027 and a.get("lo") == a.get("hi") and a.get("t"):
            at = 12 * (a["rd"] - 1) + int(a["x"].split(".")[1])
            assert abs(prices["slots"][at - 1] - 37 * sum(a["t"])) < 5, a["n"]
    assert projection == read(f"ktc-redux/needs-{key}.json")["future"]
    assert len(projection) == 3
    for j, draft in enumerate(projection):
        assert len(draft) == 12 and abs(sum(r[0] for r in draft)-78) < 0.061
        for slot, *rounds in draft:
            assert 1 <= slot <= 12 and len(rounds) == lg["draft_rounds"]
            assert all(len(t) == 3-j and all(0 <= v < 100 for v in t) for t in rounds)
    # Every tradable right needs exactly one owner, even outside the two simulated drafts.
    slots = {(lg["season"] + n, r, o) for n in (1, 2, 3)
             for r in range(1, lg["draft_rounds"] + 1) for o in range(len(names))}
    inventory = {(r["season"], r["round"], r["from"]): r["owner"] for r in lg["pick_owners"]}
    picks = [r for r in prices["assets"] if r["p"] == "PICK"]
    assert set(inventory) == slots and len(picks) == len(slots) == len(lg["pick_owners"])
    assert {(p["season"], p["rd"], p["frm"]): p["o"] for p in picks} == inventory
    for p in picks:
        lag = p["season"] - cards["years"][0]
        assert p["o"] in range(len(names)) and p["t"][:lag] == [0] * lag
        assert bool(p.get("generic")) == (lag == 2)
        assert (lag > 0) == ("extra" in p)
    for rd in range(1, lg["draft_rounds"] + 1):
        assert len({(tuple(p["t"]), p["extra"]) for p in picks if p.get("generic") and p["rd"] == rd}) == 1
    for item in prices["assets"]:
        assert set(item) <= {"n","p","o","nfl","age","s","t","extra","generic","k","gap","season","rd","frm","x","lo","hi","history"}
        if item["p"]!="PICK":
            assert len(item["history"])==len(prices["history"])
    audit = chunk("ktc-redux/flags", key, 64000)
    assert all(audit[k] == cards[k] for k in ("run", "market", "built", "week"))
    review = hashlib.sha256((ROOT / f"ktc-redux/flags-{key}.json").read_bytes()).hexdigest()
    assert prices["review"] == review
    flags = audit["flags"]
    assert len(flags) == len({f["asset"] for f in flags}) == len({f["id"] for f in flags})
    identities = {(r["owner"], r["pos"], r["name"]): "n" + str(r["pid"]) for r in lg["rosters"]}
    screened = audit["passed"] + [[f["asset"], f["id"]] for f in flags]
    assert sorted(screened) == [[i, identities[p["o"], p["p"], p["n"]]]
                                for i, p in enumerate(prices["assets"]) if p["p"] != "PICK"]
    # KTC $ minus our price, the number every shortlist sorts by. To the cent, like the audit, so a tie keeps the roster order there too.
    def dollars(a):
        return math.floor(3700 * (sum(a.get("t") or []) + (a.get("extra") or 0)) + .5) / 100
    pool = [a for a in prices["assets"] if a.get("t") and (a.get("k") or 0) > 0]
    rate = sum(map(dollars, pool)) / sum(a["k"] ** 1.9 for a in pool)
    premium = {i: round(rate * a["k"] ** 1.9 - dollars(a), 2) for i, a in enumerate(prices["assets"])
               if a.get("t") and (a.get("k") or 0) > 0}
    for side,sign in (("above",1),("below",-1)):
        ordered = sorted((i for i,p in enumerate(prices["assets"]) if p["p"] != "PICK"
                          and premium.get(i, 0)*sign>0), key=lambda i: -sign*premium[i])
        assert [(f["rank"],f["asset"]) for f in flags if f["side"] == side and f["rank"]] == list(enumerate(ordered[:25],1))
    for f in flags:
        player = prices["assets"][f["asset"]]
        r, = [r for r in lg["rosters"] if (r["name"],r["owner"],r["pos"]) == (player["n"],player["o"],player["p"])]
        assert f["id"]=="n"+str(r["pid"]) and (f["name"],f["pos"],f["gap"])==(player["n"],player["p"],player.get("gap"))
        assert (f["premium"] is None) == (f["asset"] not in premium) and abs((f["premium"] or 0) - premium.get(f["asset"], 0)) < .011
        assert f["type"] in ("suspected_model_flaw","missing_information","plausible_market_disagreement")
        assert f["reason"].strip() and f["tags"]
    blocked = {f["asset"]:f["reason"] for f in flags if f["type"]!="plausible_market_disagreement"}
    assert cards["checks"] == {str(i):v for i,v in blocked.items()}
    assert cards["cleared"] == [f["asset"] for f in flags if f["asset"] not in blocked]
    assert cards["provisional"] == [f["asset"] for f in flags if audit["jobs"].get(f["id"],{}).get("provisional")]
    # Keep roster and peer cautions intact. Check the trade-only exception
    # against the weekly review, without interpreting the reason text.
    reserve = {f["asset"] for f in flags if f["type"] == "missing_information"
               and "availability" in f["tags"] and "IR only" in f["tags"]}
    assert cards["ir"] == [i for i,p in enumerate(prices["assets"]) if p.get("s") == "IR"
                           and (i not in blocked or i in reserve) and i not in cards["provisional"]
                           and p["n"] not in cards["rbFlags"]]
    needs = chunk("ktc-redux/needs", key, 30000)
    trades = chunk("ktc-redux/trades", key, 120000)
    for part in (cards, needs, trades):
        assert part["review"] == review
        assert part["run"] == season["run"] and part["market"] == audit["market"]
        assert part["built"] == cards["built"] and part["rosters"] == latest["generated"][:10]
        assert part["discount"] == .08 and part["years"] == cards["years"][:len(part["years"])] and 0 <= part["haircut"] < .1
    # MaxPF's copy_redux.py rebuilds this with tools/build_resale_play.py and
    # stamps the lazy module graph. No stale player or unpublished fields.
    assert f"export const season = {basis['years'][0]};" in play_module
    priced = {p["p"] + " " + p["n"]: p for p in prices["assets"] if p["p"] != "PICK" and p.get("t")}
    assert set(play_only[key]) == set(priced), "Rebuild annual play after the roster export"
    for label, (path, play) in play_only[key].items():
        assert path == [round(100 * n) for n in priced[label]["t"]], f"Rebuild annual play for {label}"
        assert type(play) in (float, int) and math.isfinite(play) and play >= 0
    assert basis["review"] == review
    notes = {f["id"]:f["reason"] for f in flags if f["asset"] not in blocked}
    assert {i:x["context"] for i,x in basis["rows"].items() if "context" in x} == notes
    assert basis["run"] == prices["run"] and basis["scored"] == lg["last_scored"]
    assert basis["deadline"] == lg["trade_deadline"] and basis["season"] == lg["season"]
    assert all(basis[k] == needs[k] for k in ("levels", "years", "week", "market", "built"))
    roster = {(p["owner"], p["pos"], p["name"]): p for p in lg["rosters"]}
    for (uid, x), a in zip(basis["rows"].items(), prices["assets"], strict=True):
        assert "schedule" not in x, "Rebuild the profile export without the retired schedule comparison"
        assert all(x[k] == a[k] for k in ("n", "p", "o", "g", "r", "weight", "f", "career", "cls", "pick", "src") if k in a)
        if a["p"] == "PICK":
            assert uid == f"{key}-{a['season']}-{a['rd']}-{a['frm']}"
        else:
            player = roster[a["o"], a["p"], a["n"]]
            assert uid == "n" + player["pid"]
            if x.get("entry") and x.get("cls"):
                assert x["entry"] == x["cls"]
            if "steps" in x:
                step = x["steps"]
                assert set(step) <= {"s", "i", "u", "job", "role", "draft", "team", "why", "out"} and [len(step[k]) for k in "siu"] == [6, 8, 3]
                last = next((step[k] for k in ("out", "team", "draft", "role", "job") if k in step), step["s"][-1])
                assert ("team" in step) == ("why" in step) and ("why" not in step or step["why"][0] or step["why"][2]), a["n"]
                assert abs(last - 37 * sum(a["t"])) < 2 and min(step["s"]) >= 0, a["n"]

    assert cards["rbFlags"] == needs["rbFlags"] == trades["rbFlags"]
    assert prices["roles"]=={y:v["roles"] for y,v in needs["needs"].items()}
    assert all(re.fullmatch(r"20[0-9]{2}-[0-9]{1,3}", k) and math.isfinite(v) and v >= 0
               for k, v in needs["blends"].items())
    for r in players_full:
        if r.get("src") == "blend":
            assert needs["blends"][f"{r['cls']}-{r['pick']}"] == round(sum(r["t"]), 2)
    for name, flag in needs["rbFlags"].items():
        player, = [p for p in players_full if p["n"] == name and p["p"] == "RB"]
        assert flag in ("low", "high")
        if flag == "low" and player.get("gap") is not None:
            assert -player["gap"] * 5 < player["k"]
        if player.get("src") == "blend":
            assert display[key]["flags"][f"{player['cls']}-{player['pick']}"] == flag
    assert cards["lead"] == needs["needs"][str(len(cards["years"]))]["roles"][0]
    players = {p["n"] for p in prices["assets"] if p["p"] != "PICK"}
    assert cards["trade"] == next((r for r in trades["comparisons"] if r["send"] in players and r["receive"] in players), None)
    assert all(set(r)=={"n","k","t5","gap"} for r in cards["tiers"])
    for swap in trades["comparisons"]:
        assert swap["get"] >= swap["floor"] and len(swap["first"]) == 2
        assert swap["partner"] in names and swap["floor"] == math.floor(.5 + swap["give"] * (1-trades["haircut"]))
        assert all(math.isfinite(swap[k]) for k in ("mine", "other", "get"))
        for side, who in enumerate(("send", "receive")):
            owner = lg["me"] if not side else names.index(swap["partner"])
            player, = [x for x in players_full if x["n"] == swap[who] and x["o"] == owner]
            i = players_full.index(player)
            assert swap["status"][side] == player.get("s")
            assert i in cards["ir"] if player.get("s") == "IR" else i not in blocked
            assert swap["raw"][side] == player["k"] and swap["gaps"][side] == player["gap"]
    # Reconcile the weekly shortlist with the actual price rows and finder.
    plan = trades["plan"]
    me = prices["me"]
    assert plan["owner"] == me == lg["me"]
    assets = prices["assets"]
    held = {i for i,a in enumerate(assets) if i in blocked or i in cards["provisional"]
            or a.get("s") or a["n"] in cards["rbFlags"]}
    trade_held = held.difference(cards["ir"])
    assert set(plan["caution"]) == {i for i in held if assets[i]["o"] == me}
    own = [a for a in assets if a["o"] == me]
    portfolio = plan["portfolio"]
    assert abs(portfolio["total"][0] - sum(map(dollars, own))) < .01
    assert abs(portfolio["total"][0] - sum(portfolio[k][0] for k in ("starters","bench","picks"))) < .01
    assert abs(portfolio["picks"][0] - sum(dollars(a) for a in own if a["p"] == "PICK")) < .01
    assert plan["prizes"] == dict(years=5, paths=32768, method="paired-v1", rate=.08, primary="lineup")
    assert cards["years"] == list(range(lg["season"]+1, lg["season"]+6))
    assert len(trades["recent"]) == len(lg["trades"])
    for record in trades["recent"]:
        assert set(record) == {"when","teams","items","other"}
        pair = set(record["teams"])
        assert len(pair) == 2 and pair <= set(range(len(names)))
        for item in record["items"] + record["other"]:
            assert {item["from"],item["to"]} == pair
            assert set(item) in ({"from","to","id"}, {"from","to","label"})
    seen = set()
    for idea in plan["uneven"]:
        left, right = idea["out"], idea["into"]
        ids = left + right
        assert (len(left),len(right)) in {(1,2),(2,1)} and len(set(ids)) == 3
        assert frozenset(ids) not in seen and not trade_held.intersection(ids)
        seen.add(frozenset(ids))
        assert all(0 <= i < len(assets) and assets[i]["t"] and assets[i]["k"] > 0 for i in ids)
        assert {assets[i]["o"] for i in left} == {me}
        assert len({assets[i]["o"] for i in right}) == 1 and assets[right[0]]["o"] != me
        a,b = (assets[i]["k"] for i in (left if len(left)==2 else right))
        assert a >= b >= .15*a
        assert min(idea["gain"], idea["partnerGain"]) >= 1
        assert min(idea["give"],idea["get"]) >= math.floor(.5 + max(idea["give"],idea["get"])*(1-trades["haircut"]))
    for row in trades["comparisons"] + plan["packages"] + plan["uneven"]:
        check = row["prize"]
        assert set(check) == {"us", "them", "se", "otherSe", "finish", "weekly", "tail"}
        assert all(math.isfinite(x) for x in check.values()) and min(check["se"], check["otherSe"]) >= 0
        assert abs(check["us"] - sum(check[k] for k in ("finish", "weekly", "tail"))) <= .020001
    check_starters(prices, plan)
    assert plan["peak"] == min(range(3), key=lambda j: sum(plan["ranks"][j:j+3]))
    for i in plan["sell"] + plan["monitor"]:
        a = assets[i]
        assert a["p"] == "WR" and a["o"] == me and i not in held
        assert sum(b["p"]=="WR" and (b.get("k") or 0) > a["k"] for b in assets) >= 12
        assert (i in plan["sell"]) == (premium[i] >= 20)
    for t in plan["targets"]:
        a = assets[t["id"]]
        assert t["id"] not in held and a["o"] != me and premium[t["id"]] <= 0
        assert a["p"] in (("RB", "WR", "TE") if t["pos"] == "FLEX" else (t["pos"],))
        assert t["gain"] > 0
    for idea in plan["packages"]:
        indices = idea["out"] + idea["into"]
        assert len(idea["out"]) == len(idea["into"]) == 2 and len(set(indices)) == 4
        assert not trade_held.intersection(indices) and all(assets[i]["p"] != "PICK" for i in indices)
        assert all(assets[i]["o"] == me for i in idea["out"])
        assert len({assets[i]["o"] for i in idea["into"]}) == 1 and assets[idea["into"][0]]["o"] != me
        assert idea["focus"] is None or any(n["pos"] == idea["focus"] and n["gap"] > 0 for n in plan["needs"])
    extras = plan.get("signalExtras", [])
    seen_packages = {frozenset(t["out"] + t["into"]) for t in plan["packages"]}
    for indices in extras:
        assert len(indices) == len(set(indices)) == 4
        assert frozenset(indices) not in seen_packages
        seen_packages.add(frozenset(indices))
        assert all(type(i) is int and 0 <= i < len(assets) and assets[i]["p"] != "PICK" for i in indices)
        assert any(cards["rbFlags"].get(assets[i]["n"]) == "low" for i in indices)
        assert all(i in cards["ir"] or (i in cards["cleared"] and i not in cards["provisional"]
                   and not assets[i].get("s") and cards["rbFlags"].get(assets[i]["n"]) != "high") for i in indices)
        a,b,c,d = (assets[i] for i in indices)
        assert a["o"] == b["o"] == me != c["o"] == d["o"]
    assert len(plan["offers"]) <= 3
    for t in plan["offers"]:
        a,b = assets[t["out"]],assets[t["into"]]
        assert not trade_held.intersection((t["out"],t["into"])) and a["o"] == me != b["o"]
        offer = trades["comparisons"][t["index"]]
        assert (offer["send"],offer["receive"],offer["partner"]) == (a["n"],b["n"],names[b["o"]])
        assert t["priceOK"] == (offer["give"] >= math.floor(.5 + offer["get"] * (1 - trades["haircut"])))
        assert abs(dollars(b) - dollars(a) - t["net"]) < .01
        for annual, total, ref in (("annual","gain","mine"),("theirAnnual","partner","other")):
            assert len(t[annual]) == 5 and abs(sum(t[annual])-t[total]) <= .031
            assert abs(37*offer[ref]-t[total]) <= .20
        assert t["gain"] >= 1 and t["both"] == (t["partner"] >= 1)
        assert t["both"] or (t["priceOK"] and max(t["theirAnnual"]) >= 1)
    for horizon in {1, 3, len(cards["years"])}:
        sub = needs["needs"][str(horizon)]
        assert all(x["team"] in names and x["gain"] > x["loss"] for x in sub["incoming"] + sub["outgoing"])
        assert all(min(x["mine"], x["other"]) >= .05 and x["get"] >= x["floor"] and x["partner"] in names
                   for x in sub["targets"] + sub["reverse"])
    # 2026 display-only contract. Never pool these rows with historical
    # replays, validate a forecast against them, or include them in prices.
    split = chunk("maxpf/data/season", key, 20000, schema=2)
    assert split["displayOnly"] is True and split["season"] == 2026 and split["run"] == season["run"]
    fields = {"schema", "league", "displayOnly", "season", "run", "failed"}
    if split["failed"]:
        assert set(split) == fields
        print(f"{key} player display unavailable. Check the MaxPF refresh.", file=sys.stderr)
    else:
        assert split["failed"] is False and set(split) - {"ownerSwing"} == fields | {"through", "live", "rows", "sims", "points", "games", "asOf"}
        assert split["asOf"].endswith("+00:00")
        assert split.get("ownerSwing", {}).keys() <= split["rows"].keys()
        assert all(math.isfinite(x) for x in split.get("ownerSwing", {}).values())
        assert split["through"] == season["week"] and split["live"] == (lg["weekly"]["live"] or None)
        assert split["sims"] == season["sims"] and season["season"] == 2026
        assert set(split["rows"]) == {"n"+r["pid"] for r in lg["rosters"] if r["pos"] in ("QB","RB","WR","TE")}
        assert split["points"].keys() == split["games"].keys() == split["rows"].keys()
        assert all(type(g) is int and 0 <= g <= (split["live"] or split["through"]) for g in split["games"].values())
        assert all(type(x) in (float, int) and math.isfinite(x) for x in split["points"].values())
        for uid, pair in split["rows"].items():
            assert re.fullmatch(r"n[0-9]{1,8}", uid) and isinstance(pair, list) and len(pair) == 2
            assert all(type(x) in (float, int) and math.isfinite(x) for x in pair)
            assert pair[0] >= 0 and sum(pair) >= -0.0001
    earned = read(f"dynasty/earned-{key}.json")
    assert earned["basis"] == "typical" and set(earned) == {"league","through","rows","points","basis"} and earned["league"] == key and earned["through"] == 2025
    profile_keys = read("nfl-prospect-model/profiles/index.json")["index"]
    for uid, seasons in earned["points"].items():
        assert uid in profile_keys and seasons
        for y, points in seasons.items():
            assert 2008 <= int(y) <= earned["through"] and math.isfinite(points)
    for uid, seasons in earned["rows"].items():
        assert (uid in profile_keys or re.fullmatch(r"n[0-9]{1,7}",uid)) and seasons
        for y, amount in seasons.items():
            assert 2008 <= int(y) <= earned["through"] and math.isfinite(amount) and amount >= 0
    research = chunk("dynasty/research", key, 12000, schema=2)
    assert research["tradingCost"] == 0
    mature = chunk("dynasty/mature", key, 3200)
    assert mature["settlement"] == "half-model-half-market" and mature["last"] == 2021
    assert mature["asof"] == research["asof"]
    assert set(mature["groups"]) == {lead["id"] for lead in research["leads"]}
    for code, g in mature["groups"].items():
        assert 0 < g["players"] <= g["n"] == research["audit"][code]["n"]
        assert g["calls"] >= g["flips"] > 0 and g["epL"] <= g["epH"]
        assert all(v is None or type(v) is int for v in g.values())
    tiers = [mature["wr"][k] for k in ("WR1", "WR13", "WR25", "WR49")]
    for group in tiers:
        assert group["epL"] <= group["epH"]
        assert abs(group["cost"] - group["paid"] - group["priceBias"]) <= 1
        assert abs(group["price_model"] - group["paid"] - group["modelBias"]) <= 1
    # Stop for editorial review if the deletion or uncertainty caveat changes.
    if key == "1qb":
        assert all(max(g["halfedge"], g["trimOne"], g["trim"]) < 0 for g in tiers)
        assert tiers[0]["epL"] < 0 < tiers[0]["epH"] and all(g["epH"] < 0 for g in tiers[1:])
        assert -tiers[0]["modelBias"] > tiers[0]["priceBias"] > 0
    else:
        assert all(g["epL"] < 0 < g["epH"] for g in tiers)
    chart = read(f"dynasty/positional-{key}.json")
    assert research["positions"]["date"] == chart["asOf"]
    assert research["positions"]["gaps"] == chart["today"][f"ktc-{chart['players']}"]["live"]["perTeam"]
    history_types = read(f"dynasty/trades-{key}.json")["types"]
    reviews = {}
    for family in [research["audit"],chart["audit"],{k:r["audit"] for k,r in history_types.items()}]:
        for group, a in family.items():
            passed = sum([a["verdict"]=="likely market inefficiency",a["screen"],a["mechanism"]])
            assert a["grade"] == (["Low","Low","Medium","High"][passed] if a["n"] else "Provisional")
            if a["verdict"]=="likely model deficiency":
                reviews[group]=[a["ours"],a["theirs"],a["n"]]
    assert research["review"]==reviews
    assert set(research["reviewNotes"]) == set(reviews)
    assert all(isinstance(note, str) and note.strip() for note in research["reviewNotes"].values())
    assert len(research["close"]) == 4 and len(research["deals"]) == 3
    for deal in research["deals"]:
        source = history_types[deal["type"]]
        assert all(source[k] == deal[k] for k in ("n", "margin", "market", "cash", "rawMargin", "season95"))
    assert set(prices["comparisons"]) == {lead["id"] for lead in research["leads"]}
    for code, matches in prices["comparisons"].items():
        for match in matches:
            assert match["asset"] not in blocked
            asset = prices["assets"][match["asset"]]
            assert asset["o"] == lg["me"]
            if code == "depth":
                assert asset["p"] == "WR" and match["rank"] >= 13
            if code == "D":
                assert asset["p"] == "QB" and asset["age"] >= 30
            if code == "G":
                assert asset["rd"] == 1 and asset["season"] == lg["season"] + 1
            comp = match["comparison"]
            if comp:
                assert not set(comp["peers"]).intersection(blocked)
                peers = [prices["assets"][i] for i in comp["peers"]]
                assert match["eligible"] and peers and len(set(comp["peers"])) == len(peers)
                for peer in peers:
                    assert peer["o"] != lg["me"] and peer["p"] != "PICK"
                    assert max(peer["k"], asset["k"]) <= 1.05 * min(peer["k"], asset["k"])
                    if code == "swap":
                        assert {asset["p"], peer["p"]} == {"WR", "RB"}
                baseline = sum(sum(p["t"]) for p in peers) / len(peers)
                assert abs(comp["gap"] - 37 * (sum(asset["t"]) - baseline)) < .0051
    assert research["leads"] and research["asof"]
    assert len({r["id"] for r in research["leads"]}) == len(research["leads"])
    for lead in research["leads"]:
        assert all(lead[k] for k in ("title", "why", "now", "later", "context", "caution"))
        assert lead["grade"] == research["audit"][lead["id"]]["grade"] and lead["real"] * lead["net"] > 0
        assert 0 <= lead["positive"] <= lead["years"] <= lead["n"]
        assert len(lead["season"]) == len(lead["player"]) == 2
        assert lead["end"] == 2025 and lead["years"] == 2026 - lead["start"]
    # Us or KTC. The card's headline and the stars headline are written for these results.
    versus = chunk("dynasty/versus", key, 2600)
    calls = {f"{c[0]} {c[1]}": c for c in versus["calls"]}
    assert set(calls) == {f"{side} {pos}" for side in ("buy", "sell") for pos in ("QB", "young QB", "RB", "late RB", "WR", "TE")}
    assert versus["seasons"] == [2020, 2024] and versus["line"] == 1.2
    assert {c for c, v in calls.items() if v[8] == "trust"} == {"buy RB", "sell WR", "sell QB" if key == "sf" else "sell late RB"}
    for side, pos, n, ktc, returned, years, each, held, status in calls.values():
        assert (n < 20) == (status == "few") and min(ktc, returned) > 0 and len(years) == 5 and set(years) <= {0, 1} and 0 <= each <= 100
        assert status in {"trust", "mixed", "few", "even", "ktc"} and len(held) == 4
        if status == "trust":
            assert (returned > ktc) == (side == "buy") and sum(years) >= 3 and (held[0] > 0) == (side == "buy") == (held[2] > 0)
    assert set(versus["trade"]) == ({"WR", "QB"} if key == "sf" else {"WR"})
    for t in versus["trade"].values():
        assert all(t[k][0] > 0 and t[k][1] >= 3 for k in ("career", "season", "august", "any", "late"))
    # What the card says about two backs at one price, and about the early-round backs KTC likes more than we do.
    assert versus["rounds"]["rest"] > 0 and all(versus["rounds"][k][0] > 0 and versus["rounds"][k][1] == 5 for k in ("career", "august"))
    assert calls["sell RB"][6] > 50 and len(versus["rounds"]["missed"]) == 3
    # Players off their first team. The card says KTC overpays at every position but quarterback.
    assert set(versus["moved"]) == {"QB", "RB", "WR", "TE"}
    assert all(versus["moved"][p][0] < versus["moved"][p][1] - .1 and versus["moved"][p][2] >= 4 for p in ("RB", "WR", "TE"))
    # When to trade. The card says to sell backs in January because they were down by May every time.
    when = versus["timing"]
    backs = {day: v for day, v in zip(when["days"], when["change"]["RB"])}
    assert when["years"] == 6 and backs["05-10"][1] == backs["08-28"][1] == 0 and backs["05-10"][0] <= -8
    assert all(k[0] < "03" and "06" < k[1] < "09" for k in when["best"]["RB"].values())
    assert set(when["change"]) == set(when["best"]) == {"QB", "RB", "WR", "TE"} and all(len(v) == 4 for v in when["change"].values())
    assert versus["drift"]["sell WR"][1] == 5 and versus["drift"]["sell WR"][0] < versus["drift"]["buy RB"][0] - .05
    assert all(v[0] > 0 for v in when["season"]["rookie"].values()) and all(v[0] < 0 for v in when["season"]["late"].values())
    assert versus["waiting"]["August 28"][0] > 0 and versus["waiting"]["August 28"][1] >= 3
    assert 0 < versus["held"][0] < versus["trade"]["WR"]["career"][0] and versus["held"][1] >= 4
    top, middle, _, bench = versus["stars"]["tiers"]
    assert max(top, bench) < 1 < middle if key == "sf" else top > 1 and versus["stars"]["ahead"] >= 4
    entry = shell + [f"ktc-redux/values-{key}.json", f"maxpf/data/desk-{key}.json", f"ktc-redux/insights-{key}.json"]
    # Weekly data moves this by a few hundred bytes, and another gzip version by about a hundred. Keep that much room or the refresh stops here.
    assert sum(map(size, entry)) <= 78000
    print(key, "cold bytes / gzip", sum((ROOT / f).stat().st_size for f in entry), sum(map(size, entry)),
          "next", season["next"], "Sleeper max gap", lg["check"]["max_gap"])

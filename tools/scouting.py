"""Build season scores and comparison bands from the released prospect tables.

The league-specific five-year grades stay in classes-*.json. These small series
describe the underlying college performance, on each position's own scale.
The prospect exporter already publishes the paired series for running backs.
"""
from collections import defaultdict
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROSPECTS = ROOT / "nfl-prospect-model"
# The WR scouting fit freezes the teammate set of its training classes here.
WR_FIT_END = 2021


def later_teammates(tables):
    """Teammates the WR pricing tables include but the frozen scouting fit omits."""
    later = defaultdict(float)
    for pos in ("wr", "te"):
        picks = {p["player"]: p["pick"] for p in tables[pos + "_players"]}
        for s in tables[pos + "_seasons"]:
            pick = picks[s["player"]]
            if pick and s["draft_class"] > WR_FIT_END and (s.get("rec") or 0) > 0:
                later[s["season"], s["college"]] += (32 / pick) ** .25
    return later


def chart_data(pos, tables, index, base):
    model = {r["key"]: r["value"] for r in tables[pos + "_model"]}
    players = {p["player"]: p for p in tables[pos + "_players"]}
    ids = {v[0]: pid for pid, v in index["index"].items() if v[1].lower() == pos}
    series = {pid: [] for pid in base["series"]}
    samples = defaultdict(list)
    later = later_teammates(tables) if pos == "wr" else {}
    rate = model.get("college_rate10", 0) / 10
    career = {}
    logs = defaultdict(list)
    for s in tables[pos + "_seasons"]:
        logs[s["player"]].append(s)
    for name, p in players.items():
        pid = ids[name]
        rows = logs[name]
        career[pid] = p[{"wr": "scout_score", "qb": "college_score", "te": "scout_score"}[pos]]
        numerator = denominator = 0
        for i, (s, point) in enumerate(zip(rows, base["series"].get(pid, []), strict=True)):
            age = s.get("age", s.get("age_sep1"))
            if [age, i, s["counted"]] != [point[0], *point[-2:]] or p["draft_class"] != s["draft_class"]:
                raise ValueError(f"Unpaired college season for {pid}")
            if not s["counted"] or age is None:
                series[pid].append(None)
                continue
            score = s["season_score"]
            if pos == "qb":
                # The exported college score puts rushing and passing on one
                # scale. The career averages use different exposure weights.
                score += rate * s["rush_score"]
            elif pos == "wr":
                # Replace pricing credit with scouting credit, retaining the
                # exact same age and schedule adjustment. Check every career.
                mates = s["teammate_weight"]
                omitted = later.get((s["season"], s["college"]), 0) if p["draft_class"] <= WR_FIT_END else 0
                if omitted > mates + .00051:
                    raise ValueError(f"Review WR teammate set for {pid}")
                score += model["scout_teammate_credit"] * max(0, mates - omitted) - model["teammate_credit"] * mates
                numerator += score * s["career_weight"]
                denominator += s["career_weight"]
            # A TE's age-adjusted season score already contains teammate credit.
            value = round(score, 5)
            series[pid].append(value)
            if p["group"] == "r1" or (pos == "te" and p["group"] == "r2"):
                samples["r1"].append((age, value))
            if pos == "qb":
                for key, fmt in (("sf", "superflex"), ("1qb", "1qb")):
                    if p["nfl_hit_" + fmt] == 1:
                        samples[key].append((age, value))
            elif p["nfl_hit"] == 1:
                samples["hit"].append((age, value))
        # The published inputs and career scores are rounded independently.
        if pos == "wr" and abs(numerator / (denominator + model["shrinkage_attempts"]) - career[pid]) > .0012:
            raise ValueError(f"WR scouting inputs differ for {pid}")
        if pos == "qb" and rows and abs(p["career"] + rate * p["rush"] - career[pid]) > .0015:
            raise ValueError(f"QB college score differs for {pid}")

    bands = {}
    for group, grid in base["bands"].items():
        bands[group] = []
        for age, n, *_ in grid:
            window = sorted(score for a, score in samples[group] if abs(a - age) <= .5)
            if n != len(window) or n < 8:
                raise ValueError(f"Wrong peer group for {pos} {group} at {age}")
            row = [age, n]
            for pct in (.25, .5, .75, .9):
                x = pct * (n - 1)
                lo, hi = window[int(x)], window[math.ceil(x)]
                row.append(math.floor((lo + (hi - lo) * (x % 1)) * 100 + .5) / 100)
            bands[group].append(row)
    return dict(schema=1, rev=index["rev"], series=series, career=career, bands=bands,
                **({"rushRate": round(rate, 5)} if pos == "qb" else {}))


def build():
    tables = json.JSONDecoder().raw_decode((PROSPECTS / "index.html").read_text().split("const FILES = ")[1])[0]
    index = json.loads((PROSPECTS / "profiles/index.json").read_text())
    for pos in ("qb", "te", "wr"):
        base = json.loads((PROSPECTS / f"profiles/{pos}.json").read_text())
        if base["rev"] != index["rev"]:
            raise ValueError("Mixed profile releases")
        doc = chart_data(pos, tables, index, base)
        path = ROOT / f"dynasty/stats/college-scout-{pos}.json"
        path.write_text(json.dumps(doc, allow_nan=False, separators=(",", ":")) + "\n")
        print(pos, sum(len(v) for v in doc["series"].values()), "college seasons")


if __name__ == "__main__":
    build()

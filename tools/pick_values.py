"""Reprice the public prospects at six known NFL picks for the player pages.

Run after the matching prospect model's offline build and public export.
Only existing public IDs and whole-dollar quotes leave the working directory.
"""
import argparse
import json
import math
from pathlib import Path
import sys

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "nfl-prospect-model"
PICKS = [16, 32, 64, 100, 150, 200]
LEAGUES = {"sf": "superflex", "1qb": "1qb"}


def read(path):
    return json.loads(path.read_text())


def quotes(source, work, index):
    sys.path.insert(0, str(source / "tools"))
    import trade_par as model
    import late_rookies

    out, boards = source / "outputs", source / "boards"
    rates, career = read(boards / "trade_par.json"), read(boards / "adjacent.json")
    rule = read(boards / "rank_pull.json")
    ranks = {(r["cls"], r["format"], r["player"], r["pos"]): r["n"]
             for r in read(out / "rookie_mocks.json")["rows"]}
    ids = {(year, pos, name): pid for pid, (name, pos, year, *_) in index["index"].items()}
    assert len(ids) == len(index["index"])
    seasons = model.seasons()
    results = {lg: {} for lg in LEAGUES}

    for pos in model.POS:
        originals = model.read(pos, work, out).reset_index(drop=True)
        originals["row"] = originals.index
        n = len(originals)
        # All original rows keep their role in the fit. Only the copies get
        # hypothetical picks. A nonempty pick requests the known-selection rules.
        extra = model.price_curve.scenarios(originals.assign(pick=1.), picks=PICKS)
        extra["cap_source"] = "scenario"
        extra["row"] = extra.index + n
        frame = pd.concat([originals, extra], ignore_index=True)
        changes = model.season_changes(out, work) if pos == "WR" else None
        for lg, fmt in LEAGUES.items():
            field = "title_tep_superflex" if pos == "TE" and lg == "sf" else "title_" + fmt
            values = {}
            for rows, _, annual in model.priced(frame, seasons, lg, rates[lg], career[lg], changes):
                for i, path in zip(rows, annual, strict=True):
                    # Match the exporter's rounding before using the same rookie
                    # adjustment. The aggregate rookie order stays fixed.
                    year, player = frame.at[i, "draft_class"], frame.at[i, "player"]
                    q = {field: round(float(path @ model.W / 100), 6)}
                    if year >= late_rookies.FIRST:
                        q.update({f"title_points_{lg}_{t}": round(float(v), 7)
                                  for t, v in enumerate(path, 1)})
                        late_rookies.apply(q, pos.lower(), lg, fmt, ranks.get((year, fmt, player, pos)), rule)
                    values[i] = q[field]
            assert len(values) == len(frame)
            for i, r in originals.iterrows():
                pid = ids[r.draft_class, pos, r.player]
                assert math.isclose(r[field], values[i], abs_tol=1e-6), (lg, pid, r[field], values[i])
                start = n + i * len(PICKS)
                amounts = [math.floor(values[j] * 3700 + .5) for j in range(start, start + len(PICKS))]
                if r.draft_class >= 2027:
                    assert amounts == sorted(amounts, reverse=True), (lg, pid, amounts)
                assert pid not in results[lg]
                results[lg][pid] = [values[i], *amounts]
            print(lg, pos, n, "prices verified and repriced", flush=True)
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Matching prospect model checkout")
    parser.add_argument("--work", type=Path, help="Intermediate files from the offline run")
    args = parser.parse_args()
    index = read(PUBLIC / "profiles/index.json")
    result = quotes(args.source.resolve(), args.work or args.source / "work", index)
    files = {}
    for lg, rows in result.items():
        data = read(PUBLIC / f"classes-{lg}.json")
        assert data["league"] == lg and data["rev"] == index["rev"]
        k = data["columns"].index("price")
        prices = {r[0]: r[k] for r in data["rows"] if r[k] is not None}
        assert prices.keys() == rows.keys()
        for pid, price in prices.items():
            assert math.isclose(price, rows[pid][0], abs_tol=1e-6), (lg, pid, price, rows[pid][0])
        doc = dict(schema=1, league=lg, rev=index["rev"], picks=PICKS,
                   rows={pid: rows[pid][1:] for pid in prices})
        files[lg] = json.dumps(doc, separators=(",", ":"), allow_nan=False) + "\n"
    for lg, data in files.items():
        (ROOT / f"dynasty/stats/pick-values-{lg}.json").write_text(data)


if __name__ == "__main__":
    main()

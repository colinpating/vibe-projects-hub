"""Fit the trade-only player resale check. Requires NumPy, pandas and SciPy.

Run python3 tools/fit_resale.py /path/to/research/panel.csv.gz from the hub.
Use --write to replace the aggregate block. Keep the input outside the repository.
The reviewed panel comes from WR-Resale-Tests.zip, December 27, 2026.
"""
import argparse
from itertools import combinations_with_replacement
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment

MODULE = Path(__file__).resolve().parents[1] / "dynasty/resale-forecast.mjs"
POSITIONS = ("QB", "RB", "TE", "WR")


def prices(path):
    p = pd.read_csv(path, usecols=["lg", "gid", "t", "pos", "score", "in_model", "age", "O", "y1"])
    assert set(p.t) == set(range(2020, 2026)) and set(p.lg) == {"sf", "1qb"}
    assert not p.duplicated(["lg", "t", "gid"]).any()
    priced = p.in_model & p.score.gt(0)
    weights = p.score ** 1.9

    def pool(values):
        return values.where(priced, 0).groupby([p.lg, p.t]).transform("sum")

    p["market"] = weights * pool(p.O) / pool(weights)
    # A player leaving the model may still have a closing quote.
    future = p.set_index(["lg", "t", "gid"]).market
    q = p[priced & (p.market >= 50) & (p.t <= 2024)].copy()
    q["end"] = future.reindex(pd.MultiIndex.from_arrays([q.lg, q.t + 1, q.gid])).to_numpy()
    assert not q.isna().any().any() and set(q.pos) == set(POSITIONS)
    return q


def features(q):
    k = q.market.to_numpy() / 200
    a = np.clip((q.age.to_numpy() - 25) / 5, -1.5, 2.5)
    pos = (q.pos.to_numpy()[:, None] == np.array(POSITIONS)).astype(float)
    return np.column_stack([k, a, k * a, pos, pos * k[:, None], pos * a[:, None], q.O / 200, q.y1 / 70])


def fit(q):
    x, y = features(q), q.end.to_numpy()
    center, scale = x.mean(0), x.std(0).clip(.08)
    z = (x - center) / scale
    slopes = np.linalg.solve(z.T @ z + 25 * np.eye(z.shape[1]), z.T @ (y - y.mean())) / scale
    return y.mean() - center @ slopes, slopes


def match(g, a, b):
    x, y = (g[g.pos == pos] for pos in (a, b))
    if a == b:
        # Match adjacent prices from the top down. Players cannot match themselves.
        x = x.sort_values("market", ascending=False, kind="stable")
        k = x.market.to_numpy()
        i, pairs = 0, []
        while i + 1 < len(k):
            if k[i + 1] >= .85 * k[i]:
                pairs.append(i)
                i += 1
            i += 1
        return x.iloc[pairs], x.iloc[[j + 1 for j in pairs]]
    u, v = x.market.to_numpy()[:, None], y.market.to_numpy()
    diff = abs(u - v) / np.maximum(u, v)
    i, j = linear_sum_assignment(np.where(diff <= .15, diff, 1e4))
    ok = diff[i, j] <= .15
    return x.iloc[i[ok]], y.iloc[j[ok]]


def errors(q):
    # Train only on origins with a full intervening year before each decision.
    misses = {a + b: [] for a, b in combinations_with_replacement(POSITIONS, 2)}
    for t in (2022, 2023, 2024):
        base, slopes = fit(q[q.t <= t - 2])
        g = q[q.t == t].sort_values("gid").copy()
        g["miss"] = np.maximum(0, base + features(g) @ slopes) - g.end
        for key, years in misses.items():
            x, y = match(g, key[:2], key[2:])
            assert len(x) and set(x.gid).isdisjoint(y.gid)
            years.append(np.abs(x.miss.to_numpy() - y.miss.to_numpy()).mean() / 1.08)
    return {key: round(float(np.mean(years)), 2) for key, years in misses.items()}


def export(league, q):
    c, b = fit(q)
    # Collapse the standardized fit into one line per position in dollar units.
    rows = {p: [c + b[3+i], (b[0] + b[7+i]) / 200, b[1] + b[11+i]]
            for i, p in enumerate(POSITIONS)}
    shared = [b[2] / 200, b[15] / 200, b[16] / 70]

    def numbers(row):
        return json.dumps([round(float(v), 11) for v in row], allow_nan=False)

    lines = [f"  '{league}': {{ // {len(q)} player-seasons", "    shared: " + numbers(shared) + ",", "    rows: {"]
    lines += [f"      {p}: {numbers(row)}," for p, row in rows.items()]
    lines += ["    },", "    errors: " + json.dumps(errors(q), allow_nan=False) + ",", "  },"]
    return "\n".join(lines)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("panel", type=Path)
    cli.add_argument("--write", action="store_true")
    args = cli.parse_args()
    data = prices(args.panel)
    results = [export(league, q) for league, q in data.groupby("lg")]
    original = MODULE.read_text()
    before, rest = original.split("// BEGIN fit_resale.py\n")
    _, after = rest.split("// END fit_resale.py\n")
    block = "\n".join(["// BEGIN fit_resale.py", "const fits = {", *results, "};", "// END fit_resale.py", ""])
    updated = before + block + after
    if args.write:
        MODULE.write_text(updated)
    elif original != updated:
        raise SystemExit("Forecast differs. Review the panel and fit before re-exporting.")


if __name__ == "__main__":
    main()

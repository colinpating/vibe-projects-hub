"""Did KTC's stars earn back their price, once its scores carry the calculator's star premium?

Prices: the community KTC archive, second week of December, 2020-24, each score to the power 1.9 (dynasty/app.js).
Results: replayed prizes of full seasons through 2025 (MaxPF fit/ktc/replay_payout_*.csv), 8% a year, plus what
each player is worth today, averaged from the model and KTC $. Each year's prices are scaled to that year's results.

usage: python3 tools/ktc_star_study.py ../maxpf SF_ARCHIVE.csv 1QB_ARCHIVE.csv
Archive: docs.google.com/spreadsheets/d/1n5aqip8iFCpltO8deiS7q9m3u_dFvKTZpwzfZXVTpgs (gid 991742784 SF, 699541356 1QB)
Limit: older boards leave out players who washed out, so ranks below 150 can't be graded before 2023.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

HUB = Path(__file__).resolve().parents[1]
MAXPF = Path(sys.argv[1]).resolve() / "fit/ktc"
sys.path.insert(0, str(MAXPF))
from market_names import canon  # noqa: E402

POWER = 1.9
DATES = {2020: "2020-12-17", 2021: "2021-12-17", 2022: "2022-12-16", 2023: "2023-12-15", 2024: "2024-12-13"}


def panel(league, archive, blend):
    board = pd.read_csv(archive, index_col="Date")
    pay = pd.read_csv(MAXPF / f"replay_payout_{league}.csv").pivot(index="pid", columns="season", values="cash").fillna(0)
    names = pd.concat([pd.read_csv(MAXPF / f"replay_title_odds_{x}.csv")[["pid", "name"]] for x in ("sf", "1qb")])
    names = names.drop_duplicates("pid").assign(key=lambda d: d.name.map(canon))
    ids = names[~names.key.duplicated(keep=False)].set_index("key").pid
    assets = json.loads((HUB / f"ktc-redux/values-{league}.json").read_text())["assets"]
    first = json.loads((HUB / f"ktc-redux/insights-{league}.json").read_text())["years"][0]  # today's prices start here
    quoted = [a for a in assets if a.get("t") and (a.get("k") or 0) > 0]
    model = {id(a): 37 * (sum(a["t"]) + (a.get("extra") or 0)) for a in quoted}
    rate = sum(model.values()) / sum(a["k"] ** POWER for a in quoted)
    now = {canon(a["n"]): blend * model[id(a)] + (1 - blend) * rate * a["k"] ** POWER for a in quoted if a["p"] != "PICK"}
    rows = []
    for year, date in DATES.items():
        k = board.loc[date].dropna()
        k = k[~k.index.str.match(r"^\d{4} ")]
        k = k[k > 0]
        d = pd.DataFrame({"k": k.to_numpy(float), "key": [canon(x) for x in k.index]}).drop_duplicates("key")
        d = d[d.key.isin(ids.index)].sort_values("k", ascending=False)
        pid = ids.loc[d.key].to_numpy()
        d["cash"] = sum(pay[s].reindex(pid).fillna(0).to_numpy() / 1.08 ** (s - year - 1) for s in range(year + 1, 2026))
        d["earned"] = d.cash + np.array([now.get(x, 0) for x in d.key]) / 1.08 ** (first - year - 1)
        d["price"] = d.k**POWER
        rows.append(d.assign(year=year, rank=range(1, len(d) + 1)))
    return pd.concat(rows)


for league, archive in zip(("sf", "1qb"), sys.argv[2:]):
    for label, blend, column in (("half each", 0.5, "earned"), ("model close", 1, "earned"), ("KTC close", 0, "earned"), ("prizes only", 0.5, "cash")):
        d = panel(league, archive, blend)
        total = d.groupby("year")
        price = d.price * total[column].transform("sum") / total.price.transform("sum")
        print(league, label)
        for lo, hi in ((1, 12), (13, 36), (37, 150)):
            keep = d["rank"].between(lo, hi)
            r = d[column][keep].groupby(d.year[keep]).sum() / price[keep].groupby(d.year[keep]).sum()
            print(f"  ranks {lo}-{hi}: ${r.mean():.2f} back per $1", r.round(2).tolist())
        both = []
        for year, g in total:
            for star in g[g["rank"] <= 12].itertuples():
                piece = star.k * 0.5 ** (1 / POWER)  # two of these make a fair 2-for-1
                near = g.iloc[(g.k - piece).abs().argsort()[:10]]
                both.append((year, getattr(star, column), 2 * near[column].mean()))
        both = pd.DataFrame(both, columns=["year", "star", "pair"]).groupby("year").mean()
        print(f"  fair 2-for-1: star ${both.star.mean():.0f}, two players ${both.pair.mean():.0f}, star ahead {(both.star > both.pair).sum()} of 5")

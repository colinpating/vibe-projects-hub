"""Freeze rank snapshots before scoring. Calibration is repeated without each test season."""

import pickle
import numpy as np
import pandas as pd
from scipy.optimize import curve_fit
from paths import OUT, NFL, save

TM = dict(
    LAR="LA",
    JAC="JAX",
    LVR="LV",
    ARZ="ARI",
    BLT="BAL",
    CLV="CLE",
    HST="HOU",
    WSH="WAS",
    OAK="LV",
    SD="LAC",
    STL="LA",
)
INITIAL = dict(
    QB=(8, 0.05, 1, 12),
    RB=(14, 0.05, 0.9, 0.3),
    WR=(10, 0.03, 0.9, 0.3),
    TE=(9, 0.08, 0.9, 0.3),
    K=(2, 0.05, 1, 6),
    DEF=(4, 0.05, 1, 4),
)
LIMIT = dict(QB=45, RB=110, WR=140, TE=80, K=34, DEF=32)


def pages(key):
    x = pd.read_parquet(OUT / f"ecr_{key}.parquet")
    x["team"] = x.team.replace(TM)
    x["pid"] = x.gsis.where(x.npos != "DEF", "DEF_" + x.team)
    return x.dropna(subset=["pid"]).drop_duplicates(["year", "week", "pid"])


def curve(rank, a, b, c, floor):
    return floor + a * np.exp(-b * (rank - 1) ** c)


def calibration(frame, excluded):
    params = {}
    for pos, group in frame[frame.year != excluded].groupby("npos"):
        x = group[group.r <= LIMIT[pos]].groupby("r").points.agg(["mean", "count"])
        params[pos] = curve_fit(
            curve,
            x.index.to_numpy(float),
            x["mean"],
            sigma=1 / np.sqrt(x["count"]),
            p0=INITIAL[pos],
            bounds=([0, 1e-4, 0.2, 0], [40, 3, 2.5, 25]),
            maxfev=20000,
        )[0]
    return params


def snapshot(y, games, pre, weekly, rest, boards, scores, missing):
    nw = int(games.week.max())
    pre = pre.set_index("pid")
    b = boards.dropna(subset=["gsis"]).drop_duplicates("gsis").set_index("gsis")
    pool = pd.concat([b.npos, pre.npos, weekly.set_index("pid").npos, rest.set_index("pid").npos])
    pool = pool[~pool.index.duplicated()].sort_index()
    t = pd.DataFrame(
        dict(pos=pool, prer=b.prank.combine_first(pre.r), paid=b.paid, state=b.state)
    ).reindex(pool.index)
    t.index.name = "pid"
    actual = scores.pivot_table(index="pid", columns="week", values="points", aggfunc="first")
    actual = actual.reindex(index=t.index, columns=range(1, nw + 1)).fillna(0).to_numpy()
    ranks = np.full_like(actual, np.nan)
    impute = np.zeros_like(actual, dtype=bool)
    ros = np.full((len(t), 4), np.nan)
    ros[:, 0] = t.prer
    locked = np.zeros_like(ros, dtype=bool)
    last = pre.r.reindex(t.index)
    team = pre.team.reindex(t.index)
    fallback, waivers, early_games = [], [], []
    for w, dates in games.groupby("week"):
        kick = dict(zip(dates.home_team, dates.date)) | dict(zip(dates.away_team, dates.date))
        if y == 2022 and w == 17:
            # The canceled Monday game is absent from the results archive.
            # Both clubs were scheduled when lineups locked. Their zero
            # belongs in the outcome, never in the availability decision.
            scheduled = set(games.home_team) | set(games.away_team)
            assert len(scheduled - kick.keys()) == 2
            kick.update(dict.fromkeys(scheduled - kick.keys(), pd.Timestamp("2023-01-02")))
        web = weekly[weekly.week == w].set_index("pid")
        asof = team.copy()
        if web.empty:
            fallback.append(int(w))
            current = last
        else:
            # A Friday page must not supply Thursday's player ranks.
            before = team.map(kick) < web.d.min()
            team.update(web.team)
            now = web.r.reindex(t.index)
            early = before | (team.map(kick) < web.d.min())
            if early.any():
                early_games.append(int(w))
            current = now.where(~early, last)
            asof = team.where(~early, asof)
            last = now
        ranks[:, w - 1] = current.where(asof.isin(kick))
        impute[:, w - 1] = asof.isin(missing.get(w, set()))
        if w in (5, 9, 13):
            sunday = dates.date.min() + pd.Timedelta(days=(6 - dates.date.min().weekday()) % 7)
            # Saturday waiver decisions cannot add or drop players who
            # already played. Use the same lock for every simulated seat.
            locked[:, w // 4] = (team.map(kick) < sunday) | (asof.map(kick) < sunday)
            available = rest[(rest.d < sunday) & (rest.week <= w)]
            for pos in INITIAL:
                x = available[available.npos == pos]
                use = x[x.week == x.week.max()].set_index("pid").r if len(x) else pre.r
                if x.empty or x.week.max() != w:
                    waivers.append(int(w))
                mask = t.pos == pos
                ros[mask, w // 4] = use.reindex(t.index[mask])
    return (
        dict(
            T=t.reset_index(), nw=nw, ranks=ranks, rest=ros, scores=actual, impute=impute, locked=locked
        ),
        fallback,
        sorted(set(waivers)),
        early_games,
    )


def main():
    p = pd.read_parquet(OUT / "player_weeks.parquet")
    d = pd.read_parquet(OUT / "def_weeks.parquet")
    act = pd.concat(
        [
            p.assign(pid=p.player_id, points=np.where(p.position == "K", p.kpts, p.pts)),
            d.assign(pid="DEF_" + d.team, points=d.pts),
        ]
    )[["season", "week", "pid", "points"]]
    act = act.rename(columns={"season": "year"}).drop_duplicates(["year", "week", "pid"])
    wk, ros, pre = map(pages, ["wk", "ros", "pre"])
    games = pd.read_parquet(NFL + "games.parquet")
    games = games[(games.season >= 2020) & (games.game_type == "REG") & games.home_score.notna()].copy()
    games["date"] = pd.to_datetime(games.gameday)
    boards = pd.read_csv(OUT / "boards.csv")
    base, audit, targets = {}, {}, []
    for y, gy in games.groupby("season"):
        # Only count completed weeks. A team with a final score but no stats
        # gets a projection, never a made-up zero for an entire game.
        missing = {}
        for w, dates in gy.groupby("week"):
            played = set(dates.home_team) | set(dates.away_team)
            missing[w] = played - set(d.loc[(d.season == y) & (d.week == w), "team"])
        s, fallback, waivers, early_games = snapshot(
            y,
            gy,
            pre[pre.year == y],
            wk[wk.year == y],
            ros[ros.year == y],
            boards[boards.year == y],
            act[act.year == y],
            missing,
        )
        base[y] = s
        audit[int(y)] = dict(
            weekly=fallback,
            windows=waivers,
            partial=early_games,
            projectedGames=sum(map(len, missing.values())) // 2,
        )
        values = pd.DataFrame(s["scores"], index=s["T"].pid)
        for w, group in ros[ros.year == y].groupby("week"):
            if w <= s["nw"] - 2:
                v = values.iloc[:, w - 1 :].mean(axis=1)
                targets.append(group.assign(points=group.pid.map(v).fillna(0)))
    weekly = wk.merge(act, how="left", on=["year", "week", "pid"]).fillna({"points": 0})
    future = pd.concat(targets)
    fits = {hold: (calibration(weekly, hold), calibration(future, hold)) for hold in [0, *base]}
    meta = dict(
        years=audit,
        asOf=games.date.max().date().isoformat(),
        through=f"Week {base[max(base)]['nw']} of {max(base)}",
    )
    save("coverage.json", meta)
    print(
        "Rank fallback counts:",
        sum(len(x["weekly"]) for x in audit.values()),
        "weeks,",
        sum(len(x["windows"]) for x in audit.values()),
        "pickup windows",
    )
    with open(OUT / "tensors.pkl", "wb") as file:
        pickle.dump((base, fits), file)


def calibrated(base, fits, hold):
    """All seasons in one outer fold use only its training calibrations."""
    cv, rv = fits[hold]
    out = {}
    for y, s in base.items():

        def predict(ranks, params):
            val = np.zeros_like(ranks)
            for pos, param in params.items():
                mask = s["T"].pos.to_numpy() == pos
                val[mask] = curve(ranks[mask], *param)
            return np.nan_to_num(val)

        proj = predict(s["ranks"], cv)
        out[y] = dict(
            T=s["T"],
            nw=s["nw"],
            proj=proj,
            rv=predict(s["rest"], rv),
            locked=s["locked"],
            act=np.ascontiguousarray(np.where(s["impute"], proj, s["scores"])),
        )
    return out


if __name__ == "__main__":
    main()

"""Hold the replayed league up against the real one: points a week, the gap between teams, and wins per point.

AUCTION_WORK/standings.csv has one row per real team and season: year, weeks, wins, points. Keep names out of it.
"""

import numpy as np
import pandas as pd
from paths import WORK, save
from prize import schedule
from replay import World


def slope(points, wins):
    """Extra wins over 18 weeks for each extra point a week, within a league."""
    points = points - points.mean(-1, keepdims=True)
    wins = wins - wins.mean(-1, keepdims=True)
    return 18 * (points * wins).sum() / (points**2).sum()


def simulated(lasting, weekly, n=20000):
    rng = np.random.default_rng(5)
    schedules = np.stack([schedule(18, rng) for _ in range(200)])
    x = rng.normal(0, lasting, (n, 1, 12)) + rng.normal(0, weekly, (n, 18, 12))
    wins = x > np.take_along_axis(x, schedules[rng.integers(200, size=n)], axis=2)
    return slope(x.mean(1), wins.mean(1))


def main():
    real = pd.read_csv(WORK + "standings.csv")
    real["average"] = real.points / real.weeks
    replay = {y: e["teams"] for y, e in World("sales", allen=True).E.items()}
    swing = {y: replay[y].var(2, ddof=1).mean() for y in real.year.unique()}
    rows, excess = [], []
    for y, group in real.groupby("year"):
        assert len(group) == 12 and group.weeks.nunique() == 1 and group.wins.sum() == 6 * group.weeks.iloc[0]
        teams = replay[y].mean(2)
        rows.append([int(y), round(float(teams.mean()), 1), round(float(group.average.mean()), 1)])
        # Take the luck of the weeks out of the real gap between teams.
        excess.append(group.average.var(ddof=1) - swing[y] / group.weeks.iloc[0])
    lasting = float(np.sqrt(np.mean(excess)))
    weekly = float(np.sqrt(np.mean(list(swing.values()))))
    points = np.array([g.average for _, g in real.groupby("year")])
    wins = np.array([g.wins / g.weeks for _, g in real.groupby("year")])
    spread = [
        float(np.mean([replay[y].mean(2).std(1, ddof=1).mean() for y in real.year.unique()])),
        float(np.mean(points.std(1, ddof=1))),
    ]
    result = dict(
        rows=rows,
        spread=[round(v, 1) for v in spread],
        weekly=weekly,
        lasting=lasting,
        wins=[round(float(v), 2) for v in (simulated(lasting, weekly), slope(points, wins))],
    )
    save("standings.json", result)
    print("Replay against real, points a week:", result)


if __name__ == "__main__":
    main()

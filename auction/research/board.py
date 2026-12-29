"""Only the public preseason list belongs on the live board.

python3 board.py 2027 insists on that season. Without a year it takes the newest."""

import sys

import pandas as pd

from market import curves
from paths import HUB, OUT, QUICK, save


def board(season=None):
    ranks = pd.read_parquet(OUT / "draft.parquet")
    season = season or int(ranks.year.max())
    latest = ranks[ranks.year == season]
    if latest.empty:
        raise SystemExit(f"No complete {season} rankings yet. Update $AUCTION_WORK/ranks and run ranks.py first.")
    day = latest.d.max()
    players = []
    for pos, curve in curves().items():
        group = latest[latest.npos == pos].sort_values("prank").head(len(curve))
        assert len(group) == len(curve) and group.player.is_unique
        for r in group.itertuples():
            overall = None if pd.isna(r.overall) else int(r.overall)
            players.append([pos, int(r.prank), overall, r.player])
    return dict(season=season, asOf=day.date().isoformat(), players=players)


if __name__ == "__main__":
    data = board(int(sys.argv[1]) if len(sys.argv) > 1 else None)
    save("board.json" if QUICK else HUB / "board.json", data)
    print(f"Names from {data['asOf']}")

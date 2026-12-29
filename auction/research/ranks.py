"""Dated ranking pages, sampled before each decision. Date-only snapshots
are treated as available before kickoff on their publication day.
"""

from paths import OUT, NFL, RANKS
import pandas as pd
from names import canon

e = pd.read_parquet(
    RANKS + "db_fpecr.parquet",
    columns=["fp_page", "ecr_type", "player", "id", "pos", "team", "ecr", "scrape_date"],
)
e["d"] = pd.to_datetime(e.scrape_date)
e["page"] = e.fp_page.str.replace("/nfl/rankings/", "", regex=False).str.replace(".php", "", regex=False)
ids = pd.read_csv(RANKS + "db_playerids.csv", low_memory=False).dropna(
    subset=["gsis_id", "fantasypros_id"]
)
lookup = dict(zip(ids.fantasypros_id.astype(float).astype(int).astype(str), ids.gsis_id))
players = pd.read_parquet(OUT / "player_weeks.parquet").drop_duplicates("player_id")
fallback = {(canon(r.player_display_name), r.position): r.player_id for r in players.itertuples()}
games = pd.read_parquet(NFL + "games.parquet")
games = games[(games.season >= 2020) & (games.game_type == "REG")].copy()
games["date"] = pd.to_datetime(games.gameday)
calendar = games.groupby(["season", "week"]).date.agg(["min", "max"])
pages = {"qb": "QB", "ppr-rb": "RB", "ppr-wr": "WR", "ppr-te": "TE", "k": "K", "dst": "DEF"}
rows = {"pre": [], "wk": [], "ros": []}


def take(x, kind, year, week, pos):
    if x.empty:
        return
    x = x[x.d == x.d.max()].sort_values("ecr", kind="stable").drop_duplicates("id").copy()
    x["gsis"] = x.id.astype(str).map(lookup)
    if pos != "DEF":
        missing = x.gsis.isna()
        x.loc[missing, "gsis"] = [fallback.get((canon(p), pos)) for p in x.player[missing]]
    x["year"], x["week"], x["npos"] = year, week, pos
    x["r"] = range(1, len(x) + 1)
    rows[kind].append(x[["year", "week", "npos", "r", "team", "gsis", "d"]])


for page, pos in pages.items():
    for kind, key, typ in [
        ("pre", page + "-cheatsheets", "rp"),
        ("wk", page, "wp"),
        ("ros", "ros-" + page, "rp"),
    ]:
        df = e[(e.page == key) & (e.ecr_type == typ)]
        for (y, w), dates in calendar.iterrows():
            if kind == "pre":
                if w != 1:
                    continue
                lo, hi = pd.Timestamp(y, 8, 1), dates["min"]
            else:
                lo = dates["min"] - pd.Timedelta(days=2)
                hi = min(
                    dates["max"], dates["min"] + pd.Timedelta(days=(6 - dates["min"].weekday()) % 7)
                )
            take(df[df.d.between(lo, hi)], kind, y, w, pos)
for key, frames in rows.items():
    pd.concat(frames, ignore_index=True).to_parquet(OUT / f"ecr_{key}.parquet", index=False)


def draft_pages():
    # The auction and Week 1 can use different editions. Freeze both lists on the same day.
    cutoffs = {2021: "2021-09-03", 2024: "2024-08-23"}
    position = {k + "-cheatsheets": v for k, v in pages.items() if v not in ("K", "DEF")}
    overall = "ppr-cheatsheets"
    pre = e[(e.page.isin(position) & (e.ecr_type == "rp")) | ((e.page == overall) & (e.ecr_type == "ro"))]
    pre = pre[pre.d.dt.month.isin([8, 9])]
    opening = games.groupby("season").date.min()
    for year, group in pre.groupby(pre.d.dt.year):
        end = pd.Timestamp(cutoffs[year]) if year in cutoffs else opening.get(year, pd.Timestamp(year, 9, 1))
        days = group[group.d <= end].groupby("d").page.nunique()
        if not (days == len(position) + 1).any():
            print(f"{year}: no day before the opener has every preseason list yet")
            continue
        day = days[days == len(position) + 1].index.max()
        x = group[group.d == day].sort_values("ecr", kind="stable").drop_duplicates(["page", "id"])
        ppr = x[(x.page == overall) & x.pos.isin(position.values())].copy()
        ppr["overall"] = range(1, len(ppr) + 1)
        ranks = x[x.page != overall].copy()
        ranks["npos"] = ranks.page.map(position)
        ranks["prank"] = ranks.groupby("npos").cumcount() + 1
        board = ranks.set_index("id")[["npos", "prank", "player"]].join(
            ppr.set_index("id")[["overall", "player"]], how="outer", rsuffix="_overall"
        ).reset_index()
        board["player"] = board.player.fillna(board.player_overall)
        board["year"], board["d"] = year, day
        board["gsis"] = board.id.astype(str).map(lookup)
        yield board[["year", "d", "npos", "prank", "overall", "gsis", "player"]]


pd.concat(draft_pages(), ignore_index=True).to_parquet(OUT / "draft.parquet", index=False)

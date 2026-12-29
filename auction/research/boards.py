"""Read the draft workbooks: rank, price and how each player was acquired (by cell color).

Put FF_2022.xlsx to FF_2026.xlsx in AUCTION_WORK/boards. Each year uses its own colors for auction buys and keepers.
2022 takes two files: what was paid, with everyone drafted in red, and FF_2022_keepers.xlsx, a pre-draft copy with only
the keepers in red. About 30 late $1 to $2 buys weren't marked that year, and one keeper listed without a price was
never drafted.
"""

from paths import OUT, WORK, NFL, RANKS
from names import canon
import pandas as pd
from openpyxl import load_workbook
from openpyxl.utils import column_index_from_string as ci

UP = WORK + "boards/"
F = {
    2022: (UP + "FF_2022.xlsx", "2022"),
    2023: (UP + "FF_2023.xlsx", "Mock 2023 (2)"),
    2024: (UP + "FF_2024.xlsx", "2024 draft prep"),
    2025: (UP + "FF_2025.xlsx", "2025 Draft Prep"),
    2026: (UP + "FF_2026.xlsx", "2026 Draft Prep"),
}
# rank col, name, team, bye, price
C = {
    2023: {
        "QB": "HIJKM",
        "RB": ["O", "P", "Q", "R", "T"],
        "REC": "VWXYZ",
        "K": ["AB", "AC", "AD", "AE", None],
        "DEF": ["AG", "AH", "AI", "AJ", None],
    },
    "x": {
        "QB": "HIJKL",
        "RB": "NOPQR",
        "REC": "TUVWX",
        "K": ["Z", "AA", "AB", "AC", None],
        "DEF": ["AE", "AF", "AG", "AH", None],
    },
}


def fill(c):
    fl = c.fill
    if fl is None or fl.fill_type is None:
        return None
    fg = fl.fgColor
    if fg.type == "rgb":
        return fg.rgb
    if fg.type == "theme":
        return f"theme{fg.theme}"
    return str(fg.type)


AUC = {2022: "FFFF0000", 2023: "theme4", 2024: "FFFF0000", 2025: "FFFFC000", 2026: "STRIKE"}
KEEP = {2022: "SECOND FILE", 2023: "FFFF7C80", 2024: "theme5", 2025: "FFFF0000", 2026: "FFFF0000"}
kept = load_workbook(UP + "FF_2022_keepers.xlsx")["2022"]
KEPT = {
    kept.cell(r, ci(cc[1])).value
    for cc in C[2023].values()
    for r in range(3, kept.max_row + 1)
    if fill(kept.cell(r, ci(cc[1]))) == "FFFF0000"
}
rows = []
for y, (f, s) in F.items():
    wv = load_workbook(f, data_only=True)[s]
    wf = load_workbook(f)[s]
    cols = C[2023] if y <= 2023 else C["x"]
    for pos, cc in cols.items():
        r = 3
        seen = 0
        blank = 0
        while blank < 4:
            name = wv.cell(r, ci(cc[1])).value
            if name is None:
                blank += 1
                r += 1
                continue
            blank = 0
            seen += 1
            cell = wf.cell(r, ci(cc[1]))
            col = fill(cell)
            st = bool(cell.font.strike)
            price = wv.cell(r, ci(cc[4])).value if cc[4] else None
            status = (
                "keeper"
                if col == KEEP[y] or (y == 2022 and col == AUC[y] and name in KEPT)
                else ("auction" if (col == AUC[y] or (AUC[y] == "STRIKE" and st)) else "none")
            )
            rows.append(
                dict(
                    year=y,
                    pos=pos,
                    rank=wv.cell(r, ci(cc[0])).value or seen,
                    seq=seen,
                    name=str(name).strip(),
                    team=wv.cell(r, ci(cc[2])).value,
                    bye=wv.cell(r, ci(cc[3])).value,
                    price=price,
                    status=status,
                    fill=col,
                    strike=st,
                    row=r,
                )
            )
            r += 1
d = pd.DataFrame(rows)
d["name"] = d.name.str.replace("*", "", regex=False).str.strip()


# link names to NFL ids
b = d.copy()
b["key"] = b.name.map(canon)
fix = {
    "dj chark": "d j chark",
    "hollywood brown": "marquise brown",
    "gabe davis": "gabriel davis",
    "josh palmer": "joshua palmer",
    "bam knight": "zonovan knight",
    "chig okonkwo": "chigoziem okonkwo",
    "chase edmonds": "chase edmonds",
    "ken walker": "kenneth walker",
    "mitch trubisky": "mitchell trubisky",
}
ids = pd.read_csv(RANKS + "db_playerids.csv", low_memory=False)
ids = ids[ids.gsis_id.notna() & ids.position.isin(["QB", "RB", "WR", "TE", "PK", "FB", "K", "CB"])]
ids["key"] = ids.name.map(canon)
P = pd.read_parquet(OUT / "player_weeks.parquet")
seen = (
    P.groupby(["season", "player_id"])
    .agg(dn=("player_display_name", "first"), p=("position", "first"), tm=("team", "last"))
    .reset_index()
)
seen["key"] = seen.dn.map(canon)
pl = pd.read_parquet(NFL + "players.parquet")
pl["key"] = pl.display_name.map(canon)
ok = {"QB": ["QB"], "RB": ["RB", "FB", "HB"], "REC": ["WR", "TE", "CB", "RB", "DB"], "K": ["K", "PK"]}
out = []
for i, r in b.iterrows():
    if r.pos == "DEF":
        out.append((None, "DEF"))
        continue
    ks = [r.key, fix.get(r.key, r.key)]
    s = seen[(seen.season == r.year) & seen.key.isin(ks) & seen.p.isin(ok[r.pos])]
    if len(s) > 1:
        t = s[s.tm == str(r.team).replace("LAR", "LA").replace("JAC", "JAX")]
        s = t if len(t) == 1 else s
    if len(s) >= 1 and s.player_id.nunique() == 1:
        out.append((s.player_id.iloc[0], s.p.iloc[0]))
        continue
    q = ids[ids.key.isin(ks) & ids.position.isin([x if x != "K" else "PK" for x in ok[r.pos]] + ["K"])]
    if len(q) >= 1:
        q = q.sort_values("draft_year", ascending=False)
        q = q[(q.draft_year.isna()) | (q.draft_year <= r.year)]
        if len(q):
            out.append((q.gsis_id.iloc[0], q.position.iloc[0]))
            continue
    q = pl[pl.key.isin(ks) & pl.position.isin(ok[r.pos])]
    q = q[(q.last_season >= r.year - 1)] if "last_season" in q else q
    out.append((q.gsis_id.iloc[0], q.position.iloc[0]) if len(q) else (None, None))
b["gsis"], b["npos"] = zip(*out)
b["npos"] = b.npos.replace({"PK": "K", "FB": "RB", "HB": "RB"})
b = b[b.name != "nominations"]
P = pd.read_parquet(OUT / "player_weeks.parquet")
for typo, name, pos in (("Greg Dulchich", "Greg Dulcich", "TE"), ("Zonovan Knight", "Bam Knight", "RB")):
    k = (b.name == typo) & b.gsis.isna()
    ids = P[P.player_display_name == name].player_id.unique()
    if len(ids) == 1:
        b.loc[k, ["name", "gsis", "npos"]] = [name, ids[0], pos]
b.loc[b.name == "Travis Hunter", "npos"] = "WR"
b = b[~((b.pos == "REC") & b.gsis.isna())]  # kickers and defenses listed under receivers
b["seq"] = b.groupby(["year", "pos"]).cumcount() + 1
b.loc[b.pos == "DEF", "npos"] = "DEF"
b["prank"] = b.groupby(["year", "npos"]).cumcount() + 1  # rank within QB, RB, WR, TE


def state(r):
    if r.status == "none":
        return "open" if pd.isna(r.price) else "guess"
    if pd.isna(r.price) and r.pos not in ("K", "DEF"):
        return "snake" if r.year == 2025 else "auction1"
    return r.status


b["state"] = b.apply(state, axis=1)
b["paid"] = b.price.where(b.state.isin(["auction", "keeper"]))
b.loc[b.state == "auction1", "paid"] = 1.0
b[["year", "pos", "npos", "prank", "gsis", "state", "paid"]].to_csv(OUT / "boards.csv", index=False)
print(b.groupby(["year", "npos", "state"]).size().unstack(fill_value=0).to_string())
print("unmatched", int((b.gsis.isna() & ~b.pos.isin(["K", "DEF"])).sum()))

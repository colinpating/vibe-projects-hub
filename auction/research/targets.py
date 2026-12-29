"""Estimate prices before bidding and grade the gaps afterwards."""

from functools import cache
from itertools import product
import json

import numpy as np
import pandas as pd
from scipy.optimize import curve_fit

from checks import marginal
from market import ALLEN, LIMIT, POSITIONS, boards, decay
from market import curves as ladders
from paths import OUT, QUICK, save
from replay import World

# The reserve is what 24 kickers and defenses cost the league, at $1 or $2 each.
TEAMS, RESERVE, SLOTS, QUARTERBACKS = 12, 36, 144, 24
WEIGHTS = list(product(np.arange(11) / 10, np.arange(5) / 4))
START = dict(QB=(24, .15, 1), RB=(58, .05, 1), WR=(58, .05, 1), TE=(30, .3, 1.5))


@cache
def auctions():
    ranks = pd.read_parquet(OUT / "draft.parquet")
    keys = ["year", "gsis"]
    overall = ranks.dropna(subset=keys).drop_duplicates(keys)
    return boards().merge(overall[keys + ["overall"]], on=keys, how="left", validate="m:1")


def sales(frame):
    return frame[frame.state.isin(["auction", "auction1"]) & (frame.gsis != ALLEN)]


def curve(rows, pos, column):
    start = START[pos]
    if column == "overall":
        start = (start[0], .02, 1)
    x = rows[rows.npos == pos].dropna(subset=[column])
    return curve_fit(
        decay, x[column].astype(float), x.paid, p0=start,
        bounds=([1, 1e-4, .3], [90, 3, 3]), maxfev=40000,
    )[0]


@cache
def curves(years, column):
    train = sales(auctions()[auctions().year.isin(years)])
    return {p: curve(train, p, column) for p in POSITIONS}


def money(board, missing=0, paid=0, usual=1):
    """Dollars left over talent left. The page fills in for missing keepers with average ones."""
    kept = board.state == "keeper"
    qb = board.npos == "QB"
    slots = SLOTS - kept.sum()
    need = max(0, QUARTERBACKS - (qb & kept).sum())
    # Every open spot needs its first dollar, regardless of keeper bargains.
    dollars = TEAMS * 150 - RESERVE - board.paid[kept].sum() - missing * paid - (slots - missing)
    talent = board.usual[qb & ~kept].nlargest(need).sum()
    talent += board.usual[~qb & ~kept].nlargest(slots - need).sum()
    return dollars / (talent - slots - missing * (usual - 1))


def average_keepers(board, years):
    kept = board[(board.state == "keeper") & board.year.isin(years)]
    return dict(
        count=round(len(kept) / len(years)),
        paid=round(float(kept.paid.mean()), 2), usual=round(float(kept.usual.mean()), 2),
    )


@cache
def market(years):
    """Even the reference level for keeper money uses just these years' curves."""
    board = auctions().copy()
    ranks = curves(years, "prank")
    overall = curves(years, "overall")
    for pos in POSITIONS:
        mask = board.npos == pos
        p = board[mask]
        usual = np.maximum(1, decay(p.prank, *ranks[pos]))
        implied = np.maximum(1, decay(p.overall, *overall[pos]))
        board.loc[mask, "usual"] = usual
        board.loc[mask, "shift"] = (implied - usual).fillna(0)
    ratios = {y: money(group) for y, group in board.groupby("year")}
    reference = np.mean([ratios[y] for y in years])
    board["pressure"] = (board.year.map(ratios) / reference).clip(.7, 1.4) - 1
    return board, overall, reference


def predict(board, w, g):
    premium = np.maximum(0, board.usual.to_numpy() - 1 + w * board["shift"].to_numpy())
    return 1 + premium * (1 + g * board.pressure.to_numpy())


def holdout(years, year):
    board, _, _ = market(tuple(y for y in years if y != year))
    return board[board.year == year].copy()


def choose(years):
    """Inner folds. Pick the weights on the same absolute error we report."""
    w, g = np.asarray(WEIGHTS).T[:, :, None]
    errors = np.zeros(len(WEIGHTS))
    for year in years:
        test = sales(holdout(years, year))
        errors += abs(test.paid.to_numpy() - predict(test, w, g)).sum(axis=1)
    return WEIGHTS[np.argmin(errors)]


def forecast(year):
    years = sorted(auctions().year.unique())
    board = holdout(years, year)
    w, g = choose([y for y in years if y != year])
    board["likely"] = predict(board, w, g)
    return board


def listed(year):
    """Price an auction as the page would have: public ranks, whole-dollar curves, Allen included."""
    years = tuple(y for y in sorted(auctions().year.unique()) if y != year)
    usual, overall = ladders(hold=year), curves(years, "overall")
    ranks = pd.read_parquet(OUT / "draft.parquet")
    ranks = ranks[(ranks.year == year) & (ranks.prank <= ranks.npos.map({p: len(v) for p, v in usual.items()}))]
    book = auctions()[auctions().year == year][["gsis", "npos", "state", "paid"]]
    board = ranks.merge(book, on="gsis", how="outer", suffixes=("", "_book"), validate="m:1")
    board["npos"] = board.npos.fillna(board.npos_book)
    board["usual"] = [usual[p][int(r) - 1] if r == r else np.nan for p, r in zip(board.npos, board.prank)]
    implied = [max(1, decay(r, *overall[p].round(5))) if r == r else np.nan for p, r in zip(board.npos, board.overall)]
    board["shift"] = (implied - board.usual).fillna(0)
    train, _, reference = market(years)
    typical = average_keepers(train, years)
    missing = max(0, typical["count"] - (board.state == "keeper").sum())
    ratio = money(board, missing, typical["paid"], typical["usual"]) / round(reference, 4)
    board["pressure"] = np.clip(ratio, .7, 1.4) - 1
    board["likely"] = predict(board, *choose(years))
    return board[board.state.isin(["auction", "auction1"])].dropna(subset=["usual"])


def room(sold):
    years = sorted(sold.year.unique())
    board, overall, reference = market(tuple(years))
    w, g = choose(years)
    miss = {}
    # Grade the page's own arithmetic. The $20 group must be identifiable before anyone bids.
    page = pd.concat(listed(y) for y in years)
    for col in ("usual", "likely"):
        error = abs(page.paid - page[col])
        miss[col] = [round(float(x.mean()), 2) for x in (error, error[page.usual >= 20])]
    return dict(
        overall={p: c.round(5).tolist() for p, c in overall.items()},
        overallWeight=w, moneyWeight=g, ratio=round(reference, 4),
        teams=TEAMS, reserve=RESERVE, slots=SLOTS, quarterbacks=QUARTERBACKS, miss=miss,
        # An average year stands in until this year's keepers are known.
        keepers=average_keepers(board, years),
    )


def controls(rows):
    f = rows.usual
    columns = []
    for pos in POSITIONS:
        at = rows.npos == pos
        columns.extend([at, at * f, at * np.log(f)])
    return np.column_stack(columns)


def results(year, test, slope):
    # Use the same marginal lineup points as the page's price bands. Neither
    # weekly calibration nor the norm for a rank sees the season being graded.
    values = []
    for mode in ("rank", "sales"):
        for y, e in World(mode, year, ne=1 if QUICK else 25).E.items():
            t = e["T"]
            v = marginal(e["proj"], e["act"], e["cls"], e["draft"], e["thresholds"])
            values.append(pd.DataFrame(dict(year=y, gsis=t.pid, npos=t.pos, prank=t.prer, value=v)))
    actual = pd.concat(values)
    years = tuple(y for y in sorted(auctions().year.unique()) if y != year)
    ranks = curves(years, "prank")
    pool = actual[(actual.year != year) & (actual.gsis != ALLEN)].copy()
    for pos, end in zip(POSITIONS, LIMIT):
        mask = (pool.npos == pos) & (pool.prank <= end)
        pool.loc[mask, "usual"] = decay(pool.prank[mask], *ranks[pos])
    sample = pool[pool.usual >= 1.5]
    fit = np.linalg.lstsq(controls(sample), sample.value, rcond=None)[0]
    scores = actual[actual.year == year].groupby("gsis").value.mean()
    x = test.join(scores, on="gsis")
    assert x.value.notna().all()
    x["net"] = x.value - controls(x) @ fit - slope * x.gap
    return x


def gaps(sold):
    x = sold[sold.usual >= 3]
    close = x[x.gap.abs() <= 2]
    baseline = close.groupby("year").net.mean()
    groups = [
        ("$10+ under", x.gap <= -10),
        ("$5–10 under", (x.gap > -10) & (x.gap <= -5)),
        ("Within $5", x.gap.abs() < 5),
        ("$5–10 over", (x.gap >= 5) & (x.gap < 10)),
        ("$10+ over", x.gap >= 10),
    ]
    rows = []
    for label, mask in groups:
        group = x[mask]
        delta = group.groupby("year").net.mean() - baseline
        ahead = None if label == "Within $5" else int((delta > 0).sum())
        rows.append([label, round(group.net.mean() - close.net.mean(), 2), ahead, len(group)])
    return rows


def facts(sold, slope):
    levels = []
    for y, group in sold[sold.usual >= 5].groupby("year"):
        paid = group.paid.sum() / group.usual.sum() - 1
        levels.append([int(y), round(group.pressure.iloc[0], 4), round(paid, 4)])
    changes = sold[["gap", "shift"]]
    centered = changes - changes.groupby(sold.year).transform("mean")
    follow = centered.gap @ centered["shift"] / (centered["shift"] @ centered["shift"])

    def effect(column):
        x = sold[sold.usual >= 5]
        coef = np.linalg.lstsq(np.c_[controls(x), x[column]], x.value, rcond=None)[0]
        return round(coef[-1], 2) + 0.

    dollar = [
        ["A higher-ranked player", round(slope, 2)],
        ["More than usual for the same rank", effect("gap")],
        ["One the overall ranking likes more", effect("shift")],
    ]
    return dict(dollar=dollar, priceGaps=gaps(sold), money=levels, follow=round(follow, 2))


if __name__ == "__main__":
    fits = json.loads((OUT / "formula.json").read_text())
    rows = []
    for y in sorted(auctions().year.unique()):
        test = sales(forecast(y)).copy()
        test["gap"] = test.paid - test.usual
        rows.append(results(y, test, fits[str(y)]["model"]["slope"]))
    sold = pd.concat(rows)
    data = dict(room=room(sold), facts=facts(sold, fits["0"]["model"]["slope"]))
    print(json.dumps(data))
    save("targets.json", data)

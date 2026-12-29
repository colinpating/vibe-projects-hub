"""What forcing a shape costs in expected lineup points, at the ranks actually bought."""

import json

import numba as nb
import numpy as np

from formula import BUDGET
from market import ALLEN
from paths import OUT, QUICK, save
from targets import auctions, forecast

MIXES = ((2, 4, 6), (2, 5, 5), (3, 4, 5))
SLOTS = (3, 5, 6)
ORDERS = 2 if QUICK else 80
# Required back(s), required receiver, then the most to bid on a back and on anyone.
SHAPES = {
    "Free": ((), 0, 0, 0),
    "Star receiver, good back": ((28,), 42, 0, 0),
    "Star back": ((45,), 0, 0, 0),
    "Two star backs": ((36, 36), 0, 0, 0),
    "Star receiver": ((), 45, 0, 0),
    "No back over $16": ((), 0, 16, 0),
    "A star at each": ((45,), 45, 0, 0),
    "Nobody over $28": ((), 0, 0, 28),
}


@nb.njit(cache=True)
def position(table, group, cash, order, groups, status, prices, values):
    """One row per depth. Visiting players best first fixes each player's slot."""
    rows = SLOTS[group]
    table[:rows + 1, :cash + 1] = -np.inf
    table[0, :cash + 1] = 0.
    for i in order:
        if groups[i] != group or status[i] < 0:
            continue
        if status[i] > 0:
            # Owned players cannot be skipped.
            for n in range(rows, 0, -1):
                add = values[i, n-1]
                for c in range(cash + 1):
                    table[n, c] = table[n-1, c] + add
            table[0, :cash + 1] = -np.inf
        else:
            cost = prices[i]
            for n in range(rows, 0, -1):
                add = values[i, n-1]
                for c in range(cost, cash + 1):
                    v = table[n-1, c-cost] + add
                    if v > table[n, c]:
                        table[n, c] = v


@nb.njit(cache=True)
def best(tables, cash):
    score = -np.inf
    for a, b, c in MIXES:
        q, r, w = tables[0][a], tables[1][b], tables[2][c]
        for x in range(cash + 1):
            if q[x] == -np.inf or (x and q[x] == q[x-1]):
                continue
            rest = -np.inf
            for y in range(cash - x + 1):
                rest = max(rest, r[y] + w[cash-x-y])
            score = max(score, q[x] + rest)
    return score


@nb.njit(cache=True)
def draft(seq, order, groups, prices, bids, values, limit, tie):
    cash = 2 * BUDGET
    tables = [np.empty((n + 1, cash + 1)) for n in SLOTS]
    # Never plan on a player who should cost more than the limit. He can still turn out cheap.
    status = np.where(prices <= limit, 0, -1)
    for g in range(3):
        position(tables[g], g, cash, order, groups, status, prices, values)
    bought = 0
    for i in seq:
        if bought == 12:
            break
        g = groups[i]
        if status[i] == 0:
            status[i] = -1
            position(tables[g], g, cash, order, groups, status, prices, values)
        cost = bids[i]
        if cost > min(limit[i], cash - 2 * (11 - bought)):
            continue
        # Test the exact limit at the winning bid. Only one position changes.
        passing = best(tables, cash)
        status[i] = 1
        passing_table = tables[g]
        tables[g] = np.empty_like(passing_table)
        position(tables[g], g, cash - cost, order, groups, status, prices, values)
        taking = best(tables, cash - cost)
        if taking > -np.inf and taking >= passing - tie - 1e-9:
            cash -= cost
            bought += 1
        else:
            status[i] = -1
            tables[g] = passing_table
    return status > 0


def score(owned, groups, quality, points):
    """Fill any open spots at $1. Score without the construction preference."""
    total = 0.
    counts = []
    for g in range(3):
        values = sorted(quality[owned & (groups == g)], reverse=True)
        counts.append(len(values))
        total += sum(points[g, i, v] for i, v in enumerate(values))
    return total + max(
        sum(points[g, counts[g]:n, 1].sum() for g, n in enumerate(mix))
        for mix in MIXES if all(i <= n for i, n in zip(counts, mix))
    )


def replay(year, model):
    board = forecast(year)
    board = board[(board.state != "keeper") & (board.gsis != ALLEN)]
    sold = board.state.isin(["auction", "auction1"]).to_numpy()
    # Only nominations see which players sold. Limits see the entire unkept board.
    groups = board.npos.map(dict(QB=0, RB=1, WR=2, TE=2)).to_numpy(int)
    quality = board.usual.round().clip(1, 60).to_numpy(int)
    prices = np.floor(2 * board.likely + .5).to_numpy(int)
    bids = (2 * (board.paid.fillna(0) + 1)).to_numpy(int)
    order = np.argsort(-quality, kind="stable")
    table = np.asarray(model["points"])
    points = np.zeros((3, 6, 61))
    points[0, :2], points[1, :5], points[2] = table[:2], table[2:7], table[7:13]
    seqs = []
    for seed in range(ORDERS):
        rng = np.random.default_rng(1000 * year + seed)
        key = rng.random(sold.sum()) if seed % 2 else -board.likely.to_numpy()[sold] + rng.normal(0, 12, sold.sum())
        seqs.append(np.flatnonzero(sold)[np.argsort(key)])

    scores = []
    for backs, receiver, rb_cap, cap in SHAPES.values():
        limit = np.full(len(board), 2 * (cap or BUDGET))
        if rb_cap:
            limit[groups == 1] = 2 * rb_cap
        values = points[groups, :, quality]
        # First meet as many requirements as possible. A final star can be unaffordable.
        priority = 1 + points.max(axis=2).sum()
        for g, minimum in [(1, backs), (2, (receiver,) if receiver else ())]:
            for i, lo in enumerate(minimum):
                values[(groups == g) & (quality >= lo), i] += priority
        arm = []
        for seq in seqs:
            mine = draft(seq, order, groups, prices, bids, values, limit, model["slope"] / 2)
            arm.append(score(mine, groups, quality, points))
        scores.append(arm)
    return np.array(scores) - scores[0]


if __name__ == "__main__":
    fits = json.loads((OUT / "formula.json").read_text())
    delta = np.array([replay(y, fits[str(y)]["model"]) for y in sorted(auctions().year.unique())])
    forced = sorted(([label, round(float(delta[:, i].mean()), 2)] for i, label in enumerate(SHAPES) if i), key=lambda row: -row[1])
    print("Forced minus free:", forced)
    save("forced.json", forced)

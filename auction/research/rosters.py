"""Generate identical random targets in both markets and in each training fold."""

import pickle
import sys
import time
import numpy as np
from paths import OUT, QUICK
from replay import World, inputs

YS = sorted(inputs()[0])
MODES = ("rank", "sales")
SL = ["q1", "q2", "r1", "r2", "r3", "r4", "r5", "c1", "c2", "c3", "c4", "c5", "c6", "c7"]
KN = np.array([0, 1, 2, 4, 6, 9, 13, 18, 24, 31, 39, 48, 58.0])
J = len(SL)
K = len(KN) - 1


def parse(p):
    """Dollars by depth: two QBs, five backs, seven receivers. Position codes: 0 QB, 1 RB, 2 WR, 3 TE."""
    q = sorted([x[1] for x in p if x[0] == 0], reverse=True)[:2]
    r = (sorted([x[1] for x in p if x[0] == 1], reverse=True) + [0] * 7)[:5]
    rc = (sorted([(x[1], x[0] == 3) for x in p if x[0] >= 2], reverse=True) + [(0, False)] * 8)[:7]
    return q + r + [a for a, _ in rc], [(a if t else 0) for a, t in rc]


def rplan(rng, fixed=None):
    while True:
        tot = int(fixed or rng.integers(95, 206))
        nr = int(rng.choice([4, 5], p=[0.4, 0.6]))
        nc = 10 - nr
        q1 = int(rng.choice([1, 2, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 24]))
        q2 = min(q1, int(rng.choice([1, 1, 2, 2, 3, 4, 6, 9])))
        left = tot - q1 - q2
        rb = int(left * rng.beta(4, 4))
        a = rng.choice([0.3, 0.6, 1.2, 2.5])

        def split(m, t):
            if t < m:
                return None
            v = np.maximum(1, np.floor(1 + rng.dirichlet(np.full(m, a)) * (t - m))).astype(int)
            v[np.argmax(v)] += int(t) - v.sum()
            return np.sort(v)[::-1]

        r = split(nr, rb)
        c = split(nc, left - rb)
        if r is None or c is None or r.max() > 58 or c.max() > 58:
            continue
        p = [(0, q1), (0, q2)] + [(1, int(x)) for x in r] + [(2, int(x)) for x in c]
        nt = int(rng.choice([0, 1, 2], p=[0.35, 0.45, 0.2]))
        big = False
        for i in rng.permutation(nc)[:nt]:
            v = p[2 + nr + i][1]
            if v > 24 or (v > 4 and big):
                continue
            big |= v > 4
            p[2 + nr + i] = (3, v)
        return p


def design(P):
    S = np.array([parse(p)[0] for p in P], float)
    T = np.array([parse(p)[1] for p in P], float)
    X = np.clip((S[..., None] - KN[:-1]) / (KN[1:] - KN[:-1]), 0, 1)
    te = np.stack([((T > 0) & (T <= 4)).sum(1), ((T > 4) & (T <= 14)).sum(1), (T > 14).sum(1)], 1)
    return np.hstack([X.reshape(len(P), -1), te.astype(float), np.ones((len(P), 1))])


def load(mode, hold=0):
    with open(OUT / f"rosters_{mode}_{hold}.pkl", "rb") as f:
        return pickle.load(f)


def generate(mode):
    rng = np.random.default_rng(1)
    count, draws = (120, 5) if QUICK else (6000, 60)
    plans = [rplan(rng, fixed=147 if k % 2 else None) for k in range(count)]
    start = time.monotonic()
    for hold in [0, *YS]:
        world = World(mode, hold)
        values = np.empty((count, len(YS)))
        costs = np.empty_like(values)
        for k, plan in enumerate(plans):
            batch = world.value(plan, n=draws, seed=11)
            costs[k] = list(batch["costs"].values())
            values[k] = list(batch["points"].values())
        starts = np.array([e["starts"] for e in world.E.values()])
        starts = np.hstack([starts[:, 0, :2], starts[:, 1, :5], starts[:, 2, :7]])
        with open(OUT / f"rosters_{mode}_{hold}.pkl", "wb") as f:
            pickle.dump((plans, values, costs, starts), f)
        print(
            mode,
            hold or "all",
            count,
            "x",
            draws,
            "draws per year",
            round(time.monotonic() - start),
            "s",
            flush=True,
        )


if __name__ == "__main__":
    generate(sys.argv[1])

"""Expected prize money as a function of lineup points per week above an average team."""

import json
import numpy as np
from paths import OUT, QUICK, save


def schedule(nw, rng):
    """Division rivals twice (10), everyone else once (6), then filler against the other division."""
    A = list(range(6))
    B = list(range(6, 12))

    def rr(t):
        t = list(t)
        r = []
        for _ in range(5):
            r.append([(t[i], t[5 - i]) for i in range(3)])
            t = [t[0]] + [t[-1]] + t[1:-1]
        return r

    w = []
    a = rr(rng.permutation(A))
    b = rr(rng.permutation(B))
    for k in range(5):
        w += [a[k] + b[k]] * 2
    pb = rng.permutation(B)
    pa = rng.permutation(A)
    x = [[(pa[i], pb[(i + k) % 6]) for i in range(6)] for k in range(6)]
    w += x
    while len(w) < nw:
        w.append(x[rng.integers(6)])
    w = w[:nw]
    rng.shuffle(w)
    M = np.zeros((nw, 12), int)
    for k, g in enumerate(w):
        for i, j in g:
            M[k, i] = j
            M[k, j] = i
    return M


def payouts_by_seed(pool=3000, consolation=300):
    """Coin flips give a division winner an equal share of the final four.
    Second place and wild cards have one extra elimination game.
    """
    final = pool * (0.30 + 0.15 + 0.10 + 0.05) / 4
    payouts = np.array(
        [pool * 0.15 + final, pool * 0.05 + final / 2, final / 2, consolation / 4, consolation / 8]
    )
    assert np.isclose(payouts @ [2, 2, 2, 2, 4], pool + consolation)
    return payouts


def sim(edges, n, sd, wk, seed=3, nw=18):
    """Use the same opponents, schedules and weekly noise at every edge. sd is the lasting gap between
    teams and wk a team's swing from week to week, both from standings.py."""
    rng = np.random.default_rng(seed)
    schedules = np.stack([schedule(nw, rng) for _ in range(200)])
    payouts = payouts_by_seed()
    result = np.zeros(len(edges))
    for offset in range(0, n, 2000):
        size = min(n - offset, 2000)
        opp = schedules[rng.integers(len(schedules), size=size)]
        mean = rng.normal(0, sd, (size, 1, 12))
        mean[:, :, 0] = 0
        x = mean + rng.normal(0, wk, (size, nw, 12))
        for i, edge in enumerate(edges):
            x[:, :, 0] += edge
            wins = (x > np.take_along_axis(x, opp, axis=2)).sum(1)
            points = x.sum(1)
            key = wins + points / 1e6
            place = (key[:, :6] > key[:, 0:1]).sum(1)
            second = np.partition(key.reshape(size, 2, 6), 4, axis=2)[:, :, 4]
            eligible = (key.reshape(size, 2, 6) < second[:, :, None]).reshape(size, 12)
            ahead = ((points > points[:, 0:1]) & eligible).sum(1)
            tier = np.where(place < 2, place, np.where(ahead < 2, 2, np.where(ahead < 4, 3, 4)))
            result[i] += payouts[tier].sum()
            x[:, :, 0] -= edge
    return result / n


if __name__ == "__main__":
    edges = list(range(-14, 17, 2))
    measured = json.loads((OUT / "standings.json").read_text())
    values = sim(edges, 4000 if QUICK else 60000, measured["lasting"], measured["weekly"])
    slope = (values[edges.index(2)] - values[edges.index(-2)]) / 4
    save(
        "prize.json",
        dict(
            rows=[[e, round(float(v))] for e, v in zip(edges, values)],
            slope=slope,
            payouts=dict(
                zip(
                    ["division", "second", "wildCard", "consolationBye", "consolation"],
                    payouts_by_seed(),
                )
            ),
        ),
    )
    print("Dollars per point near average", round(slope, 2))

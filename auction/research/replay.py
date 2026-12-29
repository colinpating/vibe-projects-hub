"""Seeded roster batches. Hold out an entire season from prices and rank calibration."""

from functools import lru_cache
import pickle
import numpy as np
import numba as nb
from engine import assign, environment, exchange, lineup, DW, PC, CLS, RB, QB
from market import ALLEN, POSITIONS, LIMIT, usual, pool
from seasons import calibrated
from paths import OUT, QUICK


@lru_cache(None)
def inputs():
    with open(OUT / "tensors.pkl", "rb") as f:
        return pickle.load(f)


def rooms(s, y, hold, ne, mode, allen):
    t = s["T"]
    pos = t.pos.map(PC).to_numpy(np.int64)
    cls = CLS[pos]
    ia = int(t.index[t.pid == ALLEN][0])
    pr, kept = pool(y, s, hold, mode)
    # A late QB takes the empty seat. Allen is unavailable at every stage, except when checking the real standings.
    if np.isfinite(pr[ia]) and not allen:
        eligible = (pos == QB) & np.isnan(pr)
        pr[np.argmax(np.where(eligible, s["rv"][:, 0], -1))] = 1
        pr[ia] = np.nan
    room = np.flatnonzero(np.isfinite(pr))
    tails, offers, drafts, thresholds, teams, starts = [], [], [], [], [], []
    for k in range(ne):
        seed = 7 + 1000 * y + k
        own, spend, penalty = assign(
            pr[room], cls[room], kept[room], 150.0, 12, 60000, seed, np.full(168, -1), 3
        )
        assert (own >= 0).all() and (spend <= 150).all() and penalty == 0
        owner = np.full(len(t), -1)
        owner[room] = own
        if not allen:
            owner[ia] = -2
        sn, reserves, cd, dr, th, scored, started = environment(
            owner, pos, cls, s["proj"], s["act"], s["rv"], s["locked"], seed
        )
        tail = np.empty((12, 23), int)
        for i in range(12):
            tail[i, :2] = room[(own == i) & (pos[room] >= 4)]
        tail[:, 2:11] = sn
        tail[:, 11:] = reserves
        tails.append(tail)
        offers.append(cd)
        drafts.append(dr)
        thresholds.append(th)
        teams.append(scored)
        starts.append(started)
    return dict(
        **s,
        pos=pos,
        cls=cls,
        ia=ia,
        kp=kept,
        tail=np.vstack(tails),
        offers=np.vstack(offers),
        draft=np.vstack(drafts),
        thresholds=np.vstack(thresholds),
        teams=np.array(teams),
        starts=np.divide(*np.sum(starts, axis=0).clip([[[0]], [[1]]])),
    )


@nb.njit(cache=True)
def sample(indices, lengths, prices, logs, groups, targets, total, low, high, n, seed, width):
    """Draw many independent slot bids and reject duplicate players and
    duplicate sets. Broaden the proposal for thin boards, never the budget."""
    if not total - 2 <= low <= total <= high <= total + 2:
        raise ValueError("budget tolerance exceeds two dollars")
    np.random.seed(seed)
    slots = len(groups)
    cdf = np.empty((slots, indices.shape[1]))
    result = np.empty((n, slots), np.int64)
    fees = np.empty(n)
    seen = set()
    done = 0
    # A log-distance kernel favors the nearest price. Sharply peaked slots
    # (e.g. two expensive TEs) can take more attempts than ordinary plans.
    for stage in range(6):
        for j in range(slots):
            g = groups[j]
            center = np.log(targets[j] + 1.5)
            top = -1e30
            for i in range(lengths[g]):
                x = -0.5 * ((logs[indices[g, i]] - center) / width) ** 2
                cdf[j, i] = x
                top = max(x, top)
            run = 0.0
            for i in range(lengths[g]):
                run += np.exp(cdf[j, i] - top)
                cdf[j, i] = run
        attempts = max(500, (n - done) * (120 if low == high else 28))
        for attempt in range(attempts if stage < 5 else 100 * attempts):
            bill = 0.0
            signature = np.int64(0)
            for j in range(slots):
                g = groups[j]
                end = lengths[g]
                for retry in range(8):
                    value = np.random.random() * cdf[j, end - 1]
                    i = np.searchsorted(cdf[j, :end], value)
                    p = indices[g, min(i, end - 1)]
                    for u in range(j):
                        if result[done, u] == p:
                            p = -1
                            break
                    if p >= 0:
                        break
                if p < 0:
                    break
                result[done, j] = p
                signature ^= (p + 1) * np.int64(0x5851F42D4C957F2D) ^ (
                    (p + 1) ** 3 * np.int64(0x14057B7EF767814F)
                )
                bill += prices[p]
                if bill > high:
                    break
            else:
                if bill >= low and signature not in seen:
                    seen.add(signature)
                    fees[done] = bill
                    done += 1
                    if done == n:
                        return result, fees
        width *= 1.6
    raise ValueError("cannot fill requested unique draws inside budget")


@nb.njit(cache=True)
def play(rows, tail, offers, pos, cls, proj, act, rv, locked, ia):
    """Use identical bench/waiver draws on both sides. For Allen starts,
    score the next available QB on that very roster as well."""
    n, slots = rows.shape
    nw = proj.shape[1]
    available = np.ones(len(pos), np.bool_)
    ro = np.empty(24, np.int64)
    out = np.empty(9, np.int64)
    th = np.empty((5, 2))
    totals = np.zeros(4)
    for j in range(n):
        env = j % len(tail)
        ro[:slots] = rows[j]
        for i in range(slots):
            available[ro[i]] = False
        size = slots
        for p in tail[env]:
            if p >= 0 and available[p]:
                ro[size] = p
                size += 1
                available[p] = False
                if size == 23:
                    break
        assert size == 23
        for w in range(nw):
            if w in (4, 8, 12):
                k = w // 4
                for _ in range(5):
                    p, i = exchange(
                        ro, size, rv[:, k], cls, DW, offers[env, k - 1], available, False, locked[:, k]
                    )
                    if p < 0:
                        break
                    available[ro[i]] = True
                    ro[i] = p
                    available[p] = False
            totals[0] += lineup(ro, size, w, proj, act, pos, out, th)
            if out[6] >= 0 and pos[out[6]] == RB:
                totals[1] += 1
            if out[0] == ia:
                best = 0.0
                backup = 0.0
                for i in range(size):
                    p = ro[i]
                    if pos[p] == QB and p != ia and proj[p, w] > best:
                        best = proj[p, w]
                        backup = act[p, w]
                totals[2] += 1
                totals[3] += act[ia, w] - backup
        for i in range(size):
            available[ro[i]] = True
    return totals / (n * nw)


def score(e, rows):
    return play(
        rows,
        e["tail"],
        e["offers"],
        e["pos"],
        e["cls"],
        e["proj"],
        e["act"],
        e["rv"],
        e["locked"],
        e["ia"],
    )


def catalog(pos, prices):
    groups = [np.flatnonzero((pos == i) & np.isfinite(prices)) for i in range(4)]
    lengths = np.array(list(map(len, groups)))
    indices = np.empty((4, lengths.max()), int)
    for i, g in enumerate(groups):
        indices[i, : len(g)] = g
    return indices, lengths, prices, np.log(prices + 1.5)


class World:
    def __init__(self, mode, hold=0, ne=None, allen=False):
        self.mode = mode
        self.hold = hold
        self.E = {}
        for y, s in calibrated(*inputs(), hold).items():
            e = rooms(s, y, hold, ne or (1 if QUICK else 25 if not hold else 5), mode, allen)
            t = e["T"]
            pr = np.full(len(t), np.nan)
            if mode == "sales" and t.paid.notna().any():
                # Late buys nobody wrote down go for $1, as they do in the room. Most are from 2022.
                pr, kept = pool(y, s, hold, mode)
                pr[kept == 1] = np.nan
            else:
                for g, p in enumerate(POSITIONS):
                    mask = (t.pos == p) & (t.prer <= LIMIT[g])
                    pr[mask] = usual(p, t.prer[mask], hold).round()
            pr[e["ia"]] = np.nan
            e["catalog"] = catalog(e["pos"], pr)
            self.E[y] = e

    def value(self, plan, years=None, n=300, seed=1, h=0.16, allen=None, exact=False, budget=None):
        """Points by season, mean actual spending, per-season cost and usage.
        Exact comparisons use the same total on both sides. Synthetic fitting
        budgets can exceed the cap to represent discounts on held players."""
        groups, targets = np.asarray(plan, dtype=np.int64).T.copy()
        total = targets.sum() if budget is None else budget - (allen or 0)
        assert len(plan) + (allen is not None) == 12
        spread = 0 if exact else 2
        result = {}
        for y in years or self.E:
            e = self.E[y]
            try:
                rows, cost = sample(
                    *e["catalog"],
                    groups,
                    targets,
                    total,
                    total - spread,
                    total + spread,
                    n,
                    seed * 10000 + y,
                    h,
                )
            except ValueError as exc:
                raise ValueError((self.mode, y, plan, n)) from exc
            if allen is not None:
                rows = np.column_stack((np.full(n, e["ia"]), rows))
                cost += allen
            result[y] = (*score(e, rows), cost.mean())
        return dict(
            points={y: r[0] for y, r in result.items()},
            cost=np.mean([r[4] for r in result.values()]),
            costs={y: r[4] for y, r in result.items()},
            flex={y: r[1] for y, r in result.items()},
            starts={y: r[2] for y, r in result.items()},
            replacement={y: r[3] for y, r in result.items()},
        )

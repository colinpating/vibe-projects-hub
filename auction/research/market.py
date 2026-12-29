"""Fit auction prices from purchases only. Holdout removes a whole board."""

from functools import lru_cache
import numpy as np
import pandas as pd
from scipy.optimize import curve_fit
from paths import OUT

ALLEN = "00-0034857"
POSITIONS = ["QB", "RB", "WR", "TE"]
LIMIT = [30, 56, 70, 20]


def decay(r, a, b, c):
    return a * np.exp(-b * (r - 1) ** c)


@lru_cache(None)
def boards():
    b = pd.read_csv(OUT / "boards.csv")
    return b[b.npos.isin(POSITIONS)]


@lru_cache(None)
def prices(hold=0):
    b = boards()
    a = b[(b.year != hold) & b.state.isin(["auction", "auction1"])]
    curves = {}
    for pos, p0 in zip(POSITIONS, [(24, 0.15, 1), (58, 0.05, 1), (58, 0.05, 1), (30, 0.3, 1.5)]):
        x = a[a.npos == pos]
        curves[pos], _ = curve_fit(
            decay,
            x.prank.astype(float),
            x.paid,
            p0=p0,
            maxfev=20000,
            bounds=([1, 1e-3, 0.3], [80, 3, 2.5]),
        )
    return curves


def usual(pos, r, hold=0):
    return np.maximum(1, decay(np.asarray(r, float), *prices(hold)[pos]))


def curves(hold=0):
    b = boards()
    result = {}
    for pos, limit in zip(POSITIONS, LIMIT):
        # Keep even deep $1 buys addressable in the draft room.
        end = int(max(limit, b.loc[(b.year != hold) & b.paid.notna() & (b.npos == pos), "prank"].max()))
        result[pos] = usual(pos, np.arange(1, end + 1), hold).round().astype(int).tolist()
    return result


def pool(y, season, hold=0, mode="sales"):
    """Impute missing spots only for the simulated room, never as observed sales."""
    t = season["T"]
    pr = t.paid.to_numpy(float, copy=True)
    kp = t.state.eq("keeper").to_numpy(dtype=np.int64)
    if mode == "sales" and np.isfinite(pr).any():
        need = 144 - np.isfinite(pr).sum()
        # At least 24 quarterbacks must leave the room.
        q = max(0, 24 - int((t.pos.eq("QB") & t.paid.notna()).sum()))
        order = np.argsort(-season["rv"][:, 0], kind="stable")
        for group, count in [(["QB"], q), (["RB", "WR", "TE"], need - q)]:
            ok = np.isnan(pr) & t.pos.isin(group).to_numpy()
            pr[order[ok[order]][:count]] = 1
    else:
        kp[:] = 0
        pr[:] = np.nan
        quote = np.full(len(t), -1.0)
        for pos in POSITIONS:
            mask = (t.pos == pos) & t.prer.notna()
            quote[mask] = usual(pos, t.prer[mask], hold)
        order = np.argsort(-quote, kind="stable")
        qb = t.pos.eq("QB").to_numpy()
        idx = np.r_[order[qb[order]][:24], order[~qb[order]][:120]]
        raw = quote[idx] - 1
        exact = raw * (12 * 147 - 144) / raw.sum()
        value = np.floor(exact)
        value[np.argsort(value - exact)[: int(round(exact.sum() - value.sum()))]] += 1
        pr[idx] = value + 1
    for pos in ["K", "DEF"]:
        pr[t[t.pos == pos].nsmallest(12, "prer").index] = 1
    assert np.isfinite(pr).sum() == 168 and np.nansum(pr) <= 1800
    return pr, kp

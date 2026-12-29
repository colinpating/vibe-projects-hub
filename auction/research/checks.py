"""Same-budget comparisons. Every series is in YS order unless keyed by year.
The full training sample is used only for retrospective comparisons.
"""

import itertools
import json
import sys

import numba as nb
import numpy as np
import pandas as pd
from scipy.optimize import isotonic_regression

from engine import QB, RB, WR, TE
from formula import BUDGET, TYPICAL
from market import ALLEN, LIMIT, POSITIONS, boards, usual
from paths import OUT, NFL, QUICK, save
from replay import World, catalog, sample, score
from rosters import MODES, YS

N = 30 if QUICK else 3000
FLEX = (3, 6, 9, 13, 18, 25, 32)
BIDS = (18, 24, 30, 36, 42, 48, 54)
BANDS = [
    (1, 2, "$1"),
    (2, 5.5, "$2–5"),
    (5.5, 11.5, "$6–11"),
    (11.5, 23.5, "$12–23"),
    (23.5, 35.5, "$24–35"),
    (35.5, 47.5, "$36–47"),
    (47.5, np.inf, "$48+"),
]
FAMILIES = [
    {"$3 and $2": [3, 2], "$9 and $2": [9, 2], "$14 and $2": [14, 2], "$20 and $2": [20, 2]},
    {
        "One star": [52, 11, 7, 3, 1],
        "Two": [32, 30, 7, 4, 2],
        "Ladder": [40, 18, 9, 5, 2],
        "Even": [19, 17, 15, 13, 10],
    },
    {
        "One star": [50, 7, 4, 2, 1],
        "Two": [28, 25, 6, 3, 2],
        "Even": [17, 15, 13, 10, 8],
        "Ladder": [36, 13, 7, 4, 2],
        "Cheap": [10, 8, 6, 4, 2],
    },
]


def scale(plan, total):
    """Largest remainders, reserving a dollar at every open slot."""
    price = np.array([v for g, v in plan], float) - 1
    if not price.sum():
        price += 1
    target = price * (total - len(plan)) / price.sum()
    v = np.floor(target).astype(int) + 1
    v[np.argsort(v - target, kind="stable")[: total - v.sum()]] += 1
    assert v.sum() == total and min(v) > 0
    return [[g, int(x)] for (g, _), x in zip(plan, v)]


def field_targets(plan, budget):
    """Scale the other position(s) without inventing a $70 auction tier.
    Redistribute any dollars above the training grid across remaining spots.
    """
    rest = scale(plan, budget)
    if max(v for _, v in rest) <= 58:
        return rest
    j = int(np.argmax([v for _, v in rest]))
    rest = field_targets(plan[:j] + plan[j + 1 :], budget - 58)
    rest.insert(j, [plan[j][0], 58])
    return rest


def combinations(anchor=QB):
    """Keep the five prices shown on the bar fixed. Average over the same
    combinations at the other two positions for each bar in a chart.
    """
    for names in itertools.product(*FAMILIES):
        q, r, c = [d[name] for d, name in zip(FAMILIES, names)]
        fixed = [[QB, v] for v in q]
        rest = []
        for pos, targets in [(RB, r), (WR, c)]:
            (fixed if pos == anchor else rest).extend([[pos, v] for v in targets])
        p = fixed + field_targets(rest, BUDGET - sum(v for _, v in fixed))
        yield names, sorted(p, key=lambda x: x[0])


def run(world, plan, n=N, seed=44, years=None, allen=None):
    b = world.value(plan, years, n, seed, allen=allen, exact=True, budget=BUDGET)
    assert all(v == BUDGET for v in b["costs"].values())
    return {k: np.array(list(b[k].values())) for k in ("points", "flex", "starts", "replacement")}


def shapes(world, baseline):
    output = {}
    for i, key in enumerate(["qb", "rb", "wr"]):
        rows = list(combinations(i))
        values = np.array([run(world, p, n=4 if QUICK else 480, seed=12)["points"] for _, p in rows])
        output[key] = {}
        for name, prices in FAMILIES[i].items():
            idx = [j for j, (keys, _) in enumerate(rows) if keys[i] == name]
            label = name if i == 0 else name + ": " + ", ".join(map(str, prices))
            output[key][label] = (values[idx].mean(0) - baseline).tolist()
    return output


def blind(mode, fits):
    series = []
    for y in YS:
        world = World(mode, y)
        train = [t for t in YS if t != y]
        plan = fits[str(y)]["answer"]["plan"]

        def test(p):
            return run(world, p, years=[y], seed=57)["points"][0]

        base = test(TYPICAL)
        choices = list(combinations())

        def objective(row):
            return run(world, row[1], n=3 if QUICK else 120, years=train, seed=12)["points"].mean()

        leaders = sorted(choices, key=objective, reverse=True)[:10]
        label, shape = leaders[0]
        gains = [test(p) - base for _, p in leaders]
        series.append(
            dict(
                year=y,
                typical=base,
                plan=plan,
                trust=fits[str(y)]["validation"]["weight"],
                gain=test(plan) - base,
                mse=fits[str(y)]["mse"],
                alternatives={k: test(p) - base for k, p in fits[str(y)]["alternatives"].items()},
                shape=label,
                shapePlan=shape,
                simple=gains[0],
                topTen=np.mean(gains),
            )
        )
    return series


@nb.njit(cache=True)
def marginal(proj, act, cls, draft, threshold):
    """Points gained by adding a player to teams that did not draft him."""
    n, nw = proj.shape
    result = np.zeros(n)
    count = np.zeros(n)
    for i in range(len(draft)):
        owned = np.zeros(n, np.bool_)
        for p in draft[i]:
            if p >= 0:
                owned[p] = True
        for p in range(n):
            if owned[p]:
                continue
            count[p] += 1
            for w in range(nw):
                if proj[p, w] > threshold[i, w, cls[p], 0]:
                    result[p] += act[p, w] - threshold[i, w, cls[p], 1]
    return result / (nw * np.maximum(1, count))


def band_results(world):
    frames = []
    for y, e in world.E.items():
        t = e["T"].copy()
        t["value"] = marginal(e["proj"], e["act"], e["cls"], e["draft"], e["thresholds"])
        t["year"] = y
        for p, end in zip(POSITIONS, LIMIT):
            x = t[(t.pos == p) & (t.prer <= end) & (t.pid != ALLEN)].copy()
            x["price"] = usual(p, x.prer)
            frames.append(x)
    d = pd.concat(frames)
    bands = []
    for lo, hi, label in BANDS:
        group = d[(d.price >= lo) & (d.price < hi)]
        row = dict(label=label, per={}, n={})
        for pos in POSITIONS:
            z = group[group.pos == pos]
            row[pos] = z.value.mean() if len(z) >= len(YS) else None
            row["n"][pos] = len(z)
            row["per"][pos] = (
                10 * z.value.mean() / max(z.price.mean() - 1, 0.5) if row[pos] is not None else None
            )
        bands.append(row)
    # Receiver minus back at each price, by season, then again without the leading side's two best players.
    gaps = []
    for lo, hi, label in BANDS[1:]:
        x = d[(d.price >= lo) & (d.price < hi) & d.pos.isin(["RB", "WR"])]

        def by(y):
            y = y.groupby(["year", "pos"]).value.mean().unstack()
            return (y.WR - y.RB).reindex(YS)

        lead = "WR" if by(x).mean() > 0 else "RB"
        best = x[x.pos == lead].groupby("pid").value.sum().nlargest(2).index
        gaps.append(
            dict(
                label=label,
                gap=by(x).tolist(),
                trimmed=[None if np.isnan(v) else v for v in by(x[~x.pid.isin(best)])],
            )
        )
    # Compare high-priced tight ends to the five receivers nearest in price that season.
    # Keep the historical exception separate.
    premium = []
    for r in d[(d.pos == "TE") & (d.price > 15)].itertuples():
        receivers = d[(d.pos == "WR") & (d.year == r.year)]
        matched = receivers.iloc[np.argsort((receivers.price - r.price).abs().to_numpy(), kind="stable")[:5]]
        premium.append(
            dict(
                year=r.year,
                earlyKelce=r.pid == "00-0030506" and r.year <= 2022,
                gain=r.value - matched.value.mean(),
            )
        )
    return dict(
        rows=bands,
        par=10 * d.value.sum() / (d.price - 1).sum(),
        gaps=gaps,
        premiumTE=premium,
    )


def contracts():
    b = boards().copy()
    for pos in POSITIONS:
        mask = b.npos == pos
        b.loc[mask, "value"] = usual(pos, b.loc[mask, "prank"])
    k = b[b.state == "keeper"]
    savings = k.value - k.paid
    years = b.year.nunique()
    # A missing next-year rank is a miss, not a reason to drop the player.
    players = pd.read_parquet(NFL + "players.parquet", columns=["gsis_id", "rookie_season"])
    rookie = players.drop_duplicates("gsis_id").set_index("gsis_id").rookie_season
    cheap = b[(b.year < b.year.max()) & b.state.isin(["auction", "auction1"]) & (b.paid <= 5)].copy()
    next_year = b.drop_duplicates(["gsis", "year"]).set_index(["gsis", "year"]).value
    cheap["future"] = cheap.assign(year=cheap.year + 1).set_index(["gsis", "year"]).index.map(next_year)
    new = cheap.year == cheap.gsis.map(rookie)

    def hits(x):
        return [int((x.future - x.paid >= 8).sum()), len(x)]

    return dict(
        perYear=round(len(k) / years),
        held=len(k) / years / 12,
        saved=round(savings.mean()),
        perTeam=round(savings.sum() / years / 12),
        rookies=hits(cheap[new]),
        others=hits(cheap[~new]),
    )


def keepers(world):
    """Sample actual trios without owner IDs. Match each to the same ladder,
    cash, snake and pickup opportunities as a buyer starting from scratch."""
    result = {}
    for y, e in world.E.items():
        t = e["T"]
        eligible = t.index[(t.state == "keeper") & (t.pid != ALLEN) & t.paid.notna()].to_numpy()
        if not len(eligible):
            continue
        rng = np.random.default_rng(301 + y)
        groups = e["cls"]
        salary = t.paid.to_numpy()
        value = np.zeros(len(t))
        for pos in POSITIONS:
            k = t.pos == pos
            value[k] = usual(pos, t.prer[k])
        draws, per = (5, 4) if QUICK else (300, 16)
        held = []
        for attempt in range(10 * draws):
            picks = rng.choice(eligible, 3, replace=False)
            cash = BUDGET - salary[picks].sum()
            if cash < 9 or (groups[picks] == QB).sum() > 2:
                continue
            rest = TYPICAL.copy()
            for i in sorted(picks, key=lambda i: -value[i]):
                rest.remove(
                    min((p for p in rest if p[0] == groups[i]), key=lambda p: abs(p[1] - value[i]))
                )
            g, v = np.array(scale(rest, int(cash))).T.copy()
            prices = e["catalog"][2].copy()
            prices[picks] = np.nan
            rows, costs = sample(
                *catalog(e["pos"], prices), g, v, cash, cash, cash, per, 10000 * y + attempt, 0.18
            )
            assert np.all(costs + salary[picks].sum() == BUDGET)
            held.append(np.column_stack([np.tile(picks, (per, 1)), rows]))
            if len(held) == draws:
                break
        assert len(held) == draws
        control = run(world, TYPICAL, n=draws * per, years=[y], seed=301)["points"][0]
        result[y] = score(e, np.vstack(held))[0] - control
    return result


def compare(mode, fits):
    w = World(mode)
    plan = fits["0"]["answer"]["plan"]
    base = run(w, TYPICAL)["points"]
    bought = run(w, plan)
    result = dict(
        typical=base.tolist(),
        gain=(bought["points"] - base).tolist(),
        flexBack=bought["flex"].tolist(),
        bands=band_results(w),
        keepers=keepers(w),
    )
    flex, te = {}, {}
    rest = [
        [QB, 16],
        [QB, 2],
        [RB, 33],
        [RB, 24],
        [RB, 4],
        [RB, 2],
        [WR, 27],
        [WR, 15],
        [WR, 9],
        [WR, 5],
        [WR, 2],
    ]
    for price in FLEX:
        other = scale(rest, BUDGET - price)

        def add(g):
            return run(w, other + [[g, price]], seed=8)["points"]

        receiver = add(WR)
        flex[price] = (add(RB) - receiver).tolist()
        if price <= 9:
            te[price] = (add(TE) - receiver).tolist()
    result.update(flex=flex, te=te, shapes=shapes(w, base))
    print(mode, "fixed, keeper and shape comparisons complete", flush=True)
    result["allen"] = {}
    # Keep extra points for interpolation private. The requested seven
    # unadjusted comparisons are all that go to the page.
    for price in (*BIDS, *range(BIDS[-1] + 6, 97, 6)):
        x = run(w, scale(plan[1:], BUDGET - price), allen=price)
        gain = x["points"] - bought["points"]
        # Two more missed starts per 18 weeks at the cost of the paired
        # backup, and one point lost on each remaining start.
        lost = 2 / 18
        risk = gain - (x["starts"] - lost) - lost * x["replacement"] / x["starts"]
        result["allen"][price] = dict(gain=gain.tolist(), risk=risk.tolist())
    result["weekly"] = [[y, e["act"][e["ia"]].mean()] for y, e in w.E.items()]
    result["blind"] = blind(mode, fits)
    save(f"checks_{mode}.json", result)


def combine(fits):
    results = {mode: json.loads((OUT / f"checks_{mode}.json").read_text()) for mode in MODES}
    combined = dict(
        years=YS,
        budget=BUDGET,
        plan=fits["0"]["ranges"],
        slotLoss=fits["0"]["slotLoss"],
        coverage=json.loads((OUT / "coverage.json").read_text()),
    )
    for key in [
        "gain",
        "typical",
        "blind",
        "flex",
        "flexBack",
        "te",
        "bands",
        "shapes",
        "allen",
        "keepers",
    ]:
        combined[key] = {m: r[key] for m, r in results.items()}
    k = contracts()
    three = np.mean([list(combined["keepers"][m].values()) for m in MODES])
    k.update(three=three, points=three * k.pop("held") / 3)
    combined["keepers"]["contracts"] = k
    combined["weekly"] = results["rank"]["weekly"]
    bids = sorted(map(int, results["rank"]["allen"]))
    risk = [np.mean([results[m]["allen"][str(p)]["risk"] for m in MODES]) for p in bids]
    # Interpolate the zero of the pooled risk-adjusted gain.
    if not QUICK and not risk[0] > 0 > risk[-1]:
        raise ValueError(f"extend Allen bid grid: {risk}")
    decreasing = isotonic_regression(risk, increasing=False).x
    combined["allen"]["breakEven"] = float(np.interp(0, -decreasing, bids))
    save("checks.json", combined)
    print(
        "Gain by market",
        {m: np.mean(r["gain"]) for m, r in results.items()},
        "break-even",
        combined["allen"]["breakEven"],
    )


if __name__ == "__main__":
    fits = json.loads((OUT / "formula.json").read_text())
    if sys.argv[1:] and sys.argv[1] in MODES:
        compare(sys.argv[1], fits)
    else:
        if not sys.argv[1:]:
            for mode in MODES:
                compare(mode, fits)
        combine(fits)

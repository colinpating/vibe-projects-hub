"""Emit only public fields. Quick mode always writes to the private quick directory."""

import json
import numpy as np
from scipy.optimize import isotonic_regression
from formula import BUDGET, node
from market import ALLEN, boards, POSITIONS, usual
from paths import OUT, QUICK, HUB, save
from replay import inputs
from rosters import MODES
from seasons import calibrated
from checks import BIDS


def read(name):
    return json.loads((OUT / (name + ".json")).read_text())


def market(data):
    b = boards().dropna(subset=["paid"])
    data["sales"] = [
        [r.npos, int(r.prank), float(r.paid), int(r.year), int(r.state == "keeper")]
        for r in b.itertuples()
    ]
    fit = {}
    data["priceYears"] = {}
    for pos in POSITIONS:
        x = b[(b.npos == pos) & (b.state != "keeper")]
        years = data["priceYears"][pos] = []
        for year, sales in x.sort_values("prank").groupby("year"):
            last = int(sales.loc[sales.paid > 1, "prank"].max())
            # Centered isotonic regression: a worse rank never costs more, joined at the middle of each step.
            # Nothing is extrapolated: ranks above the first sale stay empty, because those players were kept.
            flat = isotonic_regression(sales.paid.to_numpy(float), increasing=False).x
            steps = sales.assign(flat=flat).groupby("flat", sort=False).prank.mean()
            curve = np.interp(np.arange(1, last + 1), steps.to_numpy(), steps.index.to_numpy())
            first = int(sales.prank.min())
            years.append([int(year), [None] * (first - 1) + curve.round(1).tolist()[first - 1 :]])
        resid = x.paid - usual(pos, x.prank)
        fit[pos] = round(100 * (1 - (resid**2).sum() / ((x.paid - x.paid.mean()) ** 2).sum()))
    return fit


def price_miss():
    """How far the usual price lands from each real auction when that auction is left out of the curve."""
    b = boards()
    sold = b[b.state.isin(["auction", "auction1"])]
    return mean([abs(r.paid - usual(r.npos, r.prank, r.year)) for r in sold.itertuples()])


def quotes(data, stop):
    out = node(
        dict(data, stop=stop, budget=BUDGET),
        """
        const sheet={};
        for(const [p,curve] of Object.entries(data.curves)){
          const bids=new Map();
          sheet[p]=[];
          curve.forEach((v,i)=>{
            if(v<2)return;
            if(!bids.has(v))bids.set(v,Math.floor(m.ceiling([],data.budget,[m.group(p),v])));
            sheet[p].push([i+1,v,bids.get(v)]);
          });
        }
        // Pick the midpoint of the extra-point interval that produces
        // this exact integer ceiling, including the solver's tie allowance.
        const quote=x=>Math.floor(m.ceiling([],data.budget,[0,data.top[0]],x));
        function threshold(price){
          let lo=-100,hi=100;
          for(let i=0;i<32;i++){
            let x=(lo+hi)/2;
            if(quote(x)>=price)hi=x;else lo=x;
          }
          return hi;
        }
        const bonus=+(0.5*(threshold(data.stop)+threshold(data.stop+1))).toFixed(5);
        if(quote(bonus)!==data.stop)throw Error('unreachable Allen stop');
        console.log(JSON.stringify({sheet,bonus}));
    """,
    )
    for rows in out["sheet"].values():
        smooth = isotonic_regression([a[2] for a in rows], increasing=False).x
        for row, value in zip(rows, smooth):
            row[2] = int(round(value))
    data["sheet"] = out["sheet"]
    return out["bonus"]


def mean(x, digits=1):
    return round(float(np.mean(x)), digits) + 0.0  # never a negative zero


def seasons(c, blind):
    years = c["years"]
    premium = []
    for mode in MODES:
        assert [r["year"] for r in c["blind"][mode]] == years
        rows = sorted(c["bands"][mode]["premiumTE"], key=lambda r: r["year"])
        assert [r["year"] for r in rows] == years
        premium.append(rows)
    te = []
    for a, b in zip(*premium):
        assert a["earlyKelce"] == b["earlyKelce"]
        te.append([mean([a["gain"], b["gain"]], 3), int(a["earlyKelce"])])
    return dict(
        years=years,
        plan=np.mean([c["gain"][m] for m in MODES], axis=0).round(3).tolist(),
        blind=blind.round(3).tolist(),
        te=te,
    )


def quarterback_points(weekly):
    # Match checks.compare: the full-season replay, including zeroes and imputed weeks.
    replay = calibrated(*inputs(), 0)
    for year, points in weekly:
        t, actual = replay[year]["T"], replay[year]["act"]
        assert np.isclose(actual[t.pid == ALLEN].mean(), points)
        peers = (t.pos == "QB") & (t.prer <= 5) & (t.pid != ALLEN)
        yield [year, mean(points), mean(actual[peers])]


def bands(results):
    combined = []
    for a, b in zip(*(results[m]["rows"] for m in MODES)):
        assert a["label"] == b["label"] and a["n"] == b["n"]
        row = dict(label=a["label"], n=a["n"], per={})
        for pos in POSITIONS:
            row[pos] = mean([a[pos], b[pos]], 3) if a[pos] is not None else None
            row["per"][pos] = mean([a["per"][pos], b["per"][pos]], 2) if a[pos] is not None else None
        combined.append(row)
    return combined


def export():
    fitted = read("formula")["0"]
    c = read("checks")
    p = read("prize")
    data = fitted["model"]

    def series(key):
        return [[int(price), mean([c[key][m][price] for m in MODES])] for price in c[key]["rank"]]

    def wins(x):
        return int((np.asarray(x) > 0).sum())

    blind = np.mean([[r["gain"] for r in c["blind"][m]] for m in MODES], axis=0)
    gain = {m: mean(c["gain"][m]) for m in MODES}
    gain.update(wins={m: wins(c["gain"][m]) for m in MODES}, blind=mean(blind), blindWins=wins(blind))
    # The same blind test for plain shapes: the best one on the other six seasons, and the average of the best ten
    gain["simple"] = [mean([r[key] for m in MODES for r in c["blind"][m]]) for key in ("simple", "topTen")]
    k = c["keepers"]["contracts"]
    k.update(three=mean(k["three"]), points=mean(k["points"], 2))
    data.update(
        # The plan's edge did not survive the blind test, so its split counts as average.
        average=round(fitted["answer"]["score"] + k["points"], 5),
        plan=c["plan"],
        bands=bands(c["bands"]),
        prize=p["rows"],
        through=c["coverage"]["through"],
        asOf=c["coverage"]["asOf"],
        projected=sum(y["projectedGames"] for y in c["coverage"]["years"].values()),
        formula=dict(plan=fitted["answer"]["score"], typical=fitted["answer"]["typical"]),
    )
    # Receiver minus back at each price, with the seasons a receiver came out ahead
    gaps = []
    for rows in zip(*(c["bands"][m]["gaps"] for m in MODES)):
        gap = np.mean([r["gap"] for r in rows], axis=0)
        gaps.append([rows[0]["label"], mean(gap, 3), wins(gap)])

    def versus(group, better, worse):
        """Two shapes against each other, season by season."""
        table = [c["shapes"][m][group] for m in MODES]
        a, b = (np.mean([next(v for k, v in t.items() if k.startswith(name)) for t in table], axis=0) for name in (better, worse))
        return [mean(a - b), wins(a - b)]

    shapes = {
        group: [[key, mean([c["shapes"][m][group][key] for m in MODES])] for key in rows]
        for group, rows in c["shapes"]["rank"].items()
    }
    data["seasons"] = seasons(c, blind)
    data["allen"] = list(quarterback_points(c["weekly"]))
    data["allenGain"] = [
        [v, *[mean([c["allen"][m][str(v)][key] for m in MODES]) for key in ("gain", "risk")]]
        for v in BIDS
    ]
    weekly = [x[1] for x in data["allen"]]
    stop = round(c["allen"]["breakEven"])
    facts = dict(
        priceMiss=round(price_miss()),
        gain=gain,
        trust=round(fitted["validation"]["weight"], 4),
        gaps=gaps,
        versus=dict(rb=versus("rb", "One star", "Even"), qb=versus("qb", "$14", "$3")),
        par=mean([c["bands"][m]["par"] for m in MODES], 2),
        shapes=shapes,
        flex=series("flex"),
        flexBack=mean(list(c["flexBack"].values()), 3),
        te=series("te"),
        allenLow=min(weekly),
        allenHigh=max(weekly),
        allenStop=stop,
        allenBonus=quotes(data, stop),
        dollarsPerPoint=round(p["slope"]),
        real=read("standings")["rows"],
        wins=read("standings")["wins"],
        fit=market(data),
        keepers=k,
    )
    targets = read("targets")
    facts.update(targets["facts"], forced=read("forced"))
    data["facts"] = facts
    data["room"] = targets["room"]
    print("Page facts:", facts)
    save("data.json" if QUICK else HUB / "data.json", data)


if __name__ == "__main__":
    export()

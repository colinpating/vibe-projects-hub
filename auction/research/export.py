"""Emit only public fields. Quick mode always writes to the private quick directory."""

import json
import numpy as np
from scipy.optimize import isotonic_regression
from formula import BUDGET, node
from market import boards, POSITIONS, usual
from paths import OUT, QUICK, HUB, save
from rosters import MODES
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
    for pos in POSITIONS:
        x = b[(b.npos == pos) & (b.state != "keeper")]
        resid = x.paid - usual(pos, x.prank)
        fit[pos] = round(100 * (1 - (resid**2).sum() / ((x.paid - x.paid.mean()) ** 2).sum()))
    return fit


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
    return round(float(np.mean(x)), digits)


def bands(results):
    combined = []
    for a, b in zip(*(results[m]["rows"] for m in MODES)):
        assert a["label"] == b["label"] and a["n"] == b["n"]
        row = dict(label=a["label"], n=a["n"], per={})
        for pos in POSITIONS:
            row[pos] = mean([a[pos], b[pos]], 2) if a[pos] is not None else None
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
        formula=dict(plan=fitted["answer"]["score"], typical=fitted["answer"]["typical"]),
    )
    mid = data["bands"][4]
    midstats = dict(
        rb=mean(mid["RB"]),
        wr=mean(mid["WR"]),
        seasons=wins(np.mean([c["bands"][m]["mid"] for m in MODES], axis=0)),
    )
    shapes = {
        group: [[key, mean([c["shapes"][m][group][key] for m in MODES])] for key in rows]
        for group, rows in c["shapes"]["rank"].items()
    }
    data["allen"] = [[y, mean(points)] for y, points in c["weekly"]]
    data["allenGain"] = [[v, mean([c["allen"][m][str(v)]["gain"] for m in MODES])] for v in BIDS]
    weekly = [x[1] for x in data["allen"]]
    stop = round(c["allen"]["breakEven"])
    facts = dict(
        gain=gain,
        trust=round(fitted["validation"]["weight"], 4),
        mid=midstats,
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
        fit=market(data),
        keepers=k,
    )
    data["facts"] = facts
    print("Page facts:", facts)
    save("data.json" if QUICK else HUB / "data.json", data)


if __name__ == "__main__":
    export()

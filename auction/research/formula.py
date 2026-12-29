"""Fit the depth table, shrink it toward a common market curve, then ask
the page solver for the plan. The same targets are paired in both markets.
"""

from functools import lru_cache
import json
import subprocess
import numpy as np
from scipy.optimize import lsq_linear
from market import curves
from paths import HUB, save
from rosters import design, parse, load, YS, MODES, J, K, KN

BUDGET = 148
SPLIT = [[11, 2], [44, 17, 6, 2], [38, 14, 7, 3, 1, 1]]
TYPICAL = [[g, v] for g, row in enumerate(SPLIT) for v in row]
LADDER = [(first + k, v) for first, row in zip([0, 2, 7], SPLIT) for k, v in enumerate(row)]


def node(data, script):
    src = (
        """import {model} from './model.mjs';
    import fs from 'node:fs';
    const data=JSON.parse(fs.readFileSync(0,'utf8')), m=model(data);
    """
        + script
    )
    return json.loads(
        subprocess.check_output(
            ["node", "--input-type=module", "-e", src],
            input=json.dumps(data, allow_nan=False),
            text=True,
            cwd=HUB,
        )
    )


@lru_cache(None)
def observations(hold):
    rows = []
    for mode in MODES:
        plans, values, costs, _ = load(mode, hold)
        target = np.array([sum(v for _, v in p) for p in plans])
        assert np.max(np.abs(costs - target[:, None])) <= 2
        # Remove residual within-band spending differences year by year.
        slope = np.polyfit(target, values, 1)[0]
        rows.append(values - (costs - target[:, None]) * slope)
    rows[1] -= rows[1].mean(0) - rows[0].mean(0)
    return np.vstack(rows)


@lru_cache(None)
def skeleton(hold, omit=0):
    """A fair market: how often each depth slot starts, times one value curve a v + c (1 - exp(-v / 3)).
    a and c let a dollar buy about the same at every price on a typical roster. The scale is what one more
    dollar of budget was worth. Both use the training seasons only.
    """
    years = [i for i, y in enumerate(YS) if y not in (hold, omit)]
    use = np.mean([load(mode, hold)[3][years].mean(0) for mode in MODES], axis=0)
    slot, price = np.array(LADDER).T
    slopes = use[slot, None] * np.c_[np.ones(len(price)), np.exp(-price / 3) / 3]
    a, c = np.linalg.lstsq(slopes, np.ones(len(price)), rcond=None)[0]
    v = np.arange(61)
    table = use[:, None] * (a * v + c * (1 - np.exp(-v / 3)))
    depth, total = design_data()[3:]
    worth = np.polyfit(total, observations(hold)[:, years].mean(1), 1)[0]
    return table * worth / np.polyfit(total, table[np.arange(J), depth].sum(1), 1)[0]


def fair(hold, omit=0):
    return skeleton(hold, omit)[np.arange(J), design_data()[3]].sum(1)


@lru_cache(None)
def design_data():
    plans = load("rank")[0] * 2
    x = design(plans)
    depth = np.array([parse(p)[0] for p in plans])
    rb = depth[:, 2:7].sum(1)
    sane = (
        (depth.sum(1) == 147)
        & (depth[:, 0] >= 5)
        & (depth[:, 2] >= 25)
        & (depth[:, 7] >= 12)
        & (rb >= 50)
        & (rb <= 95)
    )
    total = np.array([sum(v for _, v in p) for p in plans])
    # Same smoothness penalty as the original fit. Solve on the small
    # Cholesky factor, with nonnegative increments and free TE controls.
    width = np.diff(KN)
    penalty = np.zeros((J * (K - 1), x.shape[1]))
    for j in range(J):
        for k in range(K - 1):
            row = penalty[j * (K - 1) + k]
            row[j * K + k : j * K + k + 2] = (
                np.array([1, -1]) * np.sqrt(400 * width[k] * 4) / width[k : k + 2]
            )
    gram = x.T @ x + penalty.T @ penalty + 1e-6 * np.eye(x.shape[1])
    return x, np.linalg.cholesky(gram), sane, depth, total


@lru_cache(None)
def fit(hold, omit=0):
    x, lower = design_data()[:2]
    years = [i for i, y in enumerate(YS) if y not in (hold, omit)]
    y = observations(hold)[:, years].mean(1)
    rhs = np.linalg.solve(lower, x.T @ y)
    lb = np.zeros(x.shape[1])
    lb[J * K :] = -np.inf
    result = lsq_linear(lower.T, rhs, bounds=(lb, np.inf), method="bvls", max_iter=5000)
    assert result.success
    return result.x


def centered(z):
    return z - z.mean()


def validation(hold):
    """Fix coefficient of F at one. Regress held-out (Y-F) on (A-F)
    after centering within year. In an outer test, tune only on its six
    training years, refitting the depth coefficients on five at a time.
    Those inner seasons still share the outer fold's price curve and rank values.
    """
    x, _, mask = design_data()[:3]
    detail, residual = [], []
    stats = {}
    for i, y in enumerate(YS):
        if y == hold:
            continue
        fold, omit = hold or y, y if hold else 0
        b = fit(fold, omit)
        f = centered(fair(fold, omit)[mask])
        # The page pools WR and TE. Keep TE as a nuisance term in training only.
        a = centered(x[mask, : J * K] @ b[: J * K])
        truth = centered(observations(fold)[mask, i])
        u, r = a - f, truth - f
        detail.append(u)
        residual.append(r)
        stats[y] = float(u @ r / (u @ u))
    u, r = map(np.concatenate, (detail, residual))
    weight = float(np.clip(u @ r / (u @ u), 0, 1))
    return dict(weight=weight, byYear=stats, n=int(mask.sum()))


def tables(hold):
    b = fit(hold)
    raw = np.c_[np.zeros(J), np.cumsum(b[: J * K].reshape(J, K), axis=1)]
    a = np.array([np.interp(np.arange(61), KN, v) for v in raw])
    return b, a, skeleton(hold)


def formula(hold):
    validation_result = validation(hold)
    trust = validation_result["weight"]
    b, a, f = tables(hold)
    points = f + trust * (a - f)
    # Match the mean level of the fitted rosters. The intercept cancels in comparisons.
    base = trust * b[-1] + (1 - trust) * (b @ design_data()[0].mean(0) - fair(hold).mean())
    price = curves(hold)
    data = dict(
        points=points.round(5).tolist(),
        base=round(float(base), 5),
        curves=price,
        top=[max(price[p]) for p in ("QB", "RB", "WR")],
        typical=TYPICAL,
    )
    answer = node(
        dict(data, budget=BUDGET),
        """
        // Initialize only the fifty-cent fallback. Recompute with the measured slope.
        data.slope=0;
        const cost=data.budget, best=()=>m.best([],cost);
        data.slope=(m.best([],cost+10).points-best().points)/10;
        const r=best();
        console.log(JSON.stringify({slope:data.slope,plan:r.buys,score:r.points,typical:m.score(data.typical)}));
    """,
    )
    data["slope"] = round(answer["slope"], 6)
    assert len(answer["plan"]) == 12 and sum(v for _, v in answer["plan"]) == BUDGET
    result = dict(model=data, validation=validation_result, answer=answer)
    if hold:
        # Evaluate the proposed shrinkage against both endpoints on exactly
        # the same held-out observations, with each year's intercept removed.
        x, _, mask = design_data()[:3]
        truth = centered(observations(hold)[mask, YS.index(hold)])
        raw = centered(x[mask, : J * K] @ b[: J * K])
        prior = centered(fair(hold)[mask])
        estimates = dict(fair=prior, fitted=raw, blended=prior + trust * (raw - prior))
        result["mse"] = {k: float(np.mean((v - truth) ** 2)) for k, v in estimates.items()}
        result["alternatives"] = {
            name: node(
                dict(data, points=table.round(5).tolist(), budget=BUDGET),
                "console.log(JSON.stringify(m.best([],data.budget).buys));",
            )
            for name, table in [("fair", f), ("fitted", a)]
        }
    return result


def ranges(fit):
    """Pin a price at exactly its depth by adding a large constant at just
    that cell. Subtract it after reoptimizing all other slots and positions.
    """
    return node(
        dict(fit["model"], plan=fit["answer"]["plan"], budget=BUDGET),
        """
        const j=[0,0,0], first=[0,2,7], labels=['QB','RB','REC'];
        const score=m.best([],data.budget).points;
        const bonus=1+data.points.reduce((s,row)=>s+Math.max(...row),0);
        const losses={};
        const result=data.plan.map(([g,v])=>{
          const k=j[g]++, row=data.points[first[g]+k], ok=[];
          const slot=labels[g]+(k+1);
          losses[slot]={};
          if(g===0 && k===2) throw Error('unpriced third quarterback');
          for(let x=1;x<=data.top[g];x++){
            const saved=row[x];
            row[x]+=bonus;
            const pinned=m.best([],data.budget);
            row[x]=saved;
            if(pinned.buys.filter(p=>p[0]===g)[k]?.[1]!==x) continue;
            const loss=score-(pinned.points-bonus);
            losses[slot][x]=+loss.toFixed(6);
            if(loss<.1-1e-9) ok.push(x);
          }
          if(!ok.includes(v)) throw Error('slot not feasible');
          const typical=data.typical.filter(p=>p[0]===g)[k]?.[1]??null;
          // A disconnected second optimum must not turn an expensive gap into advice.
          let lo=v,hi=v;
          while(ok.includes(lo-1))lo--;
          while(ok.includes(hi+1))hi++;
          return {slot,g,v,lo,hi,typical};
        });
        console.log(JSON.stringify([result,losses]));
    """,
    )


if __name__ == "__main__":
    models = {hold: formula(hold) for hold in [0, *YS]}
    models[0]["ranges"], models[0]["slotLoss"] = ranges(models[0])
    save("formula.json", models)
    print("Validation", models[0]["validation"], "plan", models[0]["answer"])

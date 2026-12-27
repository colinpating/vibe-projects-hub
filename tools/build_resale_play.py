"""Generate the pre-sale season for the Desk without changing any player price.

After copy_redux.py, run python3 -I tools/build_resale_play.py /path/to/MaxPF.
The draft portion is fixed between prospect releases. To update it, append
--prospects /path/to/NFL-prospect-model (requires pandas, NumPy and SciPy).
"""

import argparse
import csv
import hashlib
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "tools/resale_play_draft.json"
OUTPUT = ROOT / "dynasty/resale-play-data.mjs"
LEAGUES = ("sf", "1qb")
YEAR = 2027


def read(path):
    return json.loads(path.read_text())


def rows(path):
    with path.open(newline="") as f:
        return list(csv.DictReader(f))


def build_draft(ktc, prospects, board):
    """Reconstruct the separate draft multiplier from the prospect export.

    WR and TE have a discounted pre-career PAR total. For the legacy QB/RB
    blend only its allocated years were published. Solve the year-five
    conversion and the career adjustment iteratively, keeping position rules
    already present in those years. These are estimates at export precision.
    """
    import numpy as np
    import pandas as pd

    sys.path.insert(0, str(ktc))
    from career_model import extend

    rules = read(prospects / "boards/trade_par.json")["nfl_blend"]
    tables = read(prospects / "boards/adjacent.json")
    # NFL-prospect-model/tools/trade_par.py, NFL_RATE.
    rates = {"sf": 0.07638186891264563, "1qb": 0.08651532757130254}
    profiles = {}
    for pos in ("WR", "TE"):
        players = read(prospects / f"outputs/{pos.lower()}_players.json")["rows"]
        profiles.update({(p["draft_class"], p.get("pick")): p for p in players if p.get("pick")})
    source = pd.DataFrame(board)
    blend = source[source.pos.isin(rules["positions"])].copy()
    bio = pd.read_csv(prospects / "data/nfl/players.csv", usecols=["gsis_id", "birth_date"])
    birth = pd.to_datetime(blend.player_id.map(bio.drop_duplicates("gsis_id").set_index("gsis_id").birth_date))
    blend["age"] = (pd.to_datetime(blend.draft_class + "-09-01") - birth).dt.days / 365.25
    if blend.age.isna().any():
        raise ValueError("Missing draft age for a QB or RB")
    cache = {}
    for lg in LEAGUES:
        slope, beta = rules[lg]
        blend["k"] = slope
        blend["beta"] = b = blend.pos.map(beta).to_numpy()
        annual = blend[[f"title_points_{lg}_{i}" for i in range(1, 6)]].to_numpy(float)
        scale = np.ones(len(blend))
        for _ in range(20):
            raw = annual / scale[:, None]
            blend["live"] = raw @ (1.08 ** -np.arange(5))
            y = raw[:, -1].copy()
            for _ in range(6):
                y -= (y * (1 + b * np.maximum(0, 1 - y / 2)) - raw[:, -1]) / (1 + b * (y < 2) * (1 - y))
            blend["par"] = y / slope
            updated = extend(blend, tables[lg]["live"])[0]
            if np.allclose(updated, scale, rtol=0, atol=1e-8):
                break
            scale = updated
        else:
            raise ValueError("Draft career adjustment did not converge")
        factors = dict(zip(blend.index, updated, strict=True))
        for i, p in enumerate(board):
            if i in factors:
                continue
            profile = profiles[int(p["draft_class"]), float(p["pick"])]
            par = profile["par_superflex" if lg == "sf" else "par_1qb"]
            factors[i] = float(p["title_" + lg]) / (par * rates[lg])
        cache[lg] = [round(factors[i], 8) for i in range(len(board))]
    return cache


def pure(row, draft, lg):
    """Remove only the career weights. Keep the NFL and prospect mix and job cuts."""
    price = float(row[f"t{YEAR}"])
    prior = 0.
    scale = 1.
    if row["prior_weight"]:
        prospect, scale = draft[row["player_id"]]
        year = YEAR + 1 - int(prospect["draft_class"])
        prior = float(row["prior_weight"]) * float(prospect[f"title_points_{lg}_{year}"])
        # A later starter override scales both parts of the published price.
        before = float(row.get(f"before_t{YEAR}") or price)
        if before:
            prior *= price / before
    play = (price - prior) / float(row["career_factor"]) + prior / scale
    if not math.isfinite(play) or play < -1e-7 or prior > price + 1e-7:
        raise ValueError(f"Invalid pre-sale forecast for {row['name']}")
    return round(max(0., play), 8)


def export(current, board, cache, lg):
    desk = read(ROOT / f"ktc-redux/values-{lg}.json")
    roster, = [s for s in read(ROOT / "maxpf/data/latest.json")["leagues"] if s["teams"] == desk["teams"]]
    if roster["season"] + 1 != YEAR or desk["league"] != lg or desk["run"] != roster["updated"]:
        raise ValueError("Rebuild against matching rosters and seasons")
    ids = {(p["name"], p["pos"], p["owner"]): p.get("gsis") for p in roster["rosters"]}
    draft = {p["player_id"]: (p, s) for p, s in zip(board, cache[lg], strict=True)}
    prices = rows(current / ("dynasty_title.csv" if lg == "sf" else "dynasty_title_1qb.csv"))
    nfl = {p["player_id"]: p for p in prices}
    out = {}
    for p in desk["assets"]:
        if p["p"] == "PICK" or not p.get("t"):
            continue
        pid = ids[p["n"], p["p"], p["o"]]
        if pid:
            row = nfl[pid]
        else:
            # Some recent draftees have no linked id. Require a unique exact match.
            row, = [q for q in prices if (q["name"], q["pos"]) == (p["n"], p["p"])]
        check = [float(row[f"t{YEAR + i}"]) / 1.08**i for i in range(5)]
        if row["pos"] != p["p"] or any(abs(x - y) > .005001 for x, y in zip(check, p["t"], strict=True)):
            raise ValueError(f"Stale NFL prices for {p['n']}")
        key = p["p"] + " " + p["n"]
        if key in out:
            raise ValueError(f"Ambiguous player {key}")
        out[key] = [[round(100 * t) for t in p["t"]], pure(row, draft, lg)]
    return dict(sorted(out.items()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("maxpf", type=Path)
    parser.add_argument("--prospects", type=Path)
    args = parser.parse_args()
    ktc = args.maxpf.resolve() / "fit/ktc"
    path = ktc / "current/prospect_recent.csv"
    board = rows(path)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if args.prospects:
        cache = dict(board=digest, **build_draft(ktc, args.prospects, board))
    else:
        cache = read(CACHE)
        if cache["board"] != digest:
            raise ValueError("Draft prices changed. Rebuild with --prospects")
    data = {lg: export(ktc / "current", board, cache, lg) for lg in LEAGUES}
    if args.prospects:
        CACHE.write_text(json.dumps(cache, separators=(",", ":"), allow_nan=False) + "\n")
    OUTPUT.write_text("// Generated by tools/build_resale_play.py. Five price checks and pre-sale play in Desk units.\n"
                      + f"export const season = {YEAR};\nexport default "
                      + json.dumps(data, separators=(",", ":"), allow_nan=False) + ";\n")
    print("Pre-sale seasons", {lg: len(d) for lg, d in data.items()})


if __name__ == "__main__":
    main()

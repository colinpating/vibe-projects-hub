"""Copy only the reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# Reviewed MaxPF exports from fit/market/v2/export_leads.py.
DIGEST = {
    "sf": "e649f4109c7e110c2e6d60ce753691b12a63220befa3703dc3f40ab5782a1ab8",
    "1qb": "fc18ca616b76b9215a2c31c486b5194cf75d62c226c3e941b488853052dc4899",
}


MATURE = {
    "sf": "92a08dfdeda42d88c597b457bf1859d03407f5ec5d9b91e4544c105adbecfe42",
    "1qb": "3a5ff8fe3f51412448e75612b01c83f210eecb0831e6d0dabab91406064bfbf3",
}


def stamp_market(reviewed, copy):
    """Pin the Market import graph and its studies together, including code-only releases."""
    modules = ("insight-load.mjs", "packages.mjs", "recent.mjs", "insights.mjs", "history.mjs", "assessment.mjs", "curves.mjs", "positions.mjs", "players.mjs",
               "draft.mjs", "draft-odds.mjs", "research.mjs", "season-data.mjs", "season.mjs", "scoring.mjs", "removals.mjs", "classes.mjs", "class-data.mjs", "age-series.mjs", "class-chart.mjs",
               "picks.mjs", "draft-sync.mjs", "breakdown.mjs", "returns.mjs", "compare.mjs", "counter.mjs", "trades.mjs", "team-insights.mjs", "method.mjs", "versus.mjs", "timing.mjs",
               "gap-check.mjs", "gap-results.mjs", "trade-signals.mjs", "trade-evidence.mjs", "profiles.mjs", "production.mjs", "season-splits.mjs", "player-sheet.mjs",
               "resale.mjs", "resale-forecast.mjs", "resale-picks.mjs", "resale-play.mjs",
               "resale-play-data.mjs", "resale-view.mjs")
    digest = hashlib.sha256()
    for name in ("app.js", "charts.js", "../ktc-redux/lineup.js", "../ktc-redux/finder.js", *modules, "season.css", "draft.css", "profiles.css", "trades.css", "trade-signals.css", "resale.css", "insights.css", "curves.css", "returns.css", "versus-sf.json", "versus-1qb.json"):
        digest.update(hashlib.sha256((DEST / name).read_bytes()).digest())
    for content in reviewed.values():
        digest.update(hashlib.sha256(content).digest())
    suffix = "?v=" + digest.hexdigest()[:16]
    imports = {"./" + name: "./" + name + suffix for name in modules}
    index = DEST / "index.html"
    page = index.read_text()
    before, marker, tail = page.partition("<!-- Market build -->")
    _, end, after = tail.partition("<!-- /Market build -->")
    if not marker or not end:
        raise ValueError("Missing Market build markers")
    block = (
        f'\n    <script type="importmap">{json.dumps({"imports": imports})}</script>'
        f'\n    <script defer src="../ktc-redux/lineup.js{suffix}"></script>'
        f'\n    <script defer src="../ktc-redux/finder.js{suffix}"></script>'
        f'\n    <script defer src="charts.js{suffix}"></script>'
        f'\n    <script defer src="app.js{suffix}"></script>\n    '
    )
    expected = before + marker + block + end + after
    if page != expected:
        if not copy:
            raise ValueError("Run python3 -I tools/research_study.py --copy to stamp Market")
        index.write_text(expected)


def sync(source=None, copy=False):
    reviewed = {}
    for key, expected in DIGEST.items():
        target = DEST / f"research-{key}.json"
        approved = (source / target.name if source else target).read_bytes()
        if hashlib.sha256(approved).hexdigest() != expected:
            raise ValueError(f"Unreviewed research for {key}")
        doc = json.loads(approved)
        if doc["league"] != key or doc["schema"] != 2 or doc["tradingCost"] != 0:
            raise ValueError(f"Research metadata mismatch for {key}")
        if (
            doc["basis"] != "lifetime"
            or doc["residual"] != "model"
            or doc["exit"] != "2026-08-28"
            or doc["discount"] != 0.08
        ):
            raise ValueError("Unexpected valuation window")
        for card in doc["leads"]:
            gain = card["grossa"] - card["costa"] - card["grossb"] + card["costb"]
            if (
                max(
                    abs(gain - card["net"]),
                    abs(card["net"] - card["real"] - card["terminal"]),
                )
                > 0.001
            ):
                raise ValueError(
                    f"Incorrect lifetime comparison for {key} {card['id']}"
                )
        reviewed[target] = approved
        companion = DEST / f"mature-{key}.json"
        raw = (source / companion.name if source else companion).read_bytes()
        if hashlib.sha256(raw).hexdigest() != MATURE[key]:
            raise ValueError(f"Unreviewed mature comparison for {key}")
        block = json.loads(raw)
        if (block["league"] != key or block["asof"] != doc["asof"]
                or block["settlement"] != "half-model-half-market"
                or set(block["groups"]) != {card["id"] for card in doc["leads"]}):
            raise ValueError(f"Historical release mismatch for {key}")
        reviewed[companion] = raw
    for target, approved in reviewed.items():
        if copy:
            target.write_bytes(approved)
        if target.read_bytes() != approved:
            raise ValueError(f"Copy mismatch for {target.name}")

    stamp_market(reviewed, copy)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?")
    parser.add_argument("--copy", action="store_true")
    args = parser.parse_args()
    sync(args.source, args.copy)

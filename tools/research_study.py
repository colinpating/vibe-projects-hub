"""Copy only the two reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# Reviewed MaxPF exports from fit/market/v2/export_leads.py.
DIGEST = {
    "sf": "45986a4b8989be0fecbfbf20bbbd5c0853f50db87da77e83bd96b18f0d8b8b7f",
    "1qb": "1bea1c96246b7ae4ca38ddb35b83941db8fd351f092de6aac8c20b28e3d5b6a8",
}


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
    for target, approved in reviewed.items():
        if copy:
            target.write_bytes(approved)
        if target.read_bytes() != approved:
            raise ValueError(f"Copy mismatch for {target.name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--copy", action="store_true")
    args = parser.parse_args()
    sync(args.source, args.copy)

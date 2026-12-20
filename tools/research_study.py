"""Copy only the two reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# Reviewed MaxPF exports from fit/market/v2/export_leads.py.
DIGEST = {
    "sf": "c2330c3faeb4f81df0b505432e5553531f8c5de0c9d691baa2602a43deceb5f7",
    "1qb": "f0c38873990c3ab14990cb58623e621115a8239a966ed0ea94365d449f087c10",
}


def sync(source=None, copy=False):
    reviewed = {}
    for key, expected in DIGEST.items():
        target = DEST / f"research-{key}.json"
        approved = (source / target.name if source else target).read_bytes()
        if hashlib.sha256(approved).hexdigest() != expected:
            raise ValueError(f"Unreviewed research for {key}")
        doc = json.loads(approved)
        if doc["league"] != key or doc["schema"] != 1 or doc["tradingCost"] != 0:
            raise ValueError(f"Research metadata mismatch for {key}")
        if (
            doc["basis"] != "lifetime"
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

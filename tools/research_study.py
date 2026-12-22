"""Copy only the reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# Reviewed MaxPF exports from fit/market/v2/export_leads.py.
DIGEST = {
    "sf": "d7ff7a923ab15818a7e1e88e48574ba94a618d4cd70d77c54d398d059e2fe1ef",
    "1qb": "25ff07009fa1bac76dcbe677ae0e55126d8de57f2a3fe9496a7505a91d4e8b5b",
}


MATURE = {
    "sf": "92a08dfdeda42d88c597b457bf1859d03407f5ec5d9b91e4544c105adbecfe42",
    "1qb": "3a5ff8fe3f51412448e75612b01c83f210eecb0831e6d0dabab91406064bfbf3",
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


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--copy", action="store_true")
    args = parser.parse_args()
    sync(args.source, args.copy)

"""Copy only the reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# Reviewed MaxPF exports from fit/market/v2/export_leads.py.
DIGEST = {
    "sf": "f1eec9a1734b51102bcd20011a466536c3bea8671e169c3d878c1e4b062fca5d",
    "1qb": "f0a261a5ef7760fd2777ebd685de183ed3cbb8e75374a2177d37ab4a805a1d8d",
}


MATURE = {
    "sf": "05791dde2f6557c672faca3683e91007ed5055272f61923aead2fbf418d09eab",
    "1qb": "72843199500b4d99411d3fd764d6486409049beff978ff07cebef065400c37c2",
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

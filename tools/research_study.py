"""Copy only the two reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# Reviewed MaxPF exports from fit/market/v2/export_leads.py.
DIGEST = {
    "sf": "147b871431537543bc7faf14c5dd04dfe25d6e3aa7ddff35d7fa5851ede968e6",
    "1qb": "ba4436570da166a54fa447e9d1d6f60aba0550edce8983f9ade5fa98ee708c45",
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
        for card in doc["leads"]:
            for line in card["lines"]:
                if abs(line["payout"]["value"] + line["resale"] - line["net"]) > 1e-7:
                    raise ValueError(f"Incorrect net for {key} {line['id']}")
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

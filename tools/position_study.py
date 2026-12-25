"""Copy only the two reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# MaxPF fit/market/v2/positional.py, then star_premium.py for KTC's side. Re-review new exports before changing this allowlist.
DIGEST = {
    "sf": "c1e2dc724077e4701fcb826b2e38aa02b200dfb9eab33c576c03327b2ad264cf",
    "1qb": "4e4c2e83c41ed18779812dccc5cdc320029fdebdfc0a9d908dae3d5be9fe63c2",
}


def sync(source=None, copy=False):
    for key, expected in DIGEST.items():
        target = DEST / f"positional-{key}.json"
        approved = (source / target.name if source else target).read_bytes()
        if hashlib.sha256(approved).hexdigest() != expected:
            raise ValueError(f"Unreviewed position study for {key}")
        doc = json.loads(approved)
        if doc["format"] != key or doc["asOf"] != "2026-12-18" or doc["week"] != 14:
            raise ValueError(f"Position study metadata mismatch for {key}")
        if doc["settlement"] != dict(close="2026-08-28", through=2025, discount=0.08,
                                     columns=["replayedDollars", "modelDollars"]):
            raise ValueError("Position settlement mismatch")
        if doc["ktcPower"] != 1.9:
            raise ValueError("Position history needs the Desk's KTC price")
        if doc["ktcTE"] != ("TE+" if key == "sf" else "off"):
            raise ValueError("Position history needs each league's KTC tight end setting")
        end = doc["months"][-1]
        gap = doc["today"][f"ktc-{doc['players']}"]
        for rule in ("live", "current"):
            if end["ktc"][rule] != gap[rule]["share"]:
                raise ValueError(f"Last point and gap table disagree for {key} at {rule}")
        if end["ktc"]["direct"] != doc["players"] or end["ktc"]["pickDirect"] != doc["slots"]:
            raise ValueError(f"Incomplete closing board for {key}")
        if copy:
            target.write_bytes(approved)
        if target.read_bytes() != approved:
            raise ValueError(f"Copy mismatch for {key}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--copy", action="store_true")
    args = parser.parse_args()
    sync(args.source, args.copy)

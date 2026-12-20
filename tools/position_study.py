"""Copy only the two reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# MaxPF fit/market/v2/positional.py. Re-review new exports before changing this allowlist.
DIGEST = {
    "sf": "e6118f96b4d6fac31465e9a7f5cf9cc01bf06764cc3c6e19908e2e5d2f4f3228",
    "1qb": "dd9266b7b62a2893dc0d6f09aefd9eac0aebb452810d1cf6416f6a43fc551bce",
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

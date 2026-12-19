"""Copy only the two reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# MaxPF 0069d61, fit/market/v2/positional.py. Re-review new exports before changing this allowlist.
DIGEST = {
    "sf": "ebdfd9e2b92c64e36b07b6d5390007c883a5fbb7620a4ace316b6c33ee060d4c",
    "1qb": "c6d38449629ee4788e2ea14a449eb4ca2a4ae3b483c23e6ad0ad2388dea77b91",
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

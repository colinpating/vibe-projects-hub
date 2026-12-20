"""Copy only the two reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# MaxPF export_trades.py. Re-review new exports before changing this allowlist.
DIGEST = {
    "sf": "2e5ca8f3d86872021f9fc16cf1c2a28d2d80fb4d76f9165ddf60ec3842beac0b",
    "1qb": "1baafba8acbfbb62259ac76a5cf6bd42ce14e31e8d82da619fbc50473d6dcd60",
}


def sync(source=None, copy=False):
    for key, expected in DIGEST.items():
        target = DEST / f"trades-{key}.json"
        approved = (source / target.name if source else target).read_bytes()
        if hashlib.sha256(approved).hexdigest() != expected:
            raise ValueError(f"Unreviewed trade study for {key}")
        doc = json.loads(approved)
        assert doc["format"] == key and all(r["grade"] == "Provisional" for r in doc["types"].values())
        if (doc["basis"], doc["through"], doc["close"], doc["discount"]) != (
            "model_end", 2025, "2026-08-28", .08
        ):
            raise ValueError("Trade settlement mismatch")
        for row in doc["types"].values():
            for field, name in [("margin", "left"), ("market", "marketLeft")]:
                v = row["sides"][name]
                if abs(row[field] - row["cash"] - v["sideA"] + v["sideB"]) > .00002:
                    raise ValueError("Trade totals disagree")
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

"""Copy only the two reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# MaxPF export_trades.py. Re-review new exports before changing this allowlist.
DIGEST = {
    "sf": "1daac93c7f9c3510d534e3621edc3fb8b4b2aaba7ddaec8cdaee979cdd9ca6f9",
    "1qb": "00be320e4d5cd9f596c8759f2cbd42318fe1920ffa965ab2e792f00945dcf7ad",
}


def sync(source=None, copy=False):
    for key, expected in DIGEST.items():
        target = DEST / f"trades-{key}.json"
        approved = (source / target.name if source else target).read_bytes()
        if hashlib.sha256(approved).hexdigest() != expected:
            raise ValueError(f"Unreviewed trade study for {key}")
        doc = json.loads(approved)
        assert doc["format"] == key and all(r["grade"] == r["audit"]["grade"] for r in doc["types"].values())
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

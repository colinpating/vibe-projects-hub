"""Copy only the two reviewed aggregate exports. The study is not a weekly job."""

import argparse
import hashlib
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dynasty"
# MaxPF 58acb4a. Re-review new exports before changing this allowlist.
DIGEST = {
    "sf": "d234e502c7bb3f53550ec7b7ace388d811ba546388ff4359999d5de279e8a830",
    "1qb": "f1e4880c83fc44d2e358c4022a047918ca0e89b9dcc89321035deec5863b224e",
}


def sync(source=None, copy=False):
    for key, expected in DIGEST.items():
        target = DEST / f"trades-{key}.json"
        approved = (source / target.name if source else target).read_bytes()
        if hashlib.sha256(approved).hexdigest() != expected:
            raise ValueError(f"Unreviewed trade study for {key}")
        doc = json.loads(approved)
        assert doc["format"] == key and all(r["grade"] == "Provisional" for r in doc["types"].values())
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

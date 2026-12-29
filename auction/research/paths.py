"""Keep raw inputs and all intermediate files outside the public repo."""

import json
import os
from pathlib import Path

ROOT = Path(os.environ.get("AUCTION_WORK", "~/auction-work")).expanduser().resolve()
QUICK = os.environ.get("AUCTION_QUICK") == "1"
WORK = str(ROOT) + "/"
NFL = WORK + "nfl/"
RANKS = str(Path(os.environ.get("AUCTION_RANKS", WORK + "ranks/")).resolve()) + "/"
HUB = Path(__file__).resolve().parents[1]
OUT = ROOT / "quick" if QUICK else ROOT
OUT.mkdir(parents=True, exist_ok=True)


def save(path, data):
    # Readers should never see half a run.
    path = OUT / path
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, allow_nan=False, separators=(",", ":")) + "\n")
    tmp.replace(path)

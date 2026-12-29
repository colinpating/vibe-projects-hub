#!/bin/bash
# Everything from the draft workbooks to ../data.json. Set AUCTION_WORK to a private folder first (see ../README.md).
set -euo pipefail
cd "$(dirname "$0")"
for step in points boards ranks seasons rosters checks export; do echo "== $step"; python3 "$step.py"; done

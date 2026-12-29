#!/bin/bash
# AUCTION_WORK contains boards/, nfl/, ranks/ and standings.csv. Quick output stays in quick/.
set -euo pipefail
cd "$(dirname "$0")"
export AUCTION_WORK="${AUCTION_WORK:-$HOME/auction-work}"
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1 NUMBA_NUM_THREADS=1
export NUMEXPR_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1 PYTHONHASHSEED=0
export NUMBA_CACHE_DIR="$AUCTION_WORK/cache"
SECONDS=0
run() {
    echo "[$SECONDS s] $*"
    nice -n 10 python3 -u "$@"
}
both() {
    run "$1" rank &
    local rank=$!
    run "$1" sales &
    local sales=$!
    local failed=0
    wait "$rank" || failed=1
    wait "$sales" || failed=1
    return "$failed"
}
for step in points boards ranks seasons standings; do run "$step.py"; done
both rosters.py
run formula.py
both checks.py
run checks.py combine
run shapes.py &
shapes=$!
run targets.py
run prize.py
run board.py
wait "$shapes"
run export.py
echo "Completed in $SECONDS seconds"

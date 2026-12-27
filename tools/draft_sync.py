"""Release check shared by prospect-only and full Desk checks. No external checkout required."""
import hashlib
import json


def check(board, prices):
    key = board["league"]
    rankings = sorted([[r["n"], r["p"], round(float(r["nfl"]) * 1000), round(r["value"] * 10000)]
                       for r in board["rankings"]])
    order = [r[:2] for r in board["board"]]
    slots = [round(v * 100) for v in prices["slots"]]
    packet = [board["season"], rankings, order, slots]
    digest = hashlib.sha256(json.dumps(packet, ensure_ascii=False, separators=(",", ":"),
                                       allow_nan=False).encode()).hexdigest()
    if (key != prices["league"] or len(slots) != 60 or not rankings or not order
            or prices.get("draftSync") != digest):
        raise ValueError(f"{key}: draft board and pick prices diverged. Refresh MaxPF from the same "
                         "prospect source, then copy Redux and both boards together.")

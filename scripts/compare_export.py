"""Compare a fresh export with the published V1 fixtures."""
import json
import math
from pathlib import Path
import sys

candidate = Path(sys.argv[1])
baseline = Path(__file__).resolve().parents[1] / "data"
if candidate.resolve() == baseline:
    raise ValueError("Export to a separate directory before comparing.")
for name in ("fresh-cells.v1.json", "fresh-operating.v1.json"):
    if (candidate / name).read_bytes() != (baseline / name).read_bytes():
        raise ValueError(f"Changed statistical data: {name}")


def scenarios(root):
    return json.loads((root / "branch-sweep.v1.json").read_bytes())["scenarios"]


count = 0
for ref, new in zip(scenarios(baseline), scenarios(candidate), strict=True):
    if ref["z"] != new["z"]:
        raise ValueError("Scenario order or z changed")
    for i, (a, b) in enumerate(zip(ref["knots"], new["knots"], strict=True)):
        if not (a["winner"] == b["winner"]
                and abs(a["lambda"] - b["lambda"]) <= 1e-14
                and abs(a["deltaRss"] - b["deltaRss"]) <= 1e-12
                and all(math.isclose(a[k]["u"][1], b[k]["u"][1],
                                     abs_tol=1e-4, rel_tol=0) for k in "AB")):
            raise ValueError(f"Regression at z={ref['z']}, knot {i}")
        count += 1
if count != 93:
    raise ValueError(f"Expected 93 knots, found {count}")
print("PASS: 93 knots and both statistical summaries")

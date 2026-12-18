#!/usr/bin/env python3
"""Export verified V1 static JSON datasets for Signal Detective from pinned upstream releases."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import platform
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import mpmath as mp
import numpy as np
import scipy


EXPORTER_VERSION = "1.2.0"
DET_REPO_URL = "https://github.com/surnamemei/positive-spectral-cluster-exchange"
STAT_REPO_URL = "https://github.com/surnamemei/regime-adaptive-spectral-decisions"
EXPECTED_COMMITS = {
    "positive-spectral-cluster-exchange": "3d0f42acc053d574a06f18cf2d3845745d2269f1",
    "regime-adaptive-spectral-decisions": "f526fe3d1d4c19db0c3d3adc55283fe220d50383",
}
TARGET_GROUPS = ["all", "nu=0.005", "nu=0.5", "nu=1.0"]
TARGET_BUDGETS = [0.005, 0.01, 0.02, 0.03, 0.05]
TARGET_SPACINGS = [0.3, 0.15, 0.075]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def git_head(repo_dir: Path) -> str:
    return subprocess.check_output(
        ["git", "-C", str(repo_dir), "rev-parse", "HEAD"], text=True
    ).strip()


def parse_nullable_float(val: str | None) -> float | None:
    if val is None:
        return None
    s = val.strip()
    if s == "" or s.lower() in {"nan", "none", "null", "na"}:
        return None
    v = float(s)
    if math.isnan(v) or math.isinf(v):
        return None
    return v


def build_branch_sweep(stat_dir: Path, spacings: list[float]) -> dict[str, Any]:
    tv_dir = stat_dir / "noise_stochastic_transfer" / "targeted_validation"
    code_dir = tv_dir / "code"
    if str(code_dir) not in sys.path:
        sys.path.insert(0, str(code_dir))
    import backend  # type: ignore
    import high_precision as hp  # type: ignore

    roots_path = tv_dir / "results" / "roots.json"
    roots_data = json.loads(roots_path.read_text(encoding="utf-8"))
    roots_by_key = {(r["cluster"], float(r["z"])): r for r in roots_data}

    scenarios = []
    for z in spacings:
        root_rec = roots_by_key[("pair", float(z))]
        r_order = 1
        ls = mp.mpf(str(backend.LAM[r_order]))
        lam_c_mp = mp.mpf(root_rec["lambda_c"])
        lam_c = float(lam_c_mp)
        ua_root = [mp.mpf(x) for x in root_rec["uA"]]
        ub_root = [mp.mpf(x) for x in root_rec["uB"]]

        A_mp, _, ev_mp = hp.direct("pair", z, backend.LAM[r_order], r_order, dps=70)
        A2_mp = A_mp ** 2

        def hp_knot(lam_mp: mp.mpf, at_crossing: bool, uA_init, uB_init) -> dict[str, Any]:
            mp.mp.dps = 70
            if at_crossing:
                ua = list(uA_init)
                ub = list(uB_init)
            else:
                ua = list(
                    mp.findroot(
                        lambda *u: tuple(ev_mp(u, lam_mp)[1]),
                        tuple(uA_init),
                        tol=mp.mpf(10) ** (-52),
                        maxsteps=30,
                    )
                )
                ub = list(
                    mp.findroot(
                        lambda *u: tuple(ev_mp(u, lam_mp)[1]),
                        tuple(uB_init),
                        tol=mp.mpf(10) ** (-52),
                        maxsteps=30,
                    )
                )
            ca, _, _, ba = ev_mp(ua, lam_mp)
            cb, _, _, bb = ev_mp(ub, lam_mp)
            rss_a = float(ca * A2_mp)
            rss_b = float(cb * A2_mp)
            delta_rss = float((ca - cb) * A2_mp)
            if at_crossing:
                winner = "tie"
                delta_rss = 0.0
            else:
                winner = "A" if (ca - cb) < 0 else "B"
            return {
                "lambda": float(lam_mp),
                "lambdaStr": mp.nstr(lam_mp, 20),
                "atCrossing": at_crossing,
                "A": {"u": [float(x) for x in ua], "weights": [float(x) for x in ba], "rss": rss_a},
                "B": {"u": [float(x) for x in ub], "weights": [float(x) for x in bb], "rss": rss_b},
                "deltaRss": delta_rss,
                "winner": winner,
            }

        rel_offsets_left = [
            -0.45, -0.35, -0.25, -0.18, -0.12, -0.08, -0.05, -0.03,
            -0.015, -0.008, -0.004, -0.0015, -0.0005, -0.0001,
        ]
        rel_offsets_right = [-x for x in reversed(rel_offsets_left)]

        def solve_float_knot(lam_val: float, uA_start, uB_start) -> dict[str, Any]:
            h = backend.mean("pair", z, lam_val)
            vp = backend.VP(h, r_order, sigma=0.0)
            arc_a, arc_b = backend.ARCS[r_order]
            fit_a = vp.fit(np.array(uA_start, float), arc=arc_a)
            fit_b = vp.fit(np.array(uB_start, float), arc=arc_b)
            if fit_a["status"] <= 0 or fit_b["status"] <= 0:
                reg = backend.regression(h, r_order)
                fit_a, fit_b = vp.wells(reg["nodes"])
            _, _, w_a, _ = vp.values(fit_a["u"])
            _, _, w_b, _ = vp.values(fit_b["u"])
            delta = float(fit_a["cost"] - fit_b["cost"])
            winner = "A" if delta < 0 else "B"
            return {
                "lambda": float(lam_val),
                "lambdaStr": f"{lam_val:.16g}",
                "atCrossing": False,
                "A": {"u": [float(x) for x in fit_a["u"]], "weights": [float(x) for x in w_a], "rss": float(fit_a["cost"])},
                "B": {"u": [float(x) for x in fit_b["u"]], "weights": [float(x) for x in w_b], "rss": float(fit_b["cost"])},
                "deltaRss": delta,
                "winner": winner,
            }

        left_knots = []
        uA_cur = [float(x) for x in ua_root]
        uB_cur = [float(x) for x in ub_root]
        for rel in reversed(rel_offsets_left):
            lv = lam_c * (1.0 + rel)
            k = solve_float_knot(lv, uA_cur, uB_cur)
            uA_cur, uB_cur = k["A"]["u"], k["B"]["u"]
            left_knots.append(k)
        left_knots.reverse()

        k_neg = hp_knot(lam_c_mp - ls * mp.mpf("1e-6"), False, ua_root, ub_root)
        k_cross = hp_knot(lam_c_mp, True, ua_root, ub_root)
        k_pos = hp_knot(lam_c_mp + ls * mp.mpf("1e-6"), False, ua_root, ub_root)

        right_knots = []
        uA_cur = [float(x) for x in ua_root]
        uB_cur = [float(x) for x in ub_root]
        for rel in rel_offsets_right:
            lv = lam_c * (1.0 + rel)
            k = solve_float_knot(lv, uA_cur, uB_cur)
            uA_cur, uB_cur = k["A"]["u"], k["B"]["u"]
            right_knots.append(k)

        knots = left_knots + [k_neg, k_cross, k_pos] + right_knots
        lams = [k["lambda"] for k in knots]
        assert all(lams[i] < lams[i + 1] for i in range(len(lams) - 1)), f"Non-monotonic knots for z={z}"

        scenarios.append(
            {
                "cluster": "pair",
                "z": float(z),
                "trueComponents": [
                    {"u": -float(z), "weight": 1.0, "role": "cluster"},
                    {"u": float(z), "weight": 1.0, "role": "cluster"},
                    {"u": float(backend.B), "weightScale": -2.0 * (float(z) ** 2), "role": "remote"},
                ],
                "lambdaC": root_rec["lambda_c"],
                "lambdaL": root_rec["lambda_L"],
                "crossingKnotIndex": len(left_knots) + 1,
                "knots": knots,
            }
        )

    return {
        "schemaVersion": 1,
        "model": {
            "sampleCount": 21,
            "sampleTimes": [j / 21.0 for j in range(-10, 11)],
            "b": 10.0,
            "basis": "cos(u*s) + sin(u*s)",
            "costConvention": "unscaled_rss_21",
            "branchArcs": {"A": [-8.0, -1.0], "B": [10.0, 15.0]},
        },
        "scenarios": scenarios,
    }


def build_fresh_cells(stat_dir: Path) -> dict[str, Any]:
    csv_path = stat_dir / "noise_stochastic_transfer" / "targeted_validation" / "results" / "fresh_cells.csv"
    rows = []
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            n = int(r["n"])
            correct = int(r["correct"])
            wrong = int(r["wrong"])
            abstain = int(r["abstain"])
            assert correct + wrong + abstain == n, f"Count mismatch: {r}"
            rows.append(
                {
                    "cluster": r["cluster"],
                    "z": float(r["z"]),
                    "nu": float(r["nu"]),
                    "position": float(r["position"]),
                    "rule": r["rule"],
                    "n": n,
                    "correct": correct,
                    "wrong": wrong,
                    "abstain": abstain,
                    "wrongLow": parse_nullable_float(r.get("wrong_low")),
                    "wrongHigh": parse_nullable_float(r.get("wrong_high")),
                }
            )
    return {"schemaVersion": 1, "study": "fresh", "alpha": 0.05, "rows": rows}


def build_fresh_operating(stat_dir: Path) -> dict[str, Any]:
    res_dir = stat_dir / "noise_stochastic_transfer" / "targeted_validation" / "results"
    curves_path = res_dir / "fresh_curves.csv"
    matched_si_path = res_dir / "fresh_matched.csv"
    matched_sc_path = res_dir / "fresh_matched_cost.csv"

    group_set = set(TARGET_GROUPS)
    curves = []
    group_n: dict[str, int] = {}
    with curves_path.open("r", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            g = r["group"]
            if g not in group_set:
                continue
            n = int(r["n"])
            group_n[g] = n
            curves.append(
                {
                    "group": g,
                    "rule": r["rule"],
                    "alpha": float(r["alpha"]),
                    "n": n,
                    "pCorrect": float(r["correct"]),
                    "pWrong": float(r["wrong"]),
                    "pAbstain": float(r["abstain"]),
                }
            )

    si_map = {(r["group"], float(r["target_wrong"])): r for r in csv.DictReader(matched_si_path.open(encoding="utf-8", newline="")) if r["group"] in group_set}
    sc_map = {(r["group"], float(r["target_wrong"])): r for r in csv.DictReader(matched_sc_path.open(encoding="utf-8", newline="")) if r["group"] in group_set}

    matched = []
    comparisons = []
    for g in TARGET_GROUPS:
        for b in TARGET_BUDGETS:
            rsi = si_map[(g, b)]
            rsc = sc_map[(g, b)]
            s_from_si = parse_nullable_float(rsi["S_correct"])
            s_from_sc = parse_nullable_float(rsc["S_correct"])
            if s_from_si is not None and s_from_sc is not None:
                assert abs(s_from_si - s_from_sc) <= 1e-12
            else:
                assert s_from_si is None and s_from_sc is None

            matched.append(
                {
                    "group": g,
                    "budget": b,
                    "n": group_n[g],
                    "pCorrectByRule": {
                        "S": s_from_si,
                        "I": parse_nullable_float(rsi["I_correct"]),
                        "C": parse_nullable_float(rsc["C_correct"]),
                    },
                }
            )
            comparisons.append(
                {
                    "group": g,
                    "budget": b,
                    "ruleA": "S",
                    "ruleB": "I",
                    "difference": parse_nullable_float(rsi["difference"]),
                    "ciLow": parse_nullable_float(rsi["low"]),
                    "ciHigh": parse_nullable_float(rsi["high"]),
                    "bootstrapAttainable": int(rsi["bootstrap_attainable"]),
                    "bootstrapTotal": int(rsi["bootstrap_total"]),
                }
            )
            comparisons.append(
                {
                    "group": g,
                    "budget": b,
                    "ruleA": "S",
                    "ruleB": "C",
                    "difference": parse_nullable_float(rsc["difference"]),
                    "ciLow": parse_nullable_float(rsc["low"]),
                    "ciHigh": parse_nullable_float(rsc["high"]),
                    "bootstrapAttainable": int(rsc["bootstrap_attainable"]),
                    "bootstrapTotal": int(rsc["bootstrap_total"]),
                }
            )

    return {"schemaVersion": 1, "study": "fresh", "curves": curves, "matched": matched, "comparisons": comparisons}


def write_json_lf(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Export Signal Detective V1 static JSON data.")
    parser.add_argument("--det-dir", type=Path, required=True)
    parser.add_argument("--stat-dir", type=Path, required=True)
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument("--deterministic", action="store_true", help="Omit wall-clock timestamp for reproducible local reruns.")
    parser.add_argument("--allow-unpinned-commit", action="store_true", help="Skip strict expected upstream commit assertion.")
    args = parser.parse_args()

    det_commit = git_head(args.det_dir)
    stat_commit = git_head(args.stat_dir)
    if not args.allow_unpinned_commit:
        assert det_commit == EXPECTED_COMMITS["positive-spectral-cluster-exchange"], f"Unexpected det commit: {det_commit}"
        assert stat_commit == EXPECTED_COMMITS["regime-adaptive-spectral-decisions"], f"Unexpected stat commit: {stat_commit}"

    branch_sweep = build_branch_sweep(args.stat_dir, TARGET_SPACINGS)
    fresh_cells = build_fresh_cells(args.stat_dir)
    fresh_operating = build_fresh_operating(args.stat_dir)

    out_branch = args.out_dir / "branch-sweep.v1.json"
    out_cells = args.out_dir / "fresh-cells.v1.json"
    out_operating = args.out_dir / "fresh-operating.v1.json"
    out_manifest = args.out_dir / "manifest.v1.json"

    write_json_lf(out_branch, branch_sweep)
    write_json_lf(out_cells, fresh_cells)
    write_json_lf(out_operating, fresh_operating)

    tv_rel = Path("noise_stochastic_transfer/targeted_validation")
    stat_input_paths = [
        Path("CITATION.cff"),
        tv_rel / "results/roots.json",
        tv_rel / "results/fresh_cells.csv",
        tv_rel / "results/fresh_curves.csv",
        tv_rel / "results/fresh_matched.csv",
        tv_rel / "results/fresh_matched_cost.csv",
        tv_rel / "code/backend.py",
        tv_rel / "code/high_precision.py",
    ]
    inputs_manifest = [
        {
            "repo": "positive-spectral-cluster-exchange",
            "path": "CITATION.cff",
            "sha256": sha256_file(args.det_dir / "CITATION.cff"),
        }
    ] + [
        {
            "repo": "regime-adaptive-spectral-decisions",
            "path": str(rel).replace("\\", "/"),
            "sha256": sha256_file(args.stat_dir / rel),
        }
        for rel in stat_input_paths
    ]

    outputs_manifest = [
        {"file": p.name, "sha256": sha256_file(p)}
        for p in [out_branch, out_cells, out_operating]
    ]

    manifest = {
        "schemaVersion": 1,
        "exporterVersion": EXPORTER_VERSION,
        "generatedAtUtc": None if args.deterministic else datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "reproducibility": {
            "lineEnding": "LF",
            "statisticalJsonExact": True,
            "numericalTolerances": {
                "deltaRssAbs": 1e-12,
                "outerNodeAbs": 1e-4,
                "rssReconstructionRel": 1e-10,
            },
            "environment": {
                "python": platform.python_version(),
                "numpy": np.__version__,
                "scipy": scipy.__version__,
                "mpmath": mp.__version__,
                "platform": platform.platform(),
            },
        },
        "attribution": {
            "author": "Jinghang Mei",
            "orcid": "https://orcid.org/0009-0007-2901-3285",
            "codeLicense": "MIT",
            "dataLicense": "CC BY 4.0",
            "adaptationNote": "Deterministic branch-sweep knots and fresh-study operating summaries exported from pinned upstream releases. Statistical JSON files are byte-identical under LF; floating-point branch-sweep knots are numerically reproducible within documented tolerances across BLAS/OS environments.",
        },
        "upstreams": [
            {
                "name": "positive-spectral-cluster-exchange",
                "tag": "v2.0.1",
                "commit": det_commit,
                "url": f"{DET_REPO_URL}/tree/v2.0.1",
            },
            {
                "name": "regime-adaptive-spectral-decisions",
                "tag": "v1.0.0",
                "commit": stat_commit,
                "url": f"{STAT_REPO_URL}/tree/v1.0.0",
            },
        ],
        "inputs": inputs_manifest,
        "outputs": outputs_manifest,
    }
    write_json_lf(out_manifest, manifest)
    print(f"Exported V1 JSON files to {args.out_dir} (LF, commit-pinned)")


if __name__ == "__main__":
    main()

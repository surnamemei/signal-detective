#!/usr/bin/env python3
"""Validate Signal Detective V1 JSON exports (supports both full upstream check and offline CI check)."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
from pathlib import Path

import jsonschema
import numpy as np


EXPECTED_COMMITS = {
    "positive-spectral-cluster-exchange": "3d0f42acc053d574a06f18cf2d3845745d2269f1",
    "regime-adaptive-spectral-decisions": "f526fe3d1d4c19db0c3d3adc55283fe220d50383",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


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


def psi(s: np.ndarray, u: np.ndarray) -> np.ndarray:
    a = np.outer(s, np.atleast_1d(u))
    return np.cos(a) + np.sin(a)


def verify_null_parser_unit() -> None:
    assert parse_nullable_float(None) is None
    assert parse_nullable_float("") is None
    assert parse_nullable_float("NaN") is None
    assert parse_nullable_float("nan") is None
    assert parse_nullable_float("0.3895") == 0.3895
    print("[PASS] Nullable float parser self-test")


def verify_schemas(data_dir: Path, schema_dir: Path) -> None:
    pairs = [
        ("manifest.v1.json", "manifest.v1.schema.json"),
        ("branch-sweep.v1.json", "branch-sweep.v1.schema.json"),
        ("fresh-cells.v1.json", "fresh-cells.v1.schema.json"),
        ("fresh-operating.v1.json", "fresh-operating.v1.schema.json"),
    ]
    for data_name, schema_name in pairs:
        raw_bytes = (data_dir / data_name).read_bytes()
        assert b"\r\n" not in raw_bytes, f"CRLF detected in {data_name}"
        data = json.loads(raw_bytes.decode("utf-8"))
        schema = json.loads((schema_dir / schema_name).read_text(encoding="utf-8"))
        jsonschema.validate(instance=data, schema=schema)
        print(f"[PASS] Schema & LF valid: {data_name}")


def verify_manifest(data_dir: Path, det_dir: Path | None, stat_dir: Path | None) -> None:
    manifest = json.loads((data_dir / "manifest.v1.json").read_text(encoding="utf-8"))
    for up in manifest["upstreams"]:
        assert up["commit"] == EXPECTED_COMMITS[up["name"]], f"Commit mismatch for {up['name']}: {up['commit']}"

    for out in manifest["outputs"]:
        p = data_dir / out["file"]
        assert p.exists(), f"Missing output file: {p}"
        assert sha256_file(p) == out["sha256"], f"Output SHA mismatch for {out['file']}"

    if det_dir is not None and stat_dir is not None:
        repo_dirs = {
            "positive-spectral-cluster-exchange": det_dir,
            "regime-adaptive-spectral-decisions": stat_dir,
        }
        seen_repos = set()
        for item in manifest["inputs"]:
            repo = item["repo"]
            seen_repos.add(repo)
            p = repo_dirs[repo] / item["path"]
            assert p.exists(), f"Missing upstream input: {p}"
            assert sha256_file(p) == item["sha256"], f"Input SHA mismatch for {item['path']}"
        assert seen_repos == set(repo_dirs.keys())
        print(f"[PASS] Manifest SHA-256 & pinned commits verified ({len(manifest['inputs'])} inputs, {len(manifest['outputs'])} outputs)")
    else:
        print(f"[PASS] Manifest offline check passed (pinned commits + {len(manifest['outputs'])} output SHA-256 hashes)")


def verify_branch_sweep(data_dir: Path, stat_dir: Path | None) -> dict:
    bs = json.loads((data_dir / "branch-sweep.v1.json").read_text(encoding="utf-8"))
    roots_by_z = None
    if stat_dir is not None:
        roots = json.loads(
            (stat_dir / "noise_stochastic_transfer/targeted_validation/results/roots.json").read_text(encoding="utf-8")
        )
        roots_by_z = {float(r["z"]): r for r in roots if r["cluster"] == "pair"}

    s = np.array(bs["model"]["sampleTimes"], dtype=float)
    b = float(bs["model"]["b"])
    arc_a = bs["model"]["branchArcs"]["A"]
    arc_b = bs["model"]["branchArcs"]["B"]
    assert len(s) == 21 and np.allclose(s, np.arange(-10, 11) / 21.0)

    issue1_branch = None
    total_knots_verified = 0
    for sc in bs["scenarios"]:
        z = float(sc["z"])
        idx = sc["crossingKnotIndex"]
        knots = sc["knots"]
        lams = [k["lambda"] for k in knots]
        assert all(lams[i] < lams[i + 1] for i in range(len(lams) - 1))

        for i, k in enumerate(knots):
            assert arc_a[0] <= k["A"]["u"][1] <= arc_a[1]
            assert arc_b[0] <= k["B"]["u"][1] <= arc_b[1]
            if i < idx:
                assert k["winner"] == "A" and k["deltaRss"] < 0 and not k["atCrossing"]
            elif i == idx:
                assert k["winner"] == "tie" and k["deltaRss"] == 0.0 and k["atCrossing"]
            else:
                assert k["winner"] == "B" and k["deltaRss"] > 0 and not k["atCrossing"]

            lam = float(k["lambda"])
            y_true = (
                psi(s, np.array([-z, z])) @ np.array([1.0, 1.0])
                - lam * (2.0 * z * z) * psi(s, np.array([b]))[:, 0]
            )
            re_rss = {}
            for branch in ("A", "B"):
                u = np.array(k[branch]["u"], dtype=float)
                w = np.array(k[branch]["weights"], dtype=float)
                rss_re = float(np.sum((y_true - psi(s, u) @ w) ** 2))
                assert math.isclose(rss_re, k[branch]["rss"], rel_tol=1e-10, abs_tol=1e-14)
                re_rss[branch] = rss_re
            if i != idx:
                assert math.isclose(re_rss["A"] - re_rss["B"], k["deltaRss"], rel_tol=1e-6, abs_tol=1e-13)
            total_knots_verified += 1

        k_pre, k_at, k_post = knots[idx - 1], knots[idx], knots[idx + 1]
        scale_a2 = (2.0 * z * z) ** 2
        scaled_neg = k_pre["deltaRss"] / scale_a2
        scaled_pos = k_post["deltaRss"] / scale_a2
        if roots_by_z is not None:
            r_ref = roots_by_z[z]
            assert sc["lambdaC"] == r_ref["lambda_c"]
            assert sc["lambdaL"] == r_ref["lambda_L"]
            assert math.isclose(scaled_neg, float(r_ref["side_negative"]), rel_tol=1e-6)
            assert math.isclose(scaled_pos, float(r_ref["side_positive"]), rel_tol=1e-6)

        if math.isclose(z, 0.30):
            assert abs(float(sc["lambdaC"]) - 0.032944442739225691) < 1e-15
            assert abs(float(sc["lambdaL"]) - 0.032946061303557048) < 1e-15
            assert abs(k_at["A"]["u"][1] - (-4.169797724698923)) < 1e-6
            assert abs(k_at["B"]["u"][1] - 12.468028323696592) < 1e-6
            issue1_branch = {
                "z": z,
                "knotsVerified": len(knots),
                "lambdaC": sc["lambdaC"],
                "lambdaL": sc["lambdaL"],
                "pre": {"lambda": k_pre["lambda"], "winner": k_pre["winner"], "scaledDelta": scaled_neg},
                "atCrossing": {"lambda": k_at["lambda"], "winner": k_at["winner"], "uA": k_at["A"]["u"], "uB": k_at["B"]["u"]},
                "post": {"lambda": k_post["lambda"], "winner": k_post["winner"], "scaledDelta": scaled_pos},
            }
        print(f"[PASS] Branch sweep z={z}: ALL {len(knots)} knots verified")

    assert total_knots_verified == 93
    return issue1_branch


def verify_fresh_cells(data_dir: Path) -> dict:
    fc = json.loads((data_dir / "fresh-cells.v1.json").read_text(encoding="utf-8"))
    s_rows = [r for r in fc["rows"] if r["rule"] == "S"]
    assert len({(r["cluster"], r["z"], r["nu"], r["position"]) for r in s_rows}) == 72
    assert all(r["n"] == 500 for r in s_rows)
    assert all(r["correct"] + r["wrong"] + r["abstain"] == r["n"] for r in fc["rows"])

    tot_c = sum(r["correct"] for r in s_rows)
    tot_w = sum(r["wrong"] for r in s_rows)
    tot_a = sum(r["abstain"] for r in s_rows)
    max_w = max(r["wrong"] for r in s_rows)
    assert (tot_c, tot_w, tot_a, max_w) == (14149, 741, 21110, 29)
    print(f"[PASS] Fresh cells (S, alpha=0.05): 72 conditions, totals={tot_c}/{tot_w}/{tot_a}, max_wrong={max_w}")
    return {"conditions": 72, "trialsPerCell": 500, "S_totals": {"correct": tot_c, "wrong": tot_w, "abstain": tot_a, "maxSingleCellWrong": max_w}}


def assert_nullable_close(a: float | None, b: float | None, tol: float = 1e-12) -> None:
    if a is None or b is None:
        assert a is None and b is None
    else:
        assert abs(a - b) <= tol


def verify_fresh_operating(data_dir: Path, stat_dir: Path | None) -> dict:
    fo = json.loads((data_dir / "fresh-operating.v1.json").read_text(encoding="utf-8"))
    m_by_key = {(m["group"], m["budget"]): m for m in fo["matched"]}

    if stat_dir is not None:
        res_dir = stat_dir / "noise_stochastic_transfer/targeted_validation/results"
        si_csv = {(r["group"], float(r["target_wrong"])): r for r in csv.DictReader((res_dir / "fresh_matched.csv").open())}
        sc_csv = {(r["group"], float(r["target_wrong"])): r for r in csv.DictReader((res_dir / "fresh_matched_cost.csv").open())}
        for (g, b), m in m_by_key.items():
            r_si = si_csv[(g, b)]
            r_sc = sc_csv[(g, b)]
            assert_nullable_close(m["pCorrectByRule"]["S"], parse_nullable_float(r_si["S_correct"]), tol=0.0)
            assert_nullable_close(m["pCorrectByRule"]["S"], parse_nullable_float(r_sc["S_correct"]), tol=1e-12)
            assert_nullable_close(m["pCorrectByRule"]["I"], parse_nullable_float(r_si["I_correct"]), tol=0.0)
            assert_nullable_close(m["pCorrectByRule"]["C"], parse_nullable_float(r_sc["C_correct"]), tol=0.0)

    expected_2pct = {
        "all": ("38.95%", "36.56%", "31.95%"),
        "nu=0.005": ("32.45%", "34.64%", "32.45%"),
        "nu=1.0": ("42.56%", "36.02%", "30.77%"),
    }
    summary_2pct = {}
    for g, exp in expected_2pct.items():
        p = m_by_key[(g, 0.02)]["pCorrectByRule"]
        got = (f"{p['S']*100:.2f}%", f"{p['I']*100:.2f}%", f"{p['C']*100:.2f}%")
        assert got == exp, f"2% display mismatch for {g}: {got} vs {exp}"
        summary_2pct[g] = {"S": got[0], "I": got[1], "C": got[2]}
        print(f"[PASS] Matched 2% ({g}): S={got[0]}, I={got[1]}, C={got[2]}")
    return summary_2pct


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", type=Path, required=True)
    parser.add_argument("--schema-dir", type=Path, required=True)
    parser.add_argument("--det-dir", type=Path, default=None)
    parser.add_argument("--stat-dir", type=Path, default=None)
    parser.add_argument("--ci-offline", action="store_true", help="Verify schemas, output hashes, and numerical invariants without upstream checkouts.")
    parser.add_argument("--report-out", type=Path, default=None)
    args = parser.parse_args()

    det_dir = None if args.ci_offline else args.det_dir
    stat_dir = None if args.ci_offline else args.stat_dir

    verify_null_parser_unit()
    verify_schemas(args.data_dir, args.schema_dir)
    verify_manifest(args.data_dir, det_dir, stat_dir)
    b_rep = verify_branch_sweep(args.data_dir, stat_dir)
    c_rep = verify_fresh_cells(args.data_dir)
    o_rep = verify_fresh_operating(args.data_dir, stat_dir)

    if args.report_out is not None:
        report = {
            "status": "ALL_CHECKS_PASSED",
            "mode": "ci_offline" if args.ci_offline else "full_upstream",
            "issue1_branch_pair_z030": b_rep,
            "fresh_cells_acceptance": c_rep,
            "fresh_matched_2pct_acceptance": o_rep,
        }
        with args.report_out.open("w", encoding="utf-8", newline="\n") as f:
            f.write(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
        print(f"Wrote verification report to {args.report_out}")


if __name__ == "__main__":
    main()

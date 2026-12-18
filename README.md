# Signal Detective — When should you trust a signal?

[Open in English](https://surnamemei.github.io/signal-detective/?lang=en) · [中文演示](https://surnamemei.github.io/signal-detective/?lang=zh)

[Reliability at the Limits](https://surnamemei.github.io/groundinglab/series/) · [系列导航](https://surnamemei.github.io/groundinglab/series/?lang=zh) · [GroundingLab](https://surnamemei.github.io/groundinglab/?lang=en#reg1/qwen/all/1/0)

Interactive V1.3 lab for *Signals, Computed* demonstrating deterministic branch exchange in deficient-order spectral fits (Chapter 1) and selective abstention across noise regimes (Chapter 2).

**Take the 30-second tour** from the header. Six scenes replay the exported data. Pause or use the arrow keys to step through them. Escape returns to your settings. The last scene asks whether the two rules differ across trials. Abstention is a separate decision on a single trial.

**Explore the same cases.** In Chapter 1 click **Play crossing** to see a two-component fit switch branches while all three frequencies stay fixed. In Chapter 2 select weak noise (ν = 0.005) and move from a 2% to a 5% error budget. Watch how the paired interval changes the conclusion.

The lab replays precomputed samples under a controlled signal model. The local plot spaces knots equally and compresses vertical magnitudes. Its slopes have no quantitative meaning.

The lab follows the browser language until you choose a language. Switching pauses playback and keeps both experiments at their current settings. A link with `?lang=zh` or `?lang=en` takes priority over the saved preference.

## Quickstart (Frontend)
```bash
npm ci
npm run dev       # Local dev server
npm run typecheck # Strict TypeScript check
npm run build     # Production static build -> dist/
```

## Reproduce & Verify V1 Data
```bash
pip install -r requirements.txt
git clone --branch v2.0.1 --depth 1 https://github.com/surnamemei/positive-spectral-cluster-exchange.git upstream/det
git clone --branch v1.0.0 --depth 1 https://github.com/surnamemei/regime-adaptive-spectral-decisions.git upstream/stat

python3 upstream/stat/tools/verify_release.py
python3 scripts/export_v1.py --det-dir upstream/det --stat-dir upstream/stat --out-dir upstream/regen --deterministic
python3 scripts/verify_export.py --data-dir upstream/regen --schema-dir schemas --det-dir upstream/det --stat-dir upstream/stat
python3 scripts/compare_export.py upstream/regen
```

After building, run `pip install playwright==1.51.0` and `python scripts/browser_test.py` with Chrome installed.

### Cross-Environment Reproducibility Policy
- All exported JSON files enforce LF (`\n`) line endings.
- Statistical summary files (`fresh-cells.v1.json`, `fresh-operating.v1.json`) are byte-for-byte identical across environments under LF.
- Floating-point `branch-sweep.v1.json` knots may vary slightly across OS/BLAS builds and are verified to satisfy strict numerical tolerances (`|Δ(ΔJ)| ≤ 1e-12`, outer node `≤ 1e-4`, 21-point RSS reconstruction relative error `≤ 1e-10`) with identical `A / tie / B` branch labels across all 93 knots.

## Upstream Provenance & Licensing
- Deterministic companion: [positive-spectral-cluster-exchange `v2.0.1`](https://github.com/surnamemei/positive-spectral-cluster-exchange/tree/v2.0.1) (`3d0f42acc053d574a06f18cf2d3845745d2269f1`)
- Statistical study: [regime-adaptive-spectral-decisions `v1.0.0`](https://github.com/surnamemei/regime-adaptive-spectral-decisions/tree/v1.0.0) (`f526fe3d1d4c19db0c3d3adc55283fe220d50383`)
- Author: Jinghang Mei ([ORCID](https://orcid.org/0009-0007-2901-3285))
- Code: MIT (`LICENSE`) · Data, figures, and documentation: CC BY 4.0 (`LICENSE-DATA`)

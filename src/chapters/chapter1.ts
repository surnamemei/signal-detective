import { t } from "../locale";
import { evalBranchFit, evalTruePairSignal } from "../math";
import type { BranchScenario, BranchSweepData, SweepKnot } from "../types";

function formatLambdaDynamic(k: SweepKnot, lamC: number): { lamText: string; offsetText: string } {
  const diff = k.lambda - lamC;
  const absDiff = Math.abs(diff);
  // Show 10 decimal places near crossing so ±1e-6 HP brackets are unmistakably distinct
  const decimals = absDiff < 1e-4 ? 10 : absDiff < 1e-2 ? 8 : 6;
  const lamText = `λ = ${k.lambda.toFixed(decimals)}`;
  if (k.atCrossing) {
    return { lamText, offsetText: t("λ − λ_c = 0（精确等代价）", "λ − λ_c = 0 (exact tie)") };
  }
  const relPct = (diff / lamC) * 100;
  const offsetText =
    Math.abs(relPct) < 0.05
      ? `λ − λ_c = ${diff >= 0 ? "+" : ""}${diff.toExponential(2)}`
      : `${t("相对 λ_c", "Relative to λ_c")}: ${relPct >= 0 ? "+" : ""}${relPct.toFixed(2)}%`;
  return { lamText, offsetText };
}

function signedPow(v: number, p = 0.28): number {
  return Math.sign(v) * Math.pow(Math.abs(v), p);
}

export function mountChapter1(container: HTMLElement, data: BranchSweepData, state?: { z: number; index: number }) {
  const sampleTimes = data.model.sampleTimes;
  const bRemote = data.model.b;

  container.innerHTML = `
    <div class="chapter-header">
      <div>
        <div class="chapter-tag">${t("实验 01 · 分支切换", "Chapter 1 · Deterministic Exchange")}</div>
        <h2>${t("消失的第三个频率", "The missing third frequency")}</h2>
        <p class="lead">
          ${t(`真实信号由三个固定频率分量组成：近邻正双频 <span class="mono">(−z, +1)</span>、<span class="mono">(+z, +1)</span> 与远端反相弱分量 <span class="mono">(b=10, −λ·2z²)</span>。拟合模型只允许使用 2 个分量，观察随着 <span class="mono">λ</span> 穿过临界点 <span class="mono">λ_c</span>，最优拟合分支如何从 A 跳变到 B。`, `The signal contains a close pair (−z, +1), (+z, +1) and a weak, opposite-phase tone (10, −λ·2z²). Fit just two tones and move λ across λ_c. The preferred fit jumps from A to B.`)}
        </p>
      </div>
      <div id="ch1-winner-badge" class="badge A">${t("当前选择：分支", "Selected branch")} A</div>
    </div>

    <div class="controls-bar">
      <div class="controls-row">
        <div class="btn-group" role="group" aria-label="${t("半间距 z 选择", "Select half-spacing z")}">
          <span class="group-label">${t("半间距 z", "Half-spacing z")}</span>
          ${data.scenarios
            .map((s) => `<button type="button" class="pill${s.z === 0.3 ? " active" : ""}" data-z="${s.z}">z = ${s.z.toFixed(s.z === 0.075 ? 3 : 2)}</button>`)
            .join("")}
        </div>
        <div class="btn-group" role="group" aria-label="${t("交叉点快捷跳转与演示", "Crossing presets and playback")}">
          <button type="button" class="pill preset-a" id="btn-far-a">${t("明显选 A", "Favor A")}</button>
          <button type="button" class="pill preset-a" id="btn-pre">${t("交叉前", "Before")}</button>
          <button type="button" class="pill preset-tie" id="btn-at">${t("等代价 (λ_c)", "Tie (λ_c)")}</button>
          <button type="button" class="pill preset-b" id="btn-post">${t("交叉后", "After")}</button>
          <button type="button" class="pill preset-b" id="btn-far-b">${t("明显选 B", "Favor B")}</button>
          <button type="button" class="pill play-btn" id="btn-play" aria-pressed="false">${t("▶ 扫过交叉点", "▶ Play crossing")}</button>
        </div>
      </div>
      <div class="slider-wrap">
        <label for="lam-slider" style="font-size:13px;font-weight:700;white-space:nowrap;">${t("远端缩放 λ", "Remote scale λ")}</label>
        <input id="lam-slider" type="range" min="0" max="30" step="1" value="8" aria-label="${t("远端幅度缩放参数 lambda", "Remote amplitude scale lambda")}" />
        <div class="lam-readout-box">
          <span id="lam-readout"></span>
          <span id="lam-offset" class="lam-offset"></span>
        </div>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:14px;">
      <div class="panel">
        <div class="panel-title">
          <span>${t("全局代价曲线 J_A(λ) 与 J_B(λ)", "Fit costs J_A(λ) and J_B(λ)")}</span>
          <span class="panel-sub">${t("21 点未缩放 RSS", "Unscaled RSS · 21 samples")}</span>
        </div>
        <svg id="svg-cost" class="chart" viewBox="0 0 460 205" role="img" aria-label="${t("全局 A/B 代价曲线与交叉点", "Fit costs and crossing")}"></svg>
        <div class="legend">
          <span class="legend-item"><span class="swatch" style="background:var(--branch-a)"></span>${t("分支 A [-8, -1]", "Branch A [-8, -1]")}</span>
          <span class="legend-item"><span class="swatch" style="background:var(--branch-b)"></span>${t("分支 B [10, 15]", "Branch B [10, 15]")}</span>
          <span class="legend-item"><span class="swatch" style="background:var(--tie)"></span>λ_c</span>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>${t("交叉区局部放大：ΔJ = J_A − J_B", "Near the crossing · ΔJ = J_A − J_B")}</span>
          <span id="delta-j-readout" class="mono panel-sub"></span>
        </div>
        <svg id="svg-delta" class="chart" viewBox="0 0 460 205" role="img" aria-label="${t("交叉点附近 ΔJ 符号翻转放大图", "Sign change near the crossing")}"></svg>
        <p class="axis-note">${t("横轴按采样点等距排列，λ 间隔不等。纵轴保留正负号并压缩幅度。请关注 ΔJ 在哪里变号，勿据此读斜率。两侧校验点距 λ_c 各 ε ≈ 3.299 × 10⁻⁸。", "Samples are equally spaced here even though λ steps vary. Vertical compression preserves sign. Read the sign change only. The nearest samples lie ε ≈ 3.299 × 10⁻⁸ either side of λ_c.")}</p>
        <div class="legend">
          <span class="legend-item"><span class="swatch" style="background:var(--branch-a)"></span>ΔJ &lt; 0${t("（选 A）", " (A)")}</span>
          <span class="legend-item"><span class="swatch" style="background:var(--tie)"></span>ΔJ = 0${t("（等代价）", " (tie)")}</span>
          <span class="legend-item"><span class="swatch" style="background:var(--branch-b)"></span>ΔJ &gt; 0${t("（选 B）", " (B)")}</span>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="panel">
        <div class="panel-title">
          <span>${t("21 点生成波形与 A/B 候选重建", "Signal and both reconstructions")}</span>
          <span class="panel-sub mono">s_j = j/21</span>
        </div>
        <svg id="svg-wave" class="chart" viewBox="0 0 460 245" role="img" aria-label="${t("21点采样与双分支重建波形", "21 samples and fitted waveforms")}"></svg>
        <div class="legend">
          <span class="legend-item"><span class="swatch" style="background:var(--true-sig)"></span>${t("真实三分量 (21点)", "Three tones (21 samples)")}</span>
          <span class="legend-item"><span class="swatch" style="background:var(--branch-a)"></span>${t("分支 A 拟合", "Fit A")}</span>
          <span class="legend-item"><span class="swatch" style="background:var(--branch-b)"></span>${t("分支 B 拟合", "Fit B")}</span>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>${t("频率节点对比（真实频率固定，拟合跳变）", "Fixed frequencies and shifting fits")}</span>
          <span class="panel-sub">${t("主轴 [-9, 16] + 放大框", "Full range and detail")}</span>
        </div>
        <svg id="svg-nodes" class="chart" viewBox="0 0 460 245" role="img" aria-label="${t("真实频率与A/B拟合节点双尺度对比", "True and fitted frequency locations")}"></svg>
        <div class="legend">
          <span class="legend-item"><span class="swatch" style="background:var(--true-sig)"></span>${t("真实频率 (−z, +z, b=10)", "True (−z, +z, b=10)")}</span>
          <span class="legend-item"><span class="swatch" style="background:var(--branch-a)"></span>${t("A 拟合节点", "Fit A")}</span>
          <span class="legend-item"><span class="swatch" style="background:var(--branch-b)"></span>${t("B 拟合节点", "Fit B")}</span>
        </div>
      </div>
    </div>

    <div class="metric-strip" id="ch1-metrics"></div>

    <details class="method-box">
      <summary>${t("模型假设与高精度数值详情（λ_c / λ_L / 单位说明）", "Model assumptions and high-precision values")}</summary>
      <div id="ch1-method-detail" style="margin-top:8px;"></div>
    </details>
  `;

  let currentZ = 0.3;
  let currentKnotIdx = 10;
  let sweepTimer: number | null = null;

  const slider = container.querySelector<HTMLInputElement>("#lam-slider")!;
  const badge = container.querySelector<HTMLElement>("#ch1-winner-badge")!;
  const lamReadout = container.querySelector<HTMLElement>("#lam-readout")!;
  const lamOffset = container.querySelector<HTMLElement>("#lam-offset")!;
  const deltaReadout = container.querySelector<HTMLElement>("#delta-j-readout")!;
  const svgCost = container.querySelector<SVGSVGElement>("#svg-cost")!;
  const svgDelta = container.querySelector<SVGSVGElement>("#svg-delta")!;
  const svgWave = container.querySelector<SVGSVGElement>("#svg-wave")!;
  const svgNodes = container.querySelector<SVGSVGElement>("#svg-nodes")!;
  const metricsEl = container.querySelector<HTMLElement>("#ch1-metrics")!;
  const methodEl = container.querySelector<HTMLElement>("#ch1-method-detail")!;
  const btnFarA = container.querySelector<HTMLButtonElement>("#btn-far-a")!;
  const btnPre = container.querySelector<HTMLButtonElement>("#btn-pre")!;
  const btnAt = container.querySelector<HTMLButtonElement>("#btn-at")!;
  const btnPost = container.querySelector<HTMLButtonElement>("#btn-post")!;
  const btnFarB = container.querySelector<HTMLButtonElement>("#btn-far-b")!;
  const btnPlay = container.querySelector<HTMLButtonElement>("#btn-play")!;

  function getScenario(z: number): BranchScenario {
    const sc = data.scenarios.find((s) => Math.abs(s.z - z) < 1e-9);
    if (!sc) throw new Error(`Missing scenario for z=${z}`);
    return sc;
  }

  function stopSweep(): void {
    if (sweepTimer !== null) {
      window.clearInterval(sweepTimer);
      sweepTimer = null;
    }
    btnPlay.classList.remove("playing");
    btnPlay.setAttribute("aria-pressed", "false");
    btnPlay.textContent = t("▶ 扫过交叉点", "▶ Play crossing");
  }

  function renderCost(sc: BranchScenario, activeK: SweepKnot): void {
    const W = 460, H = 205, padL = 54, padR = 16, padT = 18, padB = 30;
    const lams = sc.knots.map((k) => k.lambda);
    const minL = Math.min(...lams), maxL = Math.max(...lams);
    const allRss = sc.knots.flatMap((k) => [k.A.rss, k.B.rss]);
    const minY = Math.min(...allRss) * 0.92, maxY = Math.max(...allRss) * 1.06;
    const x = (v: number) => padL + ((v - minL) / (maxL - minL)) * (W - padL - padR);
    const y = (v: number) => H - padB - ((v - minY) / (maxY - minY)) * (H - padT - padB);

    const pathA = sc.knots.map((k, i) => `${i === 0 ? "M" : "L"}${x(k.lambda).toFixed(1)},${y(k.A.rss).toFixed(1)}`).join(" ");
    const pathB = sc.knots.map((k, i) => `${i === 0 ? "M" : "L"}${x(k.lambda).toFixed(1)},${y(k.B.rss).toFixed(1)}`).join(" ");
    const xCross = x(sc.knots[sc.crossingKnotIndex].lambda);
    const xCur = x(activeK.lambda);

    svgCost.innerHTML = `
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#cbd5e1" />
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#cbd5e1" />
      <line x1="${xCross.toFixed(1)}" y1="${padT}" x2="${xCross.toFixed(1)}" y2="${H - padB}" stroke="#7c3aed" stroke-dasharray="4 4" stroke-width="1.5" />
      <text x="${(xCross + 5).toFixed(1)}" y="${padT + 12}" font-size="12" fill="#7c3aed" font-weight="700">λ_c</text>
      <path d="${pathA}" fill="none" stroke="#2563eb" stroke-width="2.5" />
      <path d="${pathB}" fill="none" stroke="#d97706" stroke-width="2.5" />
      <line x1="${xCur.toFixed(1)}" y1="${padT}" x2="${xCur.toFixed(1)}" y2="${H - padB}" stroke="#0f172a" stroke-width="1.3" opacity="0.45" />
      <circle cx="${xCur.toFixed(1)}" cy="${y(activeK.A.rss).toFixed(1)}" r="5" fill="#2563eb" stroke="#fff" stroke-width="1.5" />
      <circle cx="${xCur.toFixed(1)}" cy="${y(activeK.B.rss).toFixed(1)}" r="5" fill="#d97706" stroke="#fff" stroke-width="1.5" />
      <text x="${padL}" y="${H - 8}" font-size="12" fill="#64748b">${minL.toFixed(4)}</text>
      <text x="${W - padR}" y="${H - 8}" font-size="12" fill="#64748b" text-anchor="end">${maxL.toFixed(4)} (λ)</text>
      <text x="${padL - 5}" y="${padT + 10}" font-size="11" fill="#64748b" text-anchor="end">${maxY.toExponential(1)}</text>
      <text x="${padL - 5}" y="${H - padB}" font-size="11" fill="#64748b" text-anchor="end">${minY.toExponential(1)}</text>
    `;
  }

  function renderDeltaZoom(sc: BranchScenario, activeIdx: number): void {
    // Plot ΔJ across knot index around crossing so ±1e-6 HP brackets & crossing are clearly separated
    const W = 460, H = 205, padL = 44, padR = 16, padT = 18, padB = 34;
    const cIdx = sc.crossingKnotIndex;
    const winStart = Math.max(0, cIdx - 6);
    const winEnd = Math.min(sc.knots.length - 1, cIdx + 6);
    const sub = sc.knots.slice(winStart, winEnd + 1);
    const maxMag = Math.max(...sub.map((k) => Math.abs(signedPow(k.deltaRss))), 1e-9);
    const x = (i: number) => padL + ((i - winStart) / (winEnd - winStart)) * (W - padL - padR);
    const yZero = padT + (H - padT - padB) / 2;
    const y = (d: number) => yZero - (signedPow(d) / maxMag) * ((H - padT - padB) / 2 - 8);

    const pathD = sub
      .map((k, j) => `${j === 0 ? "M" : "L"}${x(winStart + j).toFixed(1)},${y(k.deltaRss).toFixed(1)}`)
      .join(" ");

    const xCross = x(cIdx);
    const dots = sub
      .map((k, j) => {
        const idx = winStart + j;
        const color = k.winner === "A" ? "#2563eb" : k.winner === "B" ? "#d97706" : "#7c3aed";
        const isActive = idx === activeIdx;
        return `<circle cx="${x(idx).toFixed(1)}" cy="${y(k.deltaRss).toFixed(1)}" r="${isActive ? 6.5 : 3.2}" fill="${color}" stroke="${isActive ? "#0f172a" : "#fff"}" stroke-width="${isActive ? 2 : 1}" />`;
      })
      .join("");

    const activeNote =
      activeIdx < winStart
        ? `<text x="${padL + 6}" y="${padT + 16}" font-size="11.5" fill="#2563eb" font-weight="700">← ${t("当前节点在放大窗口左侧", "Outside view to the left")}${t("（选 A）", " (A)")}</text>`
        : activeIdx > winEnd
          ? `<text x="${W - padR - 6}" y="${H - padB - 8}" font-size="11.5" fill="#d97706" font-weight="700" text-anchor="end">${t("当前节点在放大窗口右侧", "Outside view to the right")}${t("（选 B）", " (B)")}→</text>`
          : "";

    svgDelta.innerHTML = `
      <rect x="${padL}" y="${padT}" width="${W - padL - padR}" height="${(yZero - padT).toFixed(1)}" fill="#fffbeb" opacity="0.6" />
      <rect x="${padL}" y="${yZero.toFixed(1)}" width="${W - padL - padR}" height="${(H - padB - yZero).toFixed(1)}" fill="#eff6ff" opacity="0.6" />
      <line x1="${padL}" y1="${yZero.toFixed(1)}" x2="${W - padR}" y2="${yZero.toFixed(1)}" stroke="#475569" stroke-width="1.3" stroke-dasharray="4 3" />
      <line x1="${xCross.toFixed(1)}" y1="${padT}" x2="${xCross.toFixed(1)}" y2="${H - padB}" stroke="#7c3aed" stroke-dasharray="4 4" stroke-width="1.5" />
      <path d="${pathD}" fill="none" stroke="#334155" stroke-width="2" />
      ${dots}
      ${activeNote}
      <text x="${padL - 5}" y="${padT + 11}" font-size="11.5" fill="#d97706" font-weight="700" text-anchor="end">+B</text>
      <text x="${padL - 5}" y="${yZero + 4}" font-size="11.5" fill="#475569" font-weight="700" text-anchor="end">0</text>
      <text x="${padL - 5}" y="${H - padB - 2}" font-size="11.5" fill="#2563eb" font-weight="700" text-anchor="end">−A</text>
      <text x="${x(cIdx - 1).toFixed(1)}" y="${H - 10}" font-size="11" fill="#2563eb" text-anchor="end">λ_c − ε</text>
      <text x="${xCross.toFixed(1)}" y="${H - 10}" font-size="11.5" fill="#7c3aed" font-weight="700" text-anchor="middle">λ_c</text>
      <text x="${x(cIdx + 1).toFixed(1)}" y="${H - 10}" font-size="11" fill="#d97706" text-anchor="start">λ_c + ε</text>
    `;
  }

  function renderWave(k: SweepKnot): void {
    const W = 460, H = 245, padL = 40, padR = 14, padT = 16, padB = 28;
    const denseS: number[] = [];
    for (let i = 0; i <= 140; i++) denseS.push(-10 / 21 + (20 / 21) * (i / 140));
    const yTrueDense = denseS.map((s) => evalTruePairSignal(currentZ, k.lambda, bRemote, s));
    const yADense = denseS.map((s) => evalBranchFit(k.A, s));
    const yBDense = denseS.map((s) => evalBranchFit(k.B, s));
    const allY = [...yTrueDense, ...yADense, ...yBDense];
    const minY = Math.min(...allY) - 0.15, maxY = Math.max(...allY) + 0.15;
    const x = (s: number) => padL + ((s - -10 / 21) / (20 / 21)) * (W - padL - padR);
    const y = (v: number) => H - padB - ((v - minY) / (maxY - minY)) * (H - padT - padB);

    const mkPath = (arr: number[]) => arr.map((v, i) => `${i === 0 ? "M" : "L"}${x(denseS[i]).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    const dots = sampleTimes
      .map((s) => `<circle cx="${x(s).toFixed(1)}" cy="${y(evalTruePairSignal(currentZ, k.lambda, bRemote, s)).toFixed(1)}" r="3.4" fill="#0f172a" />`)
      .join("");

    svgWave.innerHTML = `
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#cbd5e1" />
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#cbd5e1" />
      <path d="${mkPath(yTrueDense)}" fill="none" stroke="#0f172a" stroke-width="1.5" opacity="0.35" />
      <path d="${mkPath(yADense)}" fill="none" stroke="#2563eb" stroke-width="${k.winner === "A" ? 2.8 : 1.6}" opacity="${k.winner === "B" ? 0.32 : 0.95}" />
      <path d="${mkPath(yBDense)}" fill="none" stroke="#d97706" stroke-width="${k.winner === "B" ? 2.8 : 1.6}" opacity="${k.winner === "A" ? 0.32 : 0.95}" />
      ${dots}
      <text x="${padL}" y="${H - 7}" font-size="12" fill="#64748b">−10/21</text>
      <text x="${(padL + W - padR) / 2}" y="${H - 7}" font-size="12" fill="#64748b" text-anchor="middle">s = 0</text>
      <text x="${W - padR}" y="${H - 7}" font-size="12" fill="#64748b" text-anchor="end">+10/21</text>
    `;
  }

  function renderNodes(k: SweepKnot): void {
    const W = 460, padL = 38, padR = 14;
    const xFull = (u: number) => padL + ((u - -9) / 25) * (W - padL - padR);
    const zoomSpan = Math.max(0.45, currentZ * 1.6);
    const xZoom = (u: number) => padL + ((u - -zoomSpan) / (2 * zoomSpan)) * (W - padL - padR);
    const yTrue1 = 48, yFit1 = 88, yTrue2 = 176, yFit2 = 212;

    svgNodes.innerHTML = `
      <text x="${padL}" y="18" font-size="12" font-weight="700" fill="#475569">${t("全局轴 u ∈ [−9, 16]（远端分量与外侧拟合节点）", "Full range u ∈ [−9, 16] · Outer nodes")}</text>
      <rect x="${xFull(-8).toFixed(1)}" y="28" width="${(xFull(-1) - xFull(-8)).toFixed(1)}" height="76" fill="#eff6ff" rx="4" />
      <rect x="${xFull(10).toFixed(1)}" y="28" width="${(xFull(15) - xFull(10)).toFixed(1)}" height="76" fill="#fffbeb" rx="4" />
      <text x="${((xFull(-8) + xFull(-1)) / 2).toFixed(1)}" y="41" font-size="11" fill="#2563eb" text-anchor="middle">A [-8,-1]</text>
      <text x="${((xFull(10) + xFull(15)) / 2).toFixed(1)}" y="41" font-size="11" fill="#d97706" text-anchor="middle">B [10,15]</text>
      <line x1="${padL}" y1="${yTrue1}" x2="${W - padR}" y2="${yTrue1}" stroke="#cbd5e1" />
      <line x1="${padL}" y1="${yFit1}" x2="${W - padR}" y2="${yFit1}" stroke="#cbd5e1" />
      <text x="4" y="${yTrue1 + 4}" font-size="11.5" fill="#0f172a" font-weight="700">${t("真实", "True")}</text>
      <text x="4" y="${yFit1 + 4}" font-size="11.5" fill="#475569" font-weight="700">${t("拟合", "Fit")}</text>
      <circle cx="${xFull(-currentZ).toFixed(1)}" cy="${yTrue1}" r="4.2" fill="#0f172a" />
      <circle cx="${xFull(currentZ).toFixed(1)}" cy="${yTrue1}" r="4.2" fill="#0f172a" />
      <circle cx="${xFull(10).toFixed(1)}" cy="${yTrue1}" r="5.2" fill="#0f172a" />
      <text x="${xFull(10).toFixed(1)}" y="${yTrue1 - 8}" font-size="11" fill="#0f172a" text-anchor="middle">b=10</text>
      <circle cx="${xFull(k.A.u[1]).toFixed(1)}" cy="${yFit1}" r="${k.winner === "A" ? 7 : 4.5}" fill="#2563eb" opacity="${k.winner === "B" ? 0.35 : 1}" />
      <text x="${xFull(k.A.u[1]).toFixed(1)}" y="${yFit1 + 17}" font-size="11.5" fill="#2563eb" text-anchor="middle" font-weight="700">A: ${k.A.u[1].toFixed(2)}</text>
      <circle cx="${xFull(k.B.u[1]).toFixed(1)}" cy="${yFit1}" r="${k.winner === "B" ? 7 : 4.5}" fill="#d97706" opacity="${k.winner === "A" ? 0.35 : 1}" />
      <text x="${xFull(k.B.u[1]).toFixed(1)}" y="${yFit1 + 17}" font-size="11.5" fill="#d97706" text-anchor="middle" font-weight="700">B: ${k.B.u[1].toFixed(2)}</text>

      <line x1="${padL}" y1="126" x2="${W - padR}" y2="126" stroke="#e2e8f0" stroke-dasharray="3 3" />
      <text x="${padL}" y="146" font-size="12" font-weight="700" fill="#475569">${t("中心放大", "Detail")} u ∈ [−${zoomSpan.toFixed(2)}, +${zoomSpan.toFixed(2)}]${t("（近邻双频固定）", " · Fixed pair")}</text>
      <line x1="${padL}" y1="${yTrue2}" x2="${W - padR}" y2="${yTrue2}" stroke="#cbd5e1" />
      <line x1="${padL}" y1="${yFit2}" x2="${W - padR}" y2="${yFit2}" stroke="#cbd5e1" />
      <text x="4" y="${yTrue2 + 4}" font-size="11.5" fill="#0f172a" font-weight="700">${t("真实", "True")}</text>
      <text x="4" y="${yFit2 + 4}" font-size="11.5" fill="#475569" font-weight="700">${t("拟合", "Fit")}</text>
      <circle cx="${xZoom(-currentZ).toFixed(1)}" cy="${yTrue2}" r="5.5" fill="#0f172a" />
      <text x="${xZoom(-currentZ).toFixed(1)}" y="${yTrue2 - 10}" font-size="11.5" fill="#0f172a" text-anchor="middle">−${currentZ}</text>
      <circle cx="${xZoom(currentZ).toFixed(1)}" cy="${yTrue2}" r="5.5" fill="#0f172a" />
      <text x="${xZoom(currentZ).toFixed(1)}" y="${yTrue2 - 10}" font-size="11.5" fill="#0f172a" text-anchor="middle">+${currentZ}</text>
      <circle cx="${xZoom(k.A.u[0]).toFixed(1)}" cy="${yFit2}" r="${k.winner === "A" ? 6.2 : 4.2}" fill="#2563eb" opacity="${k.winner === "B" ? 0.35 : 1}" />
      <circle cx="${xZoom(k.B.u[0]).toFixed(1)}" cy="${yFit2}" r="${k.winner === "B" ? 6.2 : 4.2}" fill="#d97706" opacity="${k.winner === "A" ? 0.35 : 1}" />
      <text x="${padL}" y="238" font-size="11.5" fill="#64748b">A ${t("内侧", "inner")}: ${k.A.u[0].toFixed(4)} · B ${t("内侧", "inner")}: ${k.B.u[0].toFixed(4)}</text>
    `;
  }

  function render(): void {
    const sc = getScenario(currentZ);
    const k = sc.knots[currentKnotIdx];
    const lamC = sc.knots[sc.crossingKnotIndex].lambda;
    const { lamText, offsetText } = formatLambdaDynamic(k, lamC);

    badge.className = `badge ${k.winner}`;
    badge.textContent = k.winner === "tie" ? t("精确等代价点 (λ_c)", "Exact tie (λ_c)") : `${t("当前选择：分支", "Selected branch")} ${k.winner}`;
    lamReadout.textContent = lamText;
    lamOffset.textContent = offsetText;
    deltaReadout.textContent = k.atCrossing ? "ΔJ = 0" : `ΔJ = ${k.deltaRss >= 0 ? "+" : ""}${k.deltaRss.toExponential(3)}`;

    const cIdx = sc.crossingKnotIndex;
    btnFarA.classList.toggle("active", currentKnotIdx < cIdx - 1);
    btnPre.classList.toggle("active", currentKnotIdx === cIdx - 1);
    btnAt.classList.toggle("active", currentKnotIdx === cIdx);
    btnPost.classList.toggle("active", currentKnotIdx === cIdx + 1);
    btnFarB.classList.toggle("active", currentKnotIdx > cIdx + 1);

    renderCost(sc, k);
    renderDeltaZoom(sc, currentKnotIdx);
    renderWave(k);
    renderNodes(k);

    const metrics = [
      { label: t("分支 A 代价 J_A", "Branch A cost J_A"), val: k.A.rss.toExponential(4) },
      { label: t("分支 B 代价 J_B", "Branch B cost J_B"), val: k.B.rss.toExponential(4) },
      { label: t("A 外侧拟合节点 u_A2", "Outer node A · u_A2"), val: k.A.u[1].toFixed(4) },
      { label: t("B 外侧拟合节点 u_B2", "Outer node B · u_B2"), val: k.B.u[1].toFixed(4) },
      { label: "ΔJ = J_A − J_B", val: k.atCrossing ? "0" : k.deltaRss.toExponential(3) }
    ];
    metricsEl.innerHTML = metrics
      .map((m) => `<div class="metric-box"><div class="metric-label">${m.label}</div><div class="metric-val">${m.val}</div></div>`)
      .join("");

    const scaleA2 = (2 * currentZ * currentZ) ** 2;
    const scaledDelta = k.deltaRss / scaleA2;
    methodEl.innerHTML = `
      <div>${t("当前场景：", "Scenario · ")}<span class="mono">pair, z = ${currentZ}</span> · ${t("真实分量：", "True components · ")}<span class="mono">(−${currentZ}, 1), (+${currentZ}, 1), (10, −λ·${(2 * currentZ * currentZ).toFixed(4)})</span></div>
      <div style="margin-top:4px;">${t("高精度交叉点", "Crossing")} <span class="mono">λ_c = ${sc.lambdaC.slice(0, 22)}…</span> · ${t("线性对比零点", "Linear contrast zero")} <span class="mono">λ_L = ${sc.lambdaL.slice(0, 22)}…</span></div>
      <div style="margin-top:4px;">${t("当前节点缩放差值", "Scaled difference")} <span class="mono">ΔJ / (2z²)² = ${k.atCrossing ? "0" : scaledDelta.toExponential(6)}</span>${t("。放大图纵轴采用带符号幂次压缩以同时呈现两侧校验点与外围趋势。", ". The detail plot uses a signed power transform to show both the nearest samples and the wider trend.")}</div>
    `;
  }

  function jumpTo(idx: number): void {
    stopSweep();
    const sc = getScenario(currentZ);
    currentKnotIdx = Math.max(0, Math.min(sc.knots.length - 1, idx));
    slider.value = String(currentKnotIdx);
    render();
  }

  function setZ(z: number): void {
    stopSweep();
    currentZ = z;
    const sc = getScenario(z);
    slider.max = String(sc.knots.length - 1);
    currentKnotIdx = Math.max(0, sc.crossingKnotIndex - 8);
    slider.value = String(currentKnotIdx);
    container.querySelectorAll<HTMLButtonElement>("[data-z]").forEach((b) => {
      b.classList.toggle("active", Math.abs(Number(b.dataset.z) - z) < 1e-9);
    });
    render();
  }

  container.querySelectorAll<HTMLButtonElement>("[data-z]").forEach((b) => {
    b.addEventListener("click", () => setZ(Number(b.dataset.z)));
  });
  slider.addEventListener("input", () => {
    stopSweep();
    currentKnotIdx = Number(slider.value);
    render();
  });
  btnFarA.addEventListener("click", () => jumpTo(getScenario(currentZ).crossingKnotIndex - 8));
  btnPre.addEventListener("click", () => jumpTo(getScenario(currentZ).crossingKnotIndex - 1));
  btnAt.addEventListener("click", () => jumpTo(getScenario(currentZ).crossingKnotIndex));
  btnPost.addEventListener("click", () => jumpTo(getScenario(currentZ).crossingKnotIndex + 1));
  btnFarB.addEventListener("click", () => jumpTo(getScenario(currentZ).crossingKnotIndex + 8));

  btnPlay.addEventListener("click", () => {
    if (sweepTimer !== null) {
      stopSweep();
      return;
    }
    const sc = getScenario(currentZ);
    const startIdx = Math.max(0, sc.crossingKnotIndex - 8);
    const endIdx = Math.min(sc.knots.length - 1, sc.crossingKnotIndex + 8);
    currentKnotIdx = startIdx;
    slider.value = String(currentKnotIdx);
    render();
    btnPlay.classList.add("playing");
    btnPlay.setAttribute("aria-pressed", "true");
    btnPlay.textContent = t("⏹ 停止演示", "⏹ Stop");
    let pauseTicks = 0;
    sweepTimer = window.setInterval(() => {
      if (document.querySelector("#tour[open]")) return;
      if (currentKnotIdx === sc.crossingKnotIndex && pauseTicks < 2) {
        pauseTicks += 1;
        return;
      }
      if (currentKnotIdx >= endIdx) {
        stopSweep();
        return;
      }
      currentKnotIdx += 1;
      slider.value = String(currentKnotIdx);
      render();
    }, 360);
  });

  setZ(state?.z ?? 0.3);
  if (state) jumpTo(state.index);
  return () => {
    stopSweep();
    return { z: currentZ, index: currentKnotIdx };
  };
}

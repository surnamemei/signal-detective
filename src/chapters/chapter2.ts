import { t } from "../locale";
import type { FreshCellsData, FreshOperatingData, MatchedComparison, OperatingGroup, RuleCode } from "../types";

function fmtPct(v: number | null): string {
  return v === null ? t("此组暂无匹配结果", "No match") : `${(v * 100).toFixed(2)}%`;
}

function fmtPp(v: number | null): string {
  return v === null ? "—" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(2)} pp`;
}

type CiVerdict = "s_clearly_higher" | "s_clearly_lower" | "uncertain" | "unavailable";

export function classifyComparison(cmp: MatchedComparison | undefined): CiVerdict {
  if (!cmp || cmp.difference === null || cmp.ciLow === null || cmp.ciHigh === null) {
    return "unavailable";
  }
  if (cmp.ciLow > 0) return "s_clearly_higher";
  if (cmp.ciHigh < 0) return "s_clearly_lower";
  return "uncertain";
}

export function mountChapter2(
  container: HTMLElement,
  operData: FreshOperatingData,
  cellsData: FreshCellsData,
  state?: { group: OperatingGroup; budget: number; linear: boolean; rule: RuleCode;
    noise: number; cell: string; cellsView: boolean }
) {
  container.innerHTML = `
    <div class="chapter-header">
      <div>
        <div class="chapter-tag">${t("实验 02 · 选择与拒答", "Chapter 2 · Selective Inference &amp; Abstention")}</div>
        <h2>${t("算法何时应该说“不确定”", "When should the algorithm abstain?")}</h2>
        <p class="lead">
          ${t(`基于 <span class="mono">fresh</span> 独立验证集（72 个条件 × 500 次 = 36,000 次有限间距仿真）。“不确定”是拒绝声明 A/B 的第三种输出。在默认 <strong>2%</strong> 误报预算下，从<strong>临界噪声 ν=1.0</strong> 切换到<strong>弱噪声 ν=0.005</strong>，可观察 <strong>Adaptive Selection (S)</strong> 与 <strong>Agreement (I)</strong> 的排序反转；结论措辞严格随 95% 配对置信区间动态判定。`, `Each of 72 conditions has 500 independent validation trials. The algorithm can select A, select B or abstain. At a <strong>2% error budget</strong>, switch from critical noise (ν=1) to low noise (ν=0.005). Watch Adaptive Selection and Agreement trade places.`)}
        </p>
      </div>
      <div class="btn-group" role="group" aria-label="${t("第二章视图切换", "Comparison view")}">
        <button type="button" class="pill active" id="view-matched">${t("匹配误报预算", "Matched error budget")}</button>
        <button type="button" class="pill" id="view-cells">${t("固定阈值逐格 (α=0.05)", "Fixed threshold (α=0.05)")}</button>
      </div>
    </div>

    <div id="pane-matched">
      <div class="controls-bar">
        <div class="controls-row">
          <div class="btn-group" id="group-pills" role="group" aria-label="${t("噪声分组", "Noise regime")}">
            <span class="group-label">${t("噪声分组", "Noise regime")}</span>
            <button type="button" class="pill active" data-group="all">${t("全部 (36,000)", "All (36,000)")}</button>
            <button type="button" class="pill" data-group="nu=1.0">${t("临界 ν", "Critical ν")}=1.0 (12,000)</button>
            <button type="button" class="pill" data-group="nu=0.5">${t("过渡 ν", "Transition ν")}=0.5 (12,000)</button>
            <button type="button" class="pill" data-group="nu=0.005">${t("弱噪声 ν", "Low ν")}=0.005 (12,000)</button>
          </div>
          <div class="btn-group" id="budget-pills" role="group" aria-label="${t("平均误报预算", "Mean error budget")}">
            <span class="group-label">${t("误报预算", "Error budget")}</span>
            <button type="button" class="pill" data-budget="0.005">0.5%</button>
            <button type="button" class="pill" data-budget="0.01">1%</button>
            <button type="button" class="pill active" data-budget="0.02">2%</button>
            <button type="button" class="pill" data-budget="0.03">3%</button>
            <button type="button" class="pill" data-budget="0.05">5%</button>
          </div>
        </div>
      </div>

      <div id="regime-callout" class="callout" role="status" aria-live="polite"></div>
      <div class="grid-3" id="rule-cards" style="margin-bottom:14px;"></div>

      <div class="panel">
        <div class="panel-title">
          <span>${t("经验操作曲线（横轴：误判分支率 · 纵轴：正确判出分支率）", "Operating curves · Wrong (x) vs correct (y) decisions")}</span>
          <label style="font-size:12px;font-weight:600;color:var(--muted);cursor:pointer;">
            <input type="checkbox" id="toggle-l" /> ${t("显示 Linear Only (L)", "Show Linear Only (L)")}
          </label>
        </div>
        <svg id="svg-op" class="chart" viewBox="0 0 680 280" role="img" aria-label="${t("经验操作曲线", "Empirical operating curves")}"></svg>
        <div class="legend">
          <span class="legend-item"><span class="swatch" style="background:var(--rule-s)"></span>Adaptive Selection (S)</span>
          <span class="legend-item"><span class="swatch" style="background:var(--rule-i)"></span>Agreement (I)</span>
          <span class="legend-item"><span class="swatch" style="background:var(--rule-c)"></span>Cost Only (C)</span>
          <span class="legend-item" id="legend-l" style="opacity:0.45;"><span class="swatch" style="background:var(--rule-l)"></span>Linear Only (L)</span>
        </div>
      </div>
    </div>

    <div id="pane-cells" class="hidden">
      <div class="controls-bar">
        <div class="controls-row">
          <div class="btn-group" id="cell-rule-pills" role="group" aria-label="${t("规则选择", "Select rule")}">
            <span class="group-label">${t("决策规则", "Decision rule")}</span>
            <button type="button" class="pill active" data-rule="S">Adaptive Selection (S)</button>
            <button type="button" class="pill" data-rule="I">Agreement (I)</button>
            <button type="button" class="pill" data-rule="C">Cost Only (C)</button>
            <button type="button" class="pill" data-rule="L">Linear Only (L)</button>
          </div>
          <div class="btn-group" id="cell-nu-pills" role="group" aria-label="${t("热力图噪声切片", "Heatmap noise level")}">
            <span class="group-label">${t("噪声切片", "Noise level")}</span>
            <button type="button" class="pill active" data-nu="1">${t("临界 ν", "Critical ν")}=1.0</button>
            <button type="button" class="pill" data-nu="0.5">${t("过渡 ν", "Transition ν")}=0.5</button>
            <button type="button" class="pill" data-nu="0.005">${t("弱噪声 ν", "Low ν")}=0.005</button>
          </div>
        </div>
      </div>

      <div class="metric-strip" id="cells-summary-strip" style="margin-bottom:14px;"></div>

      <div class="grid-2">
        <div class="panel">
          <div class="panel-title">
            <span>${t("逐格错误次数热力图（每格 n = 500，α = 0.05）", "Errors per condition (n = 500, α = 0.05)")}</span>
            <span class="panel-sub">${t("支持点击或键盘 Tab/Enter 选择", "Click or use Tab and Enter")}</span>
          </div>
          <div class="table-scroll">
            <table class="heatmap" id="cells-table"></table>
          </div>
        </div>
        <div class="panel">
          <div class="panel-title">
            <span>${t("选中条件明细（单格样本量 n = 500）", "Selected condition (n = 500)")}</span>
            <span id="cell-detail-tag" class="panel-sub mono"></span>
          </div>
          <div id="cell-detail-body" style="font-size:13px;color:var(--muted);"></div>
        </div>
      </div>
    </div>

    <details class="method-box">
      <summary>${t("统计口径与边界声明（避免误读）", "How to interpret the results")}</summary>
      <ul style="margin:8px 0 0;padding-left:18px;">
        ${t(`<li>正确率、错误率和不确定率均以<strong>全部试验数</strong>为分母（匹配视图按设计组内 24 或 72 个条件等权汇总）。</li>`, `<li>Rates use all trials. Matched results weight all 24 or 72 conditions in a group equally.</li>`)}
        ${t(`<li>匹配预算读数来自经验操作曲线上的线性插值，因此只展示比例与百分点差，不反推整数次数；配对区间来自 399 次配对 bootstrap。</li>`, `<li>Matched rates use linear interpolation on empirical operating curves. They cannot be converted to exact counts. Intervals use 399 paired bootstrap replicates.</li>`)}
        ${t(`<li>当 95% 配对区间跨过 0 时，页面明确标注“差异尚不明确”，不作单边优劣定论。</li>`, `<li>If the paired 95% interval includes zero, the comparison is inconclusive.</li>`)}
        ${t(`<li>固定阈值视图中的 <span class="mono">α = 0.05</span> 是名义阈值，实测误判比例会随条件变化；全部图表呈现的是有限间距仿真设计平均表现，而非单条样本的置信度或全条件误差上限。</li>`, `<li>The nominal threshold α = 0.05 allows observed error rates to vary by condition. Simulation averages at finite spacing do not measure individual confidence or bound every condition.</li>`)}
      </ul>
    </details>
  `;

  let currentGroup: OperatingGroup = "all";
  let currentBudget = 0.02;
  let showRuleL = false;
  let cellRule: RuleCode = "S";
  let cellNu = 1;
  let selectedCellKey = "pair|0.3|-0.1";

  const callout = container.querySelector<HTMLElement>("#regime-callout")!;
  const cardsEl = container.querySelector<HTMLElement>("#rule-cards")!;
  const svgOp = container.querySelector<SVGSVGElement>("#svg-op")!;
  const legendL = container.querySelector<HTMLElement>("#legend-l")!;
  const paneMatched = container.querySelector<HTMLElement>("#pane-matched")!;
  const paneCells = container.querySelector<HTMLElement>("#pane-cells")!;
  const btnViewMatched = container.querySelector<HTMLButtonElement>("#view-matched")!;
  const btnViewCells = container.querySelector<HTMLButtonElement>("#view-cells")!;
  const cellsSummary = container.querySelector<HTMLElement>("#cells-summary-strip")!;
  const cellsTable = container.querySelector<HTMLTableElement>("#cells-table")!;
  const cellDetailTag = container.querySelector<HTMLElement>("#cell-detail-tag")!;
  const cellDetailBody = container.querySelector<HTMLElement>("#cell-detail-body")!;

  const groupLabels: Record<OperatingGroup, string> = {
    all: t("全部 72 条件 / 36,000 次", "All 72 conditions / 36,000 trials"),
    "nu=1.0": t("临界噪声 ν=1.0 / 12,000 次", "Critical noise ν=1.0 / 12,000 trials"),
    "nu=0.5": t("过渡噪声 ν=0.5 / 12,000 次", "Transition ν=0.5 / 12,000 trials"),
    "nu=0.005": t("弱噪声 ν=0.005 / 12,000 次", "Low noise ν=0.005 / 12,000 trials")
  };

  function renderMatched(): void {
    const m = operData.matched.find((x) => x.group === currentGroup && Math.abs(x.budget - currentBudget) < 1e-9)!;
    const cmpSI = operData.comparisons.find((x) => x.group === currentGroup && Math.abs(x.budget - currentBudget) < 1e-9 && x.ruleB === "I");
    const cmpSC = operData.comparisons.find((x) => x.group === currentGroup && Math.abs(x.budget - currentBudget) < 1e-9 && x.ruleB === "C");
    const bPct = (currentBudget * 100).toFixed(1).replace(/\.0$/, "");
    const verdictSI = classifyComparison(cmpSI);
    const ciTextSI = cmpSI && cmpSI.ciLow !== null && cmpSI.ciHigh !== null
      ? `[${fmtPp(cmpSI.ciLow)}, ${fmtPp(cmpSI.ciHigh)}]`
      : t("无区间", "Unavailable");

    const [style, headline] = {
      s_clearly_higher: ["", t("自适应选择的正确率更高", "Adaptive Selection has a higher correct rate")],
      s_clearly_lower: ["reversal", t("一致性规则的正确率更高", "Agreement has a higher correct rate")],
      uncertain: ["uncertain", t("差异尚不明确，区间包含零", "Inconclusive difference. The interval includes zero")],
      unavailable: ["uncertain", t("此预算超出曲线范围", "Budget outside the observed range")]
    }[verdictSI];
    callout.className = `callout ${style}`;
    callout.innerHTML = `<strong>${headline}</strong> · ${groupLabels[currentGroup]} · ${bPct}% ${t("预算", "budget")}`;
    if (cmpSI && verdictSI !== "unavailable") {
      callout.innerHTML += `<br>S ${fmtPct(m.pCorrectByRule.S)} · I ${fmtPct(m.pCorrectByRule.I)} · S − I = ${fmtPp(cmpSI.difference)} · ${t("95% 配对区间", "95% paired CI")} ${ciTextSI}`;
    }

    const rules: Array<{ key: "S" | "I" | "C"; name: string; color: string; sub: string }> = [
      { key: "S", name: "Adaptive Selection (S)", color: "var(--rule-s)", sub: t("自适应选择 · 配对区间见 I/C 卡", "Paired intervals on cards I and C") },
      {
        key: "I",
        name: "Agreement (I)",
        color: "var(--rule-i)",
        sub: cmpSI && cmpSI.difference !== null ? `S − I: ${fmtPp(cmpSI.difference)} (95% CI: ${fmtPp(cmpSI.ciLow)}, ${fmtPp(cmpSI.ciHigh)})` : t("暂无配对区间", "No paired interval")
      },
      {
        key: "C",
        name: "Cost Only (C)",
        color: "var(--rule-c)",
        sub: cmpSC && cmpSC.difference !== null ? `S − C: ${fmtPp(cmpSC.difference)} (95% CI: ${fmtPp(cmpSC.ciLow)}, ${fmtPp(cmpSC.ciHigh)})` : t("暂无配对区间", "No paired interval")
      }
    ];
    const maxVal = Math.max(...rules.map((r) => m.pCorrectByRule[r.key] ?? -1));

    cardsEl.innerHTML = rules
      .map((r) => {
        const val = m.pCorrectByRule[r.key];
        const isWin = val !== null && Math.abs(val - maxVal) < 1e-12 && verdictSI !== "uncertain";
        return `
          <div class="rule-card ${isWin ? "winner" : ""}">
            <div class="rule-name" style="color:${r.color}">
              <span>${r.name}</span>
              ${isWin ? `<span style="font-size:11px;background:#ecfdf5;padding:2px 7px;border-radius:999px;">${t("当前领先", "Highest rate")}</span>` : ""}
            </div>
            <div class="big-num" style="color:${r.color}">${fmtPct(val)}</div>
            <div class="ci-line">${r.sub}</div>
          </div>
        `;
      })
      .join("");

    const W = 680, H = 280, padL = 52, padR = 20, padT = 18, padB = 38;
    const maxW = 0.08, maxC = 0.65;
    const x = (v: number) => padL + (Math.min(v, maxW) / maxW) * (W - padL - padR);
    const y = (v: number) => H - padB - (Math.min(v, maxC) / maxC) * (H - padT - padB);
    const colors: Record<RuleCode, string> = { S: "#0f766e", I: "#2563eb", C: "#dc2626", L: "#64748b" };
    const ruleList: RuleCode[] = showRuleL ? ["L", "C", "I", "S"] : ["C", "I", "S"];
    legendL.style.opacity = showRuleL ? "1" : "0.4";

    let paths = "";
    for (const rule of ruleList) {
      const pts = operData.curves
        .filter((c) => c.group === currentGroup && c.rule === rule && c.pWrong <= maxW)
        .sort((a, b) => a.pWrong - b.pWrong);
      if (!pts.length) continue;
      const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.pWrong).toFixed(1)},${y(p.pCorrect).toFixed(1)}`).join(" ");
      paths += `<path d="${d}" fill="none" stroke="${colors[rule]}" stroke-width="${rule === "S" ? 3 : 2.2}" ${rule === "L" ? 'stroke-dasharray="5 4"' : ""} />`;
    }

    const xB = x(currentBudget);
    let dots = "";
    for (const r of ["S", "I", "C"] as const) {
      const v = m.pCorrectByRule[r];
      if (v !== null) {
        dots += `<circle cx="${xB.toFixed(1)}" cy="${y(v).toFixed(1)}" r="5.5" fill="${colors[r]}" stroke="#fff" stroke-width="1.6" />`;
      }
    }

    const xTicks = [0, 0.01, 0.02, 0.03, 0.05, 0.08]
      .map((t) => `<line x1="${x(t).toFixed(1)}" y1="${padT}" x2="${x(t).toFixed(1)}" y2="${H - padB}" stroke="#f1f5f9" /><text x="${x(t).toFixed(1)}" y="${H - 17}" font-size="12.5" fill="#64748b" text-anchor="middle">${(t * 100).toFixed(0)}%</text>`)
      .join("");
    const yTicks = [0, 0.2, 0.4, 0.6]
      .map((t) => `<line x1="${padL}" y1="${y(t).toFixed(1)}" x2="${W - padR}" y2="${y(t).toFixed(1)}" stroke="#f1f5f9" /><text x="${padL - 8}" y="${(y(t) + 4).toFixed(1)}" font-size="12.5" fill="#64748b" text-anchor="end">${(t * 100).toFixed(0)}%</text>`)
      .join("");

    svgOp.innerHTML = `
      ${xTicks}${yTicks}
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#cbd5e1" />
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#cbd5e1" />
      <line x1="${xB.toFixed(1)}" y1="${padT}" x2="${xB.toFixed(1)}" y2="${H - padB}" stroke="#0f172a" stroke-dasharray="4 4" stroke-width="1.4" opacity="0.7" />
      <text x="${(xB + 6).toFixed(1)}" y="${padT + 14}" font-size="12.5" font-weight="700" fill="#0f172a">${t("预算 ", "Budget ")}${bPct}%</text>
      ${paths}${dots}
      <text x="${(padL + W - padR) / 2}" y="${H - 2}" font-size="12.5" fill="#475569" text-anchor="middle">${t("误判分支率（占全部试验比例）", "Wrong decisions / all trials")}</text>
    `;
  }

  function renderCells(): void {
    const ruleRows = cellsData.rows.filter((r) => r.rule === cellRule);
    const totN = ruleRows.reduce((s, r) => s + r.n, 0);
    const totC = ruleRows.reduce((s, r) => s + r.correct, 0);
    const totW = ruleRows.reduce((s, r) => s + r.wrong, 0);
    const totA = ruleRows.reduce((s, r) => s + r.abstain, 0);
    const maxW = Math.max(...ruleRows.map((r) => r.wrong));

    cellsSummary.innerHTML = `
      <div class="metric-box"><div class="metric-label">${t("全体汇总", "Overall")} (${cellRule}${t(" 规则 ·", " ·")} α=0.05)</div><div class="metric-val">${totN.toLocaleString()}${t(" 次 (72 格)", " trials (72 cells)")}</div></div>
      <div class="metric-box"><div class="metric-label">${t("正确声明", "Correct")}</div><div class="metric-val" style="color:var(--rule-s)">${totC.toLocaleString()} (${((totC / totN) * 100).toFixed(2)}%)</div></div>
      <div class="metric-box"><div class="metric-label">${t("错误声明", "Wrong")}</div><div class="metric-val" style="color:var(--rule-c)">${totW.toLocaleString()} (${((totW / totN) * 100).toFixed(2)}%)</div></div>
      <div class="metric-box"><div class="metric-label">${t("不确定 (Abstain)", "Abstained")}</div><div class="metric-val">${totA.toLocaleString()} (${((totA / totN) * 100).toFixed(2)}%)</div></div>
      <div class="metric-box"><div class="metric-label">${t("单格最大错误次数", "Most errors in one cell")}</div><div class="metric-val">${maxW} / 500</div></div>
    `;

    const rowKeys: Array<["pair" | "sym3", number]> = [
      ["pair", 0.3], ["pair", 0.15], ["pair", 0.075],
      ["sym3", 0.3], ["sym3", 0.15], ["sym3", 0.075]
    ];
    const positions = [-2, -0.1, 0.1, 2];
    const slice = ruleRows.filter((r) => Math.abs(r.nu - cellNu) < 1e-9);
    const byKey = new Map(slice.map((r) => [`${r.cluster}|${r.z}|${r.position}`, r]));
    if (!byKey.has(selectedCellKey)) selectedCellKey = "pair|0.3|-0.1";

    let html = `<thead><tr><th scope="col">${t("族 × z", "Family × z")}</th>${positions.map((p) => `<th scope="col">pos = ${p > 0 ? `+${p}` : p}</th>`).join("")}</tr></thead><tbody>`;
    for (const [cl, z] of rowKeys) {
      html += `<tr><th scope="row">${cl} · z=${z}</th>`;
      for (const pos of positions) {
        const key = `${cl}|${z}|${pos}`;
        const rec = byKey.get(key)!;
        const ratio = rec.wrong / 35;
        const bg = rec.wrong === 0 ? "#f8fafc" : `rgba(220, 38, 38, ${Math.min(0.65, 0.08 + ratio * 0.55).toFixed(2)})`;
        const fg = ratio > 0.55 ? "#ffffff" : "#0f172a";
        const isSel = key === selectedCellKey;
        html += `<td><button type="button" class="cell-btn${isSel ? " selected" : ""}" data-cell="${key}" aria-pressed="${isSel}" aria-label="${cl} z=${z} pos=${pos}${t(" 错误 ", " errors ")}${rec.wrong}${t(" 次", "")}" style="background:${bg};color:${fg};">${rec.wrong}</button></td>`;
      }
      html += "</tr>";
    }
    html += "</tbody>";
    cellsTable.innerHTML = html;
    cellsTable.querySelectorAll<HTMLButtonElement>("button.cell-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedCellKey = btn.dataset.cell!;
        renderCells();
        const nextBtn = cellsTable.querySelector<HTMLButtonElement>(`button.cell-btn[data-cell="${selectedCellKey}"]`);
        nextBtn?.focus();
      });
    });

    const sel = byKey.get(selectedCellKey)!;
    cellDetailTag.textContent = `${sel.cluster}, z=${sel.z}, ν=${sel.nu}, pos=${sel.position}, rule=${sel.rule}`;
    const declared = sel.correct + sel.wrong;
    const condWrong = declared > 0 ? `${((sel.wrong / declared) * 100).toFixed(2)}%` : t("（分母为零，留空）", "Undefined (no decisions)");
    cellDetailBody.innerHTML = `
      <div class="metric-strip" style="margin-top:0;">
        <div class="metric-box"><div class="metric-label">${t("正确 / 500", "Correct / 500")}</div><div class="metric-val" style="color:var(--rule-s)">${sel.correct} (${((sel.correct / sel.n) * 100).toFixed(1)}%)</div></div>
        <div class="metric-box"><div class="metric-label">${t("错误 / 500", "Wrong / 500")}</div><div class="metric-val" style="color:var(--rule-c)">${sel.wrong} (${((sel.wrong / sel.n) * 100).toFixed(1)}%)</div></div>
        <div class="metric-box"><div class="metric-label">${t("不确定 / 500", "Abstained / 500")}</div><div class="metric-val">${sel.abstain} (${((sel.abstain / sel.n) * 100).toFixed(1)}%)</div></div>
      </div>
      <div style="margin-top:12px;">
        <div>${t("已声明数（正确 + 错误）：", "Decisions (correct + wrong) · ")}<strong class="mono">${declared} / ${sel.n}</strong></div>
        <div>${t("已声明中的误判比例（错误 ÷ 已声明数）：", "Wrong decisions / all decisions · ")}<strong class="mono">${condWrong}</strong></div>
        ${sel.wrongLow !== null && sel.wrongHigh !== null ? `<div>${t("单格错误率 95% 区间：", "95% interval for cell error rate · ")}<span class="mono">[${(sel.wrongLow * 100).toFixed(2)}%, ${(sel.wrongHigh * 100).toFixed(2)}%]</span></div>` : ""}
      </div>
    `;
  }

  btnViewMatched.addEventListener("click", () => {
    btnViewMatched.classList.add("active");
    btnViewCells.classList.remove("active");
    paneMatched.classList.remove("hidden");
    paneCells.classList.add("hidden");
  });
  btnViewCells.addEventListener("click", () => {
    btnViewCells.classList.add("active");
    btnViewMatched.classList.remove("active");
    paneCells.classList.remove("hidden");
    paneMatched.classList.add("hidden");
    renderCells();
  });

  container.querySelectorAll<HTMLButtonElement>("#group-pills [data-group]").forEach((b) => {
    b.addEventListener("click", () => {
      currentGroup = b.dataset.group as OperatingGroup;
      container.querySelectorAll("#group-pills [data-group]").forEach((x) => x.classList.toggle("active", x === b));
      renderMatched();
    });
  });
  container.querySelectorAll<HTMLButtonElement>("#budget-pills [data-budget]").forEach((b) => {
    b.addEventListener("click", () => {
      currentBudget = Number(b.dataset.budget);
      container.querySelectorAll("#budget-pills [data-budget]").forEach((x) => x.classList.toggle("active", x === b));
      renderMatched();
    });
  });
  container.querySelector<HTMLInputElement>("#toggle-l")!.addEventListener("change", (e) => {
    showRuleL = (e.target as HTMLInputElement).checked;
    renderMatched();
  });
  container.querySelectorAll<HTMLButtonElement>("#cell-rule-pills [data-rule]").forEach((b) => {
    b.addEventListener("click", () => {
      cellRule = b.dataset.rule as RuleCode;
      container.querySelectorAll("#cell-rule-pills [data-rule]").forEach((x) => x.classList.toggle("active", x === b));
      renderCells();
    });
  });
  container.querySelectorAll<HTMLButtonElement>("#cell-nu-pills [data-nu]").forEach((b) => {
    b.addEventListener("click", () => {
      cellNu = Number(b.dataset.nu);
      container.querySelectorAll("#cell-nu-pills [data-nu]").forEach((x) => x.classList.toggle("active", x === b));
      renderCells();
    });
  });

  if (state) {
    currentGroup = state.group;
    currentBudget = state.budget;
    cellRule = state.rule;
    cellNu = state.noise;
    selectedCellKey = state.cell;
    showRuleL = state.linear;
    container.querySelector<HTMLInputElement>("#toggle-l")!.checked = showRuleL;
    for (const [attr, value] of Object.entries({group: currentGroup, budget: currentBudget, rule: cellRule, nu: cellNu})) {
      container.querySelectorAll<HTMLElement>(`[data-${attr}]`).forEach(el =>
        el.classList.toggle("active", el.dataset[attr] === String(value)));
    }
    if (state.cellsView) btnViewCells.click();
  }
  renderMatched();
  return () => ({group: currentGroup, budget: currentBudget, linear: showRuleL,
    rule: cellRule, noise: cellNu, cell: selectedCellKey, cellsView: btnViewCells.classList.contains("active")});
}

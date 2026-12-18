import { t } from "./locale";
import { classifyComparison } from "./chapters/chapter2";
import type { BranchSweepData, FreshOperatingData } from "./types";

function scene(step: number, sweep: BranchSweepData, data: FreshOperatingData) {
  if (step < 3) {
    const sc = sweep.scenarios.find(s => s.z === 0.3)!;
    const k = sc.knots[sc.crossingKnotIndex + step - 1];
    const title = {
      A: t("三个频率，只能拟合两个", "Three tones, two slots"),
      tie: t("两种拟合，误差相同", "Both fits tie"),
      B: t("真频率没动，估计值跳了", "The estimate jumps")
    }[k.winner];
    const note = [
      t("两种拟合都想解释同一段信号。此时 A 的误差更小。", "Two fits compete to explain the same signal. A has less error."),
      t("只微调远端信号的强度 λ。现在靠误差选不出赢家。", "Nudge the distant tone’s strength λ. Error alone can no longer pick a winner."),
      t("再加一点，B 胜出。跳变来自模型切换，三个真实频率始终固定。", "One more nudge selects B. The fit switches while all three true frequencies stay fixed.")
    ][step];
    const dots = (["A","B"] as const).map(id => {
      const u = k[id].u[1];
      return `<span class="tour-dot" style="left:${(u+8)/24*100}%;--ink:var(--branch-${id.toLowerCase()})" data-lit="${k.winner === id || k.winner === "tie"}">${id} · ${u.toFixed(2)}</span>`;
    }).join("");
    return `<h2>${title}</h2><p>${note}</p>
      <div class="tour-plot">${t("外侧拟合频率 u · 高亮为最小误差解","Outer fitted frequency u · best fit highlighted")}
      <div class="tour-axis">${dots}</div>
      <code>λ = ${k.lambda.toFixed(10)}<br>RSS(A) − RSS(B) = ${k.deltaRss.toExponential(2)}</code></div>`;
  }

  const group = step === 3 ? "nu=1.0" : "nu=0.005";
  const budget = step === 5 ? 0.05 : 0.02;
  const matches = (x: {group: string; budget: number}) => x.group === group && x.budget === budget;
  const rates = data.matched.find(matches)!.pCorrectByRule;
  const cmp = data.comparisons.find(x => matches(x) && x.ruleA === "S" && x.ruleB === "I")!;
  const title = {
    s_clearly_higher: t("自适应选择领先", "Adaptive Selection leads"),
    s_clearly_lower: t("一致性规则反超", "Agreement takes the lead"),
    uncertain: t("差异尚不明确", "No clear winner"),
    unavailable: t("缺少匹配数据", "No matched comparison")
  }[classifyComparison(cmp)];
  const note = [
    t("有噪声时，规则可以选 A、选 B 或拒答。限制误报后，谁答对得更多？", "With noise, each rule can pick A, B or abstain. Under the same error limit, which gets more right?"),
    t("保持 2% 的误报预算，只降低噪声。两种规则的排名反转了。", "Keep the 2% error budget and lower the noise. The ranking reverses."),
    t("放宽到 5%。正确率之差的区间包含零，无法断定哪条规则更好。", "Allow 5% error. The interval for the gap includes zero, so the data cannot settle the ranking.")
  ][step-3];
  const bars = (["S","I"] as const).map(id => {
    const value = rates[id];
    const pct = value === null ? "—" : (100*value).toFixed(2)+"%";
    return `<div class="tour-bar"><b>${id} · ${id==="S" ? t("自适应选择","Adaptive Selection") : t("一致性规则","Agreement")}</b> ${pct}
      <div><div style="width:${value===null?"0":pct};background:var(--rule-${id.toLowerCase()})"></div></div></div>`;
  }).join("");
  const pp = (v:number|null) => v===null ? "—" : (100*v).toFixed(2);
  return `<h2>${title}</h2><p>${note}</p><div class="tour-plot">
    ν = ${group.slice(3)} · ${t("误报预算","Error budget")} ${budget*100}%<br>${t("全部试验中的正确率","Correct across all trials")}
    ${bars}S − I · ${t("95% 配对区间","Paired 95% CI")}<br>
    <code>[${pp(cmp.ciLow)}, ${pp(cmp.ciHigh)}] ${t("个百分点","pp")}</code></div>`;
}

export function mountTour(app: HTMLElement, sweep: BranchSweepData, data: FreshOperatingData) {
  const dialog = document.createElement("dialog");
  dialog.id = "tour";
  dialog.setAttribute("aria-label", t("实验导览","Guided tour"));
  dialog.innerHTML = `<div class="tour-row"><span>Signal Detective　<b></b></span>
    <button id="tour-close">${t("退出","Exit")} ×</button></div>
    <progress max="6"></progress><section aria-live="polite"></section>
    <div class="tour-row"><button id="tour-prev">${t("上一步","Back")}</button>
    <button id="tour-toggle" autofocus></button><button id="tour-next">${t("下一步","Next")}</button></div>`;
  app.append(dialog);
  const button = (id:string) => dialog.querySelector<HTMLButtonElement>("#tour-"+id)!;
  const toggle = button("toggle");
  const duration = 5000;
  let step = 0, remaining = duration, deadline = 0;
  let timer: number | undefined;

  function pause() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    remaining = Math.max(0, deadline - performance.now());
    toggle.textContent = t("继续","Resume");
  }
  function play() {
    deadline = performance.now() + remaining;
    toggle.textContent = t("暂停","Pause");
    timer = window.setTimeout(() => {
      if (step < 5) show(step+1, true);
      else {
        pause();
        remaining = 0;
        toggle.textContent = t("重播","Replay");
      }
    }, remaining);
  }
  function show(index:number, autoplay = false) {
    if (index < 0 || index > 5) return;
    pause();
    step = index;
    remaining = duration;
    dialog.querySelector("b")!.textContent = (step+1)+" / 6";
    dialog.querySelector("progress")!.value = step+1;
    dialog.querySelector("section")!.innerHTML = scene(step, sweep, data);
    button("prev").disabled = step === 0;
    button("next").disabled = step === 5;
    toggle.textContent = t("继续","Resume");
    if (autoplay) play();
  }
  const visibility = () => { if (document.hidden) pause(); };
  app.querySelector("#tour-start")!.addEventListener("click", () => {
    show(0, true);
    dialog.showModal();
    document.addEventListener("visibilitychange", visibility);
  });
  dialog.onclose = () => {
    pause();
    document.removeEventListener("visibilitychange", visibility);
  };
  button("close").onclick = () => dialog.close();
  button("prev").onclick = () => show(step-1);
  button("next").onclick = () => show(step+1);
  toggle.onclick = () => {
    if (timer !== undefined) pause();
    else if (remaining === 0 && step === 5) show(0, true);
    else play();
  };
  dialog.onkeydown = e => {
    if (e.key === "ArrowLeft") show(step-1);
    if (e.key === "ArrowRight") show(step+1);
  };
}

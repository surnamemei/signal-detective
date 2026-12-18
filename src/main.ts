import { mountTour } from "./tour";
import { switchLocale, t } from "./locale";
import "./styles.css";
import branchDataJson from "../data/branch-sweep.v1.json";
import cellsDataJson from "../data/fresh-cells.v1.json";
import operDataJson from "../data/fresh-operating.v1.json";
import manifestJson from "../data/manifest.v1.json";
import { mountChapter1 } from "./chapters/chapter1";
import { mountChapter2 } from "./chapters/chapter2";
import type { BranchSweepData, FreshCellsData, FreshOperatingData, ManifestData } from "./types";

const branchData = branchDataJson as unknown as BranchSweepData;
const cellsData = cellsDataJson as unknown as FreshCellsData;
const operData = operDataJson as unknown as FreshOperatingData;
const manifest = manifestJson as unknown as ManifestData;

const app = document.querySelector<HTMLElement>("#app")!;
function waveArt() {
  const paths = Array.from({length: 19}, (_, j) => {
    const points = Array.from({length: 241}, (_, i) => {
      const x = i * 2;
      const envelope = Math.sin(Math.PI * i / 240) ** 2;
      const y = 84 + (j - 9) * 2 + 63 * envelope * Math.sin(x / 30 + j * 0.18);
      return `${x},${y.toFixed(2)}`;
    });
    return `<polyline points="${points.join(" ")}" stroke="${j < 10 ? "#50e4ce" : "#8dafff"}" opacity="${0.42 + j / 40}"/>`;
  });
  return `<svg aria-hidden="true" viewBox="0 0 480 168" fill="none">${paths.join("")}</svg>`;
}

function render(first?: Parameters<typeof mountChapter1>[2], second?: Parameters<typeof mountChapter2>[3]) {
  document.documentElement.lang = t("zh-CN", "en");
  document.title = "Signal Detective · " + t("何时可以相信信号估计？", "When should you trust a signal?");
  app.innerHTML = `
  <div class="container">
    <header class="hero">
      <div class="mast"><span>Signals, Computed <b>/</b> V1.3</span>
        <button id="locale" lang="${t("en","zh-CN")}">${t("English","中文")}</button>
      </div>
      <div class="hero-copy">
        <h1>Signal Detective</h1>
        <p>${t("三个频率，只能拟合两个。你会相信哪一个结果？","Fit two tones to a three-tone signal. Which result can you trust?")}</p>
        <button id="tour-start" aria-haspopup="dialog">▶　${t("30 秒看懂实验","Take the 30-second tour")}</button>
      </div>
      <div class="waves">${waveArt()}</div>
      <nav class="chapter-nav">
        <a href="#ch1">01　${t("分支切换","Branch switching")}</a>
        <a href="#ch2">02　${t("何时拒答","When to abstain")}</a>
        <a href="#provenance">${t("数据与复现","Data & methods")} ↓</a>
      </nav>
    </header>
    <section class="chapter" id="ch1"></section>
    <section class="chapter" id="ch2"></section>

    <footer id="provenance">
      <div>
        <strong>${t("数据归属与复现","Data & reproduction")}</strong> · Author: ${manifest.attribution.author}
        (<a href="${manifest.attribution.orcid}" target="_blank" rel="noopener">ORCID</a>)
        · Code: ${manifest.attribution.codeLicense} · Data &amp; Figures: ${manifest.attribution.dataLicense}
      </div>
      <div>
        ${manifest.upstreams
          .map((u) => `<a href="${u.url}" target="_blank" rel="noopener">${u.name} (${u.tag}, commit ${u.commit.slice(0, 8)})</a>`)
          .join(" · ")}
      </div>
      <div>${t("第二章使用 36,000 次独立验证试验。原始 196,000 次试验归档见统计仓库。","Chapter 2 uses 36,000 independent validation trials. The statistical repository archives the original 196,000 trials.")} <a href="https://github.com/surnamemei/signal-detective">GitHub ↗</a></div>
      <div><a href="https://surnamemei.github.io/groundinglab/series/?lang=${t("zh","en")}">Reliability at the Limits ↗</a> · <a href="https://surnamemei.github.io/groundinglab/?lang=${t("zh","en")}#reg1/qwen/all/1/0">GroundingLab ↗</a></div>
    </footer>
  </div>
`;

  const snapshot1 = mountChapter1(app.querySelector<HTMLElement>("#ch1")!, branchData, first);
  const snapshot2 = mountChapter2(app.querySelector<HTMLElement>("#ch2")!, operData, cellsData, second);
  mountTour(app, branchData, operData);

  const zoom = document.createElement("dialog");
  zoom.className = "chart-zoom";
  zoom.setAttribute("aria-labelledby", "zoom-title");
  zoom.innerHTML = `<header><strong id="zoom-title"></strong><button class="pill">${t("关闭","Close")}</button></header>
    <div class="table-scroll" tabindex="0"></div>`;
  document.body.append(zoom);
  zoom.querySelector("button")!.onclick = () => zoom.close();
  for (const svg of app.querySelectorAll<SVGSVGElement>("svg.chart")) {
    const button = document.createElement("button");
    button.className = "pill zoom-button";
    button.textContent = t("放大图表", "Enlarge chart");
    const title = svg.getAttribute("aria-label") || t("图表","Chart");
    button.setAttribute("aria-label", t("放大","Enlarge ") + title);
    button.onclick = () => {
      const play = app.querySelector<HTMLButtonElement>('#btn-play[aria-pressed="true"]');
      play?.click();
      zoom.querySelector("strong")!.textContent = title;
      const copy = svg.cloneNode(true) as SVGSVGElement;
      copy.removeAttribute("id");
      const pane = zoom.querySelector<HTMLElement>(".table-scroll")!;
      pane.replaceChildren(copy);
      zoom.showModal();
      pane.scrollLeft = (pane.scrollWidth - pane.clientWidth) / 2;
    };
    svg.after(button);
  }
  app.querySelector("#locale")!.addEventListener("click", () => {
    const open = Array.from(app.querySelectorAll("details"), d => d.open);
    zoom.remove();
    switchLocale();
    render(snapshot1(), snapshot2());
    app.querySelectorAll("details").forEach((d, i) => d.open = open[i]);
    app.querySelector<HTMLButtonElement>("#locale")!.focus({preventScroll: true});
  });
}
render();

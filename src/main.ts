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
app.innerHTML = `
  <div class="container">
    <header class="hero">
      <div class="eyebrow">Signals, Computed · V1.1 Interactive Lab</div>
      <h1>Signal Detective — When should you trust a signal?</h1>
      <p class="subtitle">
        三个频率只拟合两个，结果会怎样？拖动滑块看分支切换，再探索算法何时该说“不确定”。
      </p>
      <nav class="chapter-nav" aria-label="章节导航">
        <a href="#ch1">第一章 · 消失的第三个频率</a>
        <a href="#ch2">第二章 · 算法何时应该说“不确定”</a>
        <a href="#provenance">数据来源与复现</a>
      </nav>
    </header>

    <section class="chapter" id="ch1"></section>
    <section class="chapter" id="ch2"></section>

    <footer id="provenance">
      <div>
        <strong>数据归属与复现</strong> · Author: ${manifest.attribution.author}
        (<a href="${manifest.attribution.orcid}" target="_blank" rel="noopener">ORCID</a>)
        · Code: ${manifest.attribution.codeLicense} · Data &amp; Figures: ${manifest.attribution.dataLicense}
      </div>
      <div>
        ${manifest.upstreams
          .map((u) => `<a href="${u.url}" target="_blank" rel="noopener">${u.name} (${u.tag}, commit ${u.commit.slice(0, 8)})</a>`)
          .join(" · ")}
      </div>
      <div>原始 196,000 次试验归档仍保留于统计仓库发布版；本页第二章仅汇总 36,000 次独立 <span class="mono">fresh</span> 验证集。</div>
    </footer>
  </div>
`;

mountChapter1(app.querySelector<HTMLElement>("#ch1")!, branchData);
mountChapter2(app.querySelector<HTMLElement>("#ch2")!, operData, cellsData);

const zoom = document.createElement("dialog");
zoom.className = "chart-zoom";
zoom.setAttribute("aria-labelledby", "zoom-title");
zoom.innerHTML = `<header><strong id="zoom-title"></strong><button class="pill">关闭</button></header>
  <div class="table-scroll" tabindex="0"></div>`;
document.body.append(zoom);
zoom.querySelector("button")!.onclick = () => zoom.close();
for (const svg of app.querySelectorAll<SVGSVGElement>("svg.chart")) {
  const button = document.createElement("button");
  button.className = "pill zoom-button";
  button.textContent = "放大图表";
  const title = svg.getAttribute("aria-label") || "图表";
  button.setAttribute("aria-label", "放大" + title);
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

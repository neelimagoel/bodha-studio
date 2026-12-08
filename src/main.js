const fontUrl = new URL("https://googleapis.com");
fontUrl.hostname = "fonts." + fontUrl.hostname;
fontUrl.pathname = "/css2";
fontUrl.searchParams.set("family", "Nunito:wght@500;600;700;800");
fontUrl.searchParams.set("display", "swap");
const fontLink = document.createElement("link");
fontLink.rel = "stylesheet";
fontLink.href = fontUrl.toString();
document.head.appendChild(fontLink);

import { state } from "./state.js";
import { renderMap, updateTransform } from "./mapRenderer.js";
import { renderInspector } from "./inspectorRenderer.js";
import { renderUxMap, renderUxInspector } from "./uxMapRenderer.js";
import { initGuideBot } from "./guideBot.js";
import { openFulcrumStudio } from "./fulcrumStudio.js";


async function init() {
   const [meta, leftPillars, rightPillars, connections, enginesData, uxData, guideData] = await Promise.all([
    fetch("./data/glossary.json").then(r => r.json()),
    fetch("./data/pillars-left.json").then(r => r.json()),
    fetch("./data/pillars-right.json").then(r => r.json()),
    fetch("./data/connections.json").then(r => r.json()),
    fetch("./data/engines.json").then(r => r.json()).catch(() => null),
    fetch("./data/ux-tenets.json").then(r => r.json()).catch(() => null),
    fetch("./data/guide.json").then(r => r.json()).catch(() => null)
  ]);


  const pillars = [...leftPillars, ...rightPillars];
  const svg = document.getElementById("map");
  const vp = document.getElementById("viewportGroup");
  const drawer = document.getElementById("drawer");
  const backdrop = document.getElementById("modalBackdrop");
  const modalBox = document.getElementById("modalContent");

  // Two-Zone Navigation Elements
  const modeCurriculumBtn = document.getElementById("modeCurriculum");
  const modeUxBtn = document.getElementById("modeUx");
  const curriculumTabs = document.getElementById("curriculumTabs");
  const curriculumFilters = document.getElementById("curriculumFilters");

  const callbacks = {
    connections,
    onSelectNode(subId, pillarId) {
      state.selectedId = subId;
      state.focusedPillar = pillarId;
      state.deepDiveOpen = false;
      state.activeGlossTerm = null;
      refresh();
    },
    onOpenGlossary(highlightTerm = "") {
      renderGlossaryModal(highlightTerm);
      backdrop.classList.add("open");
    }
  };

  function setViewMode(mode) {
    state.viewMode = mode;
    const isUx = mode === "ux";

    modeCurriculumBtn?.classList.toggle("active", !isUx);
    modeUxBtn?.classList.toggle("active", isUx);

    // Hide curriculum-only horizon tabs & filters when viewing the UX Logic Map
    if (curriculumTabs) curriculumTabs.style.display = isUx ? "none" : "flex";
    if (curriculumFilters) curriculumFilters.style.display = isUx ? "none" : "flex";

    state.tx = 0;
    state.ty = 0;
    state.scale = 1;
    updateTransform(vp);
    refresh();
  }

  function refresh() {
    if (state.viewMode === "ux") {
      if (!uxData) {
        drawer.innerHTML = `<div style="padding:18px;"><h3>Could not load ux-tenets.json</h3><p>Check that data/ux-tenets.json is saved and valid JSON.</p></div>`;
        return;
      }
      renderUxMap(vp, uxData, (tenetId) => {
        state.selectedTenetId = tenetId;
        refresh();
      });
      renderUxInspector(drawer, uxData);
    } else {
      renderMap(vp, pillars, connections, callbacks.onSelectNode);
      renderInspector(drawer, pillars, meta, callbacks);
    }
  }

  function renderGlossaryModal(highlightTerm = "") {
    modalBox.innerHTML = `
      <div class="modal-head">
        <div><div class="eyebrow">Plain-English Dictionary</div><h2>📖 Math & History Glossary</h2></div>
        <button class="close-modal" id="closeModalBtn">✕</button>
      </div>
      <input type="text" class="gloss-search" id="glossSearch" placeholder="Search any term (e.g., Shunya, Fulcrum, Subitizing, Parabola)..." />
      <div id="glossList"></div>
    `;
    const list = document.getElementById("glossList");
    const renderList = (q = "") => {
      const termQ = q.trim().toLowerCase();
      list.innerHTML = Object.entries(meta.glossary)
        .filter(([k, v]) => !termQ || k.toLowerCase().includes(termQ) || v.toLowerCase().includes(termQ))
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([k, v]) => `<div class="gloss-item ${k === highlightTerm ? "highlight" : ""}"><strong>${k}</strong><span>${v}</span></div>`)
        .join("");
    };
    renderList();
    document.getElementById("glossSearch").oninput = e => renderList(e.target.value);
    document.getElementById("closeModalBtn").onclick = () => backdrop.classList.remove("open");
  }

  function renderWhyModal() {
    modalBox.innerHTML = `
      <div class="modal-head">
        <div><div class="eyebrow">Our Purpose & Philosophy</div><h2>Math Isn't Obedience—It's Human Rebellion</h2></div>
        <button class="close-modal" id="closeModalBtn">✕</button>
      </div>
      <p style="font-size:14px;line-height:1.65;color:#F8FAFC;">
        Students who struggle with or hate math aren't failing—they are exposing blind spots in traditional teaching.
        <strong>Bodha</strong> replaces speed anxiety, grade shame, and English reading barriers with tactile visual physics and the true human stories of rule-breakers who invented mathematics.
      </p>
      <div class="modal-grid">
        <div class="card"><h4>1. Zero Age or Grade Shame</h4><p>No "Grade 1" or "remedial" tags. A 17-year-old and an 8-year-old use the exact same respectful studio—scaling from <em>Making 10</em> all the way to <em>NCERT, SAT/ACT, and JEE</em>.</p></div>
        <div class="card"><h4>2. Physics First, Text-Free Play</h4><p>In our deployed engines, numbers behave like real objects (scales, grids, elastic bars) with <strong>zero upfront instructions</strong>—eliminating red X's, lecturing bots, and reading anxiety.</p></div>
        <div class="card"><h4>3. Concept-First English Vocabulary</h4><p>Built for non-native English learners: students <em>feel</em> the math first, then unlock 1-to-3 word visual labels anchored directly to the shapes—turning English math terms into effortless name tags.</p></div>
        <div class="card"><h4>4. Rebellion Stories as Rewards</h4><p>After discovering a rule, learners unlock its human origin (<em>Shunya</em>, <em>Al-Khwarizmi</em>) and Rebel Archetype (<strong>⚡ Lazy</strong>, <strong>🔥 Rule-Breaker</strong>, <strong>🛠️ Street</strong>, <strong>🌌 Reality Hacker</strong>).</p></div>
      </div>
    `;
    backdrop.classList.add("open");
    document.getElementById("closeModalBtn").onclick = () => backdrop.classList.remove("open");
  }

  function renderEnginesModal() {
    if (!enginesData) {
      alert("Could not load data/engines.json. Please verify the file exists.");
      return;
    }
    modalBox.innerHTML = `
      <div class="modal-head">
        <div><div class="eyebrow">Architecture & Physics Primitives</div><h2>🧩 ${enginesData.title}</h2></div>
        <button class="close-modal" id="closeModalBtn">✕</button>
      </div>
      <p style="font-size:14px;line-height:1.65;color:#F8FAFC;">
        ${enginesData.subtitle}
      </p>
      <div class="modal-grid">
        ${enginesData.engines.map((eng, i) => `
          <div class="card" style="border-left: 4px solid ${eng.accent};">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
              <h4 style="margin:0;">${i + 1}. ${eng.name}</h4>
              <code style="font-size:11px;opacity:0.8;">${eng.id}</code>
            </div>
            <p style="margin:0 0 6px;">${eng.metaphor}</p>
            <p style="margin:0;font-size:12px;opacity:0.8;"><strong>Rungs:</strong> ${eng.examples.join(" • ")}</p>
          </div>
        `).join("")}
      </div>
    `;
    backdrop.classList.add("open");
    document.getElementById("closeModalBtn").onclick = () => backdrop.classList.remove("open");
  }

  // Wire Mode Switcher
  modeCurriculumBtn?.addEventListener("click", () => setViewMode("curriculum"));
  modeUxBtn?.addEventListener("click", () => setViewMode("ux"));

  // Wire Floating Canvas Controls
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.level = Number(btn.dataset.level);
      state.tabName = btn.textContent.trim();
      state.selectedId = null;
      state.focusedPillar = null;
      state.activeGlossTerm = null;
      refresh();
    };
  });

  document.getElementById("archetypeFilter").onchange = e => { state.archetype = e.target.value; refresh(); };
  document.getElementById("btnConnections").onclick = e => { state.showConnections = !state.showConnections; e.target.classList.toggle("active", state.showConnections); refresh(); };
  document.getElementById("btnReset").onclick = () => { state.tx = 0; state.ty = 0; state.scale = 1; updateTransform(vp); };

  // Wire Global Reference Modals
  document.getElementById("btnEngines").onclick = () => renderEnginesModal();
  document.getElementById("btnGlossary").onclick = () => callbacks.onOpenGlossary();
  document.getElementById("btnWhy").onclick = () => renderWhyModal();
  backdrop.onclick = e => { if (e.target === backdrop) backdrop.classList.remove("open"); };

  // Pan & Zoom
  let isPanning = false, startX = 0, startY = 0;
  svg.addEventListener("pointerdown", e => {
    if (e.target.closest(".topic-group") || e.target.closest(".parent-group")) return;
    isPanning = true; startX = e.clientX - state.tx; startY = e.clientY - state.ty; svg.classList.add("panning");
  });
  window.addEventListener("pointermove", e => { if (!isPanning) return; state.tx = e.clientX - startX; state.ty = e.clientY - startY; updateTransform(vp); });
  window.addEventListener("pointerup", () => { isPanning = false; svg.classList.remove("panning"); });
  svg.addEventListener("wheel", e => {
    e.preventDefault();
    state.scale = Math.min(2.2, Math.max(0.65, state.scale * (e.deltaY < 0 ? 1.08 : 0.92)));
    updateTransform(vp);
  }, { passive: false });

    initGuideBot(guideData, {
    setViewMode,
    setLevel(lvl) {
      const btn = document.querySelector(`.tab-btn[data-level="${lvl}"]`);
      if (btn) btn.click();
    },
    selectNode(subId, pillarId) {
      callbacks.onSelectNode(subId, pillarId);
    },
    launchFulcrum(rungId) {
      openFulcrumStudio(modalBox, backdrop, `./data/${rungId}.json`);
    },
    openModal(target) {
      if (target === "engines") renderEnginesModal();
      else if (target === "why") renderWhyModal();
      else callbacks.onOpenGlossary();
    }
  });


  refresh();
}

init();

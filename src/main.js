import { state } from "./state.js";
import { renderMap, updateTransform } from "./mapRenderer.js";
import { renderInspector } from "./inspectorRenderer.js";

async function init() {
  const [meta, leftPillars, rightPillars, connections] = await Promise.all([
    fetch("./data/glossary.json").then(r => r.json()),
    fetch("./data/pillars-left.json").then(r => r.json()),
    fetch("./data/pillars-right.json").then(r => r.json()),
    fetch("./data/connections.json").then(r => r.json())
  ]);

  const pillars = [...leftPillars, ...rightPillars];
  const svg = document.getElementById("map");
  const vp = document.getElementById("viewportGroup");
  const drawer = document.getElementById("drawer");
  const backdrop = document.getElementById("modalBackdrop");
  const modalBox = document.getElementById("modalContent");

  const callbacks = {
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

  function refresh() {
    renderMap(vp, pillars, connections, callbacks.onSelectNode);
    renderInspector(drawer, pillars, meta, callbacks);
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
        <strong>Bodha</strong> replaces speed anxiety, grade shame, and condescending AI lecturing with tactile visual physics and the true human stories of rule-breakers who invented mathematics.
      </p>
      <div class="modal-grid">
        <div class="card"><h4>1. Zero Age or Grade Shame</h4><p>No "Grade 1" or "remedial" tags. A 17-year-old and an 8-year-old use the exact same respectful studio—scaling from <em>Making 10</em> all the way to <em>NCERT, SAT/ACT, and JEE</em>.</p></div>
        <div class="card"><h4>2. Tactile Physics Over Judgment</h4><p>Numbers behave like real objects (balance scales, spatial grids, elastic bars) that respond honestly to every move—eliminating red X's and patronizing chat bots.</p></div>
        <div class="card"><h4>3. Every Concept Has a Rebellion Story</h4><p>From ancient Indian astronomers turning empty sky (<em>shunya</em>) into Zero to gamblers inventing probability, learners see <em>why</em> humans broke old rules to create math.</p></div>
        <div class="card"><h4>4. The 4 Rebel Archetypes</h4><p><strong>⚡ Lazy Rebels</strong> (shortcuts) • <strong>🔥 Rule-Breakers</strong> (defying "impossible") • <strong>🛠️ Street Rebels</strong> (markets & builders) • <strong>🌌 Reality Hackers</strong> (questioning old truths).</p></div>
      </div>
    `;
    backdrop.classList.add("open");
    document.getElementById("closeModalBtn").onclick = () => backdrop.classList.remove("open");
  }

  // Wire Topbar Controls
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
  document.getElementById("btnGlossary").onclick = () => callbacks.onOpenGlossary();
  document.getElementById("btnWhy").onclick = () => renderWhyModal();
  document.getElementById("btnReset").onclick = () => { state.tx = 0; state.ty = 0; state.scale = 1; updateTransform(vp); };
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

  refresh();
}

init();

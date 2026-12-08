import { state } from "./state.js";
import { openFulcrumStudio } from "./fulcrumStudio.js";

const FULCRUM_RUNGS = new Set(Array.of("4.1", "4.2", "4.3", "4.4", "4.5"));

function linkify(text, glossary) {
  let result = text;
  const terms = Object.keys(glossary).sort((a, b) => b.length - a.length);
  terms.forEach(term => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b(${escaped})\\b`, "gi");
    result = result.replace(regex, m => `<button type="button" class="gloss-link" data-term="${term}">${m}</button>`);
  });
  return result;
}

function renderPopup(glossary) {
  if (!state.activeGlossTerm || !glossary[state.activeGlossTerm]) return "";
  const term = state.activeGlossTerm;
  return `
    <div class="gloss-popup">
      <div class="gloss-popup-head">
        <span class="gloss-popup-title">📖 ${term}</span>
        <button type="button" class="gloss-close" id="closeGlossPopup">✕</button>
      </div>
      <p>${glossary[term]}</p>
      <button type="button" class="gloss-all-btn" id="openFullGlossFromPopup">Browse full Glossary →</button>
    </div>
  `;
}

const MT = "https://st-andrews.ac.uk";
const BR = "https://britannica.com";

const EXACT_SOURCES = {
  "MacTutor: Counting & Early Number Systems": `${MT}/HistTopics/Counting/`,
  "Britannica: Rhind Mathematical Papyrus": `${BR}/topic/Rhind-papyrus`,
  "MacTutor: Indian Numerals & Astronomy": `${MT}/HistTopics/Indian_numerals/`,
  "Britannica: History of the Abacus": `${BR}/technology/abacus-calculating-device`,
  "Britannica: Origin of Zero in India": `${BR}/science/zero-mathematics`,
  "MacTutor: Brahmagupta's Rules": `${MT}/Biographies/Brahmagupta/`,
  "MacTutor: Pythagoras & Irrationals": `${MT}/HistTopics/Pythagoras_theorem/`,
  "MacTutor: Complex Numbers": `${MT}/HistTopics/Quadratic_etc_equations/`,
  "MacTutor: Egyptian Fractions": `${MT}/HistTopics/Egyptian_numerals/`,
  "Britannica: Musical Proportions": `${BR}/art/tuning-and-temperament`,
  "MacTutor: Babylonian Weights & Measures": `${MT}/HistTopics/Babylonian_mathematics/`,
  "Britannica: Linear Perspective in Art": `${BR}/art/linear-perspective`,
  "Britannica: Percentage": `${BR}/science/percentage`,
  "MacTutor: History of Probability": `${MT}/HistTopics/Probability/`,
  "MacTutor: Madhava of Sangamagrama": `${MT}/Biographies/Madhava/`,
  "MacTutor: Robert Recorde": `${MT}/Biographies/Recorde/`,
  "MacTutor: Al-Khwarizmi": `${MT}/Biographies/Al-Khwarizmi/`,
  "Britannica: History of Algebra": `${BR}/science/algebra`,
  "MacTutor: François Viète": `${MT}/Biographies/Viete/`,
  "MacTutor: Thomas Harriot": `${MT}/Biographies/Harriot/`,
  "MacTutor: Nine Chapters on the Mathematical Art": `${MT}/HistTopics/Nine_chapters/`,
  "Britannica: Linear Programming": `${BR}/science/linear-programming`,
  "MacTutor: Babylonian Numerals & 360°": `${MT}/HistTopics/Babylonian_numerals/`,
  "MacTutor: Queen Dido's Problem": `${MT}/HistTopics/Isoperimetric_problem/`,
  "Britannica: Islamic Geometric Patterns": `${BR}/art/Islamic-arts/Geometric-patterns`,
  "MacTutor: Thales of Miletus": `${MT}/Biographies/Thales/`,
  "MacTutor: Baudhayana & Shulba Sutras": `${MT}/Biographies/Baudhayana/`,
  "MacTutor: Trigonometric Functions & Aryabhata": `${MT}/HistTopics/Trigonometric_functions/`,
  "MacTutor: János Bolyai": `${MT}/Biographies/Bolyai/`,
  "Britannica: Arithmetic & Arrays": `${BR}/science/arithmetic`,
  "MacTutor: Babylonian Mathematics": `${MT}/HistTopics/Babylonian_mathematics/`,
  "Britannica: Distributive Law": `${BR}/science/distributive-law`,
  "MacTutor: Egyptian Geometry": `${MT}/HistTopics/Egyptian_mathematics/`,
  "MacTutor: Eratosthenes of Cyrene": `${MT}/Biographies/Eratosthenes/`,
  "Britannica: Exponential Growth": `${BR}/science/exponential-function`,
  "MacTutor: Pingala & Indian Combinatorics": `${MT}/Biographies/Pingala/`,
  "Britannica: Figurate Numbers": `${BR}/science/figurate-number`,
  "MacTutor: René Descartes": `${MT}/Biographies/Descartes/`,
  "MacTutor: Leonhard Euler": `${MT}/Biographies/Euler/`,
  "MacTutor: Galileo Galilei": `${MT}/Biographies/Galileo/`,
  "Britannica: Parabola & Projectile Motion": `${BR}/science/parabola`,
  "MacTutor: History of Calculus": `${MT}/HistTopics/The_rise_of_calculus/`
};

function formatUrl(source) {
  if (!source) return "#";
  if (EXACT_SOURCES[source.label]) return EXACT_SOURCES[source.label];
  if (source.url && source.url.startsWith("http")) return source.url;
  return `${MT}/`;
}

export function renderInspector(drawer, pillars, meta, callbacks) {
  const { glossary, archetypes, tabs } = meta;
  const popupHtml = renderPopup(glossary);

  // Case 1: Specific Subtopic Selected
  if (state.selectedId) {
    let foundPillar, foundSub;
    for (const p of pillars) {
      const s = p.subs.find(x => x.id === state.selectedId);
      if (s) { foundPillar = p; foundSub = s; break; }
    }
    if (!foundSub) return;
    const arch = archetypes[foundSub.archetype];

    drawer.innerHTML = `
      <div class="eyebrow">Concept Inspection</div>
      ${popupHtml}
      <div class="pill-row">
        <span class="badge" style="background:${foundPillar.color}28;color:${foundPillar.color};border:1px solid ${foundPillar.color}77;">${foundPillar.title}</span>
        <span class="badge" style="background:${arch.color}28;color:${arch.color};border:1px solid ${arch.color}77;">${arch.label}</span>
      </div>
      <h2>${foundSub.name}</h2>
      <div class="card">
        <h4>The Rebellion Origin Story</h4>
        <div class="story-heading">${foundSub.storyTitle}</div>
        <p>${linkify(foundSub.story, glossary)}</p>
        <button type="button" class="more-btn" id="toggleDeepDive">${state.deepDiveOpen ? "Hide Historical Context ↑" : "More & Historical Source ↓"}</button>
        <div class="deep-dive ${state.deepDiveOpen ? "open" : ""}">
          <p>${linkify(foundSub.deepDive, glossary)}</p>
          <a class="source-link" href="${formatUrl(foundSub.source)}" target="_blank" rel="noopener">↗ Read Source: ${foundSub.source.label}</a>
        </div>
      </div>
      <div class="card">
        <h4>Tactile Interaction Physics</h4>
        <p>${linkify(foundSub.mech, glossary)}</p>
      </div>
      <div class="card leads-card">
        <h4>Where This Leads</h4>
        <p>${linkify(foundSub.hook, glossary)}</p>
        <div class="exam-tags">${foundSub.tags.map(t => `<span class="exam-tag">${t}</span>`).join("")}</div>
      </div>
    `;
    document.getElementById("toggleDeepDive").onclick = () => {
      state.deepDiveOpen = !state.deepDiveOpen;
      renderInspector(drawer, pillars, meta, callbacks);
    };

  // Case 2: Parent Pillar Selected
  } else if (state.focusedPillar) {
    const p = pillars.find(x => x.id === state.focusedPillar);
    const visibleSubs = p.subs.filter(s => s.minLevel <= state.level);

    drawer.innerHTML = `
      <div class="eyebrow">Pillar Overview</div>
      ${popupHtml}
      <div class="pill-row"><span class="badge" style="background:${p.color}28;color:${p.color};border:1px solid ${p.color}77;">${p.num}</span></div>
      <h2>${p.title}</h2>
      <div class="card"><h4>Core Intuition (The Big Picture)</h4><p>${linkify(p.intuition, glossary)}</p></div>
      <div class="card leads-card"><h4>Where This Leads</h4><p>${linkify(p.leadsTo, glossary)}</p></div>
      <div class="eyebrow" style="margin-top:16px;">Concepts in This Pillar (${visibleSubs.length})</div>
      ${visibleSubs.map(s => `<button type="button" class="sub-link-btn" data-sub="${s.id}"><span>${s.name}</span><span style="color:${archetypes[s.archetype].color};">${archetypes[s.archetype].label.split(" ").at(0)}</span></button>`).join("")}
    `;
    drawer.querySelectorAll(".sub-link-btn").forEach(btn => {
      btn.onclick = () => callbacks.onSelectNode(btn.dataset.sub, p.id);
    });

  // Case 3: Nothing Selected (Show Active Tab Overview)
  } else {
    const info = tabs[state.tabName] || tabs["Basic Foundations"];
    drawer.innerHTML = `
      <div class="eyebrow">Horizon Overview</div>
      ${popupHtml}
      <div class="pill-row"><span class="badge" style="background:#1E293B;color:#38BDF8;border:1px solid #38BDF866;">${info.badge}</span></div>
      <h2>${info.title}</h2>
      <div class="card"><h4>What This Layer Is About</h4><p>${linkify(info.about, glossary)}</p></div>
      <div class="card"><h4>Core Focus Areas</h4><p>${linkify(info.focus, glossary)}</p></div>
      <div class="card leads-card"><h4>Where This Leads</h4><p>${linkify(info.leads, glossary)}</p></div>
    `;
  }

  // Wire Glossary Links & Popup Buttons
  drawer.querySelectorAll(".gloss-link").forEach(btn => {
    btn.onclick = () => {
      state.activeGlossTerm = btn.dataset.term;
      renderInspector(drawer, pillars, meta, callbacks);
    };
  });
  const closeBtn = document.getElementById("closeGlossPopup");
  if (closeBtn) closeBtn.onclick = () => { state.activeGlossTerm = null; renderInspector(drawer, pillars, meta, callbacks); };
  const openFull = document.getElementById("openFullGlossFromPopup");
  if (openFull) openFull.onclick = () => callbacks.onOpenGlossary(state.activeGlossTerm);

  // Launch Tactile Balance Studio for all Fulcrum rungs (4.1 – 4.5)
  if (FULCRUM_RUNGS.has(state.selectedId)) {
    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "more-btn";
    playBtn.style.width = "100%";
    playBtn.style.marginTop = "10px";
    playBtn.style.borderColor = "#10B981";
    playBtn.style.color = "#10B981";
    playBtn.textContent = "▶ Launch Tactile Balance Studio";
    playBtn.onclick = () => {
      openFulcrumStudio(
        document.getElementById("modalContent"),
        document.getElementById("modalBackdrop"),
        `./data/${state.selectedId}.json`
      );
    };
    drawer.insertBefore(playBtn, drawer.children.item(3));
  }

  // Visual Scratchpad (Warm-Up Helper Link) & Return Button
  // Visual Scratchpad (Warm-Up Helper Link) & Return Button
  const conns = callbacks.connections || Array.of();
  if (state.selectedId && conns.length) {
    const helper = conns.find(c => c.type === "scratchpad" && c.to === state.selectedId);
    if (helper) {
      let srcPillar, srcSub;
      for (const p of pillars) {
        const match = p.subs.find(x => x.id === helper.from);
        if (match) { srcPillar = p; srcSub = match; break; }
      }
      if (srcSub) {
        const box = document.createElement("div");
        box.className = "card";
        box.style.borderColor = "#38BDF8";
        box.style.background = "rgba(56, 189, 248, 0.08)";

        const h4 = document.createElement("h4");
        h4.style.color = "#38BDF8";
        h4.textContent = "🛟 Visual Scratchpad (Warm-Up)";

        const pDesc = document.createElement("p");
        pDesc.style.marginBottom = "8px";
        pDesc.textContent = `Stuck here? Try this simpler visual warm-up first: ${helper.label}.`;

        const jumpBtn = document.createElement("button");
        jumpBtn.type = "button";
        jumpBtn.className = "sub-link-btn";
        jumpBtn.textContent = `Open Scratchpad: ${srcSub.name} →`;
        jumpBtn.onclick = () => {
          state.returnToSub = { id: state.selectedId, pillarId: state.focusedPillar };
          callbacks.onSelectNode(srcSub.id, srcPillar.id);
        };

        box.appendChild(h4);
        box.appendChild(pDesc);
        box.appendChild(jumpBtn);
        drawer.insertBefore(box, drawer.lastElementChild);
      }
    }

    if (state.returnToSub && state.returnToSub.id !== state.selectedId) {
      const backBtn = document.createElement("button");
      backBtn.type = "button";
      backBtn.className = "more-btn";
      backBtn.style.width = "100%";
      backBtn.style.marginBottom = "12px";
      backBtn.textContent = `← Back to Previous Concept (${state.returnToSub.id})`;
      backBtn.onclick = () => {
        const target = state.returnToSub;
        state.returnToSub = null;
        callbacks.onSelectNode(target.id, target.pillarId);
      };
      drawer.prepend(backBtn);
    }
  }
}

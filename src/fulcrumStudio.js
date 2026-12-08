/* ==========================================================================
   Bodha Studio · src/fulcrumStudio.js
   The Equals Fulcrum — a zero-dependency, museum-grade balance instrument.
   Pure DOM + SVG, synthesized Web Audio, true pointer drag-and-drop.
   ========================================================================== */

/* -------------------------------------------------------------------------
   Synthesized foley (Web Audio). No external audio files.
   The AudioContext is created lazily inside a user gesture.
   ------------------------------------------------------------------------- */
function createFoley() {
  let ctx = null;
  let out = null;
  let noiseBuf = null;
  let muted = false;

  const PENTATONIC = [0, 2, 4, 7, 9, 12];
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  // Snap a MIDI note to the C-major pentatonic scale so every tap sounds pleasant.
  const snap = (midi) => {
    const octave = Math.floor(midi / 12);
    const pc = midi - octave * 12;
    let best = PENTATONIC[0];
    let dist = Infinity;
    PENTATONIC.forEach((p) => {
      if (Math.abs(p - pc) < dist) { dist = Math.abs(p - pc); best = p; }
    });
    return octave * 12 + best;
  };

  // Heavier weight → deeper pitch. Lighter weight → higher pitch.
  const pitchFor = (weight) => snap(Math.max(46, Math.min(88, 86 - weight * 2.4)));

  const ready = () => {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (err) {
        return null;
      }
      const comp = ctx.createDynamicsCompressor();
      out = ctx.createGain();
      out.gain.value = 0.55;
      out.connect(comp);
      comp.connect(ctx.destination);

      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };

  const voice = (type, freq, t, peak, decay, attack = 0.004) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + decay + 0.05);
  };

  return {
    isMuted: () => muted,
    setMuted(value) {
      muted = Boolean(value);
      if (muted && ctx) ctx.suspend();
    },
    unlock() { ready(); },

    // Warm marimba / woodblock tap
    tap(weight, delay = 0) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime + delay;
      const f = hz(pitchFor(weight));
      voice("sine", f, t, 0.55, 0.6);          // fundamental
      voice("sine", f * 4, t, 0.14, 0.14);     // marimba bar overtone
      voice("triangle", f * 0.5, t, 0.16, 0.32); // wooden body

      const click = c.createBufferSource();
      const band = c.createBiquadFilter();
      const g = c.createGain();
      click.buffer = noiseBuf;
      band.type = "bandpass";
      band.frequency.value = Math.min(5000, f * 3);
      band.Q.value = 1.2;
      g.gain.value = 0.22;
      click.connect(band);
      band.connect(g);
      g.connect(out);
      click.start(t);
    },

    // Soft downward "pop" when a block is lifted off a pan
    pop(weight) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const f = hz(pitchFor(weight));
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.09);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    },

    // Gentle harmonic fifth (root + fifth + octave), lightly arpeggiated
    chime(delay = 0.3) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime + delay;
      [523.25, 783.99, 1046.5].forEach((f, i) => {
        voice("sine", f, t + i * 0.07, 0.26, 1.9, 0.02);
        voice("triangle", f * 2, t + i * 0.07, 0.04, 1.0, 0.02);
      });
    },

    close() {
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    }
  };
}

/* -------------------------------------------------------------------------
   Main entry point
   ------------------------------------------------------------------------- */
export async function openFulcrumStudio(modalBox, backdrop, rungPath = "./data/4.1.json") {
  const data = await fetch(rungPath).then(r => r.json());
  const ns = document.getElementById("map")?.namespaceURI || "http://www.w3.org/2000/svg";

  const foley = createFoley();
  const reduceMotion = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const uid = "fs" + Math.random().toString(36).slice(2, 7);
  const ref = (name) => `url(#${uid}-${name})`;

  /* ---------- State ---------- */
  let questIdx = 0;
  let completed = new Set();
  let leftWeights = Array.of();
  let rightWeights = Array.of();
  let activeHighlight = null;
  let crateCracked = false;
  let prevSolved = false;
  let armedW = null;        // weight armed by a tap, waiting for a pan tap
  let focusW = null;        // restores keyboard focus after re-render
  let lastAdded = null;     // { side, idx } for the landing animation
  let curAngle = 0;
  let drag = null;          // active pointer drag

  const fallbackTrays = Array.of(
    Array.of(1, 2, 3, 4),
    Array.of(1, 2, 3, 5),
    Array.of(1, 2, 3),
    Array.of(1, 2, 5)
  );

  function loadQuest(idx) {
    questIdx = idx;
    const q = data.quests.at(questIdx);
    leftWeights = q.left.map(item => ({ ...item }));
    rightWeights = q.right.map(item => ({ ...item }));
    crateCracked = false;
    activeHighlight = null;
    prevSolved = false;
    armedW = null;
    focusW = null;
    lastAdded = null;
  }

  loadQuest(0);
  modalBox.innerHTML = "";

  /* ---------- Geometry ---------- */
  const VB_W = 640, VB_H = 358;
  const cx = 320, cy = 140, halfLen = 178;
  const plateTop = cy + 36;
  const TRANS = reduceMotion ? "none" : "transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)";
  const TILE_W = 62, TILE_H = 46;
  const FONT = "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif";

  /* ---------- DOM helper ---------- */
  const make = (tag, attrs = {}, parent) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (parent) parent.appendChild(el);
    return el;
  };

  /* ---------- Modal chrome ---------- */
  const header = document.createElement("div");
  header.className = "modal-head";
  const titleWrap = document.createElement("div");
  const eyebrow = document.createElement("div");
  eyebrow.className = "eyebrow";
  const h2 = document.createElement("h2");
  h2.textContent = data.title;
  titleWrap.append(eyebrow, h2);

  const rightHead = document.createElement("div");
  rightHead.style.display = "flex";
  rightHead.style.alignItems = "center";
  rightHead.style.gap = "10px";

  const muteBtn = document.createElement("button");
  muteBtn.type = "button";
  muteBtn.className = "ctrl-btn";
  const paintMute = () => {
    const m = foley.isMuted();
    muteBtn.textContent = m ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-pressed", String(m));
    muteBtn.setAttribute("aria-label", m ? "Turn sound on" : "Turn sound off");
    muteBtn.title = m ? "Sound off" : "Sound on";
  };
  muteBtn.onclick = () => {
    foley.setMuted(!foley.isMuted());
    paintMute();
    if (!foley.isMuted()) foley.tap(3);
  };
  paintMute();

  const dotsWrap = document.createElement("div");
  dotsWrap.style.display = "flex";
  dotsWrap.style.gap = "6px";

  const closeBtn = document.createElement("button");
  closeBtn.className = "close-modal";
  closeBtn.textContent = "✕";
  closeBtn.onclick = () => {
    teardown();
    backdrop.classList.remove("open");
  };

  rightHead.append(muteBtn, dotsWrap, closeBtn);
  header.append(titleWrap, rightHead);

  const goalBar = document.createElement("div");
  goalBar.style.fontSize = "13.5px";
  goalBar.style.color = "#E2E8F0";
  goalBar.style.padding = "8px 12px";
  goalBar.style.borderRadius = "8px";
  goalBar.style.background = "rgba(30, 41, 59, 0.7)";
  goalBar.style.border = "1px solid #334155";

  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${VB_W} ${VB_H}`);
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", "Balance scale. Drag weights onto the Left or Right pan.");
  svg.style.width = "100%";
  svg.style.background = "#0B1120";
  svg.style.borderRadius = "12px";
  svg.style.border = "1px solid #1E293B";
  svg.style.margin = "10px 0 8px";
  svg.style.touchAction = "none";
  svg.style.userSelect = "none";
  svg.style.webkitUserSelect = "none";

  /* One-tap fallback row (also the keyboard / screen-reader path) */
  const traysRow = document.createElement("div");
  traysRow.style.display = "grid";
  traysRow.style.gridTemplateColumns = "1fr auto 1fr";
  traysRow.style.gap = "10px";
  traysRow.style.alignItems = "center";

  const leftTrayBox = document.createElement("div");
  leftTrayBox.style.display = "flex";
  leftTrayBox.style.flexWrap = "wrap";
  leftTrayBox.style.gap = "5px";
  leftTrayBox.style.justifyContent = "center";

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "ctrl-btn";
  resetBtn.textContent = "↺ Reset";
  resetBtn.onclick = () => { loadQuest(questIdx); renderScale(); };

  const rightTrayBox = document.createElement("div");
  rightTrayBox.style.display = "flex";
  rightTrayBox.style.flexWrap = "wrap";
  rightTrayBox.style.gap = "5px";
  rightTrayBox.style.justifyContent = "center";

  traysRow.append(leftTrayBox, resetBtn, rightTrayBox);

  const eqBanner = document.createElement("div");
  eqBanner.setAttribute("aria-live", "polite");
  eqBanner.style.textAlign = "center";
  eqBanner.style.fontSize = "16px";
  eqBanner.style.fontWeight = "700";
  eqBanner.style.padding = "9px 12px";
  eqBanner.style.marginTop = "10px";
  eqBanner.style.borderRadius = "8px";

  const rewardBox = document.createElement("div");
  rewardBox.style.marginTop = "10px";

  modalBox.append(header, goalBar, svg, traysRow, eqBanner, rewardBox);
  backdrop.classList.add("open");

  // Browsers only allow audio after a gesture; unlock on first touch inside the modal.
  const unlockAudio = () => foley.unlock();
  modalBox.addEventListener("pointerdown", unlockAudio);
  modalBox.addEventListener("click", unlockAudio);

  /* ======================================================================
     SVG materials (built once)
     ====================================================================== */
  const defs = make("defs", {}, svg);
  const V = { x1: 0, y1: 0, x2: 0, y2: 1 };
  const H = { x1: 0, y1: 0, x2: 1, y2: 0 };
  const addGrad = (kind, id, attrs, stops) => {
    const g = make(kind === "radial" ? "radialGradient" : "linearGradient", { id: `${uid}-${id}`, ...attrs }, defs);
    stops.forEach(([offset, color, opacity = 1]) =>
      make("stop", { offset, "stop-color": color, "stop-opacity": opacity }, g));
  };

  // Metals
  addGrad("linear", "slateH", H, [[0, "#1E293B"], [0.3, "#64748B"], [0.5, "#CBD5E1"], [0.7, "#64748B"], [1, "#1E293B"]]);
  addGrad("linear", "slateV", V, [[0, "#CBD5E1"], [0.35, "#64748B"], [1, "#1E293B"]]);
  addGrad("linear", "brassH", H, [[0, "#5B2A0A"], [0.25, "#D97706"], [0.5, "#FDE68A"], [0.75, "#B45309"], [1, "#5B2A0A"]]);
  addGrad("linear", "brassV", V, [[0, "#FDE68A"], [0.3, "#E0A021"], [0.75, "#92400E"], [1, "#4A2008"]]);
  addGrad("radial", "brassDot", { cx: "35%", cy: "30%", r: "70%" }, [[0, "#FEF3C7"], [0.5, "#D97706"], [1, "#6B3410"]]);

  // Beveled glass
  const glass = (name, top, mid, bot) =>
    addGrad("linear", name, V, [[0, top], [0.5, mid], [1, bot]]);
  glass("glassTeal", "#99F6E4", "#14B8A6", "#0F766E");
  glass("glassAmber", "#FDE68A", "#F59E0B", "#B45309");
  glass("glassGold", "#FEF3C7", "#FBBF24", "#B45309");
  glass("glassEm", "#A7F3D0", "#10B981", "#047857");
  glass("glassTile", "#A5B4CC", "#4B5C78", "#1E293B");
  addGrad("linear", "gloss", V, [[0, "#FFFFFF", 0.7], [1, "#FFFFFF", 0]]);

  // Halos & auras
  addGrad("radial", "haloGold", {}, [[0, "#FDE68A", 0.85], [0.5, "#F59E0B", 0.32], [1, "#F59E0B", 0]]);
  addGrad("radial", "haloEm", {}, [[0, "#6EE7B7", 0.85], [0.5, "#10B981", 0.34], [1, "#10B981", 0]]);
  addGrad("radial", "auraL", {}, [[0, "#5EEAD4", 0.75], [0.6, "#14B8A6", 0.28], [1, "#14B8A6", 0]]);
  addGrad("radial", "auraR", {}, [[0, "#FCD34D", 0.75], [0.6, "#F59E0B", 0.28], [1, "#F59E0B", 0]]);
  addGrad("radial", "bg", { cx: "50%", cy: "40%", r: "75%" }, [[0, "#16213A"], [1, "#0B1120"]]);
  addGrad("linear", "shelf", V, [[0, "#162033"], [1, "#0E1526"]]);

  // Drop shadows
  const shadow = make("filter", { id: `${uid}-shadow`, x: "-30%", y: "-30%", width: "170%", height: "190%" }, defs);
  make("feDropShadow", { dx: 0, dy: 3, stdDeviation: 2.4, "flood-color": "#000000", "flood-opacity": 0.55 }, shadow);
  const lift = make("filter", { id: `${uid}-lift`, x: "-40%", y: "-40%", width: "190%", height: "220%" }, defs);
  make("feDropShadow", { dx: 0, dy: 9, stdDeviation: 5, "flood-color": "#000000", "flood-opacity": 0.6 }, lift);

  /* ======================================================================
     Static instrument (built once, updated in place so CSS transitions play)
     ====================================================================== */
  make("rect", { x: 0, y: 0, width: VB_W, height: VB_H, fill: ref("bg") }, svg);

  const haloGold = make("circle", {
    cx, cy: cy + 6, r: 150, fill: ref("haloGold"),
    style: "opacity:0; transition: opacity 0.7s ease; pointer-events:none;"
  }, svg);
  const haloEm = make("circle", {
    cx, cy: cy + 6, r: 150, fill: ref("haloEm"),
    style: "opacity:0; transition: opacity 0.7s ease; pointer-events:none;"
  }, svg);

  // Base: slate foot, brass plinth, rivets
  make("rect", { x: cx - 100, y: 228, width: 200, height: 9, rx: 4.5, fill: ref("slateV"), filter: ref("shadow") }, svg);
  make("rect", { x: cx - 86, y: 212, width: 172, height: 18, rx: 6, fill: ref("brassH") }, svg);
  make("rect", { x: cx - 84, y: 213, width: 168, height: 5, rx: 2.5, fill: "#FFFFFF", "fill-opacity": 0.22 }, svg);
  [-68, 68].forEach(dx => make("circle", { cx: cx + dx, cy: 221, r: 2.4, fill: "#FEF3C7", "fill-opacity": 0.85 }, svg));

  // Fulcrum
  const pivotPoly = make("polygon", {
    points: `${cx},${cy + 4} ${cx - 30},212 ${cx + 30},212`,
    fill: ref("slateH"), "stroke-linejoin": "round"
  }, svg);
  make("line", { x1: cx, y1: cy + 14, x2: cx, y2: 208, stroke: "#E2E8F0", "stroke-opacity": 0.35, "stroke-width": 1.2 }, svg);

  // Balance beam (rotates)
  const beamG = make("g", {}, svg);
  beamG.style.transformOrigin = `${cx}px ${cy}px`;
  beamG.style.transition = TRANS;

  make("rect", {
    x: cx - halfLen - 8, y: cy - 8, width: (halfLen + 8) * 2, height: 16, rx: 8,
    fill: ref("brassV"), filter: ref("shadow")
  }, beamG);
  make("rect", { x: cx - halfLen, y: cy - 7, width: halfLen * 2, height: 4, rx: 2, fill: "#FFFFFF", "fill-opacity": 0.28 }, beamG);

  // Engraved tick marks
  for (let i = -10; i <= 10; i++) {
    const x = cx + i * 17;
    const major = i % 5 === 0;
    const len = major ? 8 : 4.5;
    make("line", { x1: x, y1: cy - 5.5, x2: x, y2: cy - 5.5 + len, stroke: "#3B1F06", "stroke-opacity": 0.85, "stroke-width": 1.1 }, beamG);
    make("line", { x1: x + 1.1, y1: cy - 5.5, x2: x + 1.1, y2: cy - 5.5 + len, stroke: "#FEF3C7", "stroke-opacity": 0.45, "stroke-width": 0.7 }, beamG);
  }

  // Status inlay (rose → gold → emerald)
  const inlay = make("line", {
    x1: cx - halfLen + 12, y1: cy + 4, x2: cx + halfLen - 12, y2: cy + 4,
    stroke: "#F43F5E", "stroke-width": 2.6, "stroke-linecap": "round",
    style: "transition: stroke 0.5s ease;"
  }, beamG);

  // Brass end caps
  [-1, 1].forEach(s => make("circle", { cx: cx + s * halfLen, cy, r: 7.5, fill: ref("brassDot") }, beamG));

  // Pans (hang level because they counter-rotate against the beam)
  const pans = {};
  const buildPan = (side) => {
    const s = side === "L" ? -1 : 1;
    const px = cx + s * halfLen;
    const g = make("g", {}, beamG);
    g.style.transformOrigin = `${px}px ${cy}px`;
    g.style.transition = TRANS;

    const aura = make("ellipse", {
      cx: px, cy: plateTop - 34, rx: 98, ry: 68, fill: ref(side === "L" ? "auraL" : "auraR"),
      style: "opacity:0; transition: opacity 0.18s ease; pointer-events:none;"
    }, g);
    const hit = make("rect", {
      x: px - 82, y: plateTop - 128, width: 164, height: 150, fill: "#000", "fill-opacity": 0
    }, g);
    hit.addEventListener("click", () => {
      if (armedW !== null) dropWeight(side, armedW);
    });

    // Chains
    make("line", { x1: px, y1: cy, x2: px - 62, y2: plateTop + 3, stroke: "#B45309", "stroke-width": 1.8, "stroke-linecap": "round" }, g);
    make("line", { x1: px, y1: cy, x2: px + 62, y2: plateTop + 3, stroke: "#B45309", "stroke-width": 1.8, "stroke-linecap": "round" }, g);
    make("line", { x1: px, y1: cy, x2: px - 62, y2: plateTop + 3, stroke: "#FDE68A", "stroke-opacity": 0.4, "stroke-width": 0.7 }, g);
    make("line", { x1: px, y1: cy, x2: px + 62, y2: plateTop + 3, stroke: "#FDE68A", "stroke-opacity": 0.4, "stroke-width": 0.7 }, g);

    // Plate
    make("rect", { x: px - 66, y: plateTop, width: 132, height: 9, rx: 4.5, fill: ref("slateV"), filter: ref("shadow") }, g);
    make("rect", { x: px - 62, y: plateTop + 1, width: 124, height: 2, rx: 1, fill: "#FFFFFF", "fill-opacity": 0.4 }, g);

    const label = make("text", {
      x: px, y: plateTop + 24, "text-anchor": "middle", fill: "#64748B",
      "font-size": 11, "font-weight": 700, "font-family": FONT, "pointer-events": "none"
    }, g);
    label.textContent = side === "L" ? "Left" : "Right";

    const blocks = make("g", {}, g);
    pans[side] = { g, aura, hit, blocks, px };
  };
  buildPan("L");
  buildPan("R");

  // Pivot pin sits on top of the beam
  make("circle", { cx, cy, r: 11, fill: ref("slateH"), stroke: "#0F172A", "stroke-width": 1 }, svg);
  make("circle", { cx, cy, r: 5.5, fill: ref("brassDot") }, svg);

  const applyAngle = (angle) => {
    curAngle = angle;
    beamG.style.transform = `rotate(${angle}deg)`;
    Object.values(pans).forEach(p => { p.g.style.transform = `rotate(${-angle}deg)`; });
  };
  applyAngle(0);

  // Tray shelf (static) + dynamic tile layer + drag layer
  make("rect", { x: 96, y: 262, width: 448, height: 86, rx: 14, fill: ref("shelf"), stroke: "#243049", "stroke-width": 1.2 }, svg);
  make("rect", { x: 98, y: 264, width: 444, height: 3, rx: 1.5, fill: "#000", "fill-opacity": 0.35 }, svg);
  const trayHint = make("text", {
    x: cx, y: 283, "text-anchor": "middle", fill: "#7C8BA5",
    "font-size": 11.5, "font-weight": 600, "font-family": FONT, "pointer-events": "none"
  }, svg);
  const tilesG = make("g", {}, svg);
  const dragLayer = make("g", { style: "pointer-events:none;" }, svg);

  /* ======================================================================
     Game logic
     ====================================================================== */
  function checkQuestSolved(q, leftSum, rightSum) {
    if (q.winType === "balance") {
      return leftSum === rightSum && leftWeights.length > 0;
    }
    if (q.winType === "isolate_one") {
      return leftSum === rightSum && leftWeights.length === 1 && leftWeights.at(0).mystery;
    }
    if (q.winType === "halve_twin") {
      const oneCrate = leftWeights.find(x => x.mystery);
      return Boolean(oneCrate) && rightSum === oneCrate.v;
    }
    return false;
  }

  function dropWeight(side, w) {
    const list = side === "L" ? leftWeights : rightWeights;
    list.push({ v: w, locked: false });
    lastAdded = { side, idx: list.length - 1 };
    armedW = null;
    foley.tap(w, reduceMotion ? 0 : 0.1);
    renderScale();
  }

  /* ======================================================================
     Drawing helpers
     ====================================================================== */
  function drawBlocks(side) {
    const pan = pans[side];
    const weights = side === "L" ? leftWeights : rightWeights;
    const perRow = 4, step = 36, bw = 32;
    pan.blocks.replaceChildren();

    weights.forEach((item, idx) => {
      const row = Math.floor(idx / perRow);
      const col = idx % perRow;
      const inRow = Math.min(perRow, weights.length - row * perRow);
      const bx = pan.px - (inRow * step - (step - bw)) / 2 + col * step;
      const h = Math.min(54, 22 + item.v * 3.2);
      const by = plateTop - h - row * 58;
      const isMystery = Boolean(item.mystery);

      const g = make("g", {
        filter: ref("shadow"),
        style: item.locked ? "cursor: default;" : "cursor: pointer;"
      }, pan.blocks);

      const fill = isMystery
        ? ref(crateCracked ? "glassEm" : "glassGold")
        : ref(side === "L" ? "glassTeal" : "glassAmber");
      const crateGlow = isMystery && activeHighlight === "crate";

      make("rect", {
        x: bx, y: by, width: bw, height: h, rx: 6, fill,
        stroke: crateGlow ? "#FFFFFF" : (item.locked ? "#000000" : "#FFFFFF"),
        "stroke-opacity": crateGlow ? 1 : (item.locked ? 0.25 : 0.55),
        "stroke-width": crateGlow ? 2.5 : 1.1
      }, g);
      // Bevel: glossy top face + dark bottom rim
      make("rect", { x: bx + 2.5, y: by + 2.5, width: bw - 5, height: h * 0.4, rx: 4, fill: ref("gloss") }, g);
      make("rect", { x: bx + 2, y: by + h - 4, width: bw - 4, height: 2, rx: 1, fill: "#000", "fill-opacity": 0.22 }, g);

      if (isMystery) {
        // Crate slats
        make("line", { x1: bx + 3, y1: by + h * 0.22, x2: bx + bw - 3, y2: by + h * 0.22, stroke: "#78350F", "stroke-opacity": 0.45, "stroke-width": 1.2 }, g);
        make("line", { x1: bx + 3, y1: by + h * 0.78, x2: bx + bw - 3, y2: by + h * 0.78, stroke: "#78350F", "stroke-opacity": 0.45, "stroke-width": 1.2 }, g);
      }

      const t = make("text", {
        x: bx + bw / 2, y: by + h / 2 + (isMystery && !crateCracked ? 5.5 : 4.5), "text-anchor": "middle",
        fill: "#0B1120", "font-size": isMystery && !crateCracked ? 16 : 13, "font-weight": 800,
        "font-family": FONT, "pointer-events": "none"
      }, g);
      t.textContent = isMystery && !crateCracked ? "?" : String(item.v);

      if (!item.locked) {
        make("circle", { cx: bx + bw - 3, cy: by + 3, r: 6, fill: "#0B1120", "fill-opacity": 0.82, stroke: "#FFFFFF", "stroke-opacity": 0.5, "stroke-width": 0.8 }, g);
        const x = make("text", {
          x: bx + bw - 3, y: by + 6.6, "text-anchor": "middle", fill: "#FFFFFF",
          "font-size": 10, "font-weight": 800, "font-family": FONT, "pointer-events": "none"
        }, g);
        x.textContent = "×";
        g.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const list = side === "L" ? leftWeights : rightWeights;
          list.splice(idx, 1);
          foley.pop(item.v);
          renderScale();
        });
      }

      if (lastAdded && lastAdded.side === side && lastAdded.idx === idx && !reduceMotion && g.animate) {
        g.animate([
          { transform: "translateY(-34px)", opacity: 0 },
          { transform: "translateY(3px)", opacity: 1, offset: 0.7 },
          { transform: "translateY(0)", opacity: 1 }
        ], { duration: 300, easing: "ease-out" });
      }
    });
  }

  function drawTile(parent, w, x, y, fillName, strokeColor) {
    make("rect", {
      x, y, width: TILE_W, height: TILE_H, rx: 9, fill: ref(fillName),
      stroke: strokeColor, "stroke-opacity": strokeColor === "#FFFFFF" ? 0.9 : 0.35, "stroke-width": 1.4
    }, parent);
    make("rect", { x: x + 3, y: y + 3, width: TILE_W - 6, height: TILE_H * 0.4, rx: 6, fill: ref("gloss") }, parent);
    make("rect", { x: x + 3, y: y + TILE_H - 5, width: TILE_W - 6, height: 2, rx: 1, fill: "#000", "fill-opacity": 0.3 }, parent);
    const t = make("text", {
      x: x + TILE_W / 2, y: y + TILE_H / 2 + 6, "text-anchor": "middle", fill: "#F8FAFC",
      "font-size": 19, "font-weight": 800, "font-family": FONT, "pointer-events": "none"
    }, parent);
    t.textContent = `+${tileLabel(w)}`;
  }
  const tileLabel = (w) => String(w);

  /* ======================================================================
     Pointer drag & drop with magnetic pan snap
     ====================================================================== */
  const toSvg = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  };

  // World-space centre of a pan's landing zone given the beam's current tilt
  const panAnchor = (side) => {
    const s = side === "L" ? -1 : 1;
    const a = (curAngle * Math.PI) / 180;
    return {
      x: cx + s * halfLen * Math.cos(a),
      y: cy + s * halfLen * Math.sin(a) + 36 - 44
    };
  };

  const nearestPan = (pt) => {
    let best = null;
    let bestD = 112; // magnetic radius
    ["L", "R"].forEach(side => {
      const a = panAnchor(side);
      const d = Math.hypot(pt.x - a.x, (pt.y - a.y) * 0.85);
      if (d < bestD) { bestD = d; best = side; }
    });
    return best;
  };

  const updateAuras = (hover) => {
    const dragging = Boolean(drag && drag.moved);
    ["L", "R"].forEach(side => {
      let o = 0;
      if (hover === side) o = 1;
      else if (dragging) o = 0.3;
      else if (armedW !== null) o = 0.42;
      pans[side].aura.style.opacity = String(o);
    });
  };

  function buildGhost(w) {
    const g = make("g", { filter: ref("lift") }, dragLayer);
    const inner = make("g", { transform: `translate(${-TILE_W / 2},${-TILE_H / 2})` }, g);
    const rect = make("rect", {
      x: 0, y: 0, width: TILE_W, height: TILE_H, rx: 9, fill: ref("glassTile"),
      stroke: "#FFFFFF", "stroke-opacity": 0.9, "stroke-width": 1.6
    }, inner);
    make("rect", { x: 3, y: 3, width: TILE_W - 6, height: TILE_H * 0.4, rx: 6, fill: ref("gloss") }, inner);
    const t = make("text", {
      x: TILE_W / 2, y: TILE_H / 2 + 6, "text-anchor": "middle", fill: "#F8FAFC",
      "font-size": 19, "font-weight": 800, "font-family": FONT
    }, inner);
    t.textContent = `+${tileLabel(w)}`;
    return { g, rect };
  }

  const paintGhost = () => {
    if (!drag || !drag.ghost) return;
    const name = drag.hover === "L" ? "glassTeal" : drag.hover === "R" ? "glassAmber" : "glassTile";
    drag.ghost.rect.setAttribute("fill", ref(name));
  };

  function onTilePointerDown(e, w, tileEl) {
    if (e.button !== undefined && e.button !== 0) return;
    foley.unlock();
    e.preventDefault();
    drag = { w, id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, ghost: null, hover: null, tileEl };
    window.addEventListener("pointermove", onDragMove);
    window.addEventListener("pointerup", onDragEnd);
    window.addEventListener("pointercancel", onDragCancel);
  }

  function onDragMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      drag.moved = true;
      armedW = null;
      drag.tileEl.style.opacity = "0.35";
      drag.ghost = buildGhost(drag.w);
      updateAuras(null);
    }
    const pt = toSvg(e);
    drag.ghost.g.setAttribute("transform", `translate(${pt.x},${pt.y - 10}) scale(1.1)`);
    const side = nearestPan(pt);
    if (side !== drag.hover) {
      drag.hover = side;
      paintGhost();
      updateAuras(side);
    }
  }

  function stopDrag() {
    drag = null;
    window.removeEventListener("pointermove", onDragMove);
    window.removeEventListener("pointerup", onDragEnd);
    window.removeEventListener("pointercancel", onDragCancel);
  }

  function onDragEnd(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    stopDrag();
    dragLayer.replaceChildren();
    if (d.moved) {
      if (d.hover) { dropWeight(d.hover, d.w); return; } // magnetic snap
      renderScale();                                      // released in empty space: tile returns
      return;
    }
    // A plain tap: arm the weight, then the next tap on a pan places it.
    armedW = armedW === d.w ? null : d.w;
    focusW = d.w;
    renderScale();
  }

  function onDragCancel() {
    if (!drag) return;
    stopDrag();
    dragLayer.replaceChildren();
    renderScale();
  }

  function teardown() {
    stopDrag();
    modalBox.removeEventListener("pointerdown", unlockAudio);
    modalBox.removeEventListener("click", unlockAudio);
    foley.close();
  }

  /* ======================================================================
     Render
     ====================================================================== */
  function renderScale() {
    const q = data.quests.at(questIdx);
    eyebrow.textContent = q.badge;
    goalBar.textContent = `🎯 ${q.goal}`;

    // Quest dots
    dotsWrap.innerHTML = "";
    data.quests.forEach((item, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "ctrl-btn";
      dot.style.padding = "3px 9px";
      dot.style.fontSize = "11px";
      const isDone = completed.has(item.id);
      const isCurr = idx === questIdx;
      dot.style.borderColor = isCurr ? "#38BDF8" : (isDone ? "#10B981" : "#334155");
      dot.style.color = isCurr ? "#38BDF8" : (isDone ? "#10B981" : "#94A3B8");
      dot.textContent = isDone ? `✓ ${idx + 1}` : `${idx + 1}`;
      dot.setAttribute("aria-label", `Quest ${idx + 1}${isDone ? " (completed)" : ""}`);
      dot.onclick = () => { loadQuest(idx); renderScale(); };
      dotsWrap.appendChild(dot);
    });

    // One-tap fallback buttons
    const activeTray = (q.tray && q.tray.length) ? q.tray : fallbackTrays.at(questIdx);
    leftTrayBox.innerHTML = "";
    rightTrayBox.innerHTML = "";
    activeTray.forEach(w => {
      const lBtn = document.createElement("button");
      lBtn.type = "button";
      lBtn.className = "ctrl-btn";
      lBtn.style.borderColor = "#14B8A666";
      lBtn.textContent = `+${w} Left`;
      lBtn.onclick = () => dropWeight("L", w);
      leftTrayBox.appendChild(lBtn);

      const rBtn = document.createElement("button");
      rBtn.type = "button";
      rBtn.className = "ctrl-btn";
      rBtn.style.borderColor = "#F59E0B66";
      rBtn.textContent = `+${w} Right`;
      rBtn.onclick = () => dropWeight("R", w);
      rightTrayBox.appendChild(rBtn);
    });

    // Solve state
    const leftSum = leftWeights.reduce((acc, item) => acc + item.v, 0);
    const rightSum = rightWeights.reduce((acc, item) => acc + item.v, 0);
    const diff = rightSum - leftSum;
    const solved = checkQuestSolved(q, leftSum, rightSum);
    if (solved) {
      completed.add(q.id);
      crateCracked = true;
    }
    if (solved && !prevSolved) foley.chime(reduceMotion ? 0.05 : 0.35);
    prevSolved = solved;

    // Beam + equilibrium halo
    const angle = q.winType === "halve_twin" && !solved ? 0 : Math.max(-18, Math.min(18, diff * 3.4));
    const level = angle === 0 && diff === 0
      && (leftWeights.length + rightWeights.length) > 0
      && !(q.winType === "halve_twin" && !solved);
    applyAngle(angle);
    haloGold.style.opacity = level && !solved ? "1" : "0";
    haloEm.style.opacity = solved ? "1" : "0";

    pivotPoly.setAttribute("stroke", activeHighlight === "pivot" ? "#38BDF8" : "none");
    pivotPoly.setAttribute("stroke-width", activeHighlight === "pivot" ? "3" : "0");
    inlay.setAttribute("stroke",
      solved ? "#10B981"
        : activeHighlight === "beam" ? "#38BDF8"
          : level ? "#FDE68A" : "#F43F5E");

    // Pans & blocks
    drawBlocks("L");
    drawBlocks("R");
    lastAdded = null;
    Object.values(pans).forEach(p => {
      p.hit.style.cursor = armedW !== null ? "pointer" : "default";
    });
    updateAuras(null);

    // Draggable tray tiles
       const isPhone = window.innerWidth <= 600;
    trayHint.textContent = armedW !== null
      ? (isPhone ? `Tap Left or Right pan for +${tileLabel(armedW)}` : `Now tap the Left or Right pan to place +${tileLabel(armedW)}`)
      : (isPhone ? "Drag a weight onto a pan" : "Drag a weight onto a pan — or tap it, then tap a pan");
    tilesG.replaceChildren();
    const n = activeTray.length;
    const gap = 12;
    const startX = cx - (n * TILE_W + (n - 1) * gap) / 2;
    activeTray.forEach((w, i) => {
      const armed = armedW === w;
      const x = startX + i * (TILE_W + gap);
      const y = armed ? 288 : 294;
      const g = make("g", {
        tabindex: 0, role: "button",
        "aria-label": `Weight ${w}. Press Enter to pick it up, then choose a pan. Or press the Left or Right arrow key to place it.`,
        filter: ref("shadow"),
        style: "cursor: grab; touch-action: none; transition: opacity 0.15s ease;"
      }, tilesG);
      drawTile(g, w, x, y, "glassTile", armed ? "#FFFFFF" : "#CBD5E1");

      g.addEventListener("pointerdown", (e) => onTilePointerDown(e, w, g));
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          armedW = armedW === w ? null : w;
          focusW = w;
          renderScale();
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          focusW = w;
          dropWeight("L", w);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          focusW = w;
          dropWeight("R", w);
        }
      });
    });
    if (focusW !== null) {
      const idx = activeTray.indexOf(focusW);
      const el = idx >= 0 ? tilesG.children[idx] : null;
      if (el && el.focus) el.focus({ preventScroll: true });
      focusW = null;
    }

    // Banner
    const fmtSide = (arr) => arr.length ? arr.map(x => (x.mystery && !crateCracked ? "?" : x.v)).join(" + ") : "0";
    if (solved) {
      eqBanner.style.background = "rgba(16, 185, 129, 0.14)";
      eqBanner.style.border = "1px solid #10B981";
      eqBanner.style.color = "#10B981";
      eqBanner.textContent = `✨ ${fmtSide(leftWeights)}  =  ${fmtSide(rightWeights)}   (Unlocked!)`;
    } else {
      eqBanner.style.background = "rgba(56, 189, 248, 0.06)";
      eqBanner.style.border = "1px solid #334155";
      eqBanner.style.color = "#94A3B8";

      const sign = Math.sign(diff);
      const tiltHint = sign === 0
        ? "Beam is level — check the quest goal above!"
        : (sign === -1
          ? "Left pan is heavier (click any unlocked block with × to remove)"
          : "Right pan is heavier (click any unlocked block with × to remove)");
      eqBanner.textContent = `⚖️  ${tiltHint}`;
    }

    // Reward card
    rewardBox.innerHTML = "";
    if (solved) {
      const card = document.createElement("div");
      card.className = "card";
      card.style.borderColor = "#10B981";

      const h4 = document.createElement("h4");
      h4.style.color = "#10B981";
      h4.textContent = `💡 Discovery: ${q.insight}`;
      card.appendChild(h4);

      const isLast = questIdx === data.quests.length - 1;
      if (!isLast) {
        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "more-btn";
        nextBtn.style.width = "100%";
        nextBtn.style.marginTop = "8px";
        nextBtn.style.borderColor = "#38BDF8";
        nextBtn.style.color = "#38BDF8";
        nextBtn.textContent = `Next Challenge: Quest ${questIdx + 2} of ${data.quests.length} →`;
        nextBtn.onclick = () => { loadQuest(questIdx + 1); renderScale(); };
        card.appendChild(nextBtn);
      } else {
        const storyP = document.createElement("p");
        storyP.style.marginTop = "6px";
        storyP.textContent = `${data.rebelReward.badge}: ${data.rebelReward.story}`;
        card.appendChild(storyP);

        const vocabRow = document.createElement("div");
        vocabRow.style.display = "flex";
        vocabRow.style.flexWrap = "wrap";
        vocabRow.style.gap = "6px";
        vocabRow.style.marginTop = "8px";
        data.microVocab.forEach(v => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "ctrl-btn";
          chip.style.borderColor = "#38BDF8";
          chip.textContent = `🏷️ ${v.term}: ${v.gloss}`;
          chip.onclick = () => {
            activeHighlight = activeHighlight === v.target ? null : v.target;
            renderScale();
          };
          vocabRow.appendChild(chip);
        });
        card.appendChild(vocabRow);
      }

      rewardBox.appendChild(card);
    }
  }

  renderScale();
}
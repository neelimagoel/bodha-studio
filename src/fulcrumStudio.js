/* ==========================================================================
   Bodha Studio · src/fulcrumStudio.js
   The Tactile Balance Studio — powers rungs 4.1 → 4.5 from declarative JSON.
   • Single-screen fit (no header scroll-off on desktop or mobile).
   • Text-minimal canvas + unified solved insight card.
   • 100% Honest Gravity (beam only levels when leftSum === rightSum).
   ========================================================================== */
import { createFoley } from "./core/foley.js";
import { injectStudioDefs } from "./core/svgDefs.js";

export async function openFulcrumStudio(modalBox, backdrop, rungPath = "./data/4.1.json") {
  const ns = document.getElementById("map")?.namespaceURI || "http://w3.org";

  let data;
  try {
    const res = await fetch(rungPath, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
  } catch (err) {
    modalBox.innerHTML = "";
    const msg = document.createElement("p");
    msg.style.padding = "16px";
    msg.style.color = "#E2E8F0";
    msg.textContent = "This studio couldn't load just now. Close it and open it again.";
    const bye = document.createElement("button");
    bye.type = "button";
    bye.className = "close-modal";
    bye.textContent = "✕";
    bye.onclick = () => backdrop.classList.remove("open");
    modalBox.append(msg, bye);
    backdrop.classList.add("open");
    return;
  }

  const foley = createFoley();
  const reduceMotion = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const uid = "fs" + Math.random().toString(36).slice(2, 7);
  const ref = (name) => `url(#${uid}-${name})`;

  /* ---------- State ---------- */
  let questIdx = 0;
  const completed = new Set();
  let leftWeights = Array.of();
  let rightWeights = Array.of();
  let activeHighlight = null;
  let crateCracked = false;
  let prevSolved = false;
  let hasInteracted = false;
  let armedW = null;
  let focusW = null;
  let lastAdded = null;
  let curAngle = 0;
  let drag = null;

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
  modalBox.style.display = "flex";
  modalBox.style.flexDirection = "column";
  modalBox.style.gap = "8px";
  modalBox.style.maxHeight = "94dvh";
  modalBox.style.overflowY = "auto";

  /* ---------- Geometry ---------- */
  const VB_W = 640;
  const cx = 320, cy = 144, halfLen = 178;
  const plateTop = cy + 34;
  const PLATE_HALF = 74;
  const TRAY_Y = 266;
  const TRANS = reduceMotion ? "none" : "transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)";
  const FONT = "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif";

  const WIDE = {
    narrow: false, bw: 32, step: 36, perRow: 4, maxH: 52, hBase: 22, hScale: 3.1, rowStep: 56,
    blockFont: 13, crateFont: 16, labelFont: 11, panFont: 12,
    tileW: 60, tileH: 44, tileFont: 18, magnet: 112
  };
  const NARROW = {
    narrow: true, bw: 42, step: 46, perRow: 3, maxH: 56, hBase: 28, hScale: 2.9, rowStep: 60,
    blockFont: 18, crateFont: 21, labelFont: 14, panFont: 16,
    tileW: 78, tileH: 64, tileFont: 24, magnet: 134
  };
  let M = WIDE;

  const make = (tag, attrs = {}, parent) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (parent) parent.appendChild(el);
    return el;
  };

  /* ---------- Modal Chrome ---------- */
  const header = document.createElement("div");
  header.className = "modal-head";
  header.style.flexShrink = "0";
  header.style.marginBottom = "0";
  header.style.gap = "8px";

  const titleWrap = document.createElement("div");
  titleWrap.style.minWidth = "0";
  const eyebrow = document.createElement("div");
  eyebrow.className = "eyebrow";
  eyebrow.style.marginBottom = "2px";
  const h2 = document.createElement("h2");
  h2.style.fontSize = "18px";
  h2.style.margin = "0";
  h2.textContent = data.title;
  titleWrap.append(eyebrow, h2);

  const rightHead = document.createElement("div");
  rightHead.style.display = "flex";
  rightHead.style.alignItems = "center";
  rightHead.style.gap = "6px";
  rightHead.style.flexShrink = "0";

  const muteBtn = document.createElement("button");
  muteBtn.type = "button";
  muteBtn.className = "ctrl-btn";
  const paintMute = () => {
    const m = foley.isMuted();
    muteBtn.textContent = m ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-pressed", String(m));
    muteBtn.setAttribute("aria-label", m ? "Turn sound on" : "Turn sound off");
  };
  muteBtn.onclick = () => {
    foley.setMuted(!foley.isMuted());
    paintMute();
    if (!foley.isMuted()) foley.tap(3);
  };
  paintMute();

  const dotsWrap = document.createElement("div");
  dotsWrap.style.display = "flex";
  dotsWrap.style.gap = "4px";

  const closeBtn = document.createElement("button");
  closeBtn.className = "close-modal";
  closeBtn.textContent = "✕";
  closeBtn.setAttribute("aria-label", "Close studio");
  closeBtn.onclick = () => {
    teardown();
    backdrop.classList.remove("open");
  };

  rightHead.append(muteBtn, dotsWrap, closeBtn);
  header.append(titleWrap, rightHead);

  const goalBar = document.createElement("div");
  goalBar.style.flexShrink = "0";
  goalBar.style.fontSize = "13.5px";
  goalBar.style.lineHeight = "1.35";
  goalBar.style.color = "#E2E8F0";
  goalBar.style.padding = "7px 12px";
  goalBar.style.borderRadius = "8px";
  goalBar.style.background = "rgba(30, 41, 59, 0.72)";
  goalBar.style.border = "1px solid #334155";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${VB_W} 348`);
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", "Balance scale. Drag weights onto the Left or Right pan.");
  svg.style.width = "100%";
  svg.style.maxHeight = "52dvh";
  svg.style.display = "block";
  svg.style.background = "#0B1120";
  svg.style.borderRadius = "12px";
  svg.style.border = "1px solid #1E293B";
  svg.style.touchAction = "none";
  svg.style.userSelect = "none";
  svg.style.webkitUserSelect = "none";

  const subBar = document.createElement("div");
  subBar.style.display = "flex";
  subBar.style.alignItems = "center";
  subBar.style.justifyContent = "space-between";
  subBar.style.gap = "8px";
  subBar.style.minHeight = "28px";

  const trayHint = document.createElement("div");
  trayHint.style.fontSize = "12.5px";
  trayHint.style.color = "#7C8BA5";
  trayHint.style.transition = "opacity 0.3s ease";

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "ctrl-btn";
  resetBtn.style.padding = "4px 10px";
  resetBtn.style.fontSize = "12px";
  resetBtn.style.marginLeft = "auto";
  resetBtn.textContent = "↺ Reset";
  resetBtn.onclick = () => { loadQuest(questIdx); renderScale(); };

  subBar.append(trayHint, resetBtn);

  const statusSlot = document.createElement("div");
  statusSlot.setAttribute("aria-live", "polite");

  modalBox.append(header, goalBar, svg, subBar, statusSlot);
  backdrop.classList.add("open");

  const unlockAudio = () => foley.unlock();
  modalBox.addEventListener("pointerdown", unlockAudio);
  modalBox.addEventListener("click", unlockAudio);

  /* ---------- Shared SVG Shaders ---------- */
  injectStudioDefs(svg, ns, uid);
  if (!svg.querySelector(`[id="${uid}-glassViolet"]`)) {
    const defsEl = svg.querySelector("defs") || svg.insertBefore(make("defs"), svg.firstChild);
    const grad = make("linearGradient", { id: `${uid}-glassViolet`, x1: 0, y1: 0, x2: 0, y2: 1 }, defsEl);
    Array.of(Array.of(0, "#DDD6FE"), Array.of(0.5, "#8B5CF6"), Array.of(1, "#5B21B6")).forEach(([offset, color]) =>
      make("stop", { offset, "stop-color": color }, grad));
  }

  /* ---------- Static Instrument ---------- */
  const bgRect = make("rect", { x: 0, y: 0, width: VB_W, height: 348, fill: ref("bg") }, svg);

  const haloGold = make("circle", {
    cx, cy: cy + 6, r: 145, fill: ref("haloGold"),
    style: "opacity:0; transition: opacity 0.7s ease; pointer-events:none;"
  }, svg);
  const haloEm = make("circle", {
    cx, cy: cy + 6, r: 145, fill: ref("haloEm"),
    style: "opacity:0; transition: opacity 0.7s ease; pointer-events:none;"
  }, svg);

  make("rect", { x: cx - 90, y: 230, width: 180, height: 9, rx: 4.5, fill: ref("slateV"), filter: ref("shadow") }, svg);
  make("rect", { x: cx - 78, y: 214, width: 156, height: 18, rx: 6, fill: ref("brassH") }, svg);
  make("rect", { x: cx - 76, y: 215, width: 152, height: 5, rx: 2.5, fill: "#FFFFFF", "fill-opacity": 0.22 }, svg);
  Array.of(-62, 62).forEach(dx => make("circle", { cx: cx + dx, cy: 223, r: 2.4, fill: "#FEF3C7", "fill-opacity": 0.85 }, svg));

  const pivotPoly = make("polygon", {
    points: `${cx},${cy + 4} ${cx - 30},214 ${cx + 30},214`,
    fill: ref("slateH"), "stroke-linejoin": "round"
  }, svg);
  make("line", { x1: cx, y1: cy + 14, x2: cx, y2: 210, stroke: "#E2E8F0", "stroke-opacity": 0.35, "stroke-width": 1.2 }, svg);

  const beamG = make("g", {}, svg);
  beamG.style.transformOrigin = `${cx}px ${cy}px`;
  beamG.style.transition = TRANS;

  make("rect", {
    x: cx - halfLen - 8, y: cy - 8, width: (halfLen + 8) * 2, height: 16, rx: 8,
    fill: ref("brassV"), filter: ref("shadow")
  }, beamG);
  make("rect", { x: cx - halfLen, y: cy - 7, width: halfLen * 2, height: 4, rx: 2, fill: "#FFFFFF", "fill-opacity": 0.28 }, beamG);

  for (let i = -10; i <= 10; i++) {
    const x = cx + i * 17;
    const len = i % 5 === 0 ? 8 : 4.5;
    make("line", { x1: x, y1: cy - 5.5, x2: x, y2: cy - 5.5 + len, stroke: "#3B1F06", "stroke-opacity": 0.85, "stroke-width": 1.1 }, beamG);
    make("line", { x1: x + 1.1, y1: cy - 5.5, x2: x + 1.1, y2: cy - 5.5 + len, stroke: "#FEF3C7", "stroke-opacity": 0.45, "stroke-width": 0.7 }, beamG);
  }

  const inlay = make("line", {
    x1: cx - halfLen + 12, y1: cy + 4, x2: cx + halfLen - 12, y2: cy + 4,
    stroke: "#94A3B8", "stroke-width": 2.6, "stroke-linecap": "round",
    style: "transition: stroke 0.5s ease;"
  }, beamG);

  Array.of(-1, 1).forEach(s => make("circle", { cx: cx + s * halfLen, cy, r: 7.5, fill: ref("brassDot") }, beamG));

  const pans = {};
  const buildPan = (side) => {
    const s = side === "L" ? -1 : 1;
    const px = cx + s * halfLen;
    const g = make("g", {}, beamG);
    g.style.transformOrigin = `${px}px ${cy}px`;
    g.style.transition = TRANS;

    const aura = make("ellipse", {
      cx: px, cy: plateTop - 34, rx: 104, ry: 70, fill: ref(side === "L" ? "auraL" : "auraR"),
      style: "opacity:0; transition: opacity 0.18s ease; pointer-events:none;"
    }, g);
    const hit = make("rect", {
      x: px - 86, y: plateTop - 136, width: 172, height: 160, fill: "#000", "fill-opacity": 0
    }, g);
    hit.addEventListener("click", () => {
      if (armedW !== null) dropWeight(side, armedW);
    });

    Array.of(-1, 1).forEach(k => {
      make("line", { x1: px, y1: cy, x2: px + k * 70, y2: plateTop + 3, stroke: "#B45309", "stroke-width": 1.8, "stroke-linecap": "round" }, g);
      make("line", { x1: px, y1: cy, x2: px + k * 70, y2: plateTop + 3, stroke: "#FDE68A", "stroke-opacity": 0.4, "stroke-width": 0.7 }, g);
    });

    make("rect", { x: px - PLATE_HALF, y: plateTop, width: PLATE_HALF * 2, height: 9, rx: 4.5, fill: ref("slateV"), filter: ref("shadow") }, g);
    make("rect", { x: px - PLATE_HALF + 4, y: plateTop + 1, width: PLATE_HALF * 2 - 8, height: 2, rx: 1, fill: "#FFFFFF", "fill-opacity": 0.4 }, g);

    const label = make("text", {
      x: px, y: plateTop + 23, "text-anchor": "middle", fill: "#64748B",
      "font-size": 11.5, "font-weight": 700, "font-family": FONT, "pointer-events": "none"
    }, g);
    label.textContent = side === "L" ? "Left" : "Right";

    const blocks = make("g", {}, g);
    pans[side] = { g, aura, hit, blocks, label, px };
  };
  buildPan("L");
  buildPan("R");

  make("circle", { cx, cy, r: 11, fill: ref("slateH"), stroke: "#0F172A", "stroke-width": 1 }, svg);
  make("circle", { cx, cy, r: 5.5, fill: ref("brassDot") }, svg);

  const applyAngle = (angle) => {
    curAngle = angle;
    beamG.style.transform = `rotate(${angle}deg)`;
    Object.values(pans).forEach(p => { p.g.style.transform = `rotate(${-angle}deg)`; });
  };
  applyAngle(0);

  const trayG = make("g", {}, svg);
  const dragLayer = make("g", { style: "pointer-events:none;" }, svg);
  /* ---------- Game Logic (100% Honest Gravity) ---------- */
  const isTilt = (q) => q.winType === "tilt_left" || q.winType === "tilt_right";

  function checkQuestSolved(q, leftSum, rightSum) {
    switch (q.winType) {
      case "balance":
        return leftSum === rightSum && leftWeights.length > 0;
      case "isolate_one":
        return leftSum === rightSum && leftWeights.length === 1 && Boolean(leftWeights.at(0).mystery);
      case "isolate_multi":
        return leftSum === rightSum && leftWeights.length > 0 && leftWeights.every(x => x.mystery);
      case "pair_split": {
        const crates = leftWeights.filter(x => x.mystery);
        return leftSum === rightSum
          && crates.length > 0
          && leftWeights.length === crates.length
          && rightWeights.length === crates.length
          && rightWeights.every(x => x.v === crates.at(0).v);
      }
      case "tilt_left":
        return leftSum > rightSum && leftWeights.length >= (q.minLeftCount || 1);
      case "tilt_right":
        return rightSum > leftSum && rightWeights.length >= (q.minRightCount || 1);
      default:
        return leftSum === rightSum && leftWeights.length > 0;
    }
  }

  function dropWeight(side, w) {
    const list = side === "L" ? leftWeights : rightWeights;
    list.push({ v: w, locked: false });
    lastAdded = { side, idx: list.length - 1 };
    armedW = null;
    hasInteracted = true;
    foley.tap(w, reduceMotion ? 0 : 0.1);
    renderScale();
  }

  const symbolOf = (item, wrap) => (item.label ? (wrap ? `(${item.label})` : item.label) : "x");
  const fmtSide = (arr) => (arr.length ? arr.map(x => (x.mystery ? symbolOf(x, arr.length > 1) : x.v)).join(" + ") : "0");

  function solvedEquationText(q, leftSum, rightSum) {
    if (q.winType === "pair_split") {
      const crates = leftWeights.filter(x => x.mystery);
      return `${crates.length}x = ${leftSum}   →   x = ${crates.at(0).v}`;
    }
    const sign = leftSum < rightSum ? "<" : (leftSum > rightSum ? ">" : "=");
    return `${fmtSide(leftWeights)}  ${sign}  ${fmtSide(rightWeights)}`;
  }

  /* ---------- Drawing Helpers ---------- */
  function drawBlocks(side) {
    const pan = pans[side];
    const weights = side === "L" ? leftWeights : rightWeights;
    pan.blocks.replaceChildren();

    weights.forEach((item, idx) => {
      const row = Math.floor(idx / M.perRow);
      const col = idx % M.perRow;
      const inRow = Math.min(M.perRow, weights.length - row * M.perRow);
      const bx = pan.px - (inRow * M.step - (M.step - M.bw)) / 2 + col * M.step;
      const isMystery = Boolean(item.mystery);
      const hasLabel = isMystery && Boolean(item.label);
      let h = Math.min(M.maxH, M.hBase + item.v * M.hScale);
      if (hasLabel) h = Math.max(h, M.narrow ? 50 : 42);
      const by = plateTop - h - row * M.rowStep;

      const g = make("g", { filter: ref("shadow"), style: item.locked ? "cursor: default;" : "cursor: pointer;" }, pan.blocks);
      const fill = hasLabel ? ref("glassViolet") : (isMystery ? ref(crateCracked ? "glassEm" : "glassGold") : ref(side === "L" ? "glassTeal" : "glassAmber"));
      const crateGlow = isMystery && activeHighlight === "crate";
      const revealedLabel = hasLabel && crateCracked;

      make("rect", {
        x: bx, y: by, width: M.bw, height: h, rx: 6, fill,
        stroke: crateGlow ? "#FFFFFF" : (revealedLabel ? "#6EE7B7" : (item.locked ? "#000000" : "#FFFFFF")),
        "stroke-opacity": crateGlow || revealedLabel ? 1 : (item.locked ? 0.25 : 0.55),
        "stroke-width": crateGlow ? 2.5 : (revealedLabel ? 2 : 1.1)
      }, g);
      make("rect", { x: bx + 2.5, y: by + 2.5, width: M.bw - 5, height: h * 0.4, rx: 4, fill: ref("gloss") }, g);
      make("rect", { x: bx + 2, y: by + h - 4, width: M.bw - 4, height: 2, rx: 1, fill: "#000", "fill-opacity": 0.22 }, g);

      if (isMystery && !hasLabel) {
        Array.of(0.22, 0.78).forEach(f => make("line", { x1: bx + 3, y1: by + h * f, x2: bx + M.bw - 3, y2: by + h * f, stroke: "#78350F", "stroke-opacity": 0.45, "stroke-width": 1.2 }, g));
      }

      if (hasLabel) {
        const fs = Math.min(M.labelFont, (M.bw - 5) / (item.label.length * 0.58));
        const t1 = make("text", { x: bx + M.bw / 2, y: by + (crateCracked ? h * 0.42 : h / 2 + fs * 0.35), "text-anchor": "middle", fill: "#F5F3FF", "font-size": fs, "font-weight": 800, "font-family": FONT, "pointer-events": "none" }, g);
        t1.textContent = item.label;
        if (crateCracked) {
          const t2 = make("text", { x: bx + M.bw / 2, y: by + h * 0.8, "text-anchor": "middle", fill: "#FFFFFF", "font-size": M.labelFont + 1, "font-weight": 800, "font-family": FONT, "pointer-events": "none" }, g);
          t2.textContent = `= ${item.v}`;
        }
      } else {
        const showQ = isMystery && !crateCracked;
        const fs = showQ ? M.crateFont : M.blockFont;
        const t = make("text", { x: bx + M.bw / 2, y: by + h / 2 + fs * 0.35, "text-anchor": "middle", fill: "#0B1120", "font-size": fs, "font-weight": 800, "font-family": FONT, "pointer-events": "none" }, g);
        t.textContent = showQ ? "x" : String(item.v);
      }

      if (!item.locked) {
        const r = M.narrow ? 8 : 6;
        make("circle", { cx: bx + M.bw - 3, cy: by + 3, r, fill: "#0B1120", "fill-opacity": 0.82, stroke: "#FFFFFF", "stroke-opacity": 0.5, "stroke-width": 0.8 }, g);
        const x = make("text", { x: bx + M.bw - 3, y: by + 3 + r * 0.38, "text-anchor": "middle", fill: "#FFFFFF", "font-size": r * 1.7, "font-weight": 800, "font-family": FONT, "pointer-events": "none" }, g);
        x.textContent = "×";
        g.addEventListener("click", (ev) => {
          ev.stopPropagation();
          (side === "L" ? leftWeights : rightWeights).splice(idx, 1);
          hasInteracted = true;
          foley.pop(item.v);
          renderScale();
        });
      }

      if (lastAdded && lastAdded.side === side && lastAdded.idx === idx && !reduceMotion && g.animate) {
        g.animate([{ transform: "translateY(-34px)", opacity: 0 }, { transform: "translateY(3px)", opacity: 1, offset: 0.7 }, { transform: "translateY(0)", opacity: 1 }], { duration: 300, easing: "ease-out" });
      }
    });
  }

  function drawTile(parent, w, x, y, strokeColor) {
    make("rect", { x, y, width: M.tileW, height: M.tileH, rx: 10, fill: ref("glassTile"), stroke: strokeColor, "stroke-opacity": strokeColor === "#FFFFFF" ? 0.95 : 0.4, "stroke-width": 1.6 }, parent);
    make("rect", { x: x + 3, y: y + 3, width: M.tileW - 6, height: M.tileH * 0.38, rx: 7, fill: ref("gloss") }, parent);
    make("rect", { x: x + 3, y: y + M.tileH - 5, width: M.tileW - 6, height: 2, rx: 1, fill: "#000", "fill-opacity": 0.3 }, parent);
    const t = make("text", { x: x + M.tileW / 2, y: y + M.tileH / 2 + M.tileFont * 0.35, "text-anchor": "middle", fill: "#F8FAFC", "font-size": M.tileFont, "font-weight": 800, "font-family": FONT, "pointer-events": "none" }, parent);
    t.textContent = `+${w}`;
  }
  /* ---------- Pointer Drag & Drop ---------- */
  const toSvg = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  };

  const panAnchor = (side) => {
    const s = side === "L" ? -1 : 1;
    const a = (curAngle * Math.PI) / 180;
    return { x: cx + s * halfLen * Math.cos(a), y: cy + s * halfLen * Math.sin(a) + 34 - 44 };
  };

  const nearestPan = (pt) => {
    let best = null, bestD = M.magnet;
    Array.of("L", "R").forEach(side => {
      const a = panAnchor(side);
      const d = Math.hypot(pt.x - a.x, (pt.y - a.y) * 0.85);
      if (d < bestD) { bestD = d; best = side; }
    });
    return best;
  };

  const updateAuras = (hover) => {
    const dragging = Boolean(drag && drag.moved);
    Array.of("L", "R").forEach(side => {
      pans[side].aura.style.opacity = String(hover === side ? 1 : (dragging ? 0.3 : (armedW !== null ? 0.42 : 0)));
    });
  };

  function buildGhost(w) {
    const g = make("g", { filter: ref("lift") }, dragLayer);
    const inner = make("g", { transform: `translate(${-M.tileW / 2},${-M.tileH / 2})` }, g);
    const rect = make("rect", { x: 0, y: 0, width: M.tileW, height: M.tileH, rx: 10, fill: ref("glassTile"), stroke: "#FFFFFF", "stroke-opacity": 0.9, "stroke-width": 1.8 }, inner);
    make("rect", { x: 3, y: 3, width: M.tileW - 6, height: M.tileH * 0.38, rx: 7, fill: ref("gloss") }, inner);
    const t = make("text", { x: M.tileW / 2, y: M.tileH / 2 + M.tileFont * 0.35, "text-anchor": "middle", fill: "#F8FAFC", "font-size": M.tileFont, "font-weight": 800, "font-family": FONT }, inner);
    t.textContent = `+${w}`;
    return { g, rect };
  }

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
    const lift = M.narrow ? 44 : 10;
    drag.ghost.g.setAttribute("transform", `translate(${pt.x},${pt.y - lift}) scale(1.1)`);
    const side = nearestPan({ x: pt.x, y: pt.y - lift });
    if (side !== drag.hover) {
      drag.hover = side;
      drag.ghost.rect.setAttribute("fill", ref(side === "L" ? "glassTeal" : side === "R" ? "glassAmber" : "glassTile"));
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
      if (d.hover) { dropWeight(d.hover, d.w); return; }
      renderScale();
      return;
    }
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

  const measureMetrics = () => ((svg.getBoundingClientRect().width || modalBox.clientWidth || VB_W) < 520 ? NARROW : WIDE);

  let resizeObs = null;
  if (typeof ResizeObserver !== "undefined") {
    resizeObs = new ResizeObserver(() => { if (!drag && measureMetrics() !== M) renderScale(); });
    resizeObs.observe(svg);
  }

  function teardown() {
    stopDrag();
    if (resizeObs) resizeObs.disconnect();
    modalBox.removeEventListener("pointerdown", unlockAudio);
    modalBox.removeEventListener("click", unlockAudio);
    foley.close();
  }

  /* ---------- Render ---------- */
  function renderScale() {
    const q = data.quests.at(questIdx);
    M = measureMetrics();
    eyebrow.textContent = q.badge;
    goalBar.textContent = q.goal;

    dotsWrap.innerHTML = "";
    data.quests.forEach((item, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "ctrl-btn";
      dot.style.padding = M.narrow ? "5px 11px" : "3px 9px";
      dot.style.fontSize = M.narrow ? "12.5px" : "11px";
      const isDone = completed.has(item.id);
      const isCurr = idx === questIdx;
      dot.style.borderColor = isCurr ? "#38BDF8" : (isDone ? "#10B981" : "#334155");
      dot.style.color = isCurr ? "#38BDF8" : (isDone ? "#10B981" : "#94A3B8");
      dot.textContent = isDone ? `✓ ${idx + 1}` : `${idx + 1}`;
      dot.onclick = () => { loadQuest(idx); renderScale(); };
      dotsWrap.appendChild(dot);
    });

    const leftSum = leftWeights.reduce((acc, item) => acc + item.v, 0);
    const rightSum = rightWeights.reduce((acc, item) => acc + item.v, 0);
    const diff = rightSum - leftSum;
    const solved = checkQuestSolved(q, leftSum, rightSum);
    if (solved) {
      completed.add(q.id);
      crateCracked = !isTilt(q);
    }
    if (solved && !prevSolved) foley.chime(reduceMotion ? 0.05 : 0.35);
    prevSolved = solved;

    const angle = Math.max(-18, Math.min(18, diff * 3.4));
    const level = angle === 0 && (leftWeights.length + rightWeights.length) > 0;
    applyAngle(angle);
    haloGold.style.opacity = level && !solved ? "1" : "0";
    haloEm.style.opacity = solved ? "1" : "0";

    pivotPoly.setAttribute("stroke", activeHighlight === "pivot" ? "#38BDF8" : "none");
    pivotPoly.setAttribute("stroke-width", activeHighlight === "pivot" ? "3" : "0");
    inlay.setAttribute("stroke", solved ? "#10B981" : (activeHighlight === "beam" ? "#38BDF8" : (level ? "#FDE68A" : "#94A3B8")));

    Object.values(pans).forEach(p => {
      p.label.setAttribute("font-size", M.panFont);
      p.label.setAttribute("y", plateTop + 10 + M.panFont);
      p.hit.style.cursor = armedW !== null ? "pointer" : "default";
    });
    drawBlocks("L");
    drawBlocks("R");
    lastAdded = null;
    updateAuras(null);

    if (armedW !== null) {
      trayHint.style.opacity = "1";
      trayHint.textContent = `Tap Left or Right pan to place +${armedW}`;
    } else if (!hasInteracted) {
      trayHint.style.opacity = "1";
      trayHint.textContent = "Drag weights onto a pan, or tap a weight then a pan";
    } else {
      trayHint.style.opacity = "0";
      trayHint.textContent = "";
    }

    const activeTray = (q.tray && q.tray.length) ? q.tray : fallbackTrays.at(questIdx);
    const shelfH = M.tileH + 24;
    const vbH = TRAY_Y + shelfH + 10;
    svg.setAttribute("viewBox", `0 0 ${VB_W} ${vbH}`);
    bgRect.setAttribute("height", vbH);

    trayG.replaceChildren();
    make("rect", { x: 80, y: TRAY_Y, width: VB_W - 160, height: shelfH, rx: 14, fill: ref("shelf"), stroke: "#243049", "stroke-width": 1.2 }, trayG);
    make("rect", { x: 82, y: TRAY_Y + 2, width: VB_W - 164, height: 3, rx: 1.5, fill: "#000", "fill-opacity": 0.35 }, trayG);

    const n = activeTray.length;
    const gap = M.narrow ? 10 : 12;
    const startX = cx - (n * M.tileW + (n - 1) * gap) / 2;
    activeTray.forEach((w, i) => {
      const armed = armedW === w;
      const x = startX + i * (M.tileW + gap);
      const y = TRAY_Y + 12 - (armed ? 5 : 0);
      const g = make("g", {
        tabindex: 0, role: "button",
        "aria-label": `Weight ${w}. Press Enter to pick up, or Left/Right arrow to place.`,
        filter: ref("shadow"),
        style: "cursor: grab; touch-action: none; transition: opacity 0.15s ease;"
      }, trayG);
      drawTile(g, w, x, y, armed ? "#FFFFFF" : "#CBD5E1");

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
      const el = idx >= 0 ? trayG.querySelectorAll("[role='button']").item(idx) : null;
      if (el && el.focus) el.focus({ preventScroll: true });
      focusW = null;
    }

    statusSlot.innerHTML = "";
    if (solved) {
      const card = document.createElement("div");
      card.style.padding = "12px 14px";
      card.style.borderRadius = "10px";
      card.style.background = "rgba(16, 185, 129, 0.12)";
      card.style.border = "1px solid #10B981";
      card.style.display = "flex";
      card.style.flexDirection = "column";
      card.style.gap = "8px";

      const topRow = document.createElement("div");
      topRow.style.display = "flex";
      topRow.style.alignItems = "center";
      topRow.style.justifyContent = "space-between";
      topRow.style.gap = "10px";
      topRow.style.flexWrap = "wrap";

      const eqText = document.createElement("div");
      eqText.style.fontSize = "17px";
      eqText.style.fontWeight = "800";
      eqText.style.color = "#34D399";
      eqText.style.fontFamily = FONT;
      eqText.textContent = solvedEquationText(q, leftSum, rightSum);
      topRow.appendChild(eqText);

      const isLast = questIdx === data.quests.length - 1;
      if (!isLast) {
        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "more-btn";
        nextBtn.style.margin = "0";
        nextBtn.style.padding = "6px 14px";
        nextBtn.style.borderColor = "#38BDF8";
        nextBtn.style.color = "#38BDF8";
        nextBtn.textContent = `Quest ${questIdx + 2} →`;
        nextBtn.onclick = () => { loadQuest(questIdx + 1); renderScale(); };
        topRow.appendChild(nextBtn);
      }

      const insightP = document.createElement("div");
      insightP.style.fontSize = "13.5px";
      insightP.style.lineHeight = "1.4";
      insightP.style.color = "#E2E8F0";
      insightP.style.textTransform = "none";
      insightP.textContent = q.insight;
      card.append(topRow, insightP);

      if (isLast) {
        const storyP = document.createElement("div");
        storyP.style.fontSize = "13px";
        storyP.style.lineHeight = "1.45";
        storyP.style.color = "#CBD5E1";
        storyP.style.paddingTop = "6px";
        storyP.style.borderTop = "1px solid rgba(16, 185, 129, 0.25)";
        storyP.textContent = `${data.rebelReward.badge} — ${data.rebelReward.story}`;
        card.appendChild(storyP);

        const vocabRow = document.createElement("div");
        vocabRow.style.display = "flex";
        vocabRow.style.flexWrap = "wrap";
        vocabRow.style.gap = "6px";
        data.microVocab.forEach(v => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "ctrl-btn";
          chip.style.borderColor = activeHighlight === v.target ? "#FDE68A" : "#38BDF8";
          chip.style.fontSize = "12px";
          chip.textContent = `${v.term}: ${v.gloss}`;
          chip.onclick = () => {
            activeHighlight = activeHighlight === v.target ? null : v.target;
            renderScale();
          };
          vocabRow.appendChild(chip);
        });
        card.appendChild(vocabRow);
      }

      statusSlot.appendChild(card);
    }
  }

  renderScale();
}

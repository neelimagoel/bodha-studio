import { state } from "./state.js";

export function updateTransform(vp) {
  vp.setAttribute("transform", `translate(${state.tx},${state.ty}) scale(${state.scale})`);
}

export function renderMap(vp, pillars, connections, onSelect) {
  const ns = vp.namespaceURI;
  const createEl = (tag, attrs = {}) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };

  vp.innerHTML = "";
  const nodeCoords = {};

  // 1. Dependency Arrows (Background)
  [
    "M 470 186 L 470 385", "M 850 186 L 850 385",
    "M 470 461 L 470 660", "M 850 461 L 850 660",
    "M 565 165 L 755 410", "M 755 165 L 565 410"
  ].forEach(d => {
    vp.appendChild(createEl("path", {
      d,
      fill: "none",
      class: "hierarchy-arrow",
      "marker-end": "url(#arrow)"
    }));
  });

  // 2. Spokes & Subtopics
  pillars.forEach(p => {
    const visibleSubs = p.subs.filter(s => s.minLevel <= state.level);
    const spacing = visibleSubs.length > 6 ? 29 : 33;
    const startY = p.y - ((visibleSubs.length - 1) * spacing) / 2;

    visibleSubs.forEach((s, i) => {
      const sy = startY + i * spacing;
      const boxW = Math.max(178, s.name.length * 7 + 26);
      const isLeft = p.side === "left";
      const parentEdgeX = isLeft ? p.x - 95 : p.x + 95;
      const subEdgeX = isLeft ? p.x - 145 : p.x + 145;
      const boxX = isLeft ? subEdgeX - boxW : subEdgeX;

      nodeCoords[s.id] = { x: subEdgeX, y: sy, pillarY: p.y, isLeft };

      const c1x = isLeft ? parentEdgeX - 24 : parentEdgeX + 24;
      const c2x = isLeft ? subEdgeX + 24 : subEdgeX - 24;
      vp.appendChild(createEl("path", {
        d: `M ${parentEdgeX} ${p.y} C ${c1x} ${p.y}, ${c2x} ${sy}, ${subEdgeX} ${sy}`,
        fill: "none",
        class: "spoke",
        stroke: p.color
      }));

      const dimmed = state.archetype !== "all" && s.archetype !== state.archetype;
      const selected = state.selectedId === s.id;
      const g = createEl("g", { class: `topic-group ${dimmed ? "dimmed" : ""} ${selected ? "selected" : ""}` });
      g.onclick = () => onSelect(s.id, p.id);

      g.appendChild(createEl("rect", {
        x: boxX, y: sy - 13, width: boxW, height: 26, rx: 13,
        class: "topic-pill", stroke: selected ? "#FFFFFF" : p.color
      }));
      const label = createEl("text", { x: boxX + boxW / 2, y: sy, class: "topic-text" });
      label.textContent = s.name;
      g.appendChild(label);
      vp.appendChild(g);
    });
  });

  // 3. Parent Pillars (Drawn BEFORE Concept Connections so bridge pills never hide underneath)
  pillars.forEach(p => {
    const w = 190, h = 64;
    const focused = state.focusedPillar === p.id && !state.selectedId;
    const g = createEl("g", { class: `parent-group ${focused ? "focused" : ""}` });
    g.onclick = () => onSelect(null, p.id);

    g.appendChild(createEl("rect", {
      x: p.x - w / 2 - 5, y: p.y - h / 2 - 5, width: w + 10, height: h + 10, rx: 17,
      class: "parent-ring", stroke: p.color
    }));
    g.appendChild(createEl("rect", {
      x: p.x - w / 2, y: p.y - h / 2, width: w, height: h, rx: 13,
      class: "parent-rect", fill: p.color
    }));
    const k = createEl("text", { x: p.x, y: p.y - 9, class: "parent-kicker" });
    k.textContent = p.num;
    g.appendChild(k);
    const t = createEl("text", { x: p.x, y: p.y + 12, class: "parent-title" });
    t.textContent = p.title;
    g.appendChild(t);
    vp.appendChild(g);
  });

  // 4. Concept Connections (Rendered above Pillar boxes with wide arc clearance)
  if (state.showConnections) {
    const hasSelection = Boolean(state.selectedId);
    connections.forEach((c, idx) => {
      const a = nodeCoords[c.from], b = nodeCoords[c.to];
      if (!a || !b) return;

      const startX = a.isLeft ? 565 : 755;
      const endX = b.isLeft ? 565 : 755;
      const startY = Math.max(a.pillarY - 22, Math.min(a.pillarY + 22, a.y));
      const endY = Math.max(b.pillarY - 22, Math.min(b.pillarY + 22, b.y));

      const sameSide = a.isLeft === b.isLeft;
      const arcOffset = 82 + (idx % 4) * 14;
      const ctrlX = sameSide
        ? (a.isLeft ? 565 + arcOffset : 755 - arcOffset)
        : 660;
      const ctrlY = (startY + endY) / 2;

      const isHighlighted = state.selectedId === c.from || state.selectedId === c.to;
      const baseOpacity = hasSelection ? (isHighlighted ? 1 : 0.16) : 0.62;
      const baseWidth = isHighlighted ? 2.8 : 1.75;

      const bridgeG = createEl("g", { class: "bridge-group" });

      const path = createEl("path", {
        d: `M ${startX} ${startY} Q ${ctrlX} ${ctrlY}, ${endX} ${endY}`,
        fill: "none",
        class: "bridge-path",
        stroke: c.color,
        style: `stroke-width: ${baseWidth}; opacity: ${baseOpacity}; cursor: pointer;`
      });
      bridgeG.appendChild(path);

      bridgeG.appendChild(createEl("circle", { cx: startX, cy: startY, r: 3.5, fill: c.color, opacity: baseOpacity }));
      bridgeG.appendChild(createEl("circle", { cx: endX, cy: endY, r: 3.5, fill: c.color, opacity: baseOpacity }));

      const labelX = 0.25 * startX + 0.5 * ctrlX + 0.25 * endX;
      const labelY = 0.25 * startY + 0.5 * ctrlY + 0.25 * endY;
      const pillW = c.label.length * 6.4 + 18;

      const pillG = createEl("g", {
        class: "bridge-pill",
        style: `opacity: ${isHighlighted ? 1 : 0}; transition: opacity 0.18s; pointer-events: none;`
      });
      pillG.appendChild(createEl("rect", {
        x: labelX - pillW / 2, y: labelY - 10, width: pillW, height: 20, rx: 10, stroke: c.color
      }));
      const pt = createEl("text", { x: labelX, y: labelY });
      pt.textContent = c.label;
      pillG.appendChild(pt);
      bridgeG.appendChild(pillG);

      bridgeG.onmouseenter = () => {
        pillG.style.opacity = "1";
        path.style.opacity = "1";
        path.style.strokeWidth = "3";
      };
      bridgeG.onmouseleave = () => {
        if (!isHighlighted) {
          pillG.style.opacity = "0";
          path.style.opacity = String(baseOpacity);
          path.style.strokeWidth = String(baseWidth);
        }
      };

      vp.appendChild(bridgeG);
    });
  }

  // 5. Tier Band Labels (Rendered above lines with crisp pill backdrop so text never collides)
  [
    { y: 78, text: "TIER 1 • BEDROCK" },
    { y: 348, text: "TIER 2 • STRUCTURE" },
    { y: 618, text: "TIER 3 • ABSTRACTION" }
  ].forEach(t => {
    vp.appendChild(createEl("line", {
      x1: 110, y1: t.y + 6, x2: 1210, y2: t.y + 6,
      stroke: "#1E293B", "stroke-width": 1, "stroke-dasharray": "4 4"
    }));
    vp.appendChild(createEl("rect", {
      x: 585, y: t.y - 11, width: 150, height: 20, rx: 10,
      fill: "#0B1120", stroke: "#1E293B", "stroke-width": 1
    }));
    const txt = createEl("text", {
      x: 660, y: t.y + 3, class: "tier-label", "text-anchor": "middle"
    });
    txt.textContent = t.text;
    vp.appendChild(txt);
  });

  updateTransform(vp);
}

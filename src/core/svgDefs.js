/* ==========================================================================
   Bodha Studio · src/core/svgDefs.js
   Shared Obsidian Glass, Brass, Slate, Halo, and Shadow SVG shaders.
   ========================================================================== */

export function injectStudioDefs(svg, ns, uid) {
  const make = (tag, attrs = {}, parent) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (parent) parent.appendChild(el);
    return el;
  };

  const defs = make("defs", {}, svg);
  const V = { x1: 0, y1: 0, x2: 0, y2: 1 };
  const H = { x1: 0, y1: 0, x2: 1, y2: 0 };

  const addGrad = (kind, id, attrs, stops) => {
    const g = make(
      kind === "radial" ? "radialGradient" : "linearGradient",
      { id: `${uid}-${id}`, ...attrs },
      defs
    );
    stops.forEach(([offset, color, opacity = 1]) =>
      make("stop", { offset, "stop-color": color, "stop-opacity": opacity }, g)
    );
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
  glass("glassViolet", "#DDD6FE", "#8B5CF6", "#5B21B6");
  glass("glassRose", "#FECDD3", "#F43F5E", "#9F1239");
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

  return (name) => `url(#${uid}-${name})`;
}

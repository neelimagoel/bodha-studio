import { state } from "./state.js";

function resolveUrl(ref) {
  if (ref.domain && ref.path) {
    const cleanDomain = ref.domain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
    const cleanPath = ref.path.replace(/^\/+/, "");
    return `https://${cleanDomain}/${cleanPath}`;
  }
  return ref.url || "#";
}

export function renderUxMap(vp, uxData, onSelectTenet) {
  const ns = vp.namespaceURI;
  const el = (tag, attrs = {}) => {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };

  vp.innerHTML = "";
  const cx = 660;
  const cy = 405;
  const radius = 215;

  const guidesLayer = el("g");
  const linesLayer = el("g");
  const nodesLayer = el("g");
  vp.appendChild(guidesLayer);
  vp.appendChild(linesLayer);
  vp.appendChild(nodesLayer);

  [radius, radius + 145].forEach((r, idx) => {
    guidesLayer.appendChild(el("circle", {
      cx, cy, r,
      fill: "none",
      stroke: "#334155",
      "stroke-width": idx === 0 ? "1.25" : "0.9",
      "stroke-dasharray": idx === 0 ? "5 5" : "2 6",
      opacity: idx === 0 ? "0.65" : "0.4"
    }));
  });

  const count = uxData.tenets.length;
  uxData.tenets.forEach((tenet, i) => {
    const angle = (-Math.PI / 2) + (i * (2 * Math.PI / count));
    const nx = cx + radius * Math.cos(angle);
    const ny = cy + radius * Math.sin(angle);
    const isSelected = state.selectedTenetId === tenet.id;

    const headerStr = `${tenet.id} • ${tenet.shortTitle.toUpperCase()}`;
    const maxChars = Math.max(headerStr.length, tenet.tagline.length);
    const cardW = Math.max(204, maxChars * 7.4 + 28);
    const cardH = 62;

    const midR = radius * 0.55;
    const ctrlX = cx + midR * Math.cos(angle + 0.12);
    const ctrlY = cy + midR * Math.sin(angle + 0.12);
    linesLayer.appendChild(el("path", {
      d: `M ${cx} ${cy} Q ${ctrlX} ${ctrlY} ${nx} ${ny}`,
      fill: "none",
      stroke: isSelected ? tenet.color : "#475569",
      "stroke-width": isSelected ? "3.2" : "1.8",
      opacity: isSelected ? "1" : "0.75"
    }));

    const refCount = tenet.references.length;
    tenet.references.forEach((ref, rIdx) => {
      const fanSpread = refCount === 1 ? 0 : (rIdx === 0 ? -0.52 : 0.52);
      const branchAngle = angle + fanSpread;
      const cosA = Math.cos(branchAngle);
      const sinA = Math.sin(branchAngle);

      const halfW = cardW / 2;
      const halfH = cardH / 2;
      const tX = Math.abs(cosA) > 0.001 ? halfW / Math.abs(cosA) : Infinity;
      const tY = Math.abs(sinA) > 0.001 ? halfH / Math.abs(sinA) : Infinity;
      const edgeDist = Math.min(tX, tY);

      const label = `📚 ${ref.author} ↗`;
      const pillW = Math.max(126, label.length * 7.2 + 22);
      const pillH = 26;

      const outwardGap = 62 + (Math.abs(cosA) * pillW * 0.42);
      const rx = nx + (edgeDist + outwardGap) * cosA;
      const ry = ny + (edgeDist + outwardGap) * sinA;

      const twigCtrlX = nx + ((edgeDist + outwardGap) * 0.55) * Math.cos(angle);
      const twigCtrlY = ny + ((edgeDist + outwardGap) * 0.55) * Math.sin(angle);
      linesLayer.appendChild(el("path", {
        d: `M ${nx} ${ny} Q ${twigCtrlX} ${twigCtrlY} ${rx} ${ry}`,
        fill: "none",
        stroke: tenet.color,
        "stroke-width": "1.4",
        "stroke-dasharray": "3 3",
        opacity: isSelected ? "0.95" : "0.65"
      }));

      const refG = el("g", {
        class: "topic-group",
        transform: `translate(${rx}, ${ry})`,
        style: "cursor: pointer;"
      });
      refG.appendChild(el("rect", {
        x: -pillW / 2,
        y: -pillH / 2,
        width: pillW,
        height: pillH,
        rx: pillH / 2,
        fill: "#0f172a",
        stroke: tenet.color,
        "stroke-width": isSelected ? "1.6" : "1.1"
      }));

      const refText = el("text", {
        x: 0,
        y: 4,
        "text-anchor": "middle",
        fill: "#e2e8f0",
        "font-size": "10.8",
        "font-weight": "500",
        "font-family": "system-ui, sans-serif"
      });
      refText.textContent = label;
      refG.appendChild(refText);

      refG.onclick = (e) => {
        e.stopPropagation();
        onSelectTenet(tenet.id);
        const targetUrl = resolveUrl(ref);
        if (targetUrl !== "#") window.open(targetUrl, "_blank", "noopener,noreferrer");
      };

      nodesLayer.appendChild(refG);
    });

    const g = el("g", {
      class: "topic-group",
      transform: `translate(${nx}, ${ny})`,
      style: "cursor: pointer;"
    });

    g.appendChild(el("rect", {
      x: -cardW / 2,
      y: -cardH / 2,
      width: cardW,
      height: cardH,
      rx: 14,
      fill: isSelected ? "#1e293b" : "#0f172a",
      stroke: tenet.color,
      "stroke-width": isSelected ? "3" : "1.8"
    }));

    const badge = el("text", {
      x: 0,
      y: -10,
      "text-anchor": "middle",
      fill: tenet.color,
      "font-size": "10.8",
      "font-weight": "700",
      "letter-spacing": "0.04em",
      "font-family": "system-ui, sans-serif"
    });
    badge.textContent = headerStr;

    const sub = el("text", {
      x: 0,
      y: 12,
      "text-anchor": "middle",
      fill: "#f8fafc",
      "font-size": "12",
      "font-weight": "600",
      "font-family": "system-ui, sans-serif"
    });
    sub.textContent = tenet.tagline;

    g.appendChild(badge);
    g.appendChild(sub);
    g.onclick = () => onSelectTenet(tenet.id);
    nodesLayer.appendChild(g);
  });

  const hub = el("g", {
    class: "parent-group",
    transform: `translate(${cx}, ${cy})`,
    style: "cursor: pointer;"
  });
  hub.appendChild(el("circle", {
    r: 82, fill: "#0f172a", stroke: "#f8fafc", "stroke-width": "2.5"
  }));
  hub.appendChild(el("circle", {
    r: 74, fill: "none", stroke: "#38bdf8", "stroke-width": "1", "stroke-dasharray": "4 4"
  }));

  const hubTitle = el("text", {
    x: 0, y: -7, "text-anchor": "middle",
    fill: "#f8fafc", "font-size": "15", "font-weight": "700",
    "font-family": "system-ui, sans-serif"
  });
  hubTitle.textContent = "Bodha UI/UX";

  const hubSub = el("text", {
    x: 0, y: 13, "text-anchor": "middle",
    fill: "#94a3b8", "font-size": "11.5",
    "font-family": "system-ui, sans-serif"
  });
  hubSub.textContent = "5 Design Tenets";

  hub.appendChild(hubTitle);
  hub.appendChild(hubSub);
  hub.onclick = () => onSelectTenet("CORE");
  nodesLayer.appendChild(hub);
}

export function renderUxInspector(drawer, uxData) {
  const tenet = uxData.tenets.find(t => t.id === state.selectedTenetId);

  if (!tenet) {
    drawer.innerHTML = `
      <div style="padding: 18px;">
        <div class="eyebrow">Design Manifesto & Architecture</div>
        <h2 style="margin: 4px 0 12px;">${uxData.coreAxiom.title}</h2>
        <p style="font-size: 13.5px; line-height: 1.6; color: #cbd5e1;">${uxData.coreAxiom.summary}</p>
        <div style="margin-top: 16px; padding: 12px; border-radius: 8px; background: rgba(255,255,255,0.04); font-size: 12.5px; color: #94a3b8;">
          Click any of the <strong>5 Design Tenets</strong> on the radial map to inspect its engineering mechanism, or click any <strong>📚 Researcher</strong> pill to open the source.
        </div>
      </div>
    `;
    return;
  }

  drawer.innerHTML = `
    <div style="padding: 18px;">
      <div class="eyebrow" style="color: ${tenet.color};">${tenet.id} • ${tenet.tagline}</div>
      <h2 style="margin: 4px 0 12px; font-size: 18px;">${tenet.title}</h2>

      <div style="margin-bottom: 16px;">
        <h4 style="margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8;">Architectural Mechanism</h4>
        <p style="margin: 0; font-size: 13.5px; line-height: 1.6; color: #f8fafc;">${tenet.mechanism}</p>
      </div>

      <div style="margin-bottom: 18px;">
        <h4 style="margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8;">Strict UI/UX Guardrails</h4>
        <ul style="margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.55; color: #cbd5e1;">
          ${tenet.designRules.map(rule => `<li style="margin-bottom: 6px;">${rule}</li>`).join("")}
        </ul>
      </div>

      <div>
        <h4 style="margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8;">Research & Pedagogical Grounding</h4>
        <div style="display: grid; gap: 10px;">
          ${tenet.references.map(ref => `
            <a href="${resolveUrl(ref)}" target="_blank" rel="noopener noreferrer" style="display: block; text-decoration: none; padding: 10px 12px; border-radius: 8px; border-left: 3px solid ${tenet.color}; background: rgba(255,255,255,0.04);">
              <div style="display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 13px; color: #f8fafc;">
                <span>📚 ${ref.author}</span>
                <span style="font-size: 11px; color: ${tenet.color};">Source ↗</span>
              </div>
              <div style="font-size: 11.5px; color: ${tenet.color}; margin: 2px 0 4px;">${ref.concept}</div>
              <div style="font-size: 12.5px; line-height: 1.5; color: #cbd5e1;">${ref.insight}</div>
            </a>
          `).join("")}
        </div>
      </div>
    </div>
  `;
}

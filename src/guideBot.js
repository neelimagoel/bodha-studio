/* ==========================================================================
   Bodha Studio · src/guideBot.js
   Zero-dependency Quick-Reply Guide Concierge.
   Opens gently on first visit; minimizes to a corner pill anytime.
   ========================================================================== */

export function initGuideBot(guideData, actions) {
  if (!guideData || !guideData.nodes) return;

  const STORAGE_KEY = "bodha_guide_seen_v1";
  const firstVisit = !localStorage.getItem(STORAGE_KEY);
  if (firstVisit) localStorage.setItem(STORAGE_KEY, "1");

  let isOpen = firstVisit;
  let currentNodeId = guideData.startNode || "welcome";
  const history = Array.of();

  /* ---------- Build DOM ---------- */
  const root = document.createElement("div");
  root.className = "guide-widget";
  root.setAttribute("aria-label", "Interactive Site Guide");

  const card = document.createElement("div");
  card.className = "guide-card";

  const head = document.createElement("div");
  head.className = "guide-head";
  head.innerHTML = `
    <div class="guide-title"><span>🧭</span> ${guideData.title}</div>
    <button type="button" class="guide-min-btn" aria-label="Minimize guide">—</button>
  `;

  const body = document.createElement("div");
  body.className = "guide-body";

  const msgEl = document.createElement("p");
  msgEl.className = "guide-msg";

  const optsEl = document.createElement("div");
  optsEl.className = "guide-options";

  body.append(msgEl, optsEl);
  card.append(head, body);

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "guide-fab";
  toggleBtn.innerHTML = `<span>🧭</span> Guide`;

  root.append(card, toggleBtn);
  document.body.appendChild(root);

  /* ---------- Execute Real App Actions ---------- */
  function runAction(act) {
    if (!act) return;
    switch (act.type) {
      case "set_mode":
        actions.setViewMode(act.mode);
        break;
      case "set_level":
        actions.setViewMode("curriculum");
        actions.setLevel(act.level);
        break;
      case "select_node":
        actions.setViewMode("curriculum");
        actions.selectNode(act.subId, act.pillarId);
        break;
      case "launch_studio":
        actions.setViewMode("curriculum");
        actions.selectNode(act.rungId, act.pillarId);
        actions.launchFulcrum(act.rungId);
        setOpen(false);
        break;
      case "open_modal":
        actions.openModal(act.target);
        break;
    }
  }

  /* ---------- Render Current Conversation Step ---------- */
  function renderNode(nodeId) {
    const node = guideData.nodes[nodeId] || guideData.nodes[guideData.startNode];
    currentNodeId = nodeId;
    msgEl.textContent = node.message;
    optsEl.innerHTML = "";

    (node.options || Array.of()).forEach(opt => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "guide-pill";
      btn.textContent = opt.label;
      btn.onclick = () => {
        if (opt.action) runAction(opt.action);
        if (opt.next) {
          history.push(currentNodeId);
          renderNode(opt.next);
        }
      };
      optsEl.appendChild(btn);
    });
  }

  function setOpen(nextState) {
    isOpen = nextState;
    card.style.display = isOpen ? "flex" : "none";
    toggleBtn.style.display = isOpen ? "none" : "inline-flex";
  }

  head.querySelector(".guide-min-btn").onclick = () => setOpen(false);
  toggleBtn.onclick = () => setOpen(true);

  renderNode(currentNodeId);
  setOpen(isOpen);
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

async function api(path, options = {}) {
  const isAiRequest = path.startsWith("/ai/") || path === "/assistant" || /^\/chats\/\d+\/messages$/.test(path);
  const logAiError = message => {
    if (isAiRequest) console.error(`AI request failed (${path}): ${message}`);
  };
  let response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
  } catch {
    const message = "Unable to connect to Study Space. Check your connection and try again.";
    logAiError(message);
    throw new Error(message);
  }
  const contentType = response.headers.get("content-type") || "";
  const body = await response.text();
  let data = {};
  if (contentType.includes("application/json")) {
    try { data = JSON.parse(body); } catch { data = {}; }
  } else if (body) {
    data.message = body.slice(0, 300);
  }
  if (!response.ok) {
    logAiError(data.error || data.message || `Request failed (HTTP ${response.status}).`);
    if (response.status === 401 && document.body.classList.contains("app-page")) {
      window.location.href = "login.html";
    }
    if (!contentType.includes("application/json") && (path.startsWith("/auth/") || path.startsWith("/"))) {
      throw new Error("Study Space is temporarily unavailable. Please try again later.");
    }
    if (response.status >= 500) {
      const savedMessage = String(data.error || data.message || "").includes("message was saved");
      throw new Error(savedMessage
        ? "Your message was saved, but the study assistant could not reply. Please try again."
        : "Study Space is temporarily unavailable. Please try again later.");
    }
    throw new Error(data.error || data.message || `Request failed (HTTP ${response.status}).`);
  }
  if (!contentType.includes("application/json")) {
    const message = "This feature is temporarily unavailable. Please try again later.";
    logAiError(message);
    throw new Error(message);
  }
  return data;
}

window.escapeHtml = escapeHtml;
window.api = api;

const rewardThemes = [
  { id: "green", name: "Study Green", cost: 0, description: "The calm, classic Study Space look." },
  { id: "ocean", name: "Ocean", cost: 100, description: "A cool blue accent for your workspace." },
  { id: "sunset", name: "Sunset", cost: 150, description: "A warm, energetic coral accent." },
  { id: "violet", name: "Violet", cost: 200, description: "A bright purple accent for your workspace." },
  { id: "midnight", name: "Midnight", cost: 250, description: "Deep navy surfaces with crisp blue accents." },
  { id: "forest-night", name: "Forest Night", cost: 300, description: "A dark woodland palette with soft green accents." },
  { id: "ember", name: "Ember", cost: 350, description: "A warm charcoal palette with glowing coral accents." },
];
const themeIds = rewardThemes.map(theme => theme.id);
let rewardState = null;
let rewardUserId = null;
let rewardInitializationError = null;
let resolveRewardsReady;
const rewardsReady = new Promise(resolve => { resolveRewardsReady = resolve; });

function renderRewardProgress() {
  if (!rewardState) return;
  const xpInLevel = rewardState.totalXp % 100;
  const level = Math.floor(rewardState.totalXp / 100) + 1;
  const levelLabel = document.getElementById("playerLevel");
  const xpLabel = document.getElementById("playerXp");
  const progress = document.getElementById("playerProgress");
  if (levelLabel) levelLabel.textContent = `Level ${level}`;
  if (xpLabel) xpLabel.textContent = `${xpInLevel}/100 XP`;
  if (progress) {
    progress.style.width = `${xpInLevel}%`;
    progress.setAttribute("aria-valuenow", String(xpInLevel));
  }
}

function saveRewardState(nextState) {
  if (!rewardUserId) throw new Error("Your rewards have not finished loading.");
  localStorage.setItem(`study-space-rewards:${rewardUserId}`, JSON.stringify(nextState));
  rewardState = nextState;
  applyRewardTheme();
  renderRewardProgress();
  window.dispatchEvent(new CustomEvent("study-rewards-updated"));
}

function applyRewardTheme() {
  if (rewardState) document.body.dataset.theme = rewardState.theme;
}

window.studyRewards = {
  themes: rewardThemes,
  whenReady: () => rewardsReady.then(() => {
    if (rewardInitializationError) throw rewardInitializationError;
    return rewardState;
  }),
  getState: () => {
    if (rewardInitializationError) throw rewardInitializationError;
    if (!rewardState) throw new Error("Your rewards have not finished loading.");
    return { ...rewardState, ownedThemes: [...rewardState.ownedThemes] };
  },
  award: async amount => {
    await window.studyRewards.whenReady();
    if (!Number.isInteger(amount) || amount <= 0) throw new Error("XP awards must be a positive whole number.");
    const previousLevel = Math.floor(rewardState.totalXp / 100) + 1;
    const nextState = {
      ...rewardState,
      xp: rewardState.xp + amount,
      totalXp: rewardState.totalXp + amount,
    };
    saveRewardState(nextState);
    const level = Math.floor(rewardState.totalXp / 100) + 1;
    return { amount, level, leveledUp: level > previousLevel };
  },
  buyTheme: async themeId => {
    await window.studyRewards.whenReady();
    const theme = rewardThemes.find(item => item.id === themeId);
    if (!theme) throw new Error("That theme is not available.");
    if (rewardState.ownedThemes.includes(themeId)) throw new Error("You already own this theme.");
    if (rewardState.xp < theme.cost) throw new Error("You need more XP to unlock this theme.");
    saveRewardState({
      ...rewardState,
      xp: rewardState.xp - theme.cost,
      ownedThemes: [...rewardState.ownedThemes, themeId],
      theme: themeId,
    });
  },
  selectTheme: async themeId => {
    await window.studyRewards.whenReady();
    if (!rewardState.ownedThemes.includes(themeId)) throw new Error("Unlock this theme before applying it.");
    saveRewardState({ ...rewardState, theme: themeId });
  },
  failInitialization: error => {
    if (rewardUserId || rewardInitializationError) return;
    rewardInitializationError = new Error(`Could not load your rewards: ${error.message}`);
    resolveRewardsReady();
  },
  initialize: userId => {
    if (rewardUserId) return;
    rewardUserId = String(userId);
    try {
      const saved = localStorage.getItem(`study-space-rewards:${rewardUserId}`);
      const parsed = saved ? JSON.parse(saved) : {};
      const ownedThemes = Array.isArray(parsed.ownedThemes)
        ? [...new Set(parsed.ownedThemes.filter(id => themeIds.includes(id)))]
        : [];
      if (!ownedThemes.includes("green")) ownedThemes.unshift("green");
      const xp = Number.isSafeInteger(parsed.xp) && parsed.xp >= 0 ? parsed.xp : 0;
      rewardState = {
        xp,
        totalXp: Number.isSafeInteger(parsed.totalXp) && parsed.totalXp >= xp ? parsed.totalXp : xp,
        ownedThemes,
        theme: ownedThemes.includes(parsed.theme) ? parsed.theme : "green",
      };
      saveRewardState(rewardState);
    } catch (error) {
      rewardInitializationError = new Error(`Could not load or save your rewards: ${error.message}`);
    } finally {
      resolveRewardsReady();
    }
  },
};

document.addEventListener("DOMContentLoaded", async () => {
  initializeGlobalAssistant();
  const sidebar = document.getElementById("appSidebar");
  if (sidebar) {
    const links = [
      ["WORKSPACE", [["Dashboard", "dashboard.html", "▦"], ["My Classes", "classes.html", "▤"], ["Notebooks", "notebooks.html", "▧"], ["Assignments", "assignments.html", "✓"], ["Calendar", "calendar.html", "◷"]]],
      ["STUDY TOOLS", [["AI Docs", "docs.html", "▤"], ["Study Tools", "study-tools.html", "✧"], ["Flashcards", "flashcard-creator.html", "▱"], ["Quizzes", "quizzes.html", "☷"], ["AI Chat", "ai-chat.html", "✦"]]],
      ["REWARDS", [["Level & Shop", "shop.html", "✧"]]],
      ["ACCOUNT", [["Settings", "settings.html", "⚙"], ["Profile", "profile.html", "○"]]],
    ];
    const current = location.pathname.split("/").pop();
    sidebar.innerHTML = `
      <a class="brand sidebar-brand" href="dashboard.html"><span class="brand-mark">S</span><span>Study Space</span></a>
      ${links.map(([label, items]) => `<div class="sidebar-group"><div class="sidebar-label">${label}</div><nav class="side-nav" aria-label="${label}">${items.map(([name, href, icon]) => `<a class="side-link ${current === href ? "active" : ""}" href="${href}"><span class="side-icon">${icon}</span><span>${name}</span></a>`).join("")}</nav></div>`).join("")}
      <div class="sidebar-bottom"><a class="sidebar-progress" href="shop.html"><span><strong id="playerLevel">Level 1</strong><span id="playerXp">0/100 XP</span></span><span class="progress-track"><span id="playerProgress" role="progressbar" aria-label="Progress to next level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></span></span><small>Study to earn XP · visit the shop →</small></a><div class="sidebar-tip"><span class="tip-icon">✦</span><strong>One thing at a time.</strong><p>A focused session is a good start.</p></div><button id="logoutButton" class="side-link sidebar-logout" type="button"><span class="side-icon">↩</span><span>Log out</span></button></div>`;
  }

  const appPage = document.body.classList.contains("app-page");
  if (!appPage) return;
  try {
    const { user } = await api("/auth/session");
    if (!user) {
      window.location.href = "login.html";
      return;
    }
    window.studyRewards.initialize(user.id);
    const displayName = document.getElementById("userDisplayName");
    const avatar = document.getElementById("userAvatar");
    if (displayName) displayName.textContent = user.name;
    if (avatar) avatar.textContent = user.name.trim().charAt(0).toUpperCase();
    const logout = document.getElementById("logoutButton");
    logout?.addEventListener("click", async () => {
      try {
        await api("/auth/logout", { method: "POST" });
        window.location.href = "index.html";
      } catch (error) {
        alert(error.message);
      }
    });
  } catch (error) {
    window.studyRewards.failInitialization(error);
    console.error(error);
  }
  window.addEventListener("study-rewards-updated", renderRewardProgress);
  document.getElementById("menuToggle")?.addEventListener("click", () => sidebar?.classList.toggle("open"));
});

function initializeGlobalAssistant() {
  const widget = document.createElement("section");
  widget.className = "global-assistant";
  widget.innerHTML = `
    <button class="global-assistant-toggle" type="button" aria-expanded="false" aria-controls="globalAssistantPanel" aria-label="Open Study Space assistant">✦</button>
    <div id="globalAssistantPanel" class="global-assistant-panel" hidden>
      <div class="global-assistant-heading"><div><strong>Study Space assistant</strong><small>Help with this page and your study workflow</small></div><button type="button" class="global-assistant-close" aria-label="Close assistant">×</button></div>
      <div class="global-assistant-messages" role="log" aria-live="polite"></div>
      <form class="global-assistant-form"><label class="sr-only" for="globalAssistantInput">Ask the Study Space assistant</label><textarea id="globalAssistantInput" rows="2" maxlength="2000" placeholder="How can I help?" required></textarea><button type="submit" class="button button-primary">Send</button></form>
      <p class="global-assistant-status form-message" role="status"></p>
    </div>`;
  document.body.append(widget);

  const toggle = widget.querySelector(".global-assistant-toggle");
  const panel = widget.querySelector(".global-assistant-panel");
  const form = widget.querySelector(".global-assistant-form");
  const input = widget.querySelector("#globalAssistantInput");
  const messages = widget.querySelector(".global-assistant-messages");
  const status = widget.querySelector(".global-assistant-status");
  const close = widget.querySelector(".global-assistant-close");
  const page = document.querySelector("main h1")?.textContent?.trim() || document.title;
  const history = [];
  let userChecked = false;
  let signedIn = false;

  function addMessage(role, content) {
    const item = document.createElement("p");
    item.className = `global-assistant-message ${role}`;
    item.textContent = content;
    messages.append(item);
    messages.scrollTop = messages.scrollHeight;
  }

  async function checkSession() {
    if (userChecked) return;
    userChecked = true;
    try {
      const { user } = await api("/auth/session");
      signedIn = Boolean(user);
      if (signedIn) {
        addMessage("assistant", `Hi! I can help you use ${page} and find the right Study Space tools.`);
        input.disabled = false;
      } else {
        addMessage("assistant", "Sign in to use the Study Space assistant. You can still browse the site without signing in.");
        const link = document.createElement("a");
        link.href = "login.html";
        link.textContent = "Sign in";
        link.className = "text-link";
        messages.append(link);
      }
    } catch (error) {
      status.textContent = error.message;
      userChecked = false;
    }
  }

  toggle.addEventListener("click", async () => {
    const open = panel.hidden;
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      await checkSession();
      if (signedIn) input.focus();
    }
  });
  close.addEventListener("click", () => {
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    toggle.focus();
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const prompt = input.value.trim();
    if (!prompt) return;
    await checkSession();
    if (!signedIn) return;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    input.disabled = true;
    status.textContent = "Thinking…";
    addMessage("user", prompt);
    try {
      const result = await api("/assistant", {
        method: "POST",
        body: JSON.stringify({ page, prompt, history }),
      });
      addMessage("assistant", result.answer);
      history.push({ role: "user", content: prompt }, { role: "assistant", content: result.answer });
      if (history.length > 8) history.splice(0, history.length - 8);
      input.value = "";
      status.textContent = "";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
      input.disabled = false;
      input.focus();
    }
  });
}

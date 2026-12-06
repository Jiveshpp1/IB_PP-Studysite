function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
  } catch {
    throw new Error(`Cannot reach Study Space at ${location.origin}. Start the server with "npm start" and open its forwarded URL, not localhost from another device.`);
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
    if (response.status === 401 && document.body.classList.contains("app-page")) {
      window.location.href = "login.html";
    }
    if (!contentType.includes("application/json") && (path.startsWith("/auth/") || path.startsWith("/"))) {
      throw new Error(`The Study Space API did not return JSON (HTTP ${response.status}). Start the app with "npm start" and open the Express server URL, not Live Server. ${data.message || ""}`);
    }
    throw new Error(data.error || data.message || `Request failed (HTTP ${response.status}).`);
  }
  if (!contentType.includes("application/json")) {
    throw new Error(`The Study Space API is unavailable at ${path}. Start the app with "npm start" and use the Express server URL.`);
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
  const sidebar = document.getElementById("appSidebar");
  if (sidebar) {
    const links = [
      ["WORKSPACE", [["Dashboard", "dashboard.html", "▦"], ["My Classes", "classes.html", "▤"], ["Notebooks", "notebooks.html", "▧"], ["Assignments", "assignments.html", "✓"], ["Calendar", "calendar.html", "◷"]]],
      ["STUDY TOOLS", [["Flashcards", "flashcard-creator.html", "▱"], ["Quizzes", "quizzes.html", "☷"], ["AI Chat", "ai-chat.html", "✦"]]],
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

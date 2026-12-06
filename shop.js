document.addEventListener("DOMContentLoaded", async () => {
  const shop = document.getElementById("themeShop");
  const message = document.getElementById("shopMessage");

  function render() {
    const state = window.studyRewards.getState();
    const level = Math.floor(state.totalXp / 100) + 1;
    const progress = state.totalXp % 100;
    document.getElementById("levelBadge").textContent = String(level);
    document.getElementById("levelHeading").textContent = `Level ${level}`;
    document.getElementById("levelXp").textContent = `${state.xp} XP available`;
    document.getElementById("levelHint").textContent = progress
      ? `${100 - progress} XP to your next level`
      : "Earn 100 XP to reach your next level";
    const progressBar = document.getElementById("levelProgress");
    progressBar.style.width = `${progress}%`;
    progressBar.setAttribute("aria-valuenow", String(progress));
    shop.innerHTML = window.studyRewards.themes.map(theme => {
      const owned = state.ownedThemes.includes(theme.id);
      const selected = state.theme === theme.id;
      const actionLabel = selected ? "Currently applied" : owned ? "Apply theme" : `Unlock · ${theme.cost} XP`;
      const disabled = selected || (!owned && state.xp < theme.cost);
      return `<article class="panel theme-card">
        <div class="theme-preview theme-preview-${theme.id}" aria-hidden="true"><span>Study Space</span><span class="theme-preview-dot"></span></div>
        <div class="theme-card-heading"><div><h3>${escapeHtml(theme.name)}</h3><p>${escapeHtml(theme.description)}</p></div>${selected ? '<span class="theme-status">Active</span>' : owned ? '<span class="theme-status">Owned</span>' : ""}</div>
        <button class="button ${owned ? "button-quiet" : "button-primary"} theme-action" type="button" data-theme="${escapeHtml(theme.id)}" ${disabled ? "disabled" : ""}>${actionLabel}</button>
      </article>`;
    }).join("");
  }

  shop.addEventListener("click", async event => {
    const button = event.target.closest("[data-theme]");
    if (!button || button.disabled) return;
    button.disabled = true;
    message.textContent = "";
    try {
      const state = window.studyRewards.getState();
      const themeId = button.dataset.theme;
      if (state.ownedThemes.includes(themeId)) {
        await window.studyRewards.selectTheme(themeId);
        message.textContent = "Theme applied.";
      } else {
        await window.studyRewards.buyTheme(themeId);
        message.textContent = "Theme unlocked and applied!";
      }
      render();
    } catch (error) {
      message.textContent = error.message;
      render();
    }
  });

  window.addEventListener("study-rewards-updated", render);
  try {
    await window.studyRewards.whenReady();
    render();
  } catch (error) {
    message.textContent = error.message;
  }
});

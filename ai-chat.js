document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("chatList");
  const messages = document.getElementById("chatMessages");
  const selectedChat = new URLSearchParams(location.search).get("chat");
  let activeId = selectedChat;
  let chats = [];

  function renderMessages(items) {
    messages.innerHTML = items.length ? items.map(item => {
      const isUser = item.role === "user";
      const sender = isUser ? "You" : "Study assistant";
      return `<article class="chat-message ${isUser ? "user" : "assistant"}" aria-label="${sender} message"><span class="chat-sender">${sender}</span><p>${escapeHtml(item.content)}</p></article>`;
    }).join("") : `<div class="empty-state"><span aria-hidden="true">✦</span><strong>Say hello to your study assistant</strong><p>Ask for an explanation, an example, or a practice question.</p></div>`;
    messages.scrollTop = messages.scrollHeight;
  }
  async function render() {
    const [loadedChats, config] = await Promise.all([api("/chats"), api("/config")]);
    chats = loadedChats;
    const availableProviders = config.ai.providers.filter(provider => provider.configured).map(provider => provider.name);
    document.getElementById("aiConfigNotice").textContent = availableProviders.length
      ? `AI backup order: ${availableProviders.join(" → ")}. Provider failures fall through automatically.`
      : "AI is not configured. Add GROQ_API_KEY, GEMINI_API_KEY, or OPENROUTER_API_KEY to the server environment.";
    list.innerHTML = chats.length ? chats.map(chat => {
      const active = String(chat.id) === String(activeId);
      return `<a class="class-row ${active ? "active" : ""}" href="ai-chat.html?chat=${chat.id}" ${active ? 'aria-current="page"' : ""}><span class="row-main"><strong>${escapeHtml(chat.title)}</strong><small>${new Date(chat.updated_at).toLocaleDateString()}</small></span><span class="task-arrow" aria-hidden="true">→</span></a>`;
    }).join("") : `<div class="empty-state"><strong>No conversations yet</strong><p>Create one to get started.</p></div>`;
    if (activeId) {
      const current = chats.find(chat => String(chat.id) === String(activeId));
      if (!current) throw new Error("Conversation not found.");
      document.getElementById("chatTitle").textContent = current.title;
      renderMessages(await api(`/chats/${activeId}/messages`));
    }
  }
  document.getElementById("newChat").addEventListener("click", async () => {
    try {
      const chat = await api("/chats", { method: "POST", body: JSON.stringify({ title: "New conversation" }) });
      location.href = `ai-chat.html?chat=${chat.id}`;
    } catch (error) { document.getElementById("chatMessage").textContent = error.message; }
  });
  document.getElementById("chatForm").addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("chatMessage");
    const text = document.getElementById("chatInput").value.trim();
    if (!activeId) { message.textContent = "Create or choose a conversation first."; return; }
    const button = event.target.querySelector("button");
    button.disabled = true;
    message.textContent = "Sending…";
    try {
      const result = await api(`/chats/${activeId}/messages`, { method: "POST", body: JSON.stringify({ content: text }) });
      document.getElementById("chatInput").value = "";
      let xpMessage = "";
      try {
        const reward = await window.studyRewards.award(5);
        xpMessage = ` +5 XP.${reward.leveledUp ? ` Level up! You reached level ${reward.level}.` : ""}`;
      } catch (error) {
        xpMessage = ` Reply received, but XP could not be saved: ${error.message}`;
      }
      renderMessages(await api(`/chats/${activeId}/messages`));
      const provider = result.provider ? `Answered by ${result.provider}.` : "Study assistant replied.";
      message.textContent = `${provider}${xpMessage}`;
    } catch (error) {
      message.textContent = error.message;
      if (error.message.includes("message was saved")) renderMessages(await api(`/chats/${activeId}/messages`));
    } finally { button.disabled = false; }
  });
  render().catch(error => { document.getElementById("chatMessage").textContent = error.message; });
});

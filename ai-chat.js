document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("chatList");
  const messages = document.getElementById("chatMessages");
  const notebookSelect = document.getElementById("chatNotebook");
  const documentSelect = document.getElementById("chatDocuments");
  const thread = document.getElementById("chatThread");
  const chatForm = document.getElementById("chatForm");
  const chatInput = document.getElementById("chatInput");
  const selectedChat = new URLSearchParams(location.search).get("chat");
  let activeId = selectedChat;
  let selectedNotebookId = "";
  let chats = [];
  let notebooks = [];
  let documents = [];
  const quizTools = new Map();
  const flashcardTools = new Map();

  function formattedHtml(value) {
    const text = String(value ?? "");
    if (!window.marked?.parse || !window.DOMPurify?.sanitize) {
      document.getElementById("chatRenderNotice").hidden = false;
      return escapeHtml(text).replace(/\n/g, "<br>");
    }
    const template = document.createElement("template");
    template.innerHTML = DOMPurify.sanitize(marked.parse(text));
    template.content.querySelectorAll("a").forEach(link => {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    });
    return template.innerHTML;
  }

  function formattedInlineHtml(value) {
    const text = String(value ?? "");
    if (!window.marked?.parseInline || !window.DOMPurify?.sanitize) {
      document.getElementById("chatRenderNotice").hidden = false;
      return escapeHtml(text);
    }
    const template = document.createElement("template");
    template.innerHTML = DOMPurify.sanitize(marked.parseInline(text));
    template.content.querySelectorAll("a").forEach(link => {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    });
    return template.innerHTML;
  }

  function parseStudyTool(content) {
    const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try {
      return JSON.parse(cleaned).studyTool || null;
    } catch {
      return null;
    }
  }

  function renderQuiz(messageId, tool) {
    if (!Array.isArray(tool.questions) || !tool.questions.length) return null;
    quizTools.set(String(messageId), tool);
    const questions = tool.questions.map((question, questionIndex) => `
      <section class="chat-quiz-question" data-question-index="${questionIndex}">
        <h4>${questionIndex + 1}. <span class="chat-rich-content">${formattedInlineHtml(question.prompt)}</span></h4>
        ${question.options.map((option, optionIndex) => `
          <label class="chat-quiz-option" data-option-index="${optionIndex}">
            <input type="radio" name="question-${messageId}-${questionIndex}" value="${optionIndex}" required>
            <span class="chat-rich-content">${formattedInlineHtml(option)}</span>
          </label>`).join("")}
      </section>`).join("");
    return `<section class="chat-study-tool" aria-label="Interactive quiz">
      <div class="chat-study-tool-heading"><strong>${escapeHtml(tool.title || "Quick quiz")}</strong><span class="material-type">QUIZ</span></div>
      <form data-chat-quiz="${escapeHtml(messageId)}">${questions}
        <button class="button button-primary" type="submit">Check answers</button>
        <p class="chat-quiz-result" data-quiz-result role="status" aria-live="polite"></p>
        <div data-quiz-review></div>
      </form>
    </section>`;
  }

  function renderFlashcards(messageId, tool) {
    if (!Array.isArray(tool.cards) || !tool.cards.length) return null;
    flashcardTools.set(String(messageId), { tool, index: 0, flipped: false });
    return `<section class="chat-study-tool" data-flashcard="${escapeHtml(messageId)}" aria-label="Interactive flashcards">
      <div class="chat-study-tool-heading"><strong>${escapeHtml(tool.title || "Flashcards")}</strong><span class="material-type">FLASHCARDS</span></div>
      <div class="chat-flashcard-face" role="button" tabindex="0" data-flashcard-action="flip" aria-label="Show answer">
        <div class="chat-rich-content" data-flashcard-content></div>
      </div>
      <div class="chat-flashcard-controls">
        <button class="button button-quiet" type="button" data-flashcard-action="previous">Previous</button>
        <span class="chat-flashcard-progress" data-flashcard-progress></span>
        <button class="button button-quiet" type="button" data-flashcard-action="next">Next</button>
      </div>
    </section>`;
  }

  function renderAssistantMessage(item) {
    const tool = parseStudyTool(item.content);
    if (tool?.type === "quiz") {
      const quiz = renderQuiz(item.id, tool);
      if (quiz) return quiz;
    }
    if (tool?.type === "flashcards") {
      const cards = renderFlashcards(item.id, tool);
      if (cards) return cards;
    }
    return `<div class="chat-rich-content">${formattedHtml(item.content)}</div>`;
  }

  function updateFlashcard(messageId) {
    const state = flashcardTools.get(String(messageId));
    const widget = messages.querySelector(`[data-flashcard="${CSS.escape(String(messageId))}"]`);
    if (!state || !widget) return;
    const card = state.tool.cards[state.index];
    widget.querySelector("[data-flashcard-content]").innerHTML = formattedHtml(state.flipped ? card.definition : card.term);
    widget.querySelector("[data-flashcard-progress]").textContent = `Card ${state.index + 1} of ${state.tool.cards.length}${state.flipped ? " · Answer" : " · Question"}`;
    widget.querySelector('[data-flashcard-action="flip"]').setAttribute("aria-label", state.flipped ? "Show question" : "Show answer");
  }

  function renderMessages(items) {
    quizTools.clear();
    flashcardTools.clear();
    messages.innerHTML = items.length ? items.map(item => {
      const isUser = item.role === "user";
      const sender = isUser ? "You" : "Study assistant";
      const content = isUser
        ? `<div class="chat-user-content">${escapeHtml(item.content)}</div>`
        : renderAssistantMessage(item);
      return `<article class="chat-message ${isUser ? "user" : "assistant"}" aria-label="${sender} message"><span class="chat-sender">${sender}</span>${content}</article>`;
    }).join("") : `<div class="empty-state"><span aria-hidden="true">✦</span><strong>Say hello to your study assistant</strong><p>Ask for an explanation, an example, or a practice question.</p></div>`;
    flashcardTools.forEach((_state, messageId) => updateFlashcard(messageId));
    if (typeof window.renderMathInElement === "function") {
      renderMathInElement(messages, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "\\[", right: "\\]", display: true },
          { left: "\\(", right: "\\)", display: false },
          { left: "$", right: "$", display: false },
        ],
        throwOnError: false,
        strict: "ignore",
      });
    } else {
      document.getElementById("chatRenderNotice").hidden = false;
    }
    messages.scrollTop = messages.scrollHeight;
  }

  function renderNotebookOptions() {
    const current = chats.find(chat => String(chat.id) === String(activeId));
    if (current) selectedNotebookId = current.notebook_id ? String(current.notebook_id) : "";
    notebookSelect.innerHTML = `<option value="">No notebook context</option>${notebooks.map(notebook =>
      `<option value="${notebook.id}">${escapeHtml(notebook.title)}</option>`
    ).join("")}`;
    notebookSelect.value = selectedNotebookId;
  }

  function renderDocumentOptions(attachedIds = []) {
    documentSelect.innerHTML = documents.map(item =>
      `<option value="${item.id}" ${attachedIds.includes(Number(item.id)) ? "selected" : ""}>${escapeHtml(item.title)}</option>`
    ).join("");
    documentSelect.disabled = !activeId;
  }

  async function render() {
    const [loadedChats, config, loadedNotebooks, loadedDocuments] = await Promise.all([
      api("/chats"), api("/config"), api("/notebooks"), api("/documents"),
    ]);
    chats = loadedChats;
    notebooks = loadedNotebooks;
    documents = loadedDocuments;
    const availableProviders = config.ai.providers.filter(provider => provider.configured).map(provider => provider.name);
    document.getElementById("aiConfigNotice").textContent = availableProviders.length
      ? "AI study assistance is ready."
      : "AI study assistance is temporarily unavailable. The rest of Study Space is still ready to use.";
    if (!config.ai.available) {
      console.error("AI study assistance is unavailable because no AI provider is configured.");
    }
    list.innerHTML = chats.length ? chats.map(chat => {
      const active = String(chat.id) === String(activeId);
      return `<div class="class-row ${active ? "active" : ""}"><a class="row-main conversation-link" href="ai-chat.html?chat=${chat.id}" ${active ? 'aria-current="page"' : ""}><strong>${escapeHtml(chat.title)}</strong><small>${new Date(chat.updated_at).toLocaleDateString()}</small></a><button class="link-button" type="button" data-delete-chat="${chat.id}" aria-label="Delete ${escapeHtml(chat.title)}">Delete</button></div>`;
    }).join("") : `<div class="empty-state"><strong>No conversations yet</strong><p>Create one to get started.</p></div>`;
    renderNotebookOptions();
    if (activeId) {
      const current = chats.find(chat => String(chat.id) === String(activeId));
      if (!current) throw new Error("Conversation not found.");
      document.getElementById("chatTitle").textContent = current.title;
      const [chatMessages, attachedDocuments] = await Promise.all([
        api(`/chats/${activeId}/messages`),
        api(`/chats/${activeId}/documents`),
      ]);
      renderDocumentOptions(attachedDocuments.map(item => Number(item.id)));
      renderMessages(chatMessages);
    } else {
      document.getElementById("chatTitle").textContent = "Choose a conversation";
      renderDocumentOptions();
      renderMessages([]);
    }
  }

  list.addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-chat]");
    if (!button || !confirm("Delete this conversation and all of its messages?")) return;
    button.disabled = true;
    try {
      await api(`/chats/${button.dataset.deleteChat}`, { method: "DELETE" });
      if (String(activeId) === button.dataset.deleteChat) {
        activeId = null;
        selectedNotebookId = "";
        history.replaceState(null, "", "ai-chat.html");
      }
      await render();
      document.getElementById("chatMessage").textContent = "Conversation deleted.";
    } catch (error) {
      button.disabled = false;
      document.getElementById("chatMessage").textContent = error.message;
    }
  });

  async function createChat(title = "New conversation") {
    const chat = await api("/chats", {
      method: "POST",
      body: JSON.stringify({
        title,
        notebook_id: selectedNotebookId ? Number(selectedNotebookId) : null,
      }),
    });
    activeId = String(chat.id);
    history.replaceState(null, "", `ai-chat.html?chat=${chat.id}`);
    await render();
  }

  document.getElementById("newChat").addEventListener("click", async () => {
    try {
      await createChat();
    } catch (error) {
      document.getElementById("chatMessage").textContent = error.message;
    }
  });

  notebookSelect.addEventListener("change", async () => {
    const previous = selectedNotebookId;
    selectedNotebookId = notebookSelect.value;
    if (!activeId) return;
    notebookSelect.disabled = true;
    try {
      await api(`/chats/${activeId}`, {
        method: "PATCH",
        body: JSON.stringify({ notebook_id: selectedNotebookId ? Number(selectedNotebookId) : null }),
      });
      await render();
      document.getElementById("chatMessage").textContent = selectedNotebookId
        ? "Notebook context saved. New replies can use its notes, uploaded text, and linked documents."
        : "Notebook context removed.";
    } catch (error) {
      selectedNotebookId = previous;
      notebookSelect.value = previous;
      document.getElementById("chatMessage").textContent = error.message;
    } finally {
      notebookSelect.disabled = false;
    }
  });

  document.getElementById("saveChatDocuments").addEventListener("click", async () => {
    if (!activeId) {
      document.getElementById("chatMessage").textContent = "Create or choose a conversation first.";
      return;
    }
    const button = document.getElementById("saveChatDocuments");
    const documentIds = [...documentSelect.selectedOptions].map(option => Number(option.value));
    button.disabled = true;
    try {
      await api(`/chats/${activeId}/documents`, {
        method: "PUT",
        body: JSON.stringify({ documentIds }),
      });
      document.getElementById("chatMessage").textContent = "Document context saved. New replies can use the selected drafts.";
    } catch (error) {
      document.getElementById("chatMessage").textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  chatForm.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("chatMessage");
    const text = chatInput.value.trim();
    if (!activeId) {
      message.textContent = "Create or choose a conversation first.";
      return;
    }
    if (!text) return;
    const button = chatForm.querySelector('button[type="submit"]');
    button.disabled = true;
    message.textContent = "Sending…";
    try {
      const result = await api(`/chats/${activeId}/messages`, { method: "POST", body: JSON.stringify({ content: text }) });
      chatInput.value = "";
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
    } finally {
      button.disabled = false;
    }
  });

  document.querySelectorAll("[data-quick-prompt]").forEach(button => button.addEventListener("click", async () => {
    const prompt = button.dataset.quickPrompt === "quiz"
      ? "Make an interactive quiz about the selected notebook, or ask me what topic to use if no notebook is selected."
      : "Make interactive flashcards about the selected notebook, or ask me what topic to use if no notebook is selected.";
    try {
      if (!activeId) await createChat();
      chatInput.value = prompt;
      chatForm.requestSubmit();
    } catch (error) {
      document.getElementById("chatMessage").textContent = error.message;
    }
  }));

  messages.addEventListener("submit", event => {
    const form = event.target.closest("[data-chat-quiz]");
    if (!form) return;
    event.preventDefault();
    const tool = quizTools.get(form.dataset.chatQuiz);
    if (!tool) return;
    let score = 0;
    tool.questions.forEach((question, questionIndex) => {
      const selected = form.querySelector(`input[name="question-${form.dataset.chatQuiz}-${questionIndex}"]:checked`);
      if (Number(selected?.value) === question.correct_option) score += 1;
      const questionElement = form.querySelector(`[data-question-index="${questionIndex}"]`);
      questionElement.querySelectorAll("[data-option-index]").forEach(label => {
        const optionIndex = Number(label.dataset.optionIndex);
        if (optionIndex === question.correct_option) label.classList.add("is-correct");
        else if (selected && optionIndex === Number(selected.value)) label.classList.add("is-incorrect");
      });
    });
    form.querySelectorAll("input").forEach(input => { input.disabled = true; });
    form.querySelector('button[type="submit"]').disabled = true;
    form.querySelector("[data-quiz-result]").textContent = `You got ${score} out of ${tool.questions.length}.`;
    form.querySelector("[data-quiz-review]").innerHTML = tool.questions.map((question, index) =>
      question.explanation ? `<div class="chat-quiz-explanation"><strong>${index + 1}.</strong> <div class="chat-rich-content">${formattedHtml(question.explanation)}</div></div>` : ""
    ).join("");
    if (typeof window.renderMathInElement === "function") renderMathInElement(form, { throwOnError: false, strict: "ignore" });
  });

  messages.addEventListener("click", event => {
    const action = event.target.closest("[data-flashcard-action]");
    if (!action) return;
    const widget = action.closest("[data-flashcard]");
    const state = flashcardTools.get(widget?.dataset.flashcard);
    if (!state) return;
    if (action.dataset.flashcardAction === "flip") state.flipped = !state.flipped;
    if (action.dataset.flashcardAction === "next") {
      state.index = (state.index + 1) % state.tool.cards.length;
      state.flipped = false;
    }
    if (action.dataset.flashcardAction === "previous") {
      state.index = (state.index - 1 + state.tool.cards.length) % state.tool.cards.length;
      state.flipped = false;
    }
    updateFlashcard(widget.dataset.flashcard);
    if (typeof window.renderMathInElement === "function") renderMathInElement(widget, { throwOnError: false, strict: "ignore" });
  });

  messages.addEventListener("keydown", event => {
    if ((event.key !== "Enter" && event.key !== " ") || !event.target.matches('[data-flashcard-action="flip"]')) return;
    event.preventDefault();
    event.target.click();
  });

  const fullscreenButton = document.getElementById("toggleChatFullscreen");
  function updateFullscreenButton() {
    const fullscreen = document.fullscreenElement === thread || thread.classList.contains("is-fullscreen");
    fullscreenButton.textContent = fullscreen ? "Exit full screen" : "Full screen";
    fullscreenButton.setAttribute("aria-pressed", String(fullscreen));
  }
  fullscreenButton.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement === thread) await document.exitFullscreen();
      else if (document.fullscreenElement) await document.exitFullscreen();
      else if (typeof thread.requestFullscreen === "function") await thread.requestFullscreen();
      else thread.classList.toggle("is-fullscreen");
      updateFullscreenButton();
    } catch (error) {
      document.getElementById("chatMessage").textContent = `Could not change fullscreen mode: ${error.message}`;
    }
  });
  document.addEventListener("fullscreenchange", updateFullscreenButton);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && thread.classList.contains("is-fullscreen")) thread.classList.remove("is-fullscreen");
    updateFullscreenButton();
  });

  render().catch(error => { document.getElementById("chatMessage").textContent = error.message; });
});

document.addEventListener("DOMContentLoaded", () => {
  const documentList = document.getElementById("documentList");
  const documentForm = document.getElementById("documentForm");
  const documentContent = document.getElementById("documentContent");
  const writingSources = document.getElementById("writingSources");
  const writingAction = document.getElementById("writingAction");
  const generateWriting = document.getElementById("generateWriting");
  const query = new URLSearchParams(location.search);
  const documentIdFromUrl = query.get("doc");
  const notebookIdFromUrl = query.get("notebook");
  let documents = [];
  let personas = [];
  let notebooks = [];
  let chats = [];
  let flashcardSets = [];
  let sources = [];
  let activeDocumentId = null;

  function sourceOptions(label, name, items) {
    return `<fieldset><legend>${label}</legend>${items.length
      ? items.map(item => `<label class="source-option"><input type="checkbox" name="${name}" value="${item.id}"><span>${escapeHtml(item.title || item.name)}</span></label>`).join("")
      : `<p class="small-note">No ${label.toLowerCase()} saved yet.</p>`}</fieldset>`;
  }

  function selected(name) {
    return [...writingSources.querySelectorAll(`input[name="${name}"]:checked`)].map(input => Number(input.value));
  }

  async function selectDocument(item) {
    activeDocumentId = Number(item.id);
    documentList.querySelectorAll("[data-document-id]").forEach(item =>
      item.classList.toggle("active", Number(item.dataset.documentId) === activeDocumentId)
    );
    let fullDocument = item;
    try {
      if (typeof item.content !== "string") fullDocument = await api(`/documents/${activeDocumentId}`);
    } catch (error) {
      document.getElementById("documentMessage").textContent = error.message;
      return;
    }
    if (Number(fullDocument.id) !== activeDocumentId) return;
    document.getElementById("documentTitle").value = fullDocument.title;
    documentContent.value = fullDocument.content || "";
    document.getElementById("documentNotebook").value = fullDocument.notebook_id || "";
    document.getElementById("documentPersona").value = fullDocument.persona_id || "";
    document.getElementById("openStudyTools").href = `study-tools.html?doc=${activeDocumentId}`;
    document.getElementById("openFlashcards").href = `flashcard-creator.html?doc=${activeDocumentId}`;
    document.getElementById("openQuiz").href = `quizzes.html?doc=${activeDocumentId}`;
    document.getElementById("documentMessage").textContent = "";
  }

  async function render() {
    [documents, personas, notebooks, chats, flashcardSets, sources] = await Promise.all([
      api("/documents"), api("/writing-personas"), api("/notebooks"), api("/chats"),
      api("/flashcard-sets"), api("/sources"),
    ]);
    document.getElementById("documentNotebook").innerHTML =
      `<option value="">No notebook</option>${notebooks.map(item => `<option value="${item.id}">${escapeHtml(item.title)}</option>`).join("")}`;
    document.getElementById("documentPersona").innerHTML =
      `<option value="">Default writing style</option>${personas.map(item => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join("")}`;
    writingSources.innerHTML = [
      sourceOptions("Notebooks", "notebookIds", notebooks),
      sourceOptions("AI conversations", "chatIds", chats),
      sourceOptions("Flashcard sets", "flashcardSetIds", flashcardSets),
      sourceOptions("Documents", "documentIds", documents),
      sourceOptions("Saved sources", "sourceIds", sources),
    ].join("");
    documentList.innerHTML = documents.length ? documents.map(item =>
      `<div class="class-row ${Number(item.id) === activeDocumentId ? "active" : ""}" data-document-id="${item.id}">
        <button class="docs-document-link" type="button" data-open-document="${item.id}"><strong>${escapeHtml(item.title)}</strong><small>${new Date(item.updated_at).toLocaleDateString()}</small></button>
        <button class="link-button" type="button" data-delete-document="${item.id}">Delete</button>
      </div>`
    ).join("") : `<div class="empty-state"><strong>No documents yet</strong><p>Create a document to start writing.</p></div>`;
    document.getElementById("personaList").innerHTML = personas.map(persona =>
      `<div class="class-row"><span class="row-main"><strong>${escapeHtml(persona.name)}</strong><small>${escapeHtml(persona.tone)} · ${escapeHtml(persona.style)}</small></span><button class="link-button" type="button" data-delete-persona="${persona.id}">Delete</button></div>`
    ).join("") || `<p class="small-note">Create a persona to save a writing style.</p>`;
    if (activeDocumentId) {
      const current = documents.find(item => Number(item.id) === activeDocumentId);
      if (current) await selectDocument(current);
      else createNewDocument();
    } else if (documentIdFromUrl) {
      const requested = documents.find(item => String(item.id) === documentIdFromUrl);
      if (requested) await selectDocument(requested);
      else createNewDocument();
    } else if (notebookIdFromUrl) {
      createNewDocument();
    } else if (documents.length) {
      await selectDocument(documents[0]);
    }
  }

  function createNewDocument() {
    activeDocumentId = null;
    documentForm.reset();
    documentList.querySelectorAll("[data-document-id]").forEach(item => item.classList.remove("active"));
    document.getElementById("openStudyTools").href = "study-tools.html";
    document.getElementById("openFlashcards").href = "flashcard-creator.html";
    document.getElementById("openQuiz").href = "quizzes.html";
    if (notebookIdFromUrl) document.getElementById("documentNotebook").value = notebookIdFromUrl;
    document.getElementById("documentMessage").textContent = "";
  }

  function documentPayload() {
    return {
      title: document.getElementById("documentTitle").value.trim(),
      content: documentContent.value,
      notebook_id: document.getElementById("documentNotebook").value
        ? Number(document.getElementById("documentNotebook").value) : null,
      persona_id: document.getElementById("documentPersona").value
        ? Number(document.getElementById("documentPersona").value) : null,
    };
  }

  async function saveCurrentDocument() {
    const payload = documentPayload();
    const saved = activeDocumentId
      ? await api(`/documents/${activeDocumentId}`, { method: "PATCH", body: JSON.stringify(payload) })
      : await api("/documents", { method: "POST", body: JSON.stringify(payload) });
    activeDocumentId = Number(saved.id);
    await render();
    return saved;
  }

  documentForm.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("documentMessage");
    try {
      await saveCurrentDocument();
      message.textContent = "Document saved.";
    } catch (error) {
      message.textContent = error.message;
    }
  });

  document.getElementById("newDocument").addEventListener("click", createNewDocument);

  documentList.addEventListener("click", async event => {
    const openButton = event.target.closest("[data-open-document]");
    const deleteButton = event.target.closest("[data-delete-document]");
    if (openButton) {
      const item = documents.find(document => Number(document.id) === Number(openButton.dataset.openDocument));
      if (item) selectDocument(item);
      return;
    }
    if (!deleteButton || !confirm("Delete this document?")) return;
    try {
      await api(`/documents/${deleteButton.dataset.deleteDocument}`, { method: "DELETE" });
      if (activeDocumentId === Number(deleteButton.dataset.deleteDocument)) createNewDocument();
      await render();
    } catch (error) {
      document.getElementById("documentMessage").textContent = error.message;
    }
  });

  generateWriting.addEventListener("click", async event => {
    const button = event.currentTarget;
    const message = document.getElementById("writingMessage");
    button.disabled = true;
    message.textContent = "Creating your writing draft…";
    try {
      const result = await api("/ai/docs", {
        method: "POST",
        body: JSON.stringify({
          action: writingAction.value,
          content: documentContent.value,
          instruction: document.getElementById("writingInstruction").value.trim(),
          personaId: document.getElementById("documentPersona").value || null,
          notebookIds: selected("notebookIds"),
          chatIds: selected("chatIds"),
          flashcardSetIds: selected("flashcardSetIds"),
          documentIds: selected("documentIds"),
          sourceIds: selected("sourceIds"),
        }),
      });
      documentContent.value = result.answer;
      message.textContent = `Draft created with ${result.provider}. Review it, then save your document.`;
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("tryBuiltInHumanizer").addEventListener("click", () => {
    writingAction.value = "humanize";
    document.getElementById("writingToolsHeading").scrollIntoView({ behavior: "smooth", block: "center" });
    generateWriting.click();
  });

  document.getElementById("personaForm").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      const persona = await api("/writing-personas", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("personaName").value.trim(),
          tone: document.getElementById("personaTone").value.trim(),
          style: document.getElementById("personaStyle").value.trim(),
        }),
      });
      event.target.reset();
      await render();
      document.getElementById("documentPersona").value = persona.id;
      document.getElementById("documentMessage").textContent = "Writing persona saved.";
    } catch (error) {
      document.getElementById("documentMessage").textContent = error.message;
    }
  });

  document.getElementById("personaList").addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-persona]");
    if (!button || !confirm("Delete this writing persona? Documents using it will keep their writing.")) return;
    try {
      await api(`/writing-personas/${button.dataset.deletePersona}`, { method: "DELETE" });
      await render();
    } catch (error) {
      document.getElementById("documentMessage").textContent = error.message;
    }
  });

  document.getElementById("addDocumentToNotebook").addEventListener("click", async () => {
    const notebookId = document.getElementById("documentNotebook").value;
    const title = document.getElementById("documentTitle").value.trim();
    const content = documentContent.value.trim();
    if (!notebookId) {
      document.getElementById("documentMessage").textContent = "Choose a notebook first.";
      return;
    }
    if (!title || !content) {
      document.getElementById("documentMessage").textContent = "Add a title and some writing before creating a notebook note.";
      return;
    }
    try {
      await api("/notes", { method: "POST", body: JSON.stringify({ notebook_id: Number(notebookId), title, content }) });
      document.getElementById("documentMessage").textContent = "Added to the selected notebook as a note.";
    } catch (error) {
      document.getElementById("documentMessage").textContent = error.message;
    }
  });

  document.getElementById("openDocumentChat").addEventListener("click", async () => {
    const title = document.getElementById("documentTitle").value.trim();
    try {
      await saveCurrentDocument();
      const chat = await api("/chats", {
        method: "POST",
        body: JSON.stringify({
          title: `Chat — ${title || "Document"}`.slice(0, 150),
          notebook_id: document.getElementById("documentNotebook").value
            ? Number(document.getElementById("documentNotebook").value) : null,
        }),
      });
      await api(`/chats/${chat.id}/documents`, {
        method: "PUT",
        body: JSON.stringify({ documentIds: [activeDocumentId] }),
      });
      location.href = `ai-chat.html?chat=${chat.id}`;
    } catch (error) {
      document.getElementById("documentMessage").textContent = error.message;
    }
  });

  document.getElementById("scheduleDocumentForm").addEventListener("submit", async event => {
    event.preventDefault();
    const starts = document.getElementById("documentStudyStart").value;
    try {
      await saveCurrentDocument();
      await api("/events", {
        method: "POST",
        body: JSON.stringify({
          title: `Study: ${document.getElementById("documentTitle").value.trim()}`.slice(0, 180),
          document_id: activeDocumentId,
          description: "Study session for a saved AI Docs document.",
          starts_at: `${starts.replace("T", " ")}:00`,
        }),
      });
      document.getElementById("documentMessage").textContent = "Study session added to your calendar.";
    } catch (error) {
      document.getElementById("documentMessage").textContent = error.message;
    }
  });

  render().catch(error => {
    documentList.innerHTML = `<p class="form-message">${escapeHtml(error.message)}</p>`;
  });
});

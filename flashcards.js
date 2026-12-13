document.addEventListener("DOMContentLoaded", () => {
  const setList = document.getElementById("setList");
  const setSelect = document.getElementById("cardSet");
  const importSetSelect = document.getElementById("importCardSet");
  const sourcePicker = document.getElementById("flashcardSources");
  const pasteInput = document.getElementById("flashcardPaste");
  const importPreview = document.getElementById("importPreview");
  let sets = [];
  let cards = [];

  function sourceOptions(label, name, items) {
    return `<fieldset><legend>${label}</legend>${items.length
      ? items.map(item => `<label class="source-option"><input type="checkbox" name="${name}" value="${item.id}"><span>${escapeHtml(item.title)}</span></label>`).join("")
      : `<p class="small-note">No ${label.toLowerCase()} saved yet.</p>`}</fieldset>`;
  }

  async function render() {
    [sets, cards] = await Promise.all([api("/flashcard-sets"), api("/flashcards")]);
    const [classes, notebooks, chats, documents, sources] = await Promise.all([
      api("/classes"), api("/notebooks"), api("/chats"), api("/documents"), api("/sources"),
    ]);
    document.getElementById("setClass").innerHTML = `<option value="">No class</option>${classes.map(item => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join("")}`;
    setSelect.innerHTML = sets.length ? sets.map(set => `<option value="${set.id}">${escapeHtml(set.title)}</option>`).join("") : `<option value="">Create a set first</option>`;
    importSetSelect.innerHTML = sets.length ? sets.map(set => `<option value="${set.id}">${escapeHtml(set.title)}</option>`).join("") : `<option value="">Create a set first</option>`;
    sourcePicker.innerHTML = [
      sourceOptions("Notebooks", "notebookIds", notebooks),
      sourceOptions("AI conversations", "chatIds", chats),
      sourceOptions("Flashcard sets", "flashcardSetIds", sets),
      sourceOptions("Documents", "documentIds", documents),
      sourceOptions("Saved sources", "sourceIds", sources),
    ].join("");
    const requestedDocumentId = new URLSearchParams(location.search).get("doc");
    if (requestedDocumentId) {
      const option = sourcePicker.querySelector(`input[name="documentIds"][value="${CSS.escape(requestedDocumentId)}"]`);
      if (option) option.checked = true;
    }
    setList.innerHTML = sets.length ? sets.map(set => {
      const setCards = cards.filter(card => Number(card.set_id) === Number(set.id));
      return `<article class="material-card"><span class="material-type">${setCards.length} CARDS</span><h3>${escapeHtml(set.title)}</h3><p>${setCards.reduce((sum, card) => sum + Number(card.review_count || 0), 0)} reviews</p><div class="card-actions"><a class="text-link" href="flashcard-study.html?set=${set.id}">Study set →</a><div><button class="link-button" type="button" data-edit-set="${set.id}">Rename</button><button class="link-button" type="button" data-delete-set="${set.id}">Delete</button></div></div><div class="list-stack">${setCards.map(card => `<div class="class-row"><span class="row-main"><strong>${escapeHtml(card.term)}</strong><small>${escapeHtml(card.definition)}</small></span><button class="link-button" type="button" data-edit-card="${card.id}">Edit</button><button class="link-button" type="button" data-delete-card="${card.id}">Delete</button></div>`).join("")}</div></article>`;
    }).join("") : `<div class="empty-state"><strong>No flashcard sets yet</strong><p>Create a set above to get started.</p></div>`;
  }
  function selectedSeparator(selectId, customId, choices) {
    const choice = document.getElementById(selectId).value;
    if (choice === "custom") return decodeFlashcardSeparator(document.getElementById(customId).value);
    return choices[choice];
  }
  function readPastedCards() {
    const fieldSeparator = selectedSeparator("fieldSeparator", "customFieldSeparator", {
      tab: "\t", comma: ",", semicolon: ";",
    });
    const rowSeparator = selectedSeparator("rowSeparator", "customRowSeparator", {
      newline: "\n", semicolon: ";",
    });
    return parseFlashcardPaste(pasteInput.value, fieldSeparator, rowSeparator);
  }
  function updateImportPreview() {
    const { cards: parsedCards, errors, message } = readPastedCards();
    const summary = message || `${parsedCards.length} card${parsedCards.length === 1 ? "" : "s"} ready${errors.length ? ` · ${errors.length} row${errors.length === 1 ? "" : "s"} need attention` : ""}.`;
    const preview = parsedCards.slice(0, 5).map(card =>
      `<div class="import-preview-row"><strong>${escapeHtml(card.term)}</strong><span>${escapeHtml(card.definition)}</span></div>`
    ).join("");
    const errorList = errors.slice(0, 5).map(error => `<li>${escapeHtml(error)}</li>`).join("");
    const remaining = errors.length > 5 ? `<li>And ${errors.length - 5} more row errors.</li>` : "";
    importPreview.innerHTML = `<p class="small-note">${escapeHtml(summary)}</p>${preview ? `<div class="import-preview-cards">${preview}</div>` : ""}${errors.length ? `<ul class="import-errors">${errorList}${remaining}</ul>` : ""}${parsedCards.length > 5 ? `<p class="small-note">Showing the first 5 cards.</p>` : ""}`;
  }
  function updateCustomSeparators() {
    for (const [selectId, inputId] of [["fieldSeparator", "customFieldSeparator"], ["rowSeparator", "customRowSeparator"]]) {
      const input = document.getElementById(inputId);
      input.hidden = document.getElementById(selectId).value !== "custom";
      input.required = !input.hidden;
    }
    updateImportPreview();
  }
  document.getElementById("fieldSeparator").addEventListener("change", updateCustomSeparators);
  document.getElementById("rowSeparator").addEventListener("change", updateCustomSeparators);
  document.getElementById("customFieldSeparator").addEventListener("input", updateImportPreview);
  document.getElementById("customRowSeparator").addEventListener("input", updateImportPreview);
  pasteInput.addEventListener("input", updateImportPreview);
  document.getElementById("importCardsForm").addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("importCardsMessage");
    const button = event.target.querySelector("button[type=submit]");
    const { cards: parsedCards, errors } = readPastedCards();
    if (!parsedCards.length || parsedCards.length > 500) {
      message.textContent = parsedCards.length > 500
        ? "Split this paste into batches of 500 cards or fewer."
        : errors[0] || "Paste at least one valid term and definition.";
      return;
    }
    if (errors.length && !confirm(`Import ${parsedCards.length} valid cards and skip ${errors.length} invalid row${errors.length === 1 ? "" : "s"}?`)) return;
    button.disabled = true;
    message.textContent = "Importing cards…";
    try {
      const result = await api("/flashcards/import", {
        method: "POST",
        body: JSON.stringify({ set_id: Number(importSetSelect.value), cards: parsedCards }),
      });
      event.target.reset();
      updateCustomSeparators();
      await render();
      message.textContent = `Imported ${result.count} cards.`;
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById("setForm").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      await api("/flashcard-sets", { method: "POST", body: JSON.stringify({
        title: document.getElementById("setTitle").value.trim(),
        class_id: document.getElementById("setClass").value ? Number(document.getElementById("setClass").value) : null,
      }) });
      event.target.reset();
      document.getElementById("setMessage").textContent = "Set created.";
      await render();
    } catch (error) { document.getElementById("setMessage").textContent = error.message; }
  });
  document.getElementById("cardForm").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      await api("/flashcards", { method: "POST", body: JSON.stringify({
        set_id: Number(setSelect.value),
        term: document.getElementById("cardTerm").value.trim(),
        definition: document.getElementById("cardDefinition").value.trim(),
      }) });
      event.target.reset();
      document.getElementById("cardMessage").textContent = "Card added.";
      await render();
    } catch (error) { document.getElementById("cardMessage").textContent = error.message; }
  });
  document.getElementById("generateCardsForm").addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("generateCardsMessage");
    const button = event.target.querySelector("button[type=submit]");
    const selected = name => [...sourcePicker.querySelectorAll(`input[name="${name}"]:checked`)].map(input => Number(input.value));
    button.disabled = true;
    message.textContent = "Generating your flashcards…";
    try {
      const result = await api("/ai/generate-flashcards", {
        method: "POST",
        body: JSON.stringify({
          title: document.getElementById("generatedSetTitle").value.trim(),
          count: Number(document.getElementById("cardCount").value),
          notebookIds: selected("notebookIds"),
          chatIds: selected("chatIds"),
          flashcardSetIds: selected("flashcardSetIds"),
          documentIds: selected("documentIds"),
          sourceIds: selected("sourceIds"),
        }),
      });
      event.target.reset();
      message.textContent = `Created ${result.count} cards with ${result.provider}.`;
      await render();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  setList.addEventListener("click", async event => {
    const button = event.target.closest("[data-edit-set], [data-delete-set], [data-edit-card], [data-delete-card]");
    if (!button) return;
    try {
      if (button.dataset.deleteSet) {
        if (!confirm("Delete this set and all its cards?")) return;
        await api(`/flashcard-sets/${button.dataset.deleteSet}`, { method: "DELETE" });
      } else if (button.dataset.editSet) {
        const set = sets.find(item => item.id === Number(button.dataset.editSet));
        const title = prompt("Set name", set.title);
        if (title === null) return;
        await api(`/flashcard-sets/${set.id}`, { method: "PATCH", body: JSON.stringify({ title: title.trim() }) });
      } else {
        const card = cards.find(item => item.id === Number(button.dataset.editCard || button.dataset.deleteCard));
        if (button.dataset.deleteCard) {
          await api(`/flashcards/${card.id}`, { method: "DELETE" });
        } else {
          const term = prompt("Card front", card.term);
          if (term === null) return;
          const definition = prompt("Card back", card.definition);
          if (definition === null) return;
          await api(`/flashcards/${card.id}`, { method: "PATCH", body: JSON.stringify({ term: term.trim(), definition: definition.trim() }) });
        }
      }
      await render();
    } catch (error) { document.getElementById("setsMessage").textContent = error.message; }
  });
  render().catch(error => { setList.innerHTML = `<p class="form-message">${escapeHtml(error.message)}</p>`; });
  updateCustomSeparators();
});

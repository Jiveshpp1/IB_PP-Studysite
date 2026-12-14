document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("quizList");
  const sourcePicker = document.getElementById("quizSources");
  let quizzes = [];
  let questions = [];
  function sourceOptions(label, name, items) {
    return `<fieldset><legend>${label}</legend>${items.length
      ? items.map(item => `<label class="source-option"><input type="checkbox" name="${name}" value="${item.id}"><span>${escapeHtml(item.title)}</span></label>`).join("")
      : `<p class="small-note">No ${label.toLowerCase()} saved yet.</p>`}</fieldset>`;
  }
  async function render() {
    [quizzes, questions] = await Promise.all([api("/quizzes"), api("/questions")]);
    const [classes, notebooks, chats, flashcardSets, documents, sources] = await Promise.all([
      api("/classes"), api("/notebooks"), api("/chats"), api("/flashcard-sets"), api("/documents"), api("/sources"),
    ]);
    document.getElementById("quizClass").innerHTML = `<option value="">No class</option>${classes.map(item => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join("")}`;
    sourcePicker.innerHTML = [
      sourceOptions("Notebooks", "notebookIds", notebooks),
      sourceOptions("AI conversations", "chatIds", chats),
      sourceOptions("Flashcard sets", "flashcardSetIds", flashcardSets),
      sourceOptions("Documents", "documentIds", documents),
      sourceOptions("Saved sources", "sourceIds", sources),
    ].join("");
    const requestedDocumentId = new URLSearchParams(location.search).get("doc");
    if (requestedDocumentId) {
      const option = sourcePicker.querySelector(`input[name="documentIds"][value="${CSS.escape(requestedDocumentId)}"]`);
      if (option) option.checked = true;
    }
    list.innerHTML = quizzes.length ? quizzes.map(quiz => {
      const count = questions.filter(question => Number(question.quiz_id) === Number(quiz.id)).length;
      return `<article class="material-card"><span class="material-type">${count} QUESTIONS</span><h3>${escapeHtml(quiz.title)}</h3><div class="card-actions"><a class="text-link" href="quiz-take.html?id=${quiz.id}">Take quiz →</a><button class="link-button" type="button" data-delete-quiz="${quiz.id}">Delete</button></div><div class="list-stack">${questions.filter(question => Number(question.quiz_id) === Number(quiz.id)).map(question => `<div class="class-row"><span class="row-main"><strong>${escapeHtml(question.prompt)}</strong></span><button class="link-button" type="button" data-delete-question="${question.id}">Delete</button></div>`).join("")}</div></article>`;
    }).join("") : `<div class="empty-state"><strong>No quizzes yet</strong><p>Create a quiz to get started.</p></div>`;
  }
  document.getElementById("quizForm").addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("quizMessage");
    const button = event.target.querySelector("button[type=submit]");
    const selected = name => [...sourcePicker.querySelectorAll(`input[name="${name}"]:checked`)].map(input => Number(input.value));
    button.disabled = true;
    message.textContent = "Generating your quiz…";
    try {
      const result = await api("/ai/generate-quiz", { method: "POST", body: JSON.stringify({
        title: document.getElementById("quizTitle").value.trim(),
        questionCount: Number(document.getElementById("questionCount").value),
        class_id: document.getElementById("quizClass").value ? Number(document.getElementById("quizClass").value) : null,
        notebookIds: selected("notebookIds"),
        chatIds: selected("chatIds"),
        flashcardSetIds: selected("flashcardSetIds"),
        documentIds: selected("documentIds"),
        sourceIds: selected("sourceIds"),
      }) });
      event.target.reset();
      message.textContent = `Created a ${result.count}-question quiz with ${result.provider}.`;
      await render();
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
  });
  list.addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-quiz], [data-delete-question]");
    if (!button) return;
    try {
      if (button.dataset.deleteQuiz) {
        if (!confirm("Delete this quiz and all its questions?")) return;
        await api(`/quizzes/${button.dataset.deleteQuiz}`, { method: "DELETE" });
      } else {
        await api(`/questions/${button.dataset.deleteQuestion}`, { method: "DELETE" });
      }
      await render();
    } catch (error) { document.getElementById("quizListMessage").textContent = error.message; }
  });
  render().catch(error => { list.innerHTML = `<p class="form-message">${escapeHtml(error.message)}</p>`; });
});

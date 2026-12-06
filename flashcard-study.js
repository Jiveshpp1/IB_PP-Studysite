document.addEventListener("DOMContentLoaded", async () => {
  const setId = new URLSearchParams(location.search).get("set");
  const cardElement = document.getElementById("studyCard");
  const message = document.getElementById("studyMessage");
  const learnAnswerForm = document.getElementById("learnAnswerForm");
  const learnFeedback = document.getElementById("learnFeedback");
  const learnNext = document.getElementById("learnNext");
  let cards = [];
  let index = 0;
  let flipped = false;
  let studiedThisSession = 0;
  let mode = "study";
  let learnQueue = [];
  let learnIndex = 0;
  let mastered = 0;
  let learnAttempts = 0;
  let answerChecked = false;
  let answerCorrect = false;
  try {
    if (!setId || !/^\d+$/.test(setId)) throw new Error("Choose a flashcard set to study.");
    const [set, allCards] = await Promise.all([api(`/flashcard-sets/${setId}`), api("/flashcards")]);
    cards = allCards.filter(card => Number(card.set_id) === Number(setId));
    document.getElementById("studySetTitle").textContent = set.title;
    if (!cards.length) throw new Error("This set has no cards yet. Add a card before studying.");
    function render() {
      const card = cards[index];
      document.getElementById("studyCardText").textContent = flipped ? card.definition : card.term;
      document.getElementById("studySideLabel").textContent = flipped ? "Answer · click to show question" : "Question · click to reveal answer";
      document.getElementById("studyProgress").textContent = `Card ${index + 1} of ${cards.length} · ${studiedThisSession} reviewed this session · ${card.review_count} total reviews`;
    }
    function renderLearn() {
      if (learnIndex >= learnQueue.length) {
        document.getElementById("learnPrompt").textContent = "You have practiced every card in this round.";
        learnAnswerForm.hidden = true;
        learnFeedback.textContent = `Learn round complete: ${mastered} mastered, ${learnAttempts} attempts.`;
        learnNext.textContent = "Restart learn round";
        learnNext.hidden = false;
        document.getElementById("studyProgress").textContent = `Learn round complete · ${mastered} of ${cards.length} mastered`;
        return;
      }
      const card = learnQueue[learnIndex];
      document.getElementById("learnPrompt").textContent = card.term;
      document.getElementById("studyProgress").textContent = `Learn mode · ${learnIndex + 1} of ${learnQueue.length} prompts · ${mastered} mastered`;
      learnAnswerForm.hidden = false;
      learnAnswerForm.reset();
      learnFeedback.textContent = "";
      learnNext.hidden = true;
      answerChecked = false;
      answerCorrect = false;
      document.getElementById("checkLearnAnswer").disabled = false;
      document.getElementById("learnAnswer").disabled = false;
      document.getElementById("learnAnswer").focus();
    }
    function setMode(nextMode) {
      mode = nextMode;
      document.querySelectorAll("[data-mode]").forEach(button => button.classList.toggle("active", button.dataset.mode === mode));
      document.getElementById("studyPanel").hidden = mode !== "study";
      document.getElementById("studyControls").hidden = mode !== "study";
      document.getElementById("learnPanel").hidden = mode !== "learn";
      if (mode === "learn") {
        if (!learnQueue.length) {
          learnQueue = [...cards];
          learnIndex = 0;
          mastered = 0;
          learnAttempts = 0;
        }
        renderLearn();
      } else {
        render();
      }
      message.textContent = "";
    }
    function flip() { flipped = !flipped; render(); }
    function move(step) { index = (index + step + cards.length) % cards.length; flipped = false; render(); }
    cardElement.addEventListener("click", flip);
    cardElement.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(); } });
    document.getElementById("flipCard").addEventListener("click", flip);
    document.getElementById("previousCard").addEventListener("click", () => move(-1));
    document.getElementById("nextCard").addEventListener("click", () => move(1));
    document.querySelectorAll("[data-mode]").forEach(button => button.addEventListener("click", () => setMode(button.dataset.mode)));
    learnAnswerForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (answerChecked) return;
      const card = learnQueue[learnIndex];
      const submitted = document.getElementById("learnAnswer").value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
      const expected = card.definition.trim().toLocaleLowerCase().replace(/\s+/g, " ");
      const correct = submitted === expected;
      const checkButton = document.getElementById("checkLearnAnswer");
      checkButton.disabled = true;
      try {
        await api(`/flashcards/${card.id}/study`, { method: "POST", body: "{}" });
        card.review_count += 1;
        studiedThisSession += 1;
        learnAttempts += 1;
        let xpMessage = "";
        try {
          const reward = await window.studyRewards.award(10);
          xpMessage = ` +10 XP.${reward.leveledUp ? ` Level up! You reached level ${reward.level}.` : ""}`;
        } catch (error) {
          xpMessage = ` XP could not be saved: ${error.message}`;
        }
        answerChecked = true;
        answerCorrect = correct;
        document.getElementById("learnAnswer").disabled = true;
        learnFeedback.textContent = correct
          ? "Correct. Nice recall!"
          : `Not quite. The answer is: ${card.definition}`;
        learnFeedback.textContent += xpMessage;
        learnNext.textContent = correct ? "Next card" : "Study again";
        learnNext.hidden = false;
        document.getElementById("studyProgress").textContent = `Learn mode · ${learnIndex + 1} of ${learnQueue.length} prompts · ${mastered + Number(correct)} mastered`;
      } catch (error) {
        message.textContent = error.message;
        checkButton.disabled = false;
      }
    });
    learnNext.addEventListener("click", () => {
      if (learnIndex >= learnQueue.length) {
        learnQueue = [...cards];
        learnIndex = 0;
        mastered = 0;
        learnAttempts = 0;
        renderLearn();
        return;
      }
      const card = learnQueue[learnIndex];
      if (!answerChecked) return;
      if (answerCorrect) mastered += 1;
      else learnQueue.push(card);
      learnIndex += 1;
      renderLearn();
    });
    document.getElementById("markStudied").addEventListener("click", async () => {
      try {
        await api(`/flashcards/${cards[index].id}/study`, { method: "POST", body: "{}" });
        cards[index].review_count += 1;
        studiedThisSession += 1;
        try {
          const reward = await window.studyRewards.award(10);
          message.textContent = `Review recorded. +10 XP.${reward.leveledUp ? ` Level up! You reached level ${reward.level}.` : ""}`;
        } catch (error) {
          message.textContent = `Review recorded, but XP could not be saved: ${error.message}`;
        }
        if (new URLSearchParams(location.search).get("mode") === "learn") setMode("learn");
        else render();
      } catch (error) { message.textContent = error.message; }
    });
    document.addEventListener("keydown", event => {
      if (mode !== "study") return;
      if (event.key === "ArrowRight") move(1);
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === " ") { event.preventDefault(); flip(); }
    });
    render();
  } catch (error) {
    cardElement.innerHTML = `<div class="empty-state"><strong>Unable to load cards</strong><p>${escapeHtml(error.message)}</p><a href="flashcard-creator.html">Go to flashcards →</a></div>`;
  }
});

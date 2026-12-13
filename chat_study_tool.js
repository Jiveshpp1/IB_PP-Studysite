"use strict";

function parseGeneratedJson(answer) {
  const cleaned = answer.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The AI did not return valid structured study content. Please try again.");
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new Error("The AI returned incomplete study content. Please try again.");
  }
}

function requestedChatStudyTool(content) {
  if (/\b(?:make|create|generate|give|get|build|want|need)\b.{0,50}\bflashcards?\b|\bflashcards?\b.{0,30}\b(?:for me|from this|about)\b/i.test(content)) {
    return "flashcards";
  }
  if (/\bquiz me\b|\btest me\b|\b(?:make|create|generate|give|get|build|start|take|want|need)\b.{0,50}\bquiz(?:zes)?\b|\bpractice questions?\b/i.test(content)) {
    return "quiz";
  }
  return null;
}

function formatChatStudyTool(answer, type) {
  const generated = parseGeneratedJson(answer);
  if (!generated || typeof generated !== "object" || Array.isArray(generated)) {
    throw new Error("The AI did not return valid interactive study content. Please try again.");
  }
  const tool = generated.studyTool || generated;
  if (!tool || typeof tool !== "object" || Array.isArray(tool)) {
    throw new Error("The AI did not return valid interactive study content. Please try again.");
  }
  const title = typeof tool.title === "string" && tool.title.trim()
    ? tool.title.trim().slice(0, 150)
    : type === "quiz" ? "Quick quiz" : "Flashcards";

  if (type === "quiz") {
    const questions = tool.questions;
    if (!Array.isArray(questions) || questions.length < 3 || questions.length > 10 ||
        !questions.every(question => question && typeof question.prompt === "string" &&
          question.prompt.trim().length > 0 && question.prompt.length <= 2000 &&
          Array.isArray(question.options) && question.options.length === 4 &&
          question.options.every(option => typeof option === "string" && option.trim().length > 0 && option.length <= 250) &&
          Number.isInteger(question.correct_option) && question.correct_option >= 0 && question.correct_option < question.options.length &&
          (question.explanation === undefined || (typeof question.explanation === "string" && question.explanation.length <= 1500)))) {
      throw new Error("The AI did not return a valid interactive quiz. Please try again.");
    }
    return JSON.stringify({
      studyTool: {
        type,
        title,
        questions: questions.map(question => ({
          prompt: question.prompt.trim(),
          options: question.options.map(option => option.trim()),
          correct_option: question.correct_option,
          explanation: question.explanation?.trim() || "",
        })),
      },
    });
  }

  if (type !== "flashcards") throw new Error("Choose a valid interactive study tool.");
  const cards = tool.cards;
  if (!Array.isArray(cards) || cards.length < 3 || cards.length > 20 ||
      !cards.every(card => card && typeof card.term === "string" && card.term.trim().length > 0 &&
        card.term.length <= 500 && typeof card.definition === "string" &&
        card.definition.trim().length > 0 && card.definition.length <= 2000)) {
    throw new Error("The AI did not return valid interactive flashcards. Please try again.");
  }
  return JSON.stringify({
    studyTool: {
      type,
      title,
      cards: cards.map(card => ({ term: card.term.trim(), definition: card.definition.trim() })),
    },
  });
}

module.exports = { formatChatStudyTool, parseGeneratedJson, requestedChatStudyTool };

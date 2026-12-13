"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { formatChatStudyTool, requestedChatStudyTool } = require("../chat_study_tool");

test("recognizes explicit quiz and flashcard requests without matching general questions", () => {
  assert.equal(requestedChatStudyTool("Can you give me a quiz on cells?"), "quiz");
  assert.equal(requestedChatStudyTool("Make interactive flashcards from this notebook."), "flashcards");
  assert.equal(requestedChatStudyTool("What is a quiz?"), null);
});

test("validates and normalizes a structured interactive quiz", () => {
  const generated = {
    studyTool: {
      title: " Cells quiz ",
      questions: Array.from({ length: 3 }, (_, index) => ({
        prompt: ` Question ${index + 1}? `,
        options: [" A ", "B", "C", "D"],
        correct_option: 0,
        explanation: " Because ",
      })),
    },
  };
  const formatted = JSON.parse(formatChatStudyTool(`\`\`\`json\n${JSON.stringify(generated)}\n\`\`\``, "quiz"));

  assert.equal(formatted.studyTool.type, "quiz");
  assert.equal(formatted.studyTool.title, "Cells quiz");
  assert.equal(formatted.studyTool.questions[0].prompt, "Question 1?");
  assert.equal(formatted.studyTool.questions[0].options[0], "A");
  assert.equal(formatted.studyTool.questions[0].explanation, "Because");
});

test("rejects malformed interactive study output", () => {
  const invalidQuiz = {
    questions: Array.from({ length: 3 }, () => ({
      prompt: "Question?",
      options: ["A", "B", "C", "D"],
      correct_option: 4,
    })),
  };
  assert.throws(() => formatChatStudyTool(JSON.stringify(invalidQuiz), "quiz"), /valid interactive quiz/);
  assert.throws(() => formatChatStudyTool(JSON.stringify({ cards: [{ term: "One", definition: "Only one" }] }), "flashcards"), /valid interactive flashcards/);
});

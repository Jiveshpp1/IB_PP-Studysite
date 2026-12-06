"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { decodeFlashcardSeparator, parseFlashcardPaste } = require("../flashcard-import");

test("parses tab-separated cards on CRLF rows and keeps later tabs in the definition", () => {
  const parsed = parseFlashcardPaste("Term one\tDefinition\twith detail\r\nTerm two\tAnother definition", "\t", "\n");

  assert.deepEqual(parsed.cards, [
    { term: "Term one", definition: "Definition\twith detail" },
    { term: "Term two", definition: "Another definition" },
  ]);
  assert.deepEqual(parsed.errors, []);
});

test("uses only the first field separator so definitions can contain commas", () => {
  const parsed = parseFlashcardPaste("Cell,smallest unit, of life", ",", "\n");

  assert.deepEqual(parsed.cards, [{ term: "Cell", definition: "smallest unit, of life" }]);
});

test("supports escaped custom separators and reports malformed rows without hiding valid cards", () => {
  const fieldSeparator = decodeFlashcardSeparator("\\t");
  const rowSeparator = decodeFlashcardSeparator("\\n\\n");
  const parsed = parseFlashcardPaste("Term\tDefinition\n\nMissing separator", fieldSeparator, rowSeparator);

  assert.deepEqual(parsed.cards, [{ term: "Term", definition: "Definition" }]);
  assert.deepEqual(parsed.errors, ["Row 2: missing the term/definition separator."]);
});

test("rejects oversized rows and reports when a paste exceeds the batch limit", () => {
  const tooLongDefinition = `Term\t${"x".repeat(2001)}`;
  const tooManyCards = Array.from({ length: 501 }, (_, index) => `Term ${index}\tDefinition`).join("\n");

  assert.match(parseFlashcardPaste(tooLongDefinition, "\t", "\n").errors[0], /definition 2,000 or less/);
  assert.match(parseFlashcardPaste(tooManyCards, "\t", "\n").errors[0], /limited to 500 cards/);
});

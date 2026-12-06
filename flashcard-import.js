"use strict";

(function exposeFlashcardImport(root) {
  function decodeFlashcardSeparator(value) {
    return value.replaceAll("\\t", "\t").replaceAll("\\n", "\n").replaceAll("\\r", "\r");
  }

  function parseFlashcardPaste(text, fieldSeparator, rowSeparator) {
    if (!text.trim()) return { cards: [], errors: [], message: "Paste cards to see a preview." };
    if (!fieldSeparator || !rowSeparator) {
      return { cards: [], errors: ["Choose a non-empty custom separator."], message: "" };
    }

    const rows = (rowSeparator === "\n" ? text.replace(/\r\n?/g, "\n") : text).split(rowSeparator);
    const cards = [];
    const errors = [];
    rows.forEach((row, index) => {
      if (!row.trim()) return;
      const separatorIndex = row.indexOf(fieldSeparator);
      if (separatorIndex < 0) {
        errors.push(`Row ${index + 1}: missing the term/definition separator.`);
        return;
      }
      const term = row.slice(0, separatorIndex).trim();
      const definition = row.slice(separatorIndex + fieldSeparator.length).trim();
      if (!term || !definition) {
        errors.push(`Row ${index + 1}: both term and definition are required.`);
      } else if (term.length > 500 || definition.length > 2000) {
        errors.push(`Row ${index + 1}: term must be 500 characters or less and definition 2,000 or less.`);
      } else {
        cards.push({ term, definition });
      }
    });
    if (cards.length > 500) errors.push(`Import is limited to 500 cards at a time; this paste has ${cards.length}.`);
    return { cards, errors, message: "" };
  }

  const helpers = { decodeFlashcardSeparator, parseFlashcardPaste };
  if (typeof module === "object" && module.exports) module.exports = helpers;
  else Object.assign(root, helpers);
})(globalThis);

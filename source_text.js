"use strict";

const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");

async function extractSourceText(source) {
  const pastedText = typeof source.content === "string" ? source.content.trim() : "";
  if (!source.file_data || !source.file_name) return pastedText;

  const file = Buffer.from(source.file_data, "base64");
  if (file.length > 5 * 1024 * 1024) throw new Error("The selected source file is larger than 5 MB.");
  const extension = source.file_name.toLowerCase().split(".").pop();
  if (extension === "txt") return [pastedText, file.toString("utf8").trim()].filter(Boolean).join("\n\n");
  if (extension === "docx") {
    const result = await mammoth.extractRawText({ buffer: file });
    return [pastedText, result.value.trim()].filter(Boolean).join("\n\n");
  }
  if (extension === "pdf") {
    const parser = new PDFParse({ data: file });
    try {
      const result = await parser.getText();
      return [pastedText, result.text.trim()].filter(Boolean).join("\n\n");
    } finally {
      await parser.destroy();
    }
  }
  return pastedText;
}

module.exports = { extractSourceText };

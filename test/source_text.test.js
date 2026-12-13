"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { extractSourceText } = require("../source_text");

function minimalPdf(text) {
  const stream = `BT /F1 18 Tf 20 100 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(pdf);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf);
}

test("extracts plain text uploads and combines saved pasted text", async () => {
  const source = { file_name: "notes.txt", file_data: Buffer.from("  cell biology  ").toString("base64") };
  assert.equal(await extractSourceText(source), "cell biology");
  assert.equal(await extractSourceText({ ...source, content: " pasted material " }), "pasted material\n\ncell biology");
});

test("extracts text from a PDF upload", async () => {
  const file = minimalPdf("Reusable PDF notes");
  const text = await extractSourceText({ file_name: "notes.pdf", file_data: file.toString("base64") });
  assert.match(text, /Reusable PDF notes/);
});

test("extracts text from a DOCX upload", async () => {
  const packageRoot = path.dirname(path.dirname(require.resolve("mammoth")));
  const file = fs.readFileSync(path.join(packageRoot, "test/test-data/single-paragraph.docx"));
  const text = await extractSourceText({ file_name: "notes.docx", file_data: file.toString("base64") });
  assert.ok(text.length > 0);
});

test("surfaces unreadable DOCX uploads instead of silently ignoring them", async () => {
  await assert.rejects(
    extractSourceText({ file_name: "broken.docx", file_data: Buffer.from("not a document").toString("base64") }),
  );
});

test("rejects uploaded data larger than the source upload limit", async () => {
  const file = Buffer.alloc(5 * 1024 * 1024 + 1).toString("base64");
  await assert.rejects(
    extractSourceText({ file_name: "notes.txt", file_data: file }),
    /larger than 5 MB/,
  );
});

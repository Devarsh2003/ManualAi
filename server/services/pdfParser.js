const fs = require('fs');
const path = require('path');

const CHUNK_SIZE = 500;
const OVERLAP = 50;

function textToMarkdown(rawText) {
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^(.{1,80})\n(?=[A-Z])/gm, '## $1\n')
    .trim();
}

function chunkText(text, startPage = 1) {
  const paragraphs = text.split(/\n\n+/);
  const chunks = [];
  let buffer = '';
  let chunkIndex = 0;

  for (const para of paragraphs) {
    if ((buffer + para).length > CHUNK_SIZE && buffer.length > 0) {
      chunks.push({ text: buffer.trim(), page: startPage, index: chunkIndex++ });
      buffer = buffer.slice(-OVERLAP) + ' ' + para;
    } else {
      buffer += (buffer ? '\n\n' : '') + para;
    }
  }
  if (buffer.trim()) {
    chunks.push({ text: buffer.trim(), page: startPage, index: chunkIndex++ });
  }
  return chunks;
}

async function parseFile(filePath, originalName) {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.md' || ext === '.txt') {
    const text = fs.readFileSync(filePath, 'utf8');
    const chunks = chunkText(text);
    return { chunks, totalPages: 1, fileType: ext === '.md' ? 'markdown' : 'markdown' };
  }

  if (ext === '.pdf') {
    const pdfParse = require('pdf-parse');
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);
    const markdown = textToMarkdown(data.text);
    const chunks = chunkText(markdown);
    return { chunks, totalPages: data.numpages, fileType: 'pdf' };
  }

  throw new Error('Unsupported file type');
}

module.exports = { parseFile };

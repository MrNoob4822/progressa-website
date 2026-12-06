import zlib from 'node:zlib';

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

const TEXT_MIME_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/tab-separated-values',
  'text/html',
  'application/json',
  'application/xml',
  'text/xml',
]);

const MAX_EXTRACTED_BYTES = 10 * 1024 * 1024;
const MAX_PROMPT_CHARS = 120000;

export function isNativeGeminiMultiMimeType(mimeType) {
  const mime = String(mimeType || '').toLowerCase();
  return mime === 'application/pdf' || mime.startsWith('image/') || mime.startsWith('audio/');
}

export function isTextExtractableMimeType(mimeType) {
  const mime = String(mimeType || '').toLowerCase();
  return mime === DOCX_MIME || mime === PPTX_MIME || TEXT_MIME_TYPES.has(mime) || mime.startsWith('text/');
}

export function isSupportedReviewerMimeType(mimeType) {
  return isNativeGeminiMultiMimeType(mimeType) || isTextExtractableMimeType(mimeType);
}

function decodeXmlEntities(text) {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number.parseInt(num, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function xmlToPlainText(xml) {
  const withBreaks = String(xml || '')
    .replace(/<(?:w|a):br\b[^>]*\/?>/gi, '\n')
    .replace(/<\/(?:w|a):(?:p|tr)>/gi, '\n')
    .replace(/<\/(?:w|a):tc>/gi, '\t')
    .replace(/<[^>]+>/g, '');
  return decodeXmlEntities(withBreaks)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function findZipEndOfCentralDirectory(buffer) {
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      return i;
    }
  }
  return -1;
}

export function extractZipEntries(buffer, nameFilter) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) {
    throw new Error('Uploaded Office document is not a valid ZIP archive.');
  }
  const eocdOffset = findZipEndOfCentralDirectory(buffer);
  if (eocdOffset < 0) {
    throw new Error('Uploaded Office document is missing a valid ZIP directory.');
  }
  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  let pos = buffer.readUInt32LE(eocdOffset + 16);
  const entries = new Map();
  let totalBytes = 0;

  for (let i = 0; i < totalEntries && pos + 46 <= eocdOffset; i += 1) {
    if (buffer.readUInt32LE(pos) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(pos + 10);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localHeaderOffset = buffer.readUInt32LE(pos + 42);
    const nameStart = pos + 46;
    const name = buffer.toString('utf8', nameStart, nameStart + nameLen);
    pos = nameStart + nameLen + extraLen + commentLen;

    if (!nameFilter(name)) continue;
    if (localHeaderOffset + 30 > buffer.length || buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      continue;
    }
    const lfhNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const lfhExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    if (dataStart + compressedSize > buffer.length) continue;

    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    let content;
    if (method === 0) {
      content = compressed;
    } else if (method === 8) {
      content = zlib.inflateRawSync(compressed);
    } else {
      continue;
    }
    totalBytes += content.length;
    if (totalBytes > MAX_EXTRACTED_BYTES) {
      throw new Error('Document content exceeds maximum extractable text size.');
    }
    entries.set(name, content.toString('utf8'));
  }

  return entries;
}

function extractDocxText(buffer) {
  const entries = extractZipEntries(
    buffer,
    (name) => name === 'word/document.xml' || /^word\/(footnotes|endnotes)\.xml$/i.test(name)
  );
  const parts = [];
  if (entries.has('word/document.xml')) {
    const body = xmlToPlainText(entries.get('word/document.xml'));
    if (body) parts.push(body);
  }
  for (const extraName of ['word/footnotes.xml', 'word/endnotes.xml']) {
    if (entries.has(extraName)) {
      const extra = xmlToPlainText(entries.get(extraName));
      if (extra) parts.push(extra);
    }
  }
  return parts.join('\n\n').trim();
}

function extractPptxText(buffer) {
  const entries = extractZipEntries(
    buffer,
    (name) => /^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/i.test(name)
  );
  const slides = [];
  const notes = new Map();

  for (const [name, xml] of entries.entries()) {
    const slideMatch = name.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
    if (slideMatch) {
      slides.push({ num: Number(slideMatch[1]), text: xmlToPlainText(xml) });
      continue;
    }
    const noteMatch = name.match(/^ppt\/notesSlides\/notesSlide(\d+)\.xml$/i);
    if (noteMatch) {
      notes.set(Number(noteMatch[1]), xmlToPlainText(xml));
    }
  }

  slides.sort((a, b) => a.num - b.num);
  return slides
    .map((slide) => {
      const noteText = notes.get(slide.num);
      if (!slide.text && !noteText) return '';
      const chunks = [`Slide ${slide.num}:`];
      if (slide.text) chunks.push(slide.text);
      if (noteText) chunks.push(`Speaker notes: ${noteText}`);
      return chunks.join('\n');
    })
    .filter(Boolean)
    .join('\n\n')
    .trim();
}

export function extractTextFromBase64File(fileBase64, mimeType) {
  const cleanBase64 = String(fileBase64 || '').replace(/^data:.*?;base64,/, '');
  const buffer = Buffer.from(cleanBase64, 'base64');
  const mime = String(mimeType || '').toLowerCase();

  let extracted = '';
  if (mime === DOCX_MIME) {
    extracted = extractDocxText(buffer);
  } else if (mime === PPTX_MIME) {
    extracted = extractPptxText(buffer);
  } else {
    extracted = buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
  }

  if (extracted.length > MAX_PROMPT_CHARS) {
    return `${extracted.slice(0, MAX_PROMPT_CHARS)}\n\n[Content truncated due to length.]`;
  }
  return extracted;
}

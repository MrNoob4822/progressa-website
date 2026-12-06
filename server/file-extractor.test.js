import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  DOCX_MIME,
  PPTX_MIME,
  extractTextFromBase64File,
  isSupportedReviewerMimeType,
} from './file-extractor.js';

function createZipBuffer(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [name, content] of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.from(content, 'utf8');
    const compressedBuf = zlib.deflateRawSync(rawBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt32LE(compressedBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);

    localParts.push(localHeader, nameBuf, compressedBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt32LE(compressedBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressedBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

test('accepts documents, slides, text, images, audio and rejects unsupported binary types', () => {
  assert.equal(isSupportedReviewerMimeType('application/pdf'), true);
  assert.equal(isSupportedReviewerMimeType('image/png'), true);
  assert.equal(isSupportedReviewerMimeType('audio/mpeg'), true);
  assert.equal(isSupportedReviewerMimeType(DOCX_MIME), true);
  assert.equal(isSupportedReviewerMimeType(PPTX_MIME), true);
  assert.equal(isSupportedReviewerMimeType('text/plain'), true);
  assert.equal(isSupportedReviewerMimeType('text/markdown'), true);
  assert.equal(isSupportedReviewerMimeType('application/json'), true);
  assert.equal(isSupportedReviewerMimeType('application/msword'), false);
  assert.equal(isSupportedReviewerMimeType('application/octet-stream'), false);
});

test('extracts text and markdown payloads directly from base64 data URLs', () => {
  const b64 = Buffer.from('# Chapter 1\n- Mitosis &amp; Meiosis', 'utf8').toString('base64');
  const extracted = extractTextFromBase64File(`data:text/markdown;base64,${b64}`, 'text/markdown');
  assert.equal(extracted, '# Chapter 1\n- Mitosis &amp; Meiosis');
});

test('extracts readable paragraphs and decoded entities from .docx archives', () => {
  const zip = createZipBuffer([
    ['word/document.xml', '<w:document><w:body><w:p><w:r><w:t>Project Proposal &amp; Scope</w:t></w:r></w:p><w:p><w:r><w:t>Budget &lt; 5000</w:t></w:r></w:p></w:body></w:document>'],
  ]);
  const extracted = extractTextFromBase64File(zip.toString('base64'), DOCX_MIME);
  assert.equal(extracted, 'Project Proposal & Scope\nBudget < 5000');
});

test('extracts slides in numeric order with speaker notes from .pptx archives', () => {
  const zip = createZipBuffer([
    ['ppt/slides/slide10.xml', '<p:sld><a:t>Conclusion</a:t></p:sld>'],
    ['ppt/slides/slide2.xml', '<p:sld><a:t>Problem Statement</a:t></p:sld>'],
    ['ppt/slides/slide1.xml', '<p:sld><a:t>Title Deck</a:t></p:sld>'],
    ['ppt/notesSlides/notesSlide2.xml', '<p:notes><a:t>Mention demo metrics</a:t></p:notes>'],
  ]);
  const extracted = extractTextFromBase64File(zip.toString('base64'), PPTX_MIME);
  assert.equal(
    extracted,
    'Slide 1:\nTitle Deck\n\nSlide 2:\nProblem Statement\nSpeaker notes: Mention demo metrics\n\nSlide 10:\nConclusion'
  );
});

test('throws a clear error when .docx content is not a valid ZIP archive', () => {
  const invalid = Buffer.from('not a real docx zip').toString('base64');
  assert.throws(() => extractTextFromBase64File(invalid, DOCX_MIME), /ZIP/i);
});

// Stage 1 of the work panel: pictures (delivered and inside Word files) read only when their first bytes say so, and the
// "Quét nhanh kỹ thuật" scan (lib/worklint.mjs). No server, no project data: every file here is built in the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { viewOf, workViews, workAsset, workDocxMedia, imageMime } from '../lib/workview.mjs';
import { lintWork, cellRef, isExcelError } from '../lib/worklint.mjs';

const ROOT = join(import.meta.dirname, '..');
function makeZip(files) {
  const locals = []; const centrals = []; let off = 0;
  for (const [name, body] of Object.entries(files)) {
    const raw = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8'); const data = deflateRawSync(raw); const nb = Buffer.from(name, 'utf8');
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc32(raw), 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc32(raw), 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nb, data); centrals.push(ch, nb); off += 30 + nb.length + data.length;
  }
  const cd = Buffer.concat(centrals); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length / 2, 8); end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
// The smallest files that pass the first-bytes check (the page never decodes them here).
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(24, 1)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(24, 2)]);
const GIF = Buffer.concat([Buffer.from('GIF89a', 'latin1'), Buffer.alloc(24, 3)]);
const WEBP = Buffer.concat([Buffer.from('RIFF', 'latin1'), Buffer.alloc(4), Buffer.from('WEBP', 'latin1'), Buffer.alloc(16, 4)]);
const FAKE = Buffer.from('<html><script>alert(1)</script></html> pretending to be a picture');
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const docx = (body, media = {}) => makeZip({ 'word/document.xml': `<?xml version="1.0"?><w:document ${W}><w:body>${body}</w:body></w:document>`, ...media });
const para = (t) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
// A workbook with one sheet of cells given as { ref: [type, value, formula] }, and an empty second sheet.
function xlsx(cells) {
  const rows = {};
  for (const [ref, [t, v, f]] of Object.entries(cells)) {
    const r = +ref.replace(/[A-Z]/g, '');
    (rows[r] ||= []).push(`<c r="${ref}"${t ? ` t="${t}"` : ''}>${f ? `<f>${f}</f>` : ''}${v !== undefined ? (t === 'inlineStr' ? `<is><t>${v}</t></is>` : `<v>${v}</v>`) : ''}</c>`);
  }
  const sheet = `<worksheet><sheetData>${Object.entries(rows).map(([r, cs]) => `<row r="${r}">${cs.join('')}</row>`).join('')}</sheetData></worksheet>`;
  return makeZip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="Tính" r:id="rId1"/><sheet name="Trống" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': sheet, 'xl/worksheets/sheet2.xml': '<worksheet><sheetData/></worksheet>',
  });
}

test('pictures: shown only when the first bytes say the format the name says; SVG is never shown', () => {
  assert.equal(imageMime('a.png', PNG), 'image/png');
  assert.equal(imageMime('a.JPG', JPG), 'image/jpeg');
  assert.equal(imageMime('a.gif', GIF), 'image/gif');
  assert.equal(imageMime('a.webp', WEBP), 'image/webp');
  assert.equal(imageMime('a.png', JPG), null, 'a JPEG named .png is refused');
  assert.equal(imageMime('a.png', FAKE), null, 'HTML named .png is refused');
  assert.equal(imageMime('a.svg', Buffer.from('<svg/>')), null);
  assert.deepEqual(viewOf('chart.png', PNG), { kind: 'image', mime: 'image/png', bytes: PNG.length });
  assert.equal(viewOf('chart.png', FAKE).kind, 'none');
  assert.equal(viewOf('plan.svg', Buffer.from('<svg onload="x()"/>')).kind, 'none', 'an SVG stays a download');
});

test('Word pictures are listed (at most 20) and read back one by one; a fake picture is left out', () => {
  const media = { 'word/media/image1.png': PNG, 'word/media/image2.jpeg': JPG, 'word/media/image3.png': FAKE, 'word/media/chart.emf': Buffer.from('EMF') };
  const v = viewOf('memo.docx', docx(para('Có hình'), media));
  assert.equal(v.kind, 'doc');
  assert.equal(v.pictures, 4, 'every file in word/media is counted');
  assert.deepEqual(v.media.map((m) => [m.idx, m.name, m.mime]), [[0, 'image1.png', 'image/png'], [1, 'image2.jpeg', 'image/jpeg']]);
  const many = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`word/media/p${i}.png`, PNG]));
  assert.equal(viewOf('big.docx', docx(para('x'), many)).media.length, 20);
  // The run's work: delivered file 0 a picture, 1 a Word file with pictures, 2 a fake picture, 3 a PDF.
  const work = makeZip({ 'final_message.md': 'Xong.', 'deliverables/plot.png': PNG, 'deliverables/memo.docx': docx(para('Báo cáo'), media), 'deliverables/fake.png': FAKE, 'deliverables/a.pdf': Buffer.from('%PDF-1.7') });
  const a = workAsset(work, 0);
  assert.equal(a.mime, 'image/png'); assert.ok(a.data.equals(PNG)); assert.equal(a.name, 'plot.png');
  assert.equal(workAsset(work, 2), null, 'a fake picture is not sent');
  assert.equal(workAsset(work, 3), null, 'a PDF is not an asset');
  assert.equal(workAsset(work, 9), null);
  const m = workDocxMedia(work, 1, 1);
  assert.equal(m.mime, 'image/jpeg'); assert.ok(m.data.equals(JPG));
  assert.equal(workDocxMedia(work, 1, 2), null, 'the fake picture inside Word is not reachable');
  assert.equal(workDocxMedia(work, 0, 0), null, 'a picture file is not a Word file');
  const views = workViews(work);
  assert.equal(views.items[0].view.kind, 'image');
  assert.equal(views.items[2].view.kind, 'none');
  assert.ok(!JSON.stringify(views).includes('iVBOR'), 'no picture is sent inside the JSON of the work');
});

test('the scan finds Excel errors with their cell, formulas without a result, empty parts and placeholder words', () => {
  assert.equal(cellRef(11, 2), 'C12'); assert.equal(cellRef(0, 26), 'AA1');
  for (const v of ['#REF!', '#DIV/0!', '#VALUE!', '#NAME?', '#N/A', '#NUM!', ' #ref! ']) assert.ok(isExcelError(v), v);
  for (const v of ['#', 'REF', '#REFERENCE', 'Mục #REF! trong câu']) assert.ok(!isExcelError(v), v);
  const book = xlsx({ A1: ['inlineStr', 'Mạch'], B1: ['inlineStr', 'Dòng (A)'], A2: ['inlineStr', 'M1'], B2: ['e', '#DIV/0!'], C12: ['e', '#REF!'], D3: [null, undefined, 'B2*1.25'] });
  const work = makeZip({
    'final_message.md': 'Đã nộp. TODO: kiểm lại hệ số ngày mai.',
    'deliverables/tinh.xlsx': book,
    'deliverables/memo.docx': docx(para('Kết luận: [insert value] ở mục 3.') + para('Phần còn lại TBD.')),
    'deliverables/rong.docx': docx(''),
    'deliverables/note.md': '# Ghi chú\nFIXME sửa đơn vị.',
    'deliverables/zero.csv': '',
  });
  const lint = lintWork(workViews(work));
  const byKind = Object.fromEntries(lint.issues.map((i) => [i.kind, i]));
  assert.equal(byKind.excel_error.count, 2);
  assert.deepEqual(byKind.excel_error.samples.map((s) => [s.file, s.sheet, s.ref, s.value]), [['tinh.xlsx', 'Tính', 'B2', '#DIV/0!'], ['tinh.xlsx', 'Tính', 'C12', '#REF!']]);
  assert.deepEqual(byKind.excel_error.bySheet, { '0|Tính': 2 });
  assert.deepEqual(byKind.unsaved_formula.list, [{ itemIdx: 0, file: 'tinh.xlsx', sheet: 'Tính', count: 1 }]);
  const empties = byKind.empty.list.map((x) => `${x.kind}:${x.sheet || x.file}`).sort();
  assert.deepEqual(empties, ['doc:rong.docx', 'file:zero.csv', 'sheet:Trống', 'sheet:zero.csv']);
  assert.equal(byKind.placeholder.count, 4, 'TODO, [insert, TBD, FIXME');
  assert.ok(byKind.placeholder.samples.every((s) => s.text.length <= 80));
  assert.ok(byKind.placeholder.samples.some((s) => s.itemIdx === -1 && /TODO/.test(s.text)), 'the final message is scanned too');
  assert.deepEqual(lint.summary, { total: 4, excelErrors: 2, unsavedFormulas: 1, empty: 4, placeholders: 4 });
  // A clean work: nothing to report.
  const clean = lintWork(workViews(makeZip({ 'final_message.md': 'Xong, đủ tệp.', 'deliverables/a.md': '# Báo cáo\nSụt áp 2,1 %.' })));
  assert.deepEqual(clean, { summary: { total: 0, excelErrors: 0, unsavedFormulas: 0, empty: 0, placeholders: 0 }, issues: [] });
  assert.deepEqual(lintWork(null).issues, []);
});

test('the server sends pictures with their type, nosniff and a short private cache, and adds the scan to the work', async () => {
  const src = await readFile(join(ROOT, 'server.mjs'), 'utf8');
  assert.match(src, /\\\/asset\\\/\(\\d\{1,3\}\)\|\\\/docx-media\\\/\(\\d\{1,3\}\)\\\/\(\\d\{1,3\}\)/, 'two picture routes next to /pdf/<n>');
  assert.match(src, /'cache-control': 'private, max-age=300', 'x-content-type-options': 'nosniff'/);
  assert.match(src, /lint = lintWork\(view\)/);
  const page = await readFile(join(ROOT, 'public', 'harness.js'), 'utf8');
  assert.ok(!/<svg[^>]*\$\{/.test(page), 'no SVG from a work is written into the page');
  assert.match(page, /<iframe class="wv-pdf" src="\/api\/work\/\$\{w\.id\}\/pdf\/\$\{n\}"/, 'a PDF opens in the panel');
});

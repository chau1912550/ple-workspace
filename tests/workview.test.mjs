// lib/workview.mjs: a run's delivered files turned into plain data the page lays out. No server, no project data:
// every file here is built in the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { docxBlocks, xlsxSheets, csvSheet, viewOf, workViews, workPdf } from '../lib/workview.mjs';
import { zipEntries, zipRead } from '../lib/zip.mjs';

const ROOT = join(import.meta.dirname, '..');

// A zip of { name: text or Buffer }, deflated, as a Buffer.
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
const textOf = (runs) => runs.map((r) => r.t).join('');
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const p = (inner, ppr = '') => `<w:p w:rsidR="00A1">${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${inner}</w:p>`;
const r = (text, rpr = '') => `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const DOC = `<?xml version="1.0"?><w:document ${W}><w:body>
${p(r('Biên bản thẩm tra'), '<w:pStyle w:val="Title"/>')}
${p(r('1. Phạm vi'), '<w:pStyle w:val="Heading1"/><w:rPr><w:b/></w:rPr>')}
${p(`${r('Kết luận: ', '<w:b/><w:sz w:val="22"/>')}${r('đạt &amp; an toàn, R &lt; 5 &#937; &#x2264; giới hạn', '<w:b w:val="0"/>')}<w:r><w:tab/><w:t>sau tab</w:t><w:br/><w:t>dòng hai</w:t></w:r>`)}
${p('')}
<w:p/>
${p(r('Mục một'), '<w:pStyle w:val="ListBullet"/>')}
${p(r('Bước 1'), '<w:pStyle w:val="ListNumber"/>')}
${p(r('Mục có số'), '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>')}
${p('<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r><w:r><w:t>3</w:t></w:r>')}
<w:tbl><w:tblPr><w:tblW w:w="0"/></w:tblPr><w:tblGrid><w:gridCol w:w="100"/></w:tblGrid>
<w:tr><w:trPr><w:tblHeader/></w:trPr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr>${p(r('Hạng mục', '<w:b/>'))}</w:tc><w:tc>${p(r('Giá trị'))}</w:tc></w:tr>
<w:tr><w:tc>${p(r('Dây'))}${p(r('pha A'))}</w:tc><w:tc>${p(r('<script>alert(1)</script>'.replace(/</g, '&lt;').replace(/>/g, '&gt;')))}</w:tc><w:tc><w:tbl><w:tr><w:tc>${p(r('trong'))}</w:tc><w:tc>${p(r('bảng con'))}</w:tc></w:tr></w:tbl>${p('')}</w:tc></w:tr>
</w:tbl>
${p(r('Hết.'))}
<w:sectPr><w:pgSz w:w="12240"/></w:sectPr></w:body></w:document>`;

test('a Word document becomes headings, paragraphs with bold runs, list items and tables', () => {
  const { blocks, cut } = docxBlocks(DOC);
  assert.equal(cut, false);
  assert.deepEqual(blocks.map((b) => b.t), ['h', 'h', 'p', 'li', 'li', 'li', 'p', 'table', 'p']);
  assert.deepEqual([blocks[0].n, textOf(blocks[0].runs)], [1, 'Biên bản thẩm tra']);
  assert.deepEqual([blocks[1].n, textOf(blocks[1].runs)], [1, '1. Phạm vi']);
  assert.equal(blocks[1].runs[0].b, false, 'bold of the paragraph mark is not bold of a run');
  assert.deepEqual(blocks[2].runs, [{ t: 'Kết luận: ', b: true }, { t: 'đạt & an toàn, R < 5 Ω ≤ giới hạn\tsau tab\ndòng hai', b: false }]);
  assert.deepEqual(blocks.slice(3, 6).map((b) => [b.ol, textOf(b.runs)]), [[false, 'Mục một'], [true, 'Bước 1'], [false, 'Mục có số']]);
  assert.equal(textOf(blocks[6].runs), '3', 'field codes are not text');
  const t = blocks[7];
  assert.equal(t.rows.length, 2);
  assert.deepEqual([t.rows[0].head, t.rows[1].head], [true, false]);
  assert.deepEqual(t.rows[0].cells.map((c) => [c.span, c.lines.map(textOf)]), [[2, ['Hạng mục']], [1, ['Giá trị']]]);
  assert.equal(t.rows[0].cells[0].lines[0][0].b, true);
  assert.deepEqual(t.rows[1].cells.map((c) => c.lines.map(textOf)), [['Dây', 'pha A'], ['<script>alert(1)</script>'], ['trong | bảng con']]);
  assert.equal(textOf(blocks[8].runs), 'Hết.');
  assert.deepEqual(docxBlocks('<w:document><w:body></w:body></w:document>'), { blocks: [], cut: false });
  assert.deepEqual(docxBlocks('not xml at all < > &'), { blocks: [], cut: false });
});

const SHEET = (rows) => `<?xml version="1.0"?><worksheet><cols><col min="1" max="1" width="9"/></cols><sheetData>${rows}</sheetData></worksheet>`;
const XLSX = () => makeZip({
  'xl/workbook.xml': '<workbook><sheets><sheet name="Tính dây &amp; cáp" sheetId="1" r:id="rId1"/><sheet name="Trống" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId2" Type="x" Target="worksheets/sheet2.xml"/><Relationship Target="/xl/worksheets/sheet1.xml" Id="rId1" Type="x"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>Mạch</t></si><si><r><t>Dòng </t></r><r><t>(A)</t></r><rPh><t>phonetic</t></rPh></si><si><t xml:space="preserve"> I&lt;sub&gt; </t></si></sst>',
  'xl/worksheets/sheet1.xml': SHEET(`<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>Ghi chú</t></is></c></row>
    <row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3"><v>12.300000000000001</v></c><c r="C3"><f>B3*1.25</f></c><c r="D3" t="b"><v>1</v></c><c r="E3" s="4"/><c r="F3" t="str"><f>A1&amp;"x"</f><v>Mạchx</v></c></row>`),
  'xl/worksheets/sheet2.xml': SHEET(''),
});

test('a workbook becomes one grid per sheet: shared and inline text, numbers, and formulas without a saved result', () => {
  const { sheets, more } = xlsxSheets(XLSX());
  assert.equal(more, 0);
  assert.deepEqual(sheets.map((s) => s.name), ['Tính dây & cáp', 'Trống']);
  assert.deepEqual(sheets[0].rows, [
    ['Mạch', 'Dòng (A)', '', 'Ghi chú', '', ''],
    ['', '', '', '', '', ''],
    [' I<sub> ', '12.3', '=B3*1.25', 'TRUE', '', 'Mạchx'],
  ]);
  assert.equal(sheets[0].formulas, 1);
  assert.equal(sheets[0].cut, false);
  assert.deepEqual(sheets[1].rows, []);
  const big = makeZip({ 'xl/worksheets/sheet1.xml': SHEET(Array.from({ length: 450 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>${i}</v></c><c r="BA${i + 1}"><v>9</v></c></row>`).join('')) });
  const b = xlsxSheets(big).sheets[0];
  assert.deepEqual([b.name, b.rows.length, b.rows[0].length, b.cut], ['sheet1', 400, 1, true], 'no workbook.xml: sheets by file name; capped at 400 rows and 40 columns');
});

test('a CSV becomes a grid: quotes, commas and line breaks inside quotes', () => {
  const s = csvSheet('a.csv', 'ten,ghi chu,so\r\n"Cáp 3x2,5","nói ""đạt""\ndòng 2",7\n,,\ncuoi');
  assert.deepEqual(s.rows, [['ten', 'ghi chu', 'so'], ['Cáp 3x2,5', 'nói "đạt"\ndòng 2', '7'], ['', '', ''], ['cuoi', '', '']]);
  assert.deepEqual(csvSheet('a.tsv', 'a\tb\n1\t2', '\t').rows, [['a', 'b'], ['1', '2']]);
});

test('each kind of file gets the right view, and a file that cannot be read says why instead of failing', () => {
  const docx = makeZip({ 'word/document.xml': DOC, 'word/media/image1.png': Buffer.from([1, 2, 3]) });
  const d = viewOf('out/Memo.DOCX', docx);
  assert.deepEqual([d.kind, d.blocks.length, d.pictures], ['doc', 9, 1]);
  assert.equal(viewOf('a.xlsx', XLSX()).kind, 'sheets');
  assert.equal(viewOf('a.csv', Buffer.from('a,b\n1,2')).sheets[0].rows.length, 2);
  assert.deepEqual(viewOf('design_basis.md', Buffer.from('﻿# Tiêu đề\nchữ')), { kind: 'md', text: '# Tiêu đề\nchữ', cut: false, lines: 2 });
  assert.deepEqual(viewOf('solution.py', Buffer.from('print(1)\n')), { kind: 'text', text: 'print(1)\n', cut: false, lines: 2 });
  assert.equal(viewOf('model.ifc', Buffer.from('ISO-10303-21;')).kind, 'text');
  const long = viewOf('big.txt', Buffer.from('x'.repeat(250_000)));
  assert.deepEqual([long.text.length, long.cut], [200_000, true]);
  assert.equal(viewOf('a.pdf', Buffer.from('%PDF-1.7 ...')).kind, 'pdf');
  for (const [name, buf] of [['fake.pdf', Buffer.from('<html>')], ['plan.dxf', Buffer.from('0\nSECTION')], ['in.zip', makeZip({ a: 'b' })], ['photo.png', Buffer.from([0x89, 0x50])],
    ['bin.txt', Buffer.from([65, 0, 66])], ['broken.docx', Buffer.from('not a zip')], ['empty.docx', makeZip({ 'other.xml': 'x' })], ['broken.xlsx', Buffer.from('nope')]]) {
    const v = viewOf(name, buf);
    assert.equal(v.kind, 'none', name);
    assert.ok(v.why.length > 10, name);
  }
});

test('the work of a run: the final message, every delivered file, a delivered zip opened one level, PDFs by number', () => {
  const pdf = Buffer.from('%PDF-1.4 fake');
  const inner = makeZip({ 'design_basis.md': '# Cơ sở', 'calc/calc_book.xlsx': XLSX(), 'sheet.dxf': '0', 'deep.zip': makeZip({ x: 'y' }) });
  const zip = makeZip({ 'final_message.md': 'Đã xong.', 'deliverables/app/files/output/memo.docx': makeZip({ 'word/document.xml': DOC }), 'deliverables/out/memo.pdf': pdf,
    'deliverables/out/submission.zip': inner, 'deliverables/out/bad.zip': Buffer.from('zip?'), 'summary.md': 'must not be read', 'grader/result.json': '{"score":1}' });
  const v = workViews(zip);
  assert.equal(v.final, 'Đã xong.');
  assert.deepEqual(v.items.map((it) => [it.name, it.in, it.view.kind]), [['memo.docx', '', 'doc'], ['memo.pdf', '', 'pdf'], ['design_basis.md', 'submission.zip', 'md'],
    ['calc_book.xlsx', 'submission.zip', 'sheets'], ['sheet.dxf', 'submission.zip', 'none'], ['deep.zip', 'submission.zip', 'none'], ['bad.zip', '', 'none']]);
  assert.equal(v.items[0].path, 'app/files/output/memo.docx');
  assert.ok(!JSON.stringify(v).includes('must not be read') && !JSON.stringify(v).includes('"score"'), 'only final_message.md and deliverables/ are read');
  assert.deepEqual(workPdf(zip, 1), { name: 'memo.pdf', data: pdf });
  for (const n of [0, 2, 6, 7, 99, -1, 1.5, Number.NaN]) assert.equal(workPdf(zip, n), null, `file ${n} is not a PDF`);
  assert.deepEqual(workViews(makeZip({ 'deliverables/a.txt': 'chỉ có tệp' })).final, '');
  assert.deepEqual(workViews(makeZip({ 'final_message.md': 'chỉ có lời đáp' })).items, []);
  assert.throws(() => workViews(Buffer.from('not a zip')));
});

test('zip reading still serves its other users, and the page shows file content only through escaping', async () => {
  const z = makeZip({ 'a\\b.txt': 'xin chào' });
  const e = zipEntries(z);
  assert.equal(e[0].name, 'a/b.txt', 'backslash names are normalised');
  assert.equal(zipRead(z, e[0]).toString('utf8'), 'xin chào');
  const js = await readFile(join(ROOT, 'public', 'harness.js'), 'utf8');
  const viewer = js.slice(js.indexOf('const runsHtml'));
  // The panel opens in two places with one code: the dialog (a run's page, data-act="hz-work") and the task dossier.
  assert.ok(viewer.includes("actions['hz-work'] = (el) => openWork(el.dataset.id)") && viewer.includes('export async function mountWork(root,'));
  assert.ok((await readFile(join(ROOT, 'public', 'runs.js'), 'utf8')).includes('data-act="hz-work"'), 'a run\'s page opens the dialog');
  assert.match(await readFile(join(ROOT, 'public', 'dossier.js'), 'utf8'), /mountWork\(root, w,/, 'the dossier mounts the same panel');
  // Text taken from a file reaches innerHTML only inside h`` (escaped) or md() (escapes too): no raw() on a file's own text.
  for (const m of viewer.matchAll(/raw\(([^)]*)\)/g)) assert.match(m[1], /^md\(/, `raw() on something other than md(): ${m[0]}`);
  assert.ok(!/innerHTML\s*=\s*(?!\s|h`|p\.html\(\)\.s)/.test(viewer), 'innerHTML only from h`` results');
  const server = await readFile(join(ROOT, 'server.mjs'), 'utf8');
  assert.ok(!server.includes('function zipEntries'), 'one zip reader, in lib/zip.mjs');
});

// Stage 2 of the work panel: notes marked on a run's work (inline review) and "Soát mù" (blind review).
//   public/annotate.js has no import and no DOM of its own, so it runs here on a small stand-in DOM (text nodes,
//   elements, splitText, insertBefore, attribute selectors): the same node calls the browser makes.
//   The endpoints run on server.mjs booted on a temporary data folder, with a work taken from the project's pack index
//   (skipped on a machine without one).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { locateQuote, textNodes, fullText, anchorFromRange, cellKey, findCell, applyHighlightsToRoot, removeHighlight, blindMismatch, TAGS, LIMITS } from '../public/annotate.js';

const ROOT = join(import.meta.dirname, '..');

// ---------- a stand-in DOM ----------
class Node {
  constructor(type, name) { this.nodeType = type; this.nodeName = name; this.parentNode = null; this.childNodes = []; }
  get firstChild() { return this.childNodes[0] || null; }
  appendChild(c) { return this.insertBefore(c, null); }
  insertBefore(c, ref) {
    if (c.parentNode) c.parentNode.removeChild(c);
    const i = ref ? this.childNodes.indexOf(ref) : this.childNodes.length;
    if (i < 0) throw new Error('ref is not a child');
    this.childNodes.splice(i, 0, c); c.parentNode = this; return c;
  }
  removeChild(c) { const i = this.childNodes.indexOf(c); if (i < 0) throw new Error('not a child'); this.childNodes.splice(i, 1); c.parentNode = null; return c; }
  get textContent() { return this.nodeType === 3 ? this.data : this.childNodes.map((c) => c.textContent).join(''); }
}
class Text extends Node {
  constructor(data) { super(3, '#text'); this.data = data; }
  splitText(at) {
    const rest = new Text(this.data.slice(at)); this.data = this.data.slice(0, at);
    const p = this.parentNode; const i = p.childNodes.indexOf(this);
    p.childNodes.splice(i + 1, 0, rest); rest.parentNode = p; return rest;
  }
}
class El extends Node {
  constructor(tag, attrs = {}, kids = []) { super(1, tag.toUpperCase()); this.attrs = { ...attrs }; this.ownerDocument = DOC; kids.forEach((k) => this.appendChild(typeof k === 'string' ? new Text(k) : k)); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  hasAttribute(k) { return k in this.attrs; }
  normalize() {
    for (let i = this.childNodes.length - 1; i > 0; i--) {
      const a = this.childNodes[i - 1]; const b = this.childNodes[i];
      if (a.nodeType === 3 && b.nodeType === 3) { a.data += b.data; this.removeChild(b); }
    }
  }
  // Only what annotate.js asks: [name] and [name="value"].
  matches(sel) { const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel); if (!m) throw new Error(`selector not in the stand-in: ${sel}`); return this.getAttribute(m[1]) != null && (m[2] === undefined || this.getAttribute(m[1]) === m[2]); }
  querySelectorAll(sel) { const out = []; const walk = (n) => n.childNodes.forEach((c) => { if (c.nodeType === 1) { if (c.matches(sel)) out.push(c); walk(c); } }); walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
const DOC = { createElement: (tag) => new El(tag) };
const el = (tag, attrs, ...kids) => new El(tag, attrs, kids);
// The tree as markup, to compare whole results.
const html = (n) => (n.nodeType === 3 ? n.data : `<${n.nodeName.toLowerCase()}${Object.entries(n.attrs).map(([k, v]) => ` ${k}="${v}"`).join('')}>${n.childNodes.map(html).join('')}</${n.nodeName.toLowerCase()}>`);

// A Word part as the panel paints it: paragraphs, a run in bold, a table (with layout whitespace between rows), and a
// workbook of two sheets with the same cell address in each.
function sample() {
  return el('div', {},
    el('p', {}, 'Cáp chọn theo dòng định mức ', el('b', {}, '125 A'), ' ở 30 °C.'),
    el('p', {}, 'Sụt áp 2,1 % trên tuyến dài.'),
    el('p', {}, 'Sụt áp 2,1 % trên tuyến ngắn.'),
    el('table', {}, '\n  ', el('tr', {}, el('td', {}, 'Tổng')), '\n'),
    el('section', { 'data-sheet-name': 'Tính' }, el('table', {}, el('tr', {}, el('td', { 'data-cell-ref': 'B3', class: 'wv-err' }, '#REF!')))),
    el('section', { 'data-sheet-name': 'Tóm tắt' }, el('table', {}, el('tr', {}, el('td', { 'data-cell-ref': 'B3' }, '42')))));
}

test('locateQuote: exact, the right one of several, loose spaces, or null', () => {
  const t = 'Sụt áp 2,1 % trên tuyến dài. Sụt áp 2,1 % trên tuyến ngắn.';
  assert.deepEqual(locateQuote(t, { quote: 'tuyến dài' }), { start: t.indexOf('tuyến dài'), end: t.indexOf('tuyến dài') + 9 });
  // The same words twice: the prefix and suffix pick the second.
  const second = t.lastIndexOf('Sụt áp 2,1 %');
  assert.equal(locateQuote(t, { quote: 'Sụt áp 2,1 %', prefix: 'tuyến dài. ', suffix: ' trên tuyến ngắn' }).start, second);
  assert.equal(locateQuote(t, { quote: 'Sụt áp 2,1 %' }).start, 0, 'no context: the first');
  // A file shown again with other line breaks: spaces and breaks count as one space; the place is in the original text.
  const wrapped = 'Sụt áp 2,1 %\n   trên tuyến dài.';
  const at = locateQuote(wrapped, { quote: 'Sụt áp 2,1 % trên tuyến dài' });
  assert.equal(wrapped.slice(at.start, at.end), 'Sụt áp 2,1 %\n   trên tuyến dài');
  assert.equal(locateQuote(t, { quote: 'không có trong bài' }), null);
  assert.equal(locateQuote(t, { quote: '   ' }), null);
  assert.equal(locateQuote(t, {}), null);
});

test('blindMismatch: high judged and low scored, low judged and high scored, else nothing', () => {
  assert.equal(blindMismatch('cao', 0.49), 'ky_su_cao_diem_thap');
  assert.equal(blindMismatch('cao', 0.5), null, '0,5 is not under 0,5');
  assert.equal(blindMismatch('thap', 0.75), 'ky_su_thap_diem_cao');
  assert.equal(blindMismatch('thap', 0.7499), null);
  assert.equal(blindMismatch('trung_binh', 0.1), null);
  assert.equal(blindMismatch('trung_binh', 0.99), null);
  assert.equal(blindMismatch('cao', null), null, 'no score: nothing to compare');
  assert.equal(blindMismatch('cao', Number.NaN), null);
});

test('a selection becomes an anchor, and the anchor paints the same passage across element edges', () => {
  const root = sample();
  const before = fullText(root);
  const nodes = textNodes(root);
  // From "định mức" in the first text node to "125" inside <b>.
  const from = nodes[0]; const to = nodes[1];
  const range = { startContainer: from, startOffset: from.data.indexOf('định mức'), endContainer: to, endOffset: 3 };
  const a = anchorFromRange(root, range);
  assert.equal(a.quote, 'định mức 125');
  assert.equal(a.prefix, 'Cáp chọn theo dòng ');
  assert.ok(a.suffix.startsWith(' A ở 30 °C.'));
  // An element boundary (as a triple click gives): the end before the paragraph's second child.
  const p1 = root.childNodes[0];
  assert.equal(anchorFromRange(root, { startContainer: p1, startOffset: 0, endContainer: p1, endOffset: 1 }).quote, 'Cáp chọn theo dòng định mức');
  assert.equal(anchorFromRange(root, { startContainer: from, startOffset: 2, endContainer: from, endOffset: 2 }), null, 'nothing selected');
  assert.equal(anchorFromRange(root, { startContainer: new Text('x'), startOffset: 0, endContainer: to, endOffset: 1 }), null, 'outside the root');

  const r = applyHighlightsToRoot(root, [{ id: 'an1', tag: 'sai_vat_ly', note: 'Thiếu hệ số nhiệt độ', ...a }]);
  assert.deepEqual(r.missing, []);
  const marks = root.querySelectorAll('[data-ann]');
  assert.equal(marks.length, 2, 'one mark on each side of the <b>');
  assert.deepEqual(marks.map((m) => m.textContent), ['định mức ', '125']);
  assert.equal(marks[0].getAttribute('tabindex'), '0'); assert.equal(marks[1].getAttribute('tabindex'), null, 'one tab stop per note');
  assert.equal(marks[0].getAttribute('class'), 'wv-hl wv-hl-sai_vat_ly');
  assert.equal(marks[0].getAttribute('title'), `${TAGS.sai_vat_ly}: Thiếu hệ số nhiệt độ`);
  assert.equal(fullText(root), before, 'painting never changes the text');
  // Painted again after a repaint of the same part: found again by the same anchor.
  const again = sample();
  applyHighlightsToRoot(again, [{ id: 'an1', tag: 'sai_vat_ly', ...a }]);
  assert.equal(html(again), html(root).replace(/ title="[^"]*"/g, (m) => m.replace(': Thiếu hệ số nhiệt độ', '')));
  removeHighlight(root, 'an1');
  assert.equal(root.querySelectorAll('[data-ann]').length, 0);
  assert.equal(html(root), html(sample()), 'taking the paint off gives the tree back as it was');
});

test('the second of two equal passages, a cell of the right sheet, a lost note, and no mark between table rows', () => {
  const root = sample();
  const t = fullText(root);
  const i = t.lastIndexOf('Sụt áp 2,1 %');
  const second = { id: 'an2', tag: 'thieu', quote: 'Sụt áp 2,1 %', prefix: t.slice(i - 20, i), suffix: t.slice(i + 12, i + 30) };
  const cell = { id: 'an3', tag: 'tot', cellRef: 'Tóm tắt!B3', quote: '42' };
  const gone = { id: 'an4', tag: 'thieu', quote: 'đoạn đã bị xóa khỏi tệp' };
  const layout = { id: 'an5', tag: 'tot', quote: 'Tổng' };
  const r = applyHighlightsToRoot(root, [second, cell, gone, layout]);
  assert.deepEqual(r.missing, ['an4']);
  const [m2] = root.querySelectorAll('[data-ann="an2"]');
  assert.equal(m2.parentNode, root.childNodes[2], 'the paragraph about the short line, not the long one');
  // The cell of "Tóm tắt", not B3 of "Tính".
  const c = findCell(root, 'Tóm tắt!B3');
  assert.equal(c.textContent, '42'); assert.equal(c.getAttribute('data-ann'), 'an3');
  assert.match(c.getAttribute('class'), /wv-hl wv-hl-tot/);
  assert.equal(findCell(root, 'Tính!B3').getAttribute('data-ann'), null);
  assert.equal(cellKey(c), 'Tóm tắt!B3');
  assert.equal(cellKey(findCell(root, 'Tính!B3')), 'Tính!B3');
  assert.equal(findCell(root, 'Tính!B3"],[x'), null, 'only a plain cell address goes into a selector');
  // The quote in the table cell is wrapped inside the <td>; the whitespace right under <table> and <tr> never is.
  const [m5] = root.querySelectorAll('[data-ann="an5"]');
  assert.equal(m5.parentNode.nodeName, 'TD');
  for (const m of root.querySelectorAll('[data-ann]').filter((x) => x.nodeName === 'MARK')) assert.ok(!/^(TABLE|TR|TBODY)$/.test(m.parentNode.nodeName));
  // Removing a cell note leaves the cell's own class (the scan's error mark) in place.
  removeHighlight(root, 'an3');
  assert.equal(c.getAttribute('class'), ''); assert.equal(c.getAttribute('data-ann'), null);
  const err = findCell(root, 'Tính!B3');
  applyHighlightsToRoot(root, [{ id: 'an6', tag: 'sai_vat_ly', cellRef: 'Tính!B3' }]);
  removeHighlight(root, 'an6');
  assert.equal(err.getAttribute('class'), 'wv-err');
});

test('annotate.js, harness.js and the server: no HTML from a note, marks painted after each paint, caps the same', async () => {
  const a = await readFile(join(ROOT, 'public', 'annotate.js'), 'utf8');
  assert.ok(!/^\s*import\s/m.test(a), 'no import: the tests run it as it is');
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|\bdocument\.|\bwindow\./.test(a), 'no HTML and no page globals');
  const hz = await readFile(join(ROOT, 'public', 'harness.js'), 'utf8');
  assert.match(hz, /pane\.innerHTML = p\.html\(\)\.s;[^\n]*\n[^\n]*\n\s*paintMarks\(\)/, 'marks painted right after a part is painted');
  assert.match(hz, /data-sheet-name="\$\{s\.name\}"/, 'a sheet section names its sheet (a cell note is "<sheet>!<cell>")');
  assert.match(hz, /api\('\/api\/annotation', \{ id, work: w\.id \}, \{ method: 'DELETE' \}\)/);
  assert.match(hz, /localStorage\.getItem\(BLIND_KEY\)/); assert.match(hz, /const BLIND_KEY = 'ple_blind_review'/);
  const srv = await readFile(join(ROOT, 'server.mjs'), 'utf8');
  for (const [k, n] of Object.entries(LIMITS)) assert.ok(srv.includes(`cut(b.${k}, ${n})`), `server cuts ${k} at ${n}`);
});

// ---------- the endpoints ----------
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/REDIS|UPSTASH|KV|STORAGE|REST_API|^VERCEL/i.test(k)));
let port = 5630; // clear of the other files (tweaks.test.mjs picks 5470–5489)
async function boot() {
  const p = ++port; const dir = await mkdtemp(join(tmpdir(), 'ple-ann-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...ENV, PORT: String(p), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('server did not start')), 9000);
    child.stdout.on('data', (d) => { if (String(d).includes(`:${p}`)) { clearTimeout(t); ok(); } });
    child.on('exit', (c) => { clearTimeout(t); no(new Error(`server exited ${c}`)); });
  });
  const req = async (path, body, { by = 'chau', method = 'POST', page = true } = {}) => {
    const headers = { 'content-type': 'application/json', ...(page ? { 'x-requested-with': 'ple' } : {}) };
    const r = await fetch(`http://localhost:${p}${path}`, body !== undefined ? { method, headers, body: JSON.stringify({ ...body, by }) } : {});
    return { status: r.status, json: await r.json().catch(() => ({})) };
  };
  return { req, stop: async () => { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); } };
}

test('POST and DELETE /api/annotation: from the page only, checked, cut, the task from the index, the writer or Châu deletes', async (t) => {
  const { req, stop } = await boot();
  try {
    const w = (await req('/api/dist')).json.works?.[0];
    if (!w) return t.skip('no packed work on this machine (dist/ of the project)');
    const good = { work: w.id, part: 'f0', quote: 'Một đoạn của bài làm', prefix: 'x'.repeat(90), suffix: 'y'.repeat(90), tag: 'sai_vat_ly', note: 'n'.repeat(1500), task: 'không tin trang' };
    assert.equal((await req('/api/annotation', good, { page: false })).status, 403, 'not from the page');
    assert.equal((await req('/api/annotation', { ...good, tag: 'khac' })).status, 400);
    assert.equal((await req('/api/annotation', { ...good, quote: 'abc' })).status, 400, 'under 4 characters and no cell');
    assert.equal((await req('/api/annotation', { ...good, part: '../x' })).status, 400);
    assert.equal((await req('/api/annotation', { ...good, work: 'no-such-work' })).status, 404);
    assert.equal((await req('/api/annotation', good, { by: 'nobody' })).status, 400);
    const a = await req('/api/annotation', { ...good, quote: 'q'.repeat(900) }, { by: 'tuan' });
    assert.equal(a.status, 200, a.json.error);
    const row = a.json.annotation;
    assert.equal(row.task, w.task, 'the task comes from the pack index'); assert.equal(row.by, 'tuan');
    assert.equal(row.quote.length, 400); assert.equal(row.prefix.length, 60); assert.equal(row.suffix.length, 60); assert.equal(row.note.length, 1000);
    // A cell note: a short value is fine.
    const c = await req('/api/annotation', { work: w.id, part: 'f1', quote: '12', cellRef: `Tính!B3${'z'.repeat(200)}`, tag: 'tot' }, { by: 'hung' });
    assert.equal(c.status, 200, c.json.error); assert.equal(c.json.annotation.cellRef.length, 80);
    // Linking a ticket: the writer or Châu.
    assert.equal((await req('/api/annotation', { id: row.id, work: w.id, ticketId: 'P9' }, { by: 'hung' })).status, 403);
    assert.equal((await req('/api/annotation', { id: row.id, work: w.id, ticketId: 'P9' }, { by: 'tuan' })).json.annotation.ticketId, 'P9');
    // Deleting: not someone else, not without the page's header; the writer, or Châu.
    assert.equal((await req('/api/annotation', { id: row.id }, { by: 'hung', method: 'DELETE' })).status, 403);
    assert.equal((await req('/api/annotation', { id: row.id }, { by: 'tuan', method: 'DELETE', page: false })).status, 403);
    const d1 = await req('/api/annotation', { id: row.id }, { by: 'tuan', method: 'DELETE' });
    assert.equal(d1.status, 200); assert.ok(!d1.json.annotations.some((x) => x.id === row.id));
    assert.equal((await req('/api/annotation', { id: c.json.annotation.id }, { by: 'chau', method: 'DELETE' })).status, 200, 'Châu deletes any');
    assert.equal((await req('/api/annotation', { id: 'nope' }, { method: 'DELETE' })).status, 404);
    assert.equal((await req('/api/claim', {}, { method: 'DELETE' })).status, 404, 'DELETE is for notes only');
    const st = (await req('/api/state')).json.state;
    assert.equal(st.annotations.length, 0);
    assert.ok(st.activity.some((x) => /gắn ghi chú/.test(x.what)) && st.activity.some((x) => /xóa ghi chú/.test(x.what)), 'both go in the activity log');
  } finally { await stop(); }
});

test('POST /api/blind-review: one per person and work, the score at review from the index, checked', async (t) => {
  const { req, stop } = await boot();
  try {
    const w = (await req('/api/dist')).json.works?.[0];
    if (!w) return t.skip('no packed work on this machine (dist/ of the project)');
    const body = { work: w.id, checks: { vat_ly: true, du_yeu_cau: 'yes', so_lieu: 0, khac: true }, level: 'cao', scoreAtReview: 0.01, task: 'x' };
    assert.equal((await req('/api/blind-review', body, { page: false })).status, 403);
    assert.equal((await req('/api/blind-review', { ...body, level: 'rat_cao' })).status, 400);
    assert.equal((await req('/api/blind-review', { ...body, work: 'no-such-work' })).status, 404);
    const a = await req('/api/blind-review', body, { by: 'tuan' });
    assert.equal(a.status, 200, a.json.error);
    const r = a.json.blindReview;
    assert.deepEqual(r.checks, { vat_ly: true, du_yeu_cau: true, so_lieu: false }, 'three known checks, as booleans');
    assert.equal(r.task, w.task); assert.equal(r.by, 'tuan');
    assert.equal(r.scoreAtReview, typeof w.score === 'number' ? w.score : null, 'the score from the index, not the page');
    // Saved again by the same person: replaced, same id. Another person: a row of their own.
    const b = await req('/api/blind-review', { ...body, level: 'thap' }, { by: 'tuan' });
    assert.equal(b.json.blindReviews.filter((x) => x.work === w.id && x.by === 'tuan').length, 1);
    assert.equal(b.json.blindReview.id, r.id); assert.equal(b.json.blindReview.level, 'thap');
    const c = await req('/api/blind-review', body, { by: 'hung' });
    assert.equal(c.json.blindReviews.filter((x) => x.work === w.id).length, 2);
    const st = (await req('/api/state')).json.state;
    assert.equal(st.blindReviews.length, 2);
    assert.ok(st.activity.some((x) => /soát mù/.test(x.what)));
  } finally { await stop(); }
});

// Inline review of a run's work (the work panel of harness.js): read a selection into a note, find the passage again
// when the work is opened, paint it, and take the paint off. Also the rule of "Soát mù": when the engineer's own
// judgement and the score disagree enough to say so.
// No import and no DOM of its own: every function gets the element it works in and uses plain node calls only
// (childNodes, splitText, insertBefore, setAttribute, querySelector on attributes), so tests/annotate.test.mjs runs this
// file with a small stand-in DOM. Nothing goes in as HTML: a passage is wrapped by moving its own text node into a
// <mark>, and the note shows as the mark's title attribute.

export const TAGS = { sai_vat_ly: 'Sai vật lý / tiêu chuẩn', thieu: 'Thiếu kiểm tra / thiếu mục', tot: 'Tốt, giữ lại' };
// The same caps as the server (server.mjs, /api/annotation).
export const LIMITS = { quote: 400, prefix: 60, suffix: 60, cellRef: 80, note: 1000, part: 40 };
export const MIN_QUOTE = 4;
const tagOf = (a) => (TAGS[a?.tag] ? a.tag : 'thieu');
const titleOf = (a) => `${TAGS[tagOf(a)]}${a.note ? `: ${String(a.note).slice(0, 200)}` : ''}`;

// ---------- finding a quote in a text ----------
// Whitespace runs as one space, with the index of each kept character in the original text (and its end at the end).
function squash(s) {
  let out = ''; const map = []; let space = false;
  for (let i = 0; i < s.length; i++) {
    if (/\s/.test(s[i])) { if (!space) { out += ' '; map.push(i); space = true; } } else { out += s[i]; map.push(i); space = false; }
  }
  map.push(s.length);
  return { out, map };
}
const tailSame = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; };
const headSame = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };
// Of every place the quote stands in the text, the one whose surroundings match the saved prefix and suffix best; the
// first one when they tie.
function bestPlace(text, quote, prefix, suffix) {
  let best = null; let seen = 0;
  for (let i = text.indexOf(quote); i >= 0 && seen < 5000; i = text.indexOf(quote, i + 1), seen++) {
    const fit = tailSame(text.slice(Math.max(0, i - prefix.length), i), prefix) + headSame(text.slice(i + quote.length, i + quote.length + suffix.length), suffix);
    if (!best || fit > best.fit) best = { i, fit };
  }
  return best;
}
// Where a saved note's quote stands in a text: { start, end } (end not included), or null. Exact first; then the same
// words with any run of spaces and line breaks counted as one space (a file shown again after a small change of layout).
export function locateQuote(text, { quote = '', prefix = '', suffix = '' } = {}) {
  const t = String(text ?? ''); const q = String(quote ?? '');
  if (!q.trim()) return null;
  const exact = bestPlace(t, q, String(prefix ?? ''), String(suffix ?? ''));
  if (exact) return { start: exact.i, end: exact.i + q.length };
  const T = squash(t); const Q = squash(q.trim()).out;
  const loose = bestPlace(T.out, Q, squash(String(prefix ?? '')).out, squash(String(suffix ?? '')).out);
  if (!loose) return null;
  return { start: T.map[loose.i], end: T.map[loose.i + Q.length - 1] + 1 };
}

// ---------- the text of an element ----------
// Its text nodes in document order. The text of the element is their text joined: the one coordinate system for both
// saving a selection and finding it again.
export function textNodes(root) {
  const out = [];
  const walk = (n) => { for (const c of n.childNodes) { if (c.nodeType === 3) out.push(c); else if (c.nodeType === 1) walk(c); } };
  walk(root);
  return out;
}
export const fullText = (root) => textNodes(root).map((n) => n.data).join('');
// The place of a Range boundary (a node and an offset, as a Selection gives them) in fullText(root); -1 outside root.
export function offsetIn(root, node, offset) {
  let pos = 0; let found = -1;
  const walk = (n) => {
    const kids = n.childNodes;
    for (let i = 0; i < kids.length; i++) {
      if (n === node && i === offset) { found = pos; return true; }
      const c = kids[i];
      if (c.nodeType === 3) {
        if (c === node) { found = pos + Math.min(offset, c.data.length); return true; }
        pos += c.data.length;
      } else if (c.nodeType === 1 && walk(c)) return true;
    }
    if (n === node) { found = pos; return true; }
    return false;
  };
  walk(root); // a node outside root is never reached: found stays -1
  return found;
}
// A selection inside root as a note's anchor: the quote (edge spaces trimmed, at most LIMITS.quote characters) and the
// words just before and after it. null when the selection holds no text.
export function anchorFromRange(root, range) {
  let s = offsetIn(root, range.startContainer, range.startOffset);
  let e = offsetIn(root, range.endContainer, range.endOffset);
  if (s < 0 || e < 0) return null;
  if (e < s) [s, e] = [e, s];
  const text = fullText(root);
  const raw = text.slice(s, e);
  const a = s + (raw.length - raw.trimStart().length);
  const b = Math.min(e - (raw.length - raw.trimEnd().length), a + LIMITS.quote);
  if (b <= a) return null;
  return { quote: text.slice(a, b), prefix: text.slice(Math.max(0, a - LIMITS.prefix), a), suffix: text.slice(b, b + LIMITS.suffix), cut: e - a > LIMITS.quote };
}

// ---------- cells of a workbook ----------
// A cell of the work panel's workbook view: <td data-cell-ref="B3"> inside <section data-sheet-name="Tính">. Its key in a
// note is "Tính!B3" (the sheet's name, then the cell), so the same cell of another sheet is another key.
export function cellKey(cell) {
  const ref = cell.getAttribute('data-cell-ref') || '';
  let sheet = '';
  for (let p = cell.parentNode; p && p.getAttribute; p = p.parentNode) if (p.getAttribute('data-sheet-name') != null) { sheet = p.getAttribute('data-sheet-name'); break; }
  return (sheet ? `${sheet}!${ref}` : ref).slice(0, LIMITS.cellRef);
}
export function findCell(root, key) {
  const k = String(key ?? ''); const at = k.lastIndexOf('!');
  const sheet = at >= 0 ? k.slice(0, at) : null; const ref = at >= 0 ? k.slice(at + 1) : k;
  if (!/^[A-Z]{1,3}\d{1,7}$/.test(ref)) return null; // only a plain cell address goes into the selector
  const scopes = sheet == null ? [root] : [...root.querySelectorAll('[data-sheet-name]')].filter((x) => x.getAttribute('data-sheet-name') === sheet);
  for (const sc of scopes) { const c = sc.querySelector(`[data-cell-ref="${ref}"]`); if (c) return c; }
  return null;
}

// ---------- painting ----------
// Text right under these elements is layout whitespace between rows or items: never wrapped (a <mark> there breaks the
// table).
const NO_WRAP = /^(TABLE|THEAD|TBODY|TFOOT|TR|COLGROUP|UL|OL|DL|SELECT)$/i;
function wrapRange(root, start, end, a) {
  const doc = root.ownerDocument;
  let pos = 0; let first = true; let made = 0;
  for (const n of textNodes(root)) {
    const len = n.data.length; const s = pos; pos += len;
    if (pos <= start || s >= end) continue;
    if (NO_WRAP.test(n.parentNode?.nodeName || '')) continue;
    const from = Math.max(start, s) - s; const to = Math.min(end, pos) - s;
    if (!n.data.slice(from, to).trim()) continue;
    let t = n;
    if (from > 0) t = t.splitText(from);
    if (to - from < t.data.length) t.splitText(to - from);
    const m = doc.createElement('mark');
    m.setAttribute('class', `wv-hl wv-hl-${tagOf(a)}`);
    m.setAttribute('data-ann', a.id);
    m.setAttribute('title', titleOf(a));
    if (first) { m.setAttribute('tabindex', '0'); first = false; }
    t.parentNode.insertBefore(m, t);
    m.appendChild(t);
    made++;
  }
  return made;
}
const addClass = (el, ...names) => {
  const have = new Set(String(el.getAttribute('class') || '').split(/\s+/).filter(Boolean));
  names.forEach((x) => have.add(x));
  el.setAttribute('class', [...have].join(' '));
};
// Paint the notes of one part of the work inside root: a cell note on its cell, a passage note as <mark> around its
// text. Returns the ids of the notes whose cell or passage is no longer in the work (the list says so).
export function applyHighlightsToRoot(root, anns = []) {
  const missing = [];
  for (const a of anns) {
    if (!a || !a.id) continue;
    if (a.cellRef) {
      const cell = findCell(root, a.cellRef);
      if (cell) {
        addClass(cell, 'wv-hl', `wv-hl-${tagOf(a)}`);
        cell.setAttribute('data-ann', a.id); cell.setAttribute('title', titleOf(a));
        if (cell.getAttribute('tabindex') == null) cell.setAttribute('tabindex', '0');
        continue;
      }
    }
    const at = a.quote ? locateQuote(fullText(root), a) : null;
    if (!at || !wrapRange(root, at.start, at.end, a)) missing.push(a.id);
  }
  return { missing };
}
// Take one note's paint off (the note was deleted): a <mark> gives its text back to its parent; a cell loses the class.
export function removeHighlight(root, id) {
  for (const el of [...root.querySelectorAll('[data-ann]')]) {
    if (el.getAttribute('data-ann') !== id) continue;
    if (/^mark$/i.test(el.nodeName)) {
      const parent = el.parentNode;
      while (el.firstChild) parent.insertBefore(el.firstChild, el);
      parent.removeChild(el);
      parent.normalize?.();
    } else {
      el.setAttribute('class', String(el.getAttribute('class') || '').split(/\s+/).filter((c) => c && !/^wv-hl/.test(c)).join(' '));
      el.removeAttribute('data-ann'); el.removeAttribute('title');
    }
  }
}

// ---------- Soát mù ----------
export const LEVELS = { cao: 'Cao', trung_binh: 'Trung bình', thap: 'Thấp' };
export const CHECKS = { vat_ly: 'Đúng vật lý và tiêu chuẩn', du_yeu_cau: 'Đủ các phần đề yêu cầu', so_lieu: 'Số liệu và đơn vị nhất quán' };
// The engineer rated a work high and the grader scored it under 0,5, or rated it low and the grader gave 0,75 or more.
export function blindMismatch(level, score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) return null;
  if (level === 'cao' && score < 0.5) return 'ky_su_cao_diem_thap';
  if (level === 'thap' && score >= 0.75) return 'ky_su_thap_diem_cao';
  return null;
}
export const MISMATCH = {
  ky_su_cao_diem_thap: 'Kỹ sư đánh giá cao, điểm chấm thấp: xem bài có hiểu sai đề hay thiếu tệp nộp, rồi ghi lại.',
  ky_su_thap_diem_cao: 'Kỹ sư đánh giá thấp, điểm chấm cao: bộ chấm có thể bỏ sót lỗi kỹ thuật, nên mở phiếu.',
};

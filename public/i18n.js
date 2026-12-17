// English for the whole web (2026-12-17, Châu: "dịch cả web", the switch in the top bar). The pages are written in
// Vietnamese; when English is on, this layer puts the English of every known interface text in its place, after every
// paint (a MutationObserver), so no view had to change. People's own words (notes, comments, task statements) are not
// in the dictionary and stay as written.
//   public/i18n-en.json   { exact: { vi: en }, patterns: { "Hồ sơ bài {0}": "Task dossier {0}" } }, made from the code by
//                         tools/i18n-extract.mjs (finds the texts) and tools/i18n-merge.mjs (adds the English);
//   lang()                'vi' or 'en' (localStorage ple.lang), for code that writes both languages itself (runinsights.js);
//   #lang-btn             the switch in the top bar: saves the choice and loads the page again.
// Not translated: code, pre, textarea, [contenteditable], and anything inside [data-no-i18n].
const KEY = 'ple.lang';
export function lang() {
  try { const v = localStorage.getItem(KEY) || localStorage.getItem('ri-lang'); return v === 'en' ? 'en' : 'vi'; } catch { return 'vi'; }
}
const NAMES = /Châu|Phương|Học|Tuấn|Hưng/gi;
const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const SKIP = 'script, style, code, pre, textarea, [contenteditable="true"], [data-no-i18n]';
const ATTRS = ['aria-label', 'title', 'placeholder', 'alt'];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

let EXACT = new Map();
let LOWER = new Map(); // the same texts without capitals, for a piece that starts a sentence in one place and not in another
let PATS = [];
let PMAP = new Map(); // pattern text → English, for a sentence whose ${...} are elements (links, bold words)
let PIECES = new Map(); // parts of templates, used alone only when long enough to read as a phrase
// "Harness của {0}" → /^Harness của (.+?)$/ with the {n} order, and its longest fixed run to skip it cheaply.
function compile(vi, en) {
  const bits = vi.split(/\{(\d+)\}/);
  let src = '^'; const order = []; let key = '';
  bits.forEach((b, i) => {
    if (i % 2) { src += '(.+?)'; order.push(Number(b)); } else { src += esc(b); if (b.length > key.length) key = b; }
  });
  return { re: new RegExp(src + '$', 's'), order, en, key, fixed: vi.replace(/\{\d+\}/g, '').length };
}
export function setDictionary(d) {
  EXACT = new Map(Object.entries(d.exact || {}));
  LOWER = new Map(); for (const [vi, en] of EXACT) if (!LOWER.has(vi.toLowerCase())) LOWER.set(vi.toLowerCase(), en);
  PATS = Object.entries(d.patterns || {}).map(([vi, en]) => compile(vi, en)).sort((a, b) => b.fixed - a.fixed);
  PMAP = new Map(Object.entries(d.patterns || {}));
  // A one- or two-word piece ("của", "bài") alone would turn a sentence into half English: those are left out.
  PIECES = new Map(Object.entries(d.pieces || {}).filter(([vi]) => vi.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').length >= 3));
}
// The English of one text, keeping its outer spaces; null when there is none.
export function translate(text) {
  if (!text || !VI.test(text)) return null;
  const core = text.replace(/\s+/g, ' ').trim();
  const lead = text.match(/^\s*/)[0] ? ' ' : ''; const trail = text.match(/\s*$/)[0] ? ' ' : '';
  const whole = one(core);
  if (whole !== null) return lead + whole + trail;
  // A sentence the page put together from known pieces ("Trường nhóm, Điện, người duyệt. 1 việc đang mở."): each piece
  // between punctuation, matched with or without its capital. Only when every piece with a Vietnamese letter is known.
  const bits = core.split(/(\s*[.,;:·•|]\s+|\s+[-–—]\s+)/);
  if (bits.length > 1) {
    let all = true;
    const done = bits.map((b, i) => {
      if (i % 2 || !VI.test(b.replace(NAMES, ''))) return b;
      const t = b.trim().replace(/\s*[.,;:·]$/, ''); const end = b.trim().slice(t.length);
      const en = one(t) ?? LOWER.get(t.toLowerCase()) ?? null;
      if (en === null) { all = false; return b; }
      // Mid-sentence after a comma, a capital would be wrong ("Team lead, reviewer"); after · or a full stop it stays.
      const mid = i > 0 && /[,;]/.test(bits[i - 1]) && !/^[A-Z]{2}/.test(en);
      return (mid ? en.charAt(0).toLowerCase() + en.slice(1) : en) + end;
    });
    if (all) return lead + done.join('') + trail;
  }
  return null;
}
// The English of one whole text: as it is, as a long enough piece, or by a pattern; null when none.
function one(core) {
  const hit = EXACT.get(core) ?? PIECES.get(core);
  if (hit !== undefined) return hit;
  for (const p of PATS) {
    if (p.key && !core.includes(p.key)) continue;
    const m = p.re.exec(core);
    if (!m) continue;
    const val = (n) => { const v = m[p.order.indexOf(n) + 1] ?? ''; return EXACT.get(v.trim()) ?? v; };
    // A value that is Vietnamese the dictionary does not know means the pattern caught half a sentence: no match.
    if (m.slice(1).some((v) => VI.test((v || '').replace(NAMES, '')) && !EXACT.has(v.trim()))) continue;
    return p.en.replace(/\{(\d+)\}/g, (_, n) => val(Number(n)));
  }
  return null;
}
// A sentence cut by elements: links and bold words that were ${...} in the code ("Mở {0} để xem"), and the reader's term
// buttons (a word of the sentence made a button, with its explanation popover beside it). The text is read with each
// ${...} element as {n}, a term button as its word and its popover left out; the English is put back with the elements
// in their English places, so links keep working. Term buttons go: their word is now English, their explanation is not.
const STRUCT = 'a, b, strong, em, i, small, span, code, kbd, mark, time, button.term';
function doStruct(el) {
  if (!el.firstElementChild || el.closest(SKIP)) return false;
  const kids = [...el.childNodes].filter((n) => n.nodeType === 1 || n.nodeType === 3);
  if (kids.some((n) => n.nodeType === 1 && !n.matches(STRUCT))) return false;
  let i = 0; const els = []; let terms = false;
  const key = kids.map((n) => {
    if (n.nodeType === 3) return n.nodeValue;
    if (n.matches('button.term')) { terms = true; return n.textContent; }
    if (n.matches('.term-pop')) return '';
    els.push(n); return `{${i++}}`;
  }).join('').replace(/\s+/g, ' ').trim();
  if (!VI.test(key.replace(/\{\d+\}/g, ''))) return false;
  let en;
  if (els.length) en = PMAP.get(key);
  else if (terms) en = translate(key)?.trim();
  if (en === undefined || en === null) return false;
  const nodes = [];
  en.split(/(\{\d+\})/).forEach((bit) => {
    const m = bit.match(/^\{(\d+)\}$/);
    if (m) { if (els[+m[1]]) nodes.push(els[+m[1]]); } else if (bit) nodes.push(document.createTextNode(bit));
  });
  el.replaceChildren(...nodes);
  return true;
}
// A word whose English depends on where it stands: "Thêm" is "Add" on a button, "More" on the phone's tab bar.
const PLACE = [['#tabbar, .sheet-head', { 'Thêm': 'More' }]];
function doText(node) {
  const p = node.parentElement;
  if (!p || p.closest(SKIP)) return;
  const core = node.nodeValue.trim();
  for (const [where, words] of PLACE) if (words[core] && p.closest(where)) { node.nodeValue = node.nodeValue.replace(core, words[core]); return; }
  const en = translate(node.nodeValue);
  if (en !== null && en !== node.nodeValue) node.nodeValue = en;
}
function doAttrs(el) {
  if (el.closest(SKIP)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) { const en = translate(v); if (en !== null && en.trim() !== v) el.setAttribute(a, en.trim()); }
  }
}
export function translateTree(root) {
  if (!root) return;
  if (root.nodeType === 3) { doText(root); return; }
  if (root.nodeType !== 1) return;
  doAttrs(root); doStruct(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) doText(n); else { doAttrs(n); doStruct(n); } }
}

// The switch: "EN" while the page is Vietnamese, "VI" while it is English.
function paintButton(on) {
  const b = document.getElementById('lang-btn');
  if (!b) return;
  b.dataset.noI18n = '';
  b.textContent = on ? 'VI' : 'EN';
  const label = on ? 'Tiếng Việt: chuyển trang sang tiếng Việt' : 'English: switch the page to English';
  b.title = label; b.setAttribute('aria-label', label);
  b.setAttribute('lang', on ? 'vi' : 'en');
  b.onclick = () => { try { localStorage.setItem(KEY, on ? 'vi' : 'en'); } catch { /* private mode */ } location.reload(); };
}

async function start() {
  const on = lang() === 'en';
  paintButton(on);
  if (!on) return;
  document.documentElement.lang = 'en';
  try { setDictionary(await (await fetch('/i18n-en.json', { cache: 'no-cache' })).json()); } catch { return; }
  translateTree(document.body);
  const t = translate(document.title); if (t) document.title = t.trim();
  let queue = new Set(); let busy = false;
  const flush = () => { busy = false; const q = queue; queue = new Set(); for (const n of q) if (n.isConnected) translateTree(n); };
  new MutationObserver((list) => {
    for (const m of list) {
      // The parent too: a term button added inside a sentence makes the sentence one to translate whole.
      if (m.type === 'childList') { m.addedNodes.forEach((n) => queue.add(n)); if (m.addedNodes.length) queue.add(m.target); }
      else if (m.type === 'characterData') queue.add(m.target);
      else if (m.type === 'attributes') queue.add(m.target);
    }
    if (!busy && queue.size) { busy = true; queueMicrotask(flush); }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  new MutationObserver(() => { const tt = translate(document.title); if (tt && tt.trim() !== document.title) document.title = tt.trim(); })
    .observe(document.querySelector('title'), { childList: true });
}
if (typeof document !== 'undefined') start();

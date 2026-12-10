// Reader support, the same on every page. It runs after each render and never changes what a view wrote:
//  - "Trên trang này": the sections of a long page, the one being read, and the way back to the top;
//  - the team's terms explained where a page first uses them (glossary.js);
//  - the Help dialog (where to start, dictionary, keys) and the display menu (text size, page width, term hints).
// ws.js calls enhancePage() after every paint and offers openHelp() from the command palette.
import { $, h, S, PEOPLE, openDialog, render } from './core.js';
import { GLOSSARY, termOf, termMatcher, splitTerms, tocLabel, fold } from './glossary.js';

// ---------- display menu: text size, page width, term hints (kept in this browser) ----------
const VIEW_KEY = 'ws.view';
const VIEW = {
  size: { label: 'Cỡ chữ', def: 'm', opts: [['s', 'Nhỏ'], ['m', 'Vừa'], ['l', 'Lớn'], ['xl', 'Rất lớn']] },
  width: { label: 'Bề rộng trang', def: 'full', opts: [['full', 'Rộng'], ['narrow', 'Gọn']] },
  terms: { label: 'Giải thích thuật ngữ', def: 'on', opts: [['on', 'Bật'], ['off', 'Tắt']] },
};
function storedView() {
  let v = {};
  try { v = JSON.parse(localStorage.getItem(VIEW_KEY) || '{}') || {}; } catch { /* unreadable: defaults */ }
  return Object.fromEntries(Object.entries(VIEW).map(([k, d]) => [k, d.opts.some(([o]) => o === v[k]) ? v[k] : d.def]));
}
let view = storedView();
// A default is the absence of the attribute, so the CSS needs no rule for it (index.html sets the same attributes before
// the first paint).
function applyView() {
  for (const [k, d] of Object.entries(VIEW)) {
    if (view[k] === d.def) delete document.documentElement.dataset[k]; else document.documentElement.dataset[k] = view[k];
  }
  for (const b of document.querySelectorAll('#view-pop [data-view]')) b.setAttribute('aria-pressed', String(view[b.dataset.view] === b.dataset.v));
}
function saveView() {
  const keep = Object.fromEntries(Object.entries(view).filter(([k, x]) => x !== VIEW[k].def));
  try { if (Object.keys(keep).length) localStorage.setItem(VIEW_KEY, JSON.stringify(keep)); else localStorage.removeItem(VIEW_KEY); } catch { /* storage blocked: this page only */ }
}
function paintViewMenu() {
  const pop = $('#view-pop'); if (!pop) return;
  pop.innerHTML = h`<p class="pop-h">Hiển thị</p>${Object.entries(VIEW).map(([k, d]) => h`<div class="view-g" role="group" aria-label="${d.label}"><span class="view-l">${d.label}</span>
    <div class="view-seg">${d.opts.map(([o, l]) => h`<button type="button" data-view="${k}" data-v="${o}" aria-pressed="${view[k] === o}">${l}</button>`)}</div></div>`)}
    <p class="pop-note">Lưu trên trình duyệt này. Muốn phóng to cả trang: giữ Ctrl rồi bấm dấu cộng.</p>`.s;
}

// ---------- term hints: the first use of a term on a page becomes a button that shows its explanation ----------
// Only running text (p, li, dd) gets hints. Anything a click already acts on, code, tables and headings stay untouched,
// and so do the titles of the project map's stages and steps (.pm-t), which are headings in a list.
const SKIP = 'a, button, input, textarea, select, label, code, pre, kbd, table, h1, h2, h3, h4, summary, dt, [data-act], [data-file], [data-flow], [role="tab"], [role="button"], [contenteditable], .mono, .chip, .st, .tabs, .log, .eyebrow, .kicker, .term-pop, .pm-t';
const MATCH = termMatcher();
function termNodes(p) {
  const g = termOf(p.k); const id = `tu-${p.k}`;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'term'; b.textContent = p.text;
  // Both triggers of a toggletip: interestfor opens it on hover, focus and long-press; popovertarget on click, tap and Enter.
  // "show", not the default toggle: the hover has usually opened it already, and a toggle would close it on the click.
  b.setAttribute('interestfor', id); b.setAttribute('popovertarget', id); b.setAttribute('popovertargetaction', 'show');
  b.setAttribute('aria-expanded', 'false');
  const tip = document.createElement('span');
  tip.id = id; tip.className = 'pop term-pop'; tip.setAttribute('popover', 'hint'); tip.setAttribute('role', 'tooltip');
  const name = document.createElement('b'); name.textContent = g.t;
  tip.append(name, g.d);
  return [b, tip]; // the hint right after its trigger, so reading keys reach it once it is open
}
function markTerms() {
  const main = $('#main');
  if (!main || view.terms === 'off') return;
  const seen = new Set(); const todo = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeType === 1 ? (n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) : NodeFilter.FILTER_ACCEPT) });
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (n.nodeValue.length < 3 || !n.parentElement?.closest('p, li, dd')) continue;
    const parts = splitTerms(n.nodeValue, seen, MATCH);
    if (parts) todo.push([n, parts]);
  }
  for (const [n, parts] of todo) n.replaceWith(...parts.flatMap((p) => (typeof p === 'string' ? [p] : termNodes(p))));
}

// ---------- popovers: fallbacks where a browser lacks hint popovers or anchor positioning ----------
// popover="hint" unknown: the browser treats it as "manual", and a hint opened by a click would never close. It becomes
// "auto" as it opens; this must happen in beforetoggle, because changing the type of an open popover closes it.
const probe = document.createElement('div');
probe.setAttribute('popover', 'hint');
const HINTS = probe.popover === 'hint';
const ANCHORED = CSS.supports('position-area: block-end');
const invokerOf = (pop) => (pop.id ? document.querySelector(`[popovertarget="${CSS.escape(pop.id)}"]`) : null);
// Without anchor positioning the popover gets its place from the trigger's box: below it, above when there is no room.
function place(pop, src, known) {
  const r = src.getBoundingClientRect();
  const w = known ? pop.offsetWidth : 340; const tall = known ? pop.offsetHeight : 0;
  const below = r.bottom + 6 + tall <= innerHeight - 8 || r.top - 6 - tall < 8;
  pop.style.top = `${Math.round(below ? r.bottom + 6 : r.top - 6 - tall)}px`;
  pop.style.left = `${Math.round(Math.max(8, Math.min(r.left, innerWidth - w - 8)))}px`;
}
// beforetoggle and toggle do not bubble: one capturing listener each.
document.addEventListener('beforetoggle', (e) => {
  const pop = e.target;
  if (e.newState !== 'open' || !pop.matches?.('.pop')) return;
  const src = invokerOf(pop);
  if (!HINTS && pop.getAttribute('popover') === 'hint' && src) pop.popover = 'auto';
  if (!ANCHORED && src) place(pop, src, false);
}, true);
document.addEventListener('toggle', (e) => {
  const pop = e.target;
  if (!pop.matches?.('.pop')) return;
  const open = e.newState === 'open';
  const src = invokerOf(pop);
  // The popover is the source of truth for aria-expanded: Esc, a click outside or another hint can close it.
  if (src?.hasAttribute('aria-expanded')) src.setAttribute('aria-expanded', String(open));
  if (open && !ANCHORED && src) place(pop, src, true);
}, true);

// ---------- "Trên trang này": the h2 sections of a long page ----------
let heads = [];
const headText = (el) => tocLabel([...el.childNodes].filter((n) => n.nodeType === 3 || (n.nodeType === 1 && !n.matches('button, select, input, .btn, .chip'))).map((n) => n.textContent).join(''));
const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
function buildToc() {
  const rail = $('#toc-rail'); const pill = $('#toc-pill'); const pop = $('#toc-pop'); const main = $('#main');
  if (!rail || !pill || !pop || !main) return;
  const all = [...main.querySelectorAll('h2')].filter((el) => el.offsetParent !== null && headText(el));
  // A table of contents helps on a long page whose sections follow each other down the page: at least three of them on
  // three different rows (the four columns of a board are not sections) and more than a screen and a half to read; two
  // sections are enough once the page is longer than three screens.
  const rows = new Set(all.map((el) => Math.round(el.getBoundingClientRect().top + scrollY))).size;
  const screens = document.documentElement.scrollHeight / innerHeight;
  const need = screens > 3 ? 2 : 3;
  heads = all.length >= need && rows >= need && screens > 1.5 ? all : [];
  rail.hidden = pill.hidden = !heads.length;
  if (!heads.length) { rail.innerHTML = ''; pop.innerHTML = ''; if (pop.matches(':popover-open')) pop.hidePopover(); return; }
  heads.forEach((el, i) => { if (!el.id) el.id = `muc-${i + 1}`; el.tabIndex = -1; });
  const list = h`<p class="toc-h">Trên trang này</p><ol class="toc-list">${heads.map((el, i) => h`<li><button type="button" class="toc-item" data-toc="${i}">${headText(el)}</button></li>`)}</ol>
    <button type="button" class="toc-top" data-toc="top">Lên đầu trang</button>`.s;
  rail.innerHTML = list; pop.innerHTML = list;
  pill.innerHTML = h`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg><span class="sr">Trên trang này: </span><span class="toc-cur"></span><span class="toc-n"></span>`.s;
  spy();
}
// The section being read: the last heading that has passed the line just under the top bar.
function spy() {
  if (!heads.length) return;
  const bar = $('.top');
  const line = (bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0) + 28;
  let cur = -1;
  heads.forEach((el, i) => { if (el.getBoundingClientRect().top <= line) cur = i; });
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) cur = heads.length - 1;
  for (const b of document.querySelectorAll('[data-toc]')) {
    if (b.dataset.toc === 'top') continue;
    if (Number(b.dataset.toc) === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  }
  const pill = $('#toc-pill');
  const name = pill?.querySelector('.toc-cur'); const count = pill?.querySelector('.toc-n');
  if (name) name.textContent = cur < 0 ? 'Mục lục trang' : headText(heads[cur]);
  if (count) count.textContent = cur < 0 ? `${heads.length} mục` : `${cur + 1}/${heads.length}`;
}
let frame = 0;
addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; spy(); }); }, { passive: true });
let resized = 0;
addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(buildToc, 200); });
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-toc]'); if (!b) return;
  const pop = $('#toc-pop');
  if (pop?.matches(':popover-open')) pop.hidePopover();
  if (b.dataset.toc === 'top') { scrollTo({ top: 0, behavior: smooth() }); $('#main h1')?.focus({ preventScroll: true }); return; }
  const el = heads[Number(b.dataset.toc)]; if (!el) return;
  el.scrollIntoView({ behavior: smooth(), block: 'start' });
  el.focus({ preventScroll: true }); // the keyboard continues from the section, not from the list
});

// ---------- Help: where to start, dictionary, keys ----------
const START = [
  ['Xem việc của mình hôm nay', 'Việc đang mở, mục chờ duyệt và những lần bạn được nhắc tên.', '#/ban', 'Bàn của tôi'],
  ['Chạy một bài trên máy mình', 'Mở hồ sơ một bài rồi làm theo 4 bước: chạy bằng Hermes, đọc log, đóng gói, tải gói lên.', '#/luot', '29 bài dev'],
  ['Soát bài làm của một lượt', 'Đọc tệp nộp cạnh đề, viết nhận xét, mở phiếu lỗi hay viết bài học từ lượt đó.', '#/luot?tab=bai-lam', 'Bài làm đã chạy'],
  ['Tải harness và tool của đội', 'Gói harness Hermes và các nhóm tool, mỗi tool ghi ai chạy.', '#/harness', 'Harness & Tool'],
  ['Xem agent đã làm gì trong một lượt', 'Từng bước, note đã mở và cờ lỗi. Bấm một cờ để mở phiếu lỗi.', '#/luot?tab=luot', 'Lượt có log'],
  ['Xem điểm và chi phí', 'Lượt của đội, bảng công khai, cách ban tổ chức chấm, và so sánh hai phiên bản.', '#/bang-diem', 'Bảng điểm & So sánh'],
  ['Báo một lỗi của agent', 'Mở phiếu lỗi, giao đúng người phụ trách, đo lại sau khi sửa.', '#/phieu', 'Phiếu lỗi'],
  ['Ghi lại một bài học', 'Một quy tắc nhỏ: khi gặp dấu hiệu gì, làm gì, kiểm thế nào.', '#/bai-hoc/moi', 'Viết bài học'],
  ['Đề xuất sửa một note', 'Chọn note rồi bấm Tạo đơn sửa. Đơn của mỗi người đi riêng, không đè nhau.', '#/skill', 'Skill'],
  ['Xem agent sẽ thấy gì ở một bài', 'Prompt của agent, danh mục note, và mục của bạn nằm ở đâu.', '#/agent', 'Agent thấy gì'],
  ['Duyệt và xuất bản', 'Xem Trước và Sau, gộp đơn, rồi xuất bản bản kiến thức.', '#/don', 'Đơn & Duyệt'],
];
const FIRST = {
  review: ['Việc đầu tiên của người duyệt: xem các mục đang chờ, duyệt hay trả lại kèm lý do.', '#/don?tab=cho_duyet', 'Mở mục chờ duyệt'],
  harness: ['Việc đầu tiên của người giữ harness: xem cờ lỗi công cụ ở Bàn của tôi rồi sửa harness.', '#/ban', 'Mở Bàn của tôi'],
  infra: ['Việc đầu tiên của người giữ máy chạy bài: kiểm máy và tạo log tóm tắt cho lượt mới.', '#/ban', 'Mở Bàn của tôi'],
  eng: ['Việc đầu tiên của kỹ sư ngành: mở hồ sơ một bài ngành mình và làm theo 4 bước của Bộ chạy bài.', '#/luot', 'Mở 29 bài dev'],
};
const KEYS = [['Ctrl K', 'Tìm nhanh trang, thẻ việc, phiếu lỗi, note, thuật ngữ'], ['/', 'Cũng mở ô tìm nhanh, khi không gõ trong ô nào'], ['?', 'Mở Trợ giúp'],
  ['Esc', 'Đóng hộp thoại hay bảng đang mở'], ['Tab', 'Sang nút hay ô kế tiếp; Shift Tab để lùi'], ['↑ ↓ Enter', 'Trong ô tìm nhanh: chọn rồi mở']];
const HELP_TABS = [['start', 'Bắt đầu'], ['dict', 'Từ điển'], ['keys', 'Phím tắt']];
const dictRows = (q) => {
  const f = fold(q.trim());
  const list = GLOSSARY.filter((g) => !f || fold(`${g.t} ${(g.also || []).join(' ')} ${g.d}`).includes(f)).sort((a, b) => a.t.localeCompare(b.t, 'vi'));
  return list.length ? h`<dl class="dict">${list.map((g) => h`<div><dt>${g.t}</dt><dd>${g.d}${g.href ? h` <a href="${g.href}" data-close>Mở trang</a>` : ''}</dd></div>`)}</dl>`
    : h`<p class="empty">Không có thuật ngữ nào khớp “${q.trim()}”. Thử từ ngắn hơn, hoặc hỏi Châu để thêm vào từ điển.</p>`;
};
export function openHelp(tab = 'start', q = '') {
  const body = () => {
    const first = FIRST[PEOPLE[S.as]?.role] || FIRST.eng;
    return h`<div class="tabs" role="tablist">${HELP_TABS.map(([k, l]) => h`<button type="button" role="tab" data-help="${k}" aria-selected="${tab === k}">${l}</button>`)}</div>
      ${tab === 'start' ? h`<p class="help-first">${first[0]} <a href="${first[1]}" data-close>${first[2]}</a></p>
        <p class="small muted">Tôi muốn…</p>
        <ul class="help-list">${START.map(([t, d, href, page]) => h`<li><a class="help-row" href="${href}" data-close><span><b>${t}</b><span class="small muted">${d}</span></span><span class="help-go">${page}</span></a></li>`)}</ul>`
    : tab === 'dict' ? h`<input type="search" data-dict-q value="${q}" placeholder="Tìm thuật ngữ, ví dụ: harness, cờ lỗi, Pareto" aria-label="Tìm thuật ngữ" autocomplete="off">
        <p class="small muted">Trên các trang, chữ có gạch chấm bên dưới là thuật ngữ: bấm hay rê chuột vào để xem giải thích. Tắt ở nút Aa trên thanh trên.</p>
        <div data-dict>${dictRows(q)}</div>`
    : h`<table class="tbl"><tr><th>Phím</th><th>Làm gì</th></tr>${KEYS.map(([k, d]) => h`<tr><td><kbd>${k}</kbd></td><td>${d}</td></tr>`)}</table>`}`;
  };
  const show = () => {
    const dlg = openDialog('Trợ giúp', body()); // openDialog clears the handlers of the dialog before it
    dlg.onclick = (e) => {
      const t = e.target.closest('[data-help]'); if (!t) return;
      tab = t.dataset.help; show();
      dlg.querySelector(`[data-help="${CSS.escape(tab)}"]`)?.focus();
    };
    dlg.oninput = (e) => {
      if (!e.target.matches('[data-dict-q]')) return;
      q = e.target.value;
      dlg.querySelector('[data-dict]').innerHTML = dictRows(q).s;
    };
  };
  show();
  if (tab === 'dict') $('#dlg [data-dict-q]')?.focus();
}
// Entries for the command palette (Ctrl+K): the three Help tabs and every term of the dictionary.
export const helpEntries = () => [
  { grp: 'Trợ giúp', title: 'Bắt đầu từ đâu', sub: 'Việc đầu tiên của bạn và các việc hay làm', run: () => openHelp('start') },
  { grp: 'Trợ giúp', title: 'Từ điển thuật ngữ', sub: `${GLOSSARY.length} thuật ngữ của đội, giải thích ngắn`, run: () => openHelp('dict') },
  { grp: 'Trợ giúp', title: 'Phím tắt', sub: 'Ctrl K, dấu hỏi, Esc', run: () => openHelp('keys') },
  ...GLOSSARY.map((g) => ({ grp: 'Từ điển', title: g.t, sub: g.d, run: () => openHelp('dict', g.t) })),
];

// ---------- wiring ----------
applyView();
paintViewMenu();
$('#view-pop')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]'); if (!b) return;
  const before = view.terms;
  view = { ...view, [b.dataset.view]: b.dataset.v };
  saveView(); applyView();
  if (view.terms !== before) render(); else buildToc(); // text size and width change the page height
});
addEventListener('storage', (e) => { if (e.key === VIEW_KEY) { const t = view.terms; view = storedView(); applyView(); if (view.terms !== t) render(); else buildToc(); } });
$('#help-btn')?.addEventListener('click', () => openHelp());
document.addEventListener('keydown', (e) => {
  if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey) return;
  const a = document.activeElement;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(a?.tagName) || a?.isContentEditable || $('#dlg')?.open || $('#cmd-dlg')?.open) return;
  e.preventDefault(); openHelp();
});
export function enhancePage() {
  markTerms();
  buildToc();
}

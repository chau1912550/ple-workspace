// "Chỉnh giao diện" (Châu 2026-12-14): on the local web only, Châu changes the look himself and sees it at once.
// - Edit mode (pencil in the top bar): a click picks the part under the pointer instead of opening it. The panel then
//   renames its text (this page or every page), hides it, or keeps a note for Claude; "Phần tử cha" widens the pick.
// - Two tokens for the whole web: the accent colour and a factor for the corner radius.
// - The list is saved in state.uiTweaks (POST /api/ui-tweaks, refused on the hosted web) and applied again after every
//   repaint (a MutationObserver). These are temporary: "Chép yêu cầu cho Claude" copies a prompt that has Claude move
//   them into the code, so the hosted web gets them too and the list can be emptied.
// Safety: new text is set as text (never HTML); the panel is built with h`` (escaped).
import { S, $, h, raw, api, toast, copy } from './core.js';

const PANEL_ID = 'tw-panel';
let on = false;           // edit mode
let picked = null;        // the element picked in edit mode
let hover = null;
let observer = null;
let applying = false;
const RADII = ['--r-xs', '--r-sm', '--r-md', '--r-lg'];
const baseRadius = {};    // the radius tokens as the CSS sets them, read once

const tweaks = () => S.d?.state?.uiTweaks || { items: [], tokens: {} };
const local = () => !!S.d && !S.d.host?.hosted;
// The page a tweak belongs to: the first part of the address (#/luot?tab=x → luot), "ban" for the desk.
const pageKey = () => ((location.hash || '#/ban').split('?')[0].split('/')[1] || 'ban').replace(/[^a-z-]/g, '').slice(0, 20) || 'ban';
const inScope = (it) => it.page === '*' || it.page === pageKey();
const own = (el) => !!el?.closest?.(`#${PANEL_ID}, #tweak-btn`);

// A selector for one element that survives small layout changes: tag.class alone when that names only this element on
// the page; otherwise a path up to the nearest element with an id, with :nth-of-type only where the classes do not
// already tell the siblings apart.
const stepOf = (e) => `${e.tagName.toLowerCase()}${[...e.classList].filter((c) => /^[A-Za-z][\w-]*$/.test(c) && !c.startsWith('tw-')).slice(0, 2).map((c) => `.${c}`).join('')}`;
export function selectorOf(el) {
  if (el.id && /^[A-Za-z][\w-]*$/.test(el.id)) return `#${el.id}`;
  const own = stepOf(el);
  if (own.includes('.') && document.querySelectorAll(own).length === 1) return own;
  const steps = [];
  for (let e = el; e && e.nodeType === 1 && e !== document.body; e = e.parentElement) {
    if (e.id && /^[A-Za-z][\w-]*$/.test(e.id)) { steps.unshift(`#${e.id}`); break; }
    const step = stepOf(e);
    const same = e.parentElement ? [...e.parentElement.children].filter((s) => s.matches(step)) : [];
    steps.unshift(same.length > 1 ? `${step}:nth-of-type(${[...e.parentElement.children].filter((s) => s.tagName === e.tagName).indexOf(e) + 1})` : step);
    if (steps.length >= 8) break;
  }
  return steps.join(' > ');
}
const shortText = (el) => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
// The text of a picked element that a rename changes: its own text, or the text of its only text-bearing child.
function ownText(el) {
  if (!el) return '';
  const direct = [...el.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim()).map((n) => n.nodeValue.trim()).join(' ');
  return (direct || shortText(el)).slice(0, 200);
}

// ---------- applying the list ----------
function applyTokens() {
  const tk = tweaks().tokens || {};
  const root = document.documentElement.style;
  if (tk.accent) root.setProperty('--accent', tk.accent); else root.removeProperty('--accent');
  if (!Object.keys(baseRadius).length) { const cs = getComputedStyle(document.documentElement); for (const v of RADII) baseRadius[v] = parseFloat(cs.getPropertyValue(v)) || 0; }
  for (const v of RADII) { if (tk.radius != null && baseRadius[v]) root.setProperty(v, `${Math.round(baseRadius[v] * tk.radius * 10) / 10}px`); else root.removeProperty(v); }
}
function applyItems() {
  const items = tweaks().items.filter(inScope);
  // Hidden parts: shown again when their tweak is gone or out of scope, hidden while it is in force.
  for (const el of document.querySelectorAll('[data-tw-hidden]')) { el.style.removeProperty('display'); delete el.dataset.twHidden; }
  for (const it of items.filter((x) => x.kind === 'hide')) {
    let els = []; try { els = [...document.querySelectorAll(it.sel)]; } catch { /* a selector from an old layout */ }
    for (const el of els) if (!own(el)) { el.style.setProperty('display', 'none', 'important'); el.dataset.twHidden = it.id; }
  }
  const renames = items.filter((x) => x.kind === 'rename');
  if (!renames.length) return;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(`#${PANEL_ID}, script, style, textarea, input, select, option`) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  // A rename for every page also changes the name inside a short label or heading ("Bảng việc (Kanban)"), as a whole
  // phrase (no letter or digit on either side); a page-only rename, and any running sentence, only an exact match.
  const phrase = (s) => new RegExp(`(?<![\\p{L}\\p{N}])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
  const wide = renames.filter((x) => x.page === '*').map((x) => [phrase(x.from), x.to]);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.nodeValue.trim();
    if (!t) continue;
    const r = renames.find((x) => x.from === t);
    if (r) { n.nodeValue = n.nodeValue.replace(r.from, r.to); continue; }
    if (t.length > 80) continue;
    let v = n.nodeValue;
    for (const [re, to] of wide) v = v.replace(re, () => to);
    if (v !== n.nodeValue) n.nodeValue = v;
  }
}
export function applyTweaks() {
  if (!local() || applying) return;
  applying = true;
  observer?.disconnect();
  try { applyTokens(); applyItems(); } finally {
    applying = false;
    observer?.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
}
let raf = 0;
const queue = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; applyTweaks(); }); };

// ---------- saving ----------
async function save(next, msg) {
  try {
    const r = await api('/api/ui-tweaks', { tweaks: next });
    S.d.state.uiTweaks = r.uiTweaks;
    applyTweaks(); paintPanel();
    if (msg) toast(msg);
  } catch (e) { toast(e.message, 'bad'); }
}
const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const add = (item, msg) => save({ ...tweaks(), items: [...tweaks().items, { id: newId(), at: new Date().toISOString(), ...item }] }, msg);
const removeItem = (id) => save({ ...tweaks(), items: tweaks().items.filter((x) => x.id !== id) }, 'Đã hoàn tác');

// The prompt that has Claude move the list into the code (and then empty it).
export function claudePrompt(t = tweaks()) {
  const lines = t.items.map((it, i) => {
    const where = it.page === '*' ? 'mọi trang' : `trang #/${it.page}`;
    if (it.kind === 'rename') return `${i + 1}. Đổi chữ "${it.from}" thành "${it.to}" (${where}). Thành phần: ${it.sel || '(theo chữ)'}.`;
    if (it.kind === 'hide') return `${i + 1}. Bỏ khỏi giao diện thành phần ${it.sel} (${where}), chữ trong đó: "${it.text}".`;
    return `${i + 1}. Ghi chú cho thành phần ${it.sel} (${where}), chữ trong đó: "${it.text}": ${it.note}`;
  });
  const tk = t.tokens || {};
  if (tk.accent) lines.push(`${lines.length + 1}. Đổi màu nhấn (--accent trong public/base.css) thành ${tk.accent}, giữ đủ tương phản ở nền sáng và nền tối.`);
  if (tk.radius != null) lines.push(`${lines.length + 1}. Nhân các token bo góc (--r-xs, --r-sm, --r-md, --r-lg) với ${tk.radius}.`);
  return `Trong dự án D:\\Local\\Projects\\Active\\ple-workspace, đưa các chỉnh giao diện tôi đã làm ở "Chỉnh giao diện" vào mã nguồn thật (không dùng lớp chỉnh tạm), theo luật trong CLAUDE.md và docs/DESIGN.md:\n\n${lines.join('\n')}\n\nĐổi ở nơi chữ được viết (NAV trong ws.js, view của trang…), chạy node --test tests/*.mjs, mở trang kiểm ở 1440 và 375 px. Xong thì xóa danh sách chỉnh tạm (POST /api/ui-tweaks với danh sách rỗng) và ghi HANDOFF.md.`;
}

// ---------- edit mode and the panel ----------
function setHover(el) {
  if (hover === el) return;
  hover?.removeAttribute('data-tw-hover');
  hover = el && !own(el) ? el : null;
  hover?.setAttribute('data-tw-hover', '');
}
function pick(el) {
  picked?.removeAttribute('data-tw-picked');
  picked = el;
  picked?.setAttribute('data-tw-picked', '');
  paintPanel();
  $(`#${PANEL_ID} [name="tw-to"]`)?.focus();
}
// In edit mode a click picks; it does not follow a link or press a button of the page.
function onClick(e) {
  if (!on || own(e.target)) return;
  e.preventDefault(); e.stopPropagation();
  pick(e.target.closest('a, button, summary, label, h1, h2, h3, h4, p, li, td, th, span, b, small, div, section, article') || e.target);
}
const onMove = (e) => { if (on) setHover(own(e.target) ? null : e.target); };
const onKey = (e) => { if (on && e.key === 'Escape' && !e.target.closest?.(`#${PANEL_ID} input, #${PANEL_ID} textarea`)) toggle(false); };

function paintPanel() {
  const p = $(`#${PANEL_ID}`);
  if (!p) return;
  const t = tweaks();
  const sel = picked ? selectorOf(picked) : '';
  const txt = picked ? ownText(picked) : '';
  const tk = t.tokens || {};
  const accentNow = tk.accent || (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().match(/#[0-9a-f]{6}/i)?.[0] || '#4f6bd8');
  p.innerHTML = h`<div class="tw-head"><b>Chỉnh giao diện</b><span class="small muted">chỉ ở bản trên máy</span><button type="button" class="icon-btn" data-tw="close" aria-label="Tắt chế độ chỉnh"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="tw-body">
      ${picked ? h`<section class="tw-sec" aria-label="Thành phần đã chọn">
        <p class="small muted">Đã chọn</p>
        <p class="tw-pick"><b>${picked.tagName.toLowerCase()}</b> <span class="mono small">${sel.slice(-80)}</span></p>
        <p class="small">“${txt || '(không có chữ)'}”</p>
        <div class="row tw-row"><button type="button" class="btn sm" data-tw="parent">Chọn phần tử cha</button><button type="button" class="btn sm" data-tw="hide">Ẩn thành phần này</button></div>
        ${txt ? h`<form class="tw-form" data-tw-form="rename">
          <label class="small" for="tw-to">Đổi chữ thành</label>
          <input id="tw-to" name="tw-to" value="${txt}" maxlength="200" autocomplete="off">
          <div class="row tw-row"><label class="small"><input type="radio" name="tw-scope" value="page" checked> Chỉ trang này</label><label class="small"><input type="radio" name="tw-scope" value="*"> Mọi trang</label></div>
          <button class="btn sm primary" type="submit">Đổi chữ</button>
        </form>` : ''}
        <form class="tw-form" data-tw-form="note">
          <label class="small" for="tw-note">Ghi chú cho Claude về thành phần này</label>
          <textarea id="tw-note" name="tw-note" rows="2" maxlength="500" placeholder="Dời lên đầu trang, đổi thành nút chính, gộp với…"></textarea>
          <button class="btn sm" type="submit">Thêm ghi chú</button>
        </form>
      </section>` : h`<p class="tw-hint">Bấm vào chữ, nút hay khung bất kỳ trên trang để chọn nó. Esc để thoát.</p>`}
      <section class="tw-sec" aria-label="Màu và bo góc cho cả web">
        <p class="small muted">Cả web</p>
        <div class="tw-tok"><label class="small" for="tw-accent">Màu nhấn</label><input id="tw-accent" type="color" value="${accentNow}">${tk.accent ? h`<button type="button" class="quiet-act" data-tw="accent-reset">Về mặc định</button>` : ''}</div>
        <div class="tw-tok"><label class="small" for="tw-radius">Bo góc <b>${tk.radius != null ? `${tk.radius}×` : 'mặc định'}</b></label><input id="tw-radius" type="range" min="0" max="2" step="0.25" value="${tk.radius ?? 1}">${tk.radius != null ? h`<button type="button" class="quiet-act" data-tw="radius-reset">Về mặc định</button>` : ''}</div>
      </section>
      <section class="tw-sec" aria-label="Các chỗ đã chỉnh">
        <p class="small muted">Đã chỉnh · ${t.items.length}${t.tokens?.accent || t.tokens?.radius != null ? ' · có đổi màu hay bo góc' : ''}</p>
        ${t.items.length ? h`<ul class="tw-list">${t.items.map((it) => h`<li><span class="small">${it.kind === 'rename' ? h`Đổi “${it.from}” → <b>“${it.to}”</b>` : it.kind === 'hide' ? h`Ẩn “${(it.text || it.sel).slice(0, 50)}”` : h`Ghi chú: ${it.note.slice(0, 80)}`} <span class="muted">· ${it.page === '*' ? 'mọi trang' : `#/${it.page}`}</span></span><button type="button" class="quiet-act" data-tw="undo" data-id="${it.id}" aria-label="Hoàn tác">Hoàn tác</button></li>`)}</ul>` : h`<p class="small muted">Chưa có chỗ nào.</p>`}
      </section>
    </div>
    <div class="tw-foot"><button type="button" class="btn primary" data-tw="prompt" ${t.items.length || t.tokens?.accent || t.tokens?.radius != null ? '' : raw('disabled title="Chưa có chỗ chỉnh nào để đưa vào mã"')}>Chép yêu cầu cho Claude</button>${t.items.length || Object.keys(t.tokens || {}).length ? h`<button type="button" class="quiet-act" data-tw="clear">Xóa hết</button>` : ''}</div>`.s;
}

function onPanel(e) {
  const b = e.target.closest('[data-tw]');
  if (!b) return;
  const a = b.dataset.tw;
  if (a === 'close') toggle(false);
  if (a === 'parent' && picked?.parentElement && picked.parentElement !== document.body) pick(picked.parentElement);
  if (a === 'hide' && picked) { const sel = selectorOf(picked); const text = shortText(picked).slice(0, 200); const el = picked; pick(null); el.removeAttribute('data-tw-picked'); add({ kind: 'hide', page: pageKey(), sel, text }, 'Đã ẩn trên trang này'); }
  if (a === 'undo') removeItem(b.dataset.id);
  if (a === 'accent-reset') { const tk = { ...tweaks().tokens }; delete tk.accent; save({ ...tweaks(), tokens: tk }, 'Màu nhấn về mặc định'); }
  if (a === 'radius-reset') { const tk = { ...tweaks().tokens }; delete tk.radius; save({ ...tweaks(), tokens: tk }, 'Bo góc về mặc định'); }
  if (a === 'prompt') copy(claudePrompt(), 'Đã chép. Dán vào Claude Code đang mở dự án này để đưa vào mã.');
  if (a === 'clear' && confirm('Xóa hết các chỗ chỉnh tạm? Trang về như mã đang viết.')) save({ items: [], tokens: {} }, 'Đã xóa hết');
}
function onPanelSubmit(e) {
  const f = e.target.closest('[data-tw-form]');
  if (!f || !picked) return;
  e.preventDefault();
  const sel = selectorOf(picked);
  if (f.dataset.twForm === 'rename') {
    const from = ownText(picked); const to = f.elements['tw-to'].value.trim();
    const scope = f.querySelector('[name="tw-scope"]:checked')?.value === '*' ? '*' : pageKey();
    if (!to || to === from) return toast('Gõ chữ mới khác chữ cũ', 'bad');
    add({ kind: 'rename', page: scope, sel, text: from, from, to }, scope === '*' ? 'Đã đổi trên mọi trang' : 'Đã đổi trên trang này');
  }
  if (f.dataset.twForm === 'note') {
    const note = f.elements['tw-note'].value.trim();
    if (!note) return toast('Ghi chú đang trống', 'bad');
    add({ kind: 'note', page: pageKey(), sel, text: shortText(picked).slice(0, 200), note }, 'Đã thêm ghi chú cho Claude');
  }
}
function onPanelInput(e) {
  if (e.target.id === 'tw-accent') document.documentElement.style.setProperty('--accent', e.target.value);
  if (e.target.id === 'tw-radius') { for (const v of RADII) if (baseRadius[v]) document.documentElement.style.setProperty(v, `${baseRadius[v] * Number(e.target.value)}px`); }
}
function onPanelChange(e) {
  if (e.target.id === 'tw-accent') save({ ...tweaks(), tokens: { ...tweaks().tokens, accent: e.target.value } }, 'Đã đổi màu nhấn');
  if (e.target.id === 'tw-radius') save({ ...tweaks(), tokens: { ...tweaks().tokens, radius: Number(e.target.value) } }, 'Đã đổi bo góc');
}

function toggle(next = !on) {
  on = next && local();
  document.body.classList.toggle('tweaking', on);
  $('#tweak-btn')?.setAttribute('aria-pressed', String(on));
  let p = $(`#${PANEL_ID}`);
  if (on && !p) {
    p = document.createElement('aside');
    p.id = PANEL_ID; p.className = 'tw-panel'; p.setAttribute('aria-label', 'Chỉnh giao diện');
    p.addEventListener('click', onPanel); p.addEventListener('submit', onPanelSubmit);
    p.addEventListener('input', onPanelInput); p.addEventListener('change', onPanelChange);
    document.body.append(p);
    paintPanel();
  }
  if (!on) { p?.remove(); setHover(null); picked?.removeAttribute('data-tw-picked'); picked = null; }
}

// Called once the data is in (ws.js): shows the pencil on the local web, starts applying the list.
export function startTweaks() {
  const btn = $('#tweak-btn');
  if (!local()) { if (btn) btn.hidden = true; return; }
  if (btn && btn.hidden) { btn.hidden = false; btn.addEventListener('click', () => toggle()); }
  if (!observer) {
    observer = new MutationObserver(() => { if (!applying) queue(); });
    document.addEventListener('click', onClick, true);
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', () => { if (picked) pick(null); queue(); });
  }
  applyTweaks();
}

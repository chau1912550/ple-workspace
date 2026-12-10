// The bell in the top bar: what waits for this person, in one list. Four kinds of notice, all read from the data the
// page already holds (S.d), so the bell and the pages can never disagree:
//   nhac   someone wrote @Tên to this person (stays until the item is opened, as on Bàn của tôi);
//   tra    an item of this person that Châu returned;
//   duyet  for Châu: an item that waits for review;
//   goi    the newest harness pack.
// What counts as new is the person's own mark on the server (state.bellSeen, set when the list is opened), so it
// follows them to another machine. A mention keeps its own read mark.
// Light check: every CHECK_MS, while the tab is visible, the page asks GET /api/pulse for one short tag (no data). Only
// when the tag has moved does it load the data again. The page under a reader is repainted only on list pages and only
// when nothing is typed, selected or open; otherwise just the nav and the bell change.
import { S, $, h, api, refresh, render, who, ago, when, allItems, unreadMentions, hrefOfItem, labelOfItem } from './core.js';

const CHECK_MS = 150e3; // 2.5 minutes
const SHOW_PACK_MS = 3 * 864e5; // a pack already seen stays in the list this long
const KIND = { nhac: 'Nhắc tên', tra: 'Trả lại', duyet: 'Chờ duyệt', goi: 'Harness' };
// Times come as ISO (the web) or "YYYY-MM-DD HH:MM" (the run machine).
const ms = (v) => Date.parse(String(v || '').replace(' ', 'T')) || 0;
const agoOf = (v) => (ms(v) ? ago(new Date(ms(v)).toISOString()) : '');

// The notices of one person from the page's data: new ones first, then the newest first.
export function notices(u = S.as) {
  const d = S.d;
  if (!d) return [];
  const seen = d.state.bellSeen?.[u] || {};
  const seenAt = ms(seen.at);
  const out = [];
  for (const c of unreadMentions(u)) {
    out.push({ kind: 'nhac', at: c.at, fresh: true, href: hrefOfItem(c.type, c.item, c.task), title: `${who(c.by)} nhắc bạn ở ${labelOfItem(c.type, c.item, c.ref)}`, sub: c.text });
  }
  for (const x of allItems()) {
    if (x.by === u && x.status === 'tra_lai') {
      out.push({ kind: 'tra', at: x.review?.at, fresh: ms(x.review?.at) > seenAt, href: x.href, title: `${who(x.review?.by || 'chau')} trả lại ${x.kind.toLowerCase()}: ${x.title}`, sub: x.review?.comment || '' });
    }
    if (u === 'chau' && x.status === 'cho_duyet') {
      out.push({ kind: 'duyet', at: x.sentAt, fresh: ms(x.sentAt) > seenAt, href: x.href, title: `${who(x.by)} gửi duyệt ${x.kind.toLowerCase()}: ${x.title}`, sub: '' });
    }
  }
  const b = d.builds?.[0];
  if (b && (b.id !== seen.harness || Date.now() - ms(seen.harnessAt) < SHOW_PACK_MS)) {
    const kv = Number(b.knowledge_version) || 0;
    out.push({ kind: 'goi', at: b.made, fresh: b.id !== seen.harness, href: '#/harness', title: `Gói harness mới${b.commit ? ` · commit ${b.commit}` : ''}`,
      sub: `Đóng gói ${when(b.made)}${kv ? ` · mang kiến thức v${kv}` : ''}` });
  }
  return out.sort((a, b2) => Number(b2.fresh) - Number(a.fresh) || ms(b2.at) - ms(a.at));
}

const ICON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/></svg>';
const isOpen = (pop) => { try { return pop.matches(':popover-open'); } catch { return false; } };

// The button and its count. While the list is open it stays as the reader found it; it is painted again when it closes.
export function paintBell() {
  const btn = $('#bell-btn'); const pop = $('#bell-pop');
  if (!btn || !pop || !S.d) return;
  const n = notices().filter((x) => x.fresh).length;
  const label = n ? `Thông báo: ${n} mới` : 'Thông báo: không có gì mới';
  btn.innerHTML = `${ICON}${n ? h`<span class="bell-n" aria-hidden="true">${n > 9 ? '9+' : n}</span>`.s : ''}`;
  btn.title = label; btn.setAttribute('aria-label', label);
  if (!isOpen(pop)) paintList();
}
function paintList() {
  const pop = $('#bell-pop'); if (!pop || !S.d) return;
  const list = notices();
  const chau = S.as === 'chau';
  pop.innerHTML = h`<p class="pop-h">Thông báo</p>
    ${list.length ? h`<ul class="bell-list">${list.slice(0, 30).map((x) => h`<li><a class="bell-row" href="${x.href}" ${x.fresh ? 'data-new' : ''}>
        <span class="bell-k">${x.fresh ? h`<span class="dot dot-new" aria-hidden="true"></span>` : ''}${KIND[x.kind]}${x.fresh ? h`<span class="sr"> (mới)</span>` : ''}<span class="bell-at">${agoOf(x.at)}</span></span>
        <span class="bell-t">${x.title}</span>${x.sub ? h`<span class="bell-s">${x.sub}</span>` : ''}</a></li>`)}</ul>
        ${list.length > 30 ? h`<p class="pop-note">Còn ${list.length - 30} mục cũ hơn: xem ở Bàn của tôi.</p>` : ''}`
    : h`<p class="bell-none">Không có gì đang chờ bạn.</p>`}
    <p class="pop-note">Chuông báo khi có người nhắc @Tên bạn, ${chau ? 'có mục chờ bạn duyệt' : 'Châu trả lại mục của bạn'}, hay có gói harness mới. Trang tự kiểm 2–3 phút một lần.</p>`.s;
}

// Opening the list marks what it shows as seen (on the server, for this person). The marks stay on screen until the
// list closes, so the reader can still tell which rows were new.
let seenDone = null;
function applySeen() {
  if (seenDone && S.d) { (S.d.state.bellSeen ||= {})[seenDone.who] = seenDone.seen; }
  seenDone = null;
  paintBell();
}
function onToggle(e) {
  const pop = e.currentTarget;
  if (e.newState !== 'open') return applySeen();
  paintList();
  if (!notices().some((x) => x.fresh && x.kind !== 'nhac')) return; // nothing to mark: no write
  const me = S.as;
  api('/api/bell-seen', { harness: S.d.builds?.[0]?.id || '' }).then((r) => { seenDone = { who: me, seen: r.seen }; if (!isOpen(pop)) applySeen(); }).catch(() => {});
}

// ---------- the light check ----------
// List pages a reader only looks at: safe to repaint in place when the data moved.
const LIST_PAGE = /^#\/(ban|luot|harness|phieu)(\?|$)/;
function canRepaint() {
  const main = $('#main');
  if (!main || !LIST_PAGE.test(location.hash || '#/ban')) return false;
  if ($('#dlg')?.open || $('#cmd-dlg')?.open) return false;
  try { if (document.querySelector(':popover-open')) return false; } catch { /* no popover support: nothing can be open */ }
  if (main.querySelector('details[open]') || String(getSelection() || '').trim()) return false;
  // A field in use or with text that was not sent yet.
  if (main.contains(document.activeElement) && document.activeElement.matches('input, textarea, select, [contenteditable]')) return false;
  return ![...main.querySelectorAll('textarea, input')].some((el) => (el.type === 'file' ? el.files.length > 0 : ['checkbox', 'radio'].includes(el.type) ? false : el.value !== el.defaultValue));
}
let lastCheck = Date.now();
let checking = false;
async function check() {
  if (checking || !S.d || document.visibilityState !== 'visible') return;
  checking = true; lastCheck = Date.now();
  try {
    const { tag } = await api('/api/pulse');
    if (tag && tag !== S.d.tag) {
      await refresh(true); // new data, nav and bell; the page stays as it is
      if (canRepaint()) { const y = scrollY; render(); scrollTo(0, y); }
    }
  } catch { /* offline, or the session ended (the login screen takes over): the next check tries again */ }
  checking = false;
}

export function startBell() {
  const pop = $('#bell-pop'); if (!pop) return;
  pop.addEventListener('toggle', onToggle);
  pop.addEventListener('click', (e) => { if (e.target.closest('a')) pop.hidePopover(); });
  setInterval(check, CHECK_MS);
  // Back on the tab after a while: look at once instead of waiting for the next tick.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60e3) check(); });
}

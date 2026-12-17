// "Trao đổi chung": one shared chat for the whole team, on Bàn của tôi. Anyone writes a message (text up to 2000
// characters, an optional http/https link, an optional file up to 3 MB dropped or picked), answers one (one level),
// takes their own back (Châu any), downloads a file. @Tên reaches that person's bell: a message is a comment of type
// 'team' (lib/chat.mjs), so the bell, the desk's "nhắc bạn" list and POST /api/comment-read work for it unchanged.
// Data: S.d.state.comments (comes with /api/state; the bell's light check brings new messages). Writes:
// POST /api/chat, POST /api/chat-delete; the file: GET /api/chat-file/<id>.
// Mount: put teamChatSection() into the page (it returns h`` like harnessCheckSection()). The section repaints only
// itself (#team-chat), and what is being written stays in this module, so a repaint of the page never loses it.
import { S, h, raw, api, toast, who, ago, when, avatar, openDialog, paintNav, actions, changes, PEOPLE } from './core.js';

const TYPE = 'team';
const TEXT_MAX = 2000;
const FILE_MAX = 3 * 1024 * 1024;
const PAGE = 20;

const blank = () => ({ text: '', link: '', file: null, reply: '' });
let DRAFT = blank();
let SHOWN = PAGE;
let BUSY = false;
let MSG = ''; // the last error, shown under the box
let reading = false;
let jumped = '';

const all = () => (S.d?.state?.comments || []).filter((c) => c.type === TYPE && c.item === TYPE);
// Threads, newest activity first; answers oldest first (same rule as threads() in lib/chat.mjs).
function threads() {
  const list = all();
  const ids = new Set(list.map((c) => c.id));
  const by = new Map();
  for (const c of list) if (!c.reply || !ids.has(c.reply)) by.set(c.id, { root: c, replies: [], last: c.at });
  for (const c of list) {
    const t = c.reply && by.get(c.reply);
    if (t && t.root !== c) { t.replies.push(c); if (String(c.at) > String(t.last)) t.last = c.at; }
  }
  for (const t of by.values()) t.replies.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return [...by.values()].sort((a, b) => String(b.last).localeCompare(String(a.last)) || String(b.root.at).localeCompare(String(a.root.at)));
}
const mine = (c) => S.as === 'chau' || c.by === S.as;
const unread = (c) => (c.mentions || []).includes(S.as) && !c.read?.[S.as];
const size = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const short = (s, n) => (s.length > n ? `${s.slice(0, n)}…` : s);
function linkLabel(href) {
  try { const u = new URL(href); return short(u.host.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname) + u.search, 70); } catch { return short(href, 70); }
}
// The text with @Tên marked; every part escaped by h``.
const withMentions = (text) => String(text || '').split(/(@[\p{L}]+)/u).map((p) => (p.startsWith('@') ? h`<b class="at">${p}</b>` : h`${p}`));

function message(c, reply = false) {
  const own = mine(c);
  const body = c.deleted ? h`<p class="chat-text muted">Tin đã xóa.</p>`
    : h`${c.text ? h`<p class="chat-text">${withMentions(c.text)}</p>` : ''}
      ${c.link && /^https?:\/\//i.test(c.link) ? h`<p class="chat-att"><a class="chat-link" href="${c.link}" target="_blank" rel="noopener noreferrer nofollow">${linkLabel(c.link)}</a></p>` : ''}
      ${c.file ? h`<p class="chat-att"><a class="chat-file" href="/api/chat-file/${encodeURIComponent(c.id)}" download="${c.file.name}">Tải ${c.file.name}</a><span class="small muted">${size(c.file.size || 0)}</span></p>` : ''}`;
  const acts = c.deleted ? '' : h`<div class="chat-acts">
      <button type="button" class="quiet-act" data-act="chat-reply" data-id="${reply ? c.reply : c.id}" aria-label="Trả lời tin của ${who(c.by)}">Trả lời</button>
      ${own ? h`<button type="button" class="quiet-act danger" data-act="chat-del" data-id="${c.id}" aria-label="Xóa tin của ${who(c.by)}">Xóa</button>` : ''}</div>`;
  return h`<article class="chat-msg${unread(c) ? ' me' : ''}" id="chat-${c.id}" aria-label="${who(c.by)}, ${ago(c.at)}">
    <div class="chat-meta">${avatar(c.by)}<b>${who(c.by)}</b><time class="small muted" datetime="${c.at}" title="${when(c.at)}">${ago(c.at)}</time>${unread(c) ? h`<span class="small chat-new">nhắc bạn</span>` : ''}</div>
    ${body}${acts}</article>`;
}
function thread(t) {
  return h`<li class="chat-th">${message(t.root)}
    ${t.replies.length ? h`<ul class="chat-replies" aria-label="${t.replies.length} trả lời">${t.replies.map((c) => h`<li>${message(c, true)}</li>`)}</ul>` : ''}</li>`;
}

function compose() {
  const root = DRAFT.reply && all().find((c) => c.id === DRAFT.reply && !c.deleted);
  if (DRAFT.reply && !root) DRAFT.reply = '';
  const n = DRAFT.text.length;
  const others = Object.entries(PEOPLE).filter(([k]) => k !== S.as);
  const f = DRAFT.file;
  return h`<div class="chat-compose" id="chat-compose">
    ${root ? h`<p class="chat-replying small"><span>Trả lời <b>${who(root.by)}</b>: ${short(root.text || root.file?.name || root.link || '', 80)}</span>
      <button type="button" class="quiet-act" data-act="chat-unreply">Bỏ trả lời</button></p>` : ''}
    <label class="sr" for="chat-text">${root ? `Trả lời ${who(root.by)}` : 'Tin nhắn cho cả đội'}</label>
    <textarea id="chat-text" rows="2" maxlength="${TEXT_MAX}" data-inp="chat-text" placeholder="Viết cho cả đội: hỏi, báo việc, gửi đồ. Gõ @Tên để nhắc người. Ctrl+Enter để gửi"
      aria-describedby="chat-count chat-msg">${DRAFT.text}</textarea>
    <div class="chat-extra">
      <label class="sr" for="chat-link">Link kèm theo (tùy chọn)</label>
      <input id="chat-link" type="url" inputmode="url" autocomplete="off" spellcheck="false" maxlength="500" data-inp="chat-link" placeholder="Link kèm theo (tùy chọn): https://…" value="${DRAFT.link}">
      ${f ? h`<p class="chat-staged"><span class="chat-staged-n">${f.name}</span><span class="small muted">${size(f.size)}</span><button type="button" class="quiet-act" data-act="chat-unfile">Bỏ tệp</button></p>`
    : h`<div class="drop chat-drop" id="chat-drop" tabindex="0" role="button" aria-label="Chọn hoặc kéo thả một tệp, tối đa 3 MB">
          <span><b>Kéo thả tệp vào đây</b> <span class="small">hay bấm để chọn · tối đa 3 MB</span></span><input type="file" id="chat-pick" hidden></div>`}
    </div>
    <div class="chat-foot">
      <span class="small muted chat-at">Nhắc: ${others.map(([, p], i) => h`${i ? ' · ' : ''}<button type="button" class="at-link" data-act="chat-at" data-name="${p.name}">@${p.name}</button>`)}</span>
      <span class="small muted" id="chat-count" aria-live="polite">${n > TEXT_MAX - 300 ? `${n}/${TEXT_MAX}` : ''}</span>
      <button type="button" class="btn primary" data-act="chat-send" ${BUSY ? raw('disabled aria-busy="true"') : ''}>${BUSY ? 'Đang gửi…' : 'Gửi'}</button>
    </div>
    <p class="small tag-bad" id="chat-msg" role="alert">${MSG}</p>
  </div>`;
}

export function teamChatSection() {
  if (!S.d) return h`<section class="card chat" id="team-chat" aria-labelledby="chat-h"><h2 id="chat-h">Trao đổi chung</h2><p class="muted" role="status">Đang tải…</p></section>`;
  const list = threads();
  const total = all().filter((c) => !c.deleted).length;
  setTimeout(afterPaint, 0);
  return h`<section class="card chat" id="team-chat" aria-labelledby="chat-h">
    <div class="chat-head"><h2 id="chat-h">Trao đổi chung</h2><span class="small muted">Cả đội cùng đọc · ${total} tin</span></div>
    ${compose()}
    <div class="chat-scroll" tabindex="0" role="region" aria-label="Các tin, mới nhất ở trên">
      ${list.length ? h`<ul class="chat-list">${list.slice(0, SHOWN).map(thread)}</ul>`
    : h`<p class="muted chat-none">Chưa có tin nào. Viết tin đầu tiên: một câu hỏi, việc cần người giúp, hay một tệp cần gửi.</p>`}
      ${list.length > SHOWN ? h`<div class="chat-more"><button type="button" class="btn" data-act="chat-more">Xem thêm ${Math.min(PAGE, list.length - SHOWN)} tin cũ hơn</button></div>` : ''}
    </div>
  </section>`;
}

// Only this section is painted again; the box keeps its focus and caret.
function paint() {
  const el = document.getElementById('team-chat');
  if (!el) return;
  const active = document.activeElement;
  const keep = active && el.contains(active) ? (active.id ? `#${active.id}` : active.dataset.act ? `[data-act="${active.dataset.act}"]` : '') : '';
  const caret = active?.id === 'chat-text' ? [active.selectionStart, active.selectionEnd] : null;
  el.outerHTML = teamChatSection().s;
  const back = keep && document.querySelector(`#team-chat ${keep}`);
  if (back) { back.focus({ preventScroll: true }); if (caret && back.setSelectionRange) back.setSelectionRange(...caret); }
}

// After each paint: open the chat when the bell's link asked for it, and mark @Tên read once the chat is on screen.
function afterPaint() {
  const el = document.getElementById('team-chat');
  if (!el) return;
  if (/[?&]chat=/.test(location.hash) && jumped !== location.hash) { jumped = location.hash; el.scrollIntoView({ block: 'start' }); }
  if (!/[?&]chat=/.test(location.hash)) jumped = '';
  watcher?.disconnect(); watcher = null;
  if (reading || !all().some(unread)) return;
  if (typeof IntersectionObserver !== 'function') return markRead();
  // Each paint makes a new section: the watcher follows the one on the page.
  watcher = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { watcher?.disconnect(); watcher = null; markRead(); } }, { threshold: 0.25 });
  watcher.observe(el);
}
let watcher = null;
function markRead() {
  if (reading) return;
  reading = true;
  const me = S.as;
  api('/api/comment-read', { type: TYPE, id: TYPE }).then(() => {
    const now = new Date().toISOString();
    for (const c of all()) if ((c.mentions || []).includes(me)) c.read = { ...c.read, [me]: c.read?.[me] || now };
    paintNav();
  }).catch(() => {}).finally(() => { reading = false; });
}

const b64 = (file) => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] || '');
  r.onerror = () => no(new Error('Không đọc được tệp trên máy'));
  r.readAsDataURL(file);
});
function stage(file) {
  if (!file) return;
  if (file.size > FILE_MAX) { MSG = `Tệp nặng ${size(file.size)}, quá 3 MB: gửi link (Drive, GitHub…) thay cho tệp.`; return paint(); }
  if (!file.size) { MSG = 'Tệp trống.'; return paint(); }
  DRAFT.file = file; MSG = ''; paint();
}
async function send() {
  if (BUSY) return;
  const text = DRAFT.text.trim(); const link = DRAFT.link.trim();
  if (!text && !link && !DRAFT.file) { MSG = 'Viết nội dung, dán link hay kèm tệp trước.'; paint(); document.getElementById('chat-text')?.focus(); return; }
  BUSY = true; MSG = ''; paint();
  try {
    const body = { text, link, ...(DRAFT.reply ? { reply: DRAFT.reply } : {}) };
    if (DRAFT.file) { body.fileName = DRAFT.file.name; body.data = await b64(DRAFT.file); }
    const r = await api('/api/chat', body);
    const gone = new Set(r.dropped || []);
    S.d.state.comments = [...S.d.state.comments.filter((c) => !(c.type === TYPE && gone.has(c.id))), r.message];
    DRAFT = blank();
    toast(r.message.mentions.length ? `Đã gửi, nhắc ${r.message.mentions.map(who).join(', ')}` : 'Đã gửi cho cả đội');
  } catch (e) { MSG = e.message; }
  BUSY = false; paint();
  if (!MSG) document.getElementById('chat-text')?.focus({ preventScroll: true });
}

actions['chat-send'] = () => send();
actions['chat-more'] = () => { SHOWN += PAGE; paint(); };
actions['chat-unfile'] = () => { DRAFT.file = null; paint(); document.getElementById('chat-drop')?.focus(); };
actions['chat-unreply'] = () => { DRAFT.reply = ''; paint(); document.getElementById('chat-text')?.focus(); };
actions['chat-reply'] = (t) => {
  DRAFT.reply = t.dataset.id || ''; MSG = ''; paint();
  const ta = document.getElementById('chat-text');
  ta?.scrollIntoView({ block: 'nearest' }); ta?.focus({ preventScroll: true });
};
actions['chat-at'] = (t) => {
  DRAFT.text += `${DRAFT.text && !/\s$/.test(DRAFT.text) ? ' ' : ''}@${t.dataset.name} `;
  const ta = document.getElementById('chat-text');
  if (ta) { ta.value = DRAFT.text; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
};
actions['chat-del'] = (t) => {
  const c = all().find((x) => x.id === t.dataset.id);
  if (!c) return;
  const answered = !c.reply && all().some((x) => x.reply === c.id);
  const dlg = openDialog('Xóa tin này?', h`<p>${c.by === S.as ? 'Tin của bạn' : `Tin của ${who(c.by)}`} sẽ mất với cả đội${c.file ? ', cùng tệp kèm theo' : ''}. Không lấy lại được.</p>
    ${answered ? h`<p class="small muted">Tin đã có trả lời: chỗ của nó còn dòng "Tin đã xóa" để các trả lời giữ nguyên chỗ.</p>` : ''}`,
  h`<span class="small tag-bad" data-msg role="alert"></span><button class="btn" data-close>Thôi</button><button class="btn primary" data-yes>Xóa tin</button>`);
  dlg.querySelector('[data-yes]').onclick = async () => {
    try {
      const r = await api('/api/chat-delete', { id: c.id });
      if (r.kept) { Object.assign(c, { text: '', mentions: [], deleted: true }); delete c.link; delete c.file; } else S.d.state.comments = S.d.state.comments.filter((x) => x !== c);
      if (c.reply && !all().some((x) => x.reply === c.reply)) S.d.state.comments = S.d.state.comments.filter((x) => !(x.type === TYPE && x.id === c.reply && x.deleted));
      if (DRAFT.reply === c.id && !r.kept) DRAFT.reply = '';
      dlg.close(); toast('Đã xóa tin'); paint();
    } catch (e) { dlg.querySelector('[data-msg]').textContent = e.message; }
  };
};
changes['chat-text'] = (el) => {
  DRAFT.text = el.value;
  const n = el.value.length; const out = document.getElementById('chat-count');
  if (out) out.textContent = n > TEXT_MAX - 300 ? `${n}/${TEXT_MAX}` : '';
  if (MSG) { MSG = ''; const m = document.getElementById('chat-msg'); if (m) m.textContent = ''; }
};
changes['chat-link'] = (el) => { DRAFT.link = el.value; };

// Ctrl+Enter (Cmd+Enter on a Mac) sends from the box or the link field.
document.addEventListener('keydown', (e) => {
  if (!e.target.closest?.('#chat-compose')) return;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('textarea, input')) { e.preventDefault(); send(); return; }
  if (e.target.closest('#chat-drop') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); document.getElementById('chat-pick')?.click(); }
});
// The drop zone opens the file picker; a file can be dropped anywhere on the box.
document.addEventListener('click', (e) => { if (e.target.closest?.('#chat-drop') && !e.target.closest('#chat-pick')) document.getElementById('chat-pick')?.click(); });
document.addEventListener('change', (e) => { if (e.target.id === 'chat-pick') { stage(e.target.files[0]); e.target.value = ''; } });
const zone = (e) => e.target.closest?.('#chat-compose');
document.addEventListener('dragover', (e) => { const z = zone(e); if (z && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const z = zone(e); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
document.addEventListener('drop', (e) => {
  const z = zone(e);
  if (!z || !e.dataTransfer?.files?.length) return;
  e.preventDefault(); z.classList.remove('over');
  if (e.dataTransfer.files.length > 1) toast('Mỗi tin kèm một tệp: đã lấy tệp đầu tiên. Nén nhiều tệp thành .zip để gửi một lần', 'bad');
  stage(e.dataTransfer.files[0]);
});

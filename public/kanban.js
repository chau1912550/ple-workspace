// Bảng Kanban (#/kanban): team task tracker unifying custom Kanban cards (K*), Phiếu lỗi (P*), Đơn sửa (D*) & Bài học (L*).
// Supports HTML5 drag-and-drop across columns (and across members in Swimlane view), quick-add per column, checklists & @Tên comments.
import { S, $, h, raw, api, toast, refresh, render, openDialog, runFlow, PEOPLE, DISC, STATUS, TSTATUS,
  who, when, ago, avatar, discDot, meter, commentsHtml, sendComment, insertMention, actions, changes, lessonTitle } from './core.js';
import { ticketDialog } from './runs.js';

export const KANBAN_COLS = [
  ['todo', 'Cần làm'],
  ['doing', 'Đang làm'],
  ['review', 'Chờ duyệt / Kiểm'],
  ['done', 'Hoàn thành'],
];
const COL_IDS = KANBAN_COLS.map(([k]) => k);
const PRIO = { cao: 'Ưu tiên cao', vua: 'Trung bình', thap: 'Thấp' };
const SRC_LABEL = { kanban: 'Thẻ việc', ticket: 'Phiếu lỗi', proposal: 'Đơn sửa', lesson: 'Bài học' };

const mapTicketCol = (s) => ({ mo: 'todo', dang_sua: 'doing', cho_do: 'review', dong: 'done' }[s] || 'todo');
const mapColToTicket = (c) => ({ todo: 'mo', doing: 'dang_sua', review: 'cho_do', done: 'dong' }[c]);
const mapItemCol = (s) => (['nhap', 'tra_lai'].includes(s) ? 'todo' : s === 'dang_thu' ? 'doing' : s === 'cho_duyet' ? 'review' : 'done');

// Lessons and proposals move by their lifecycle, so they drag only while not done and only for their author or Châu
// (the same rule the server applies). A card that cannot move says why on hover.
function lifecycleDrag(x) {
  if (mapItemCol(x.status) === 'done') return { draggable: false, lockReason: 'Đã duyệt: không kéo lùi được. Muốn sửa thì mở và bấm "Tạo đơn sửa".' };
  if (x.by !== S.as && S.as !== 'chau') return { draggable: false, lockReason: x.by === 'chau' ? 'Chỉ Châu (người viết) đổi bước thẻ này.' : `Chỉ ${who(x.by)} (người viết) hay Châu đổi bước thẻ này.` };
  return { draggable: true, lockReason: '' };
}

// Build unified board cards from persisted Kanban cards + live workspace items.
export function boardCards() {
  const out = [];
  for (const k of (S.d?.state?.kanban || [])) {
    out.push({
      key: `kanban:${k.id}`, src: 'kanban', id: k.id, title: k.title, note: k.note || '',
      col: COL_IDS.includes(k.col) ? k.col : 'todo', owner: k.owner || k.by, disc: k.disc || 'G',
      prio: k.prio || 'vua', tag: k.tag || '', checks: k.checks || [], updatedAt: k.updatedAt || k.at,
      draggable: true, badge: k.id, statusText: PRIO[k.prio] || '', raw: k,
    });
  }
  for (const t of (S.d?.state?.tickets || [])) {
    out.push({
      key: `ticket:${t.id}`, src: 'ticket', id: t.id, title: t.title, note: t.note || '',
      col: mapTicketCol(t.status), owner: t.owner || t.by, disc: t.disc || 'G',
      prio: t.sev === 'bad' ? 'cao' : 'vua', tag: t.task || '', checks: [], updatedAt: t.updatedAt || t.at,
      draggable: true, badge: t.id, statusText: TSTATUS[t.status] || t.status, raw: t,
    });
  }
  const pm = S.d?.proposalMeta || {};
  for (const p of (S.d?.state?.proposals || [])) {
    const m = pm[p.id] || {};
    out.push({
      key: `proposal:${p.id}`, src: 'proposal', id: p.id, title: p.title, note: p.reason || '',
      col: mapItemCol(p.status), owner: p.by, disc: m.disc || 'G',
      prio: m.mergeStatus === 'conflict' ? 'cao' : 'vua',
      tag: p.targetType === 'note' ? `${p.targetId}.md` : p.targetId,
      checks: [], updatedAt: p.updatedAt || p.at, ...lifecycleDrag(p), badge: p.id,
      statusText: m.mergeStatus === 'conflict' ? `Xung đột (${m.conflicts})` : (STATUS[p.status] || p.status),
      conflict: m.mergeStatus === 'conflict', href: `#/don/${p.id}`, raw: p,
    });
  }
  for (const l of (S.d?.state?.lessons || [])) {
    if (l.status === 'da_gop') continue;
    out.push({
      key: `lesson:${l.id}`, src: 'lesson', id: l.id, title: lessonTitle(l), note: l.khi || '',
      col: mapItemCol(l.status), owner: l.by, disc: l.disc || 'G',
      prio: l.status === 'tra_lai' ? 'cao' : 'thap', tag: '', checks: [], updatedAt: l.updatedAt || l.at,
      ...lifecycleDrag(l), badge: l.id, statusText: STATUS[l.status] || l.status,
      href: `#/bai-hoc/${l.id}`, raw: l,
    });
  }
  const prioRank = { cao: 0, vua: 1, thap: 2 };
  out.sort((a, b) => (prioRank[a.prio] ?? 1) - (prioRank[b.prio] ?? 1) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return out;
}

function filterCards(all) {
  const f = S.kanbanFilter;
  const kw = (f.q || '').toLowerCase().trim();
  return all.filter((c) => (!f.owner || c.owner === f.owner)
    && (!f.disc || c.disc === f.disc)
    && (!f.src || c.src === f.src)
    && (!kw || `${c.id} ${c.title} ${c.tag} ${c.note} ${who(c.owner)}`.toLowerCase().includes(kw)));
}

function cardHtml(c) {
  const idx = COL_IDS.indexOf(c.col);
  const prevCol = idx > 0 ? COL_IDS[idx - 1] : '';
  const nextCol = idx < COL_IDS.length - 1 ? COL_IDS[idx + 1] : '';
  const doneChk = c.checks.filter((x) => x.done).length;
  const cls = c.src === 'kanban' ? `prio-${c.prio}` : `src-${c.src}`;
  const titleEl = c.src === 'kanban'
    ? h`<button type="button" class="kb-card-title" data-act="kb-open" data-id="${c.id}">${c.title}</button>`
    : c.src === 'ticket'
      ? h`<button type="button" class="kb-card-title" data-act="tk-open" data-id="${c.id}">${c.title}</button>`
      : h`<a class="kb-card-title" href="${c.href}">${c.title}</a>`;
  return h`<article class="kb-card ${cls}" data-kbkey="${c.key}" data-src="${c.src}" data-id="${c.id}" draggable="${c.draggable ? 'true' : 'false'}" ${c.lockReason ? raw(`title="${c.lockReason.replace(/"/g, '&quot;')}"`) : ''}>
    <div class="kb-card-top">
      <span class="row" style="gap:5px">${discDot(c.disc)}<span class="mono">${c.badge}</span><span>· ${SRC_LABEL[c.src]}</span></span>
      ${c.conflict ? h`<span class="tag-bad" style="font-weight:600">${c.statusText}</span>` : h`<span>${c.statusText}</span>`}
    </div>
    ${titleEl}
    ${c.tag ? h`<div class="row" style="gap:4px"><span class="chip mono" style="height:20px;font-size:11px">${c.tag}</span></div>` : ''}
    ${c.checks.length ? h`<div class="kb-chk-bar"><span>${doneChk}/${c.checks.length} bước</span>${meter(doneChk, c.checks.length)}</div>` : ''}
    <div class="kb-card-foot">
      <span class="row small muted" style="gap:6px">${avatar(c.owner)}<span>${who(c.owner)}</span></span>
      ${c.draggable ? h`<span class="kb-moves">
        ${prevCol ? h`<button type="button" class="kb-mv" data-act="kb-mv" data-src="${c.src}" data-id="${c.id}" data-col="${prevCol}" title="Chuyển sang ${KANBAN_COLS[idx - 1][1]}" aria-label="Chuyển sang ${KANBAN_COLS[idx - 1][1]}">←</button>` : ''}
        ${nextCol ? h`<button type="button" class="kb-mv" data-act="kb-mv" data-src="${c.src}" data-id="${c.id}" data-col="${nextCol}" title="Chuyển sang ${KANBAN_COLS[idx + 1][1]}" aria-label="Chuyển sang ${KANBAN_COLS[idx + 1][1]}">→</button>` : ''}
      </span>` : h`<span class="small muted row" style="gap:5px">${c.lockReason ? raw('<svg class="ico" viewBox="0 0 24 24" style="width:13px;height:13px" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>') : ''}${ago(c.updatedAt)}</span>`}
    </div>
  </article>`;
}

function columnsHtml(cards) {
  return h`<div class="kb-board">
    ${KANBAN_COLS.map(([col, label]) => {
      const list = cards.filter((c) => c.col === col);
      return h`<section class="kb-col" data-col="${col}" aria-label="Cột ${label}">
        <div class="kb-col-h"><h2>${label}</h2><span class="kb-cnt">${list.length}</span></div>
        <div class="kb-cards" data-drop-col="${col}">
          ${list.length ? list.map(cardHtml) : h`<p class="small muted" style="padding:12px 6px;text-align:center">Chưa có thẻ nào</p>`}
        </div>
        <div class="kb-quick">
          <form class="kb-qform" data-col="${col}">
            <input type="text" placeholder="Thêm thẻ…" aria-label="Thêm nhanh thẻ vào cột ${label}">
          </form>
        </div>
      </section>`;
    })}
  </div>`;
}

function swimlaneHtml(cards) {
  const f = S.kanbanFilter;
  const members = f.owner ? [[f.owner, PEOPLE[f.owner]]] : Object.entries(PEOPLE);
  return h`<div class="kb-swim">
    ${members.map(([uid, p]) => {
      const mine = cards.filter((c) => c.owner === uid);
      const active = mine.filter((c) => c.col !== 'done').length;
      return h`<section class="kb-lane">
        <div class="kb-lane-h">
          <div class="row" style="gap:10px">${avatar(uid, 'lg')}<div><b>${p.name}</b><div class="small muted">${p.line}</div></div></div>
          <div class="row"><span class="chip">${active} đang mở · ${mine.length - active} xong</span>
            <button type="button" class="btn sm" data-act="kb-new" data-owner="${uid}">+ Giao việc</button></div>
        </div>
        <div class="kb-lane-grid">
          ${KANBAN_COLS.map(([col, label]) => {
            const list = mine.filter((c) => c.col === col);
            return h`<div class="kb-lane-cell" data-drop-col="${col}" data-drop-owner="${uid}">
              <span class="kb-lane-lbl">${label} · ${list.length}</span>
              ${list.map(cardHtml)}
            </div>`;
          })}
        </div>
      </section>`;
    })}
  </div>`;
}

export function viewKanban(query) {
  const q = new URLSearchParams(query);
  const openId = q.get('k');
  if (openId && S.kanbanHash !== location.hash) {
    S.kanbanHash = location.hash;
    setTimeout(() => kanbanDialog(openId), 0);
  }
  const f = S.kanbanFilter;
  const all = boardCards();
  const filtered = filterCards(all);
  const activeCount = (uid) => all.filter((c) => (!uid || c.owner === uid) && c.col !== 'done').length;
  return h`<div class="ph">
    <div><h1 tabindex="-1">Bảng việc (Kanban)</h1>
      <p>Theo dõi công việc của cả 5 thành viên. Kéo thẻ giữa các cột (hoặc bấm ← →). Bài học và Đơn sửa đi theo vòng đời: kéo là gửi thử, gửi duyệt hay rút về; chỉ người viết hay Châu kéo được.</p></div>
    <button class="btn primary" data-act="kb-new">+ Thêm thẻ việc</button>
  </div>
  <div class="kb-toolbar">
    <div class="kb-people" role="group" aria-label="Lọc theo thành viên">
      <button type="button" class="kb-pill all" data-act="kb-owner" data-owner="" aria-pressed="${!f.owner}">Tất cả <span class="cnt">${activeCount('')}</span></button>
      ${Object.entries(PEOPLE).map(([uid, p]) => h`<button type="button" class="kb-pill" data-act="kb-owner" data-owner="${uid}" aria-pressed="${f.owner === uid}">
        ${avatar(uid)}<span>${p.name}</span><span class="cnt">${activeCount(uid)}</span>
      </button>`)}
    </div>
    <div class="kb-controls">
      <div class="filters">
        <input type="search" data-inp="kb-q" value="${f.q || ''}" placeholder="Tìm thẻ việc, mã P/D/L/K…" aria-label="Tìm thẻ việc">
        <select data-chg="kb-src" aria-label="Lọc theo nguồn">
          <option value="">Mọi nguồn (${all.length})</option>
          ${Object.entries(SRC_LABEL).map(([k, l]) => h`<option value="${k}" ${f.src === k ? 'selected' : ''}>${l}</option>`)}
        </select>
        <select data-chg="kb-disc" aria-label="Lọc theo ngành">
          <option value="">Mọi ngành</option>
          ${Object.entries(DISC).map(([k, l]) => h`<option value="${k}" ${f.disc === k ? 'selected' : ''}>${l}</option>`)}
        </select>
      </div>
      <div class="seg" style="width:auto;min-width:250px" role="group" aria-label="Kiểu hiển thị">
        <button type="button" data-act="kb-view" data-v="cols" aria-pressed="${f.view !== 'swim'}">Bảng cột</button>
        <button type="button" data-act="kb-view" data-v="swim" aria-pressed="${f.view === 'swim'}">Theo thành viên</button>
      </div>
    </div>
  </div>
  <div id="kb-surface">${f.view === 'swim' ? swimlaneHtml(filtered) : columnsHtml(filtered)}</div>`;
}

// ---------- Card move (drag-drop or ← / → buttons) ----------
async function moveCard(src, id, targetCol, targetOwner = '') {
  if (src === 'kanban') {
    const cur = (S.d.state.kanban || []).find((x) => x.id === id);
    if (!cur) return;
    if (cur.col === targetCol && (!targetOwner || cur.owner === targetOwner)) return;
    const patch = { id, col: targetCol };
    if (targetOwner) patch.owner = targetOwner;
    await api('/api/kanban', { card: patch });
    const label = KANBAN_COLS.find(([k]) => k === targetCol)?.[1] || targetCol;
    toast(`Đã chuyển ${id} sang "${label}"${targetOwner && targetOwner !== cur.owner ? ` · giao ${who(targetOwner)}` : ''}`);
    return refresh();
  }
  if (src === 'ticket') {
    const cur = S.d.state.tickets.find((x) => x.id === id);
    if (!cur) return;
    const nextStatus = mapColToTicket(targetCol);
    if (nextStatus === 'dong' && cur.status !== 'dong') {
      toast('Ghi kết quả xử lý trước khi đóng phiếu');
      return ticketDialog(id);
    }
    const patch = { id };
    if (nextStatus !== cur.status) patch.status = nextStatus;
    if (targetOwner && targetOwner !== cur.owner) patch.owner = targetOwner;
    if (!patch.status && !patch.owner) return;
    await api('/api/ticket', { ticket: patch });
    toast(`Đã cập nhật phiếu ${id}`);
    return refresh();
  }
  return moveLifecycle(src, id, targetCol, targetOwner);
}

// A lesson or a proposal dropped on a column takes that column's lifecycle step. Allowed steps mirror FLOW in
// server.mjs; the server still checks every rule (author, red checks, test evidence, conflicts, only Châu approves)
// and a refusal is shown as its message.
const NEXT_OK = { nhap: ['dang_thu'], tra_lai: ['dang_thu', 'nhap'], dang_thu: ['cho_duyet', 'nhap'], cho_duyet: ['nhap'] };
const STEP_OF = { todo: 'nhap', doing: 'dang_thu', review: 'cho_duyet' };
async function moveLifecycle(src, id, targetCol, targetOwner) {
  const item = src === 'lesson' ? S.d.state.lessons.find((x) => x.id === id) : (S.d.state.proposals || []).find((x) => x.id === id);
  if (!item) return;
  const from = mapItemCol(item.status);
  if (targetOwner && targetOwner !== item.by) toast(`${id} giữ người viết là ${who(item.by)}: chỉ đổi cột, không đổi người`);
  if (from === targetCol) return;
  if (targetCol === 'done') {
    if (S.as !== 'chau') return toast('Chỉ Châu duyệt. Kéo sang "Chờ duyệt / Kiểm" để gửi Châu.', 'bad');
    if (item.status !== 'cho_duyet') return toast(`${id} chưa gửi duyệt: kéo sang "Chờ duyệt / Kiểm" trước.`, 'bad');
    return runFlow(`review:${src}:${id}`);
  }
  const step = STEP_OF[targetCol];
  if (!(NEXT_OK[item.status] || []).includes(step)) {
    if (item.status === 'nhap' && step === 'cho_duyet') return toast(`${id} chưa tự thử: kéo sang "Đang làm" trước, có bằng chứng thử rồi mới gửi duyệt.`, 'bad');
    if (item.status === 'cho_duyet' && step === 'dang_thu') return toast(`${id} đang chờ duyệt: muốn sửa thì kéo về "Cần làm" để rút lại.`, 'bad');
    return toast(`${id} không chuyển thẳng từ "${STATUS[item.status] || item.status}" sang "${STATUS[step] || step}".`, 'bad');
  }
  if (step === 'cho_duyet') return runFlow(`send:${src}:${id}`);
  if (step === 'nhap') return runFlow(`back:${src}:${id}`);
  if (src === 'proposal') return runFlow(`test:proposal:${id}`);
  await api('/api/status', { type: 'lesson', id, status: 'dang_thu' });
  toast(`Đã chuyển ${id} sang Tự thử: thêm bằng chứng thử rồi kéo sang "Chờ duyệt / Kiểm"`);
  return refresh();
}

// ---------- Create / Detail dialogs ----------
export function newKanbanDialog(pre = {}) {
  const defOwner = pre.owner || S.kanbanFilter.owner || S.as;
  const defDisc = pre.disc || S.kanbanFilter.disc || PEOPLE[defOwner]?.discs?.[0] || 'G';
  const defCol = pre.col || 'todo';
  const dlg = openDialog('Thêm thẻ việc mới', h`<div class="form" style="padding:0">
    <label>Tiêu đề công việc<input data-kt value="${pre.title || ''}" placeholder="Ví dụ: Rà lại hệ số nhiệt độ dây dẫn trong electrical.md"></label>
    <div class="row2">
      <label>Người phụ trách<select data-ko>${Object.entries(PEOPLE).map(([k, p]) => h`<option value="${k}" ${k === defOwner ? 'selected' : ''}>${p.name} · ${p.line}</option>`)}</select></label>
      <label>Cột trạng thái<select data-kc>${KANBAN_COLS.map(([k, l]) => h`<option value="${k}" ${k === defCol ? 'selected' : ''}>${l}</option>`)}</select></label>
    </div>
    <div class="row2">
      <label>Ngành<select data-kd>${Object.entries(DISC).map(([k, l]) => h`<option value="${k}" ${k === defDisc ? 'selected' : ''}>${l}</option>`)}</select></label>
      <label>Độ ưu tiên<select data-kp>${Object.entries(PRIO).map(([k, l]) => h`<option value="${k}" ${k === (pre.prio || 'vua') ? 'selected' : ''}>${l}</option>`)}</select></label>
    </div>
    <label>Nhãn mốc / mã bài (tùy chọn)<input data-ktag value="${pre.tag || ''}" placeholder="Ví dụ: lv-cable-sizing, tuần này, v2"></label>
    <label>Ghi chú chi tiết<textarea rows="3" data-kn placeholder="Mục tiêu, đầu ra cần nộp hoặc tài liệu liên quan">${pre.note || ''}</textarea></label>
  </div>`, h`<span class="small tag-bad" data-msg></span><button class="btn primary" data-go>Tạo thẻ việc</button>`);
  setTimeout(() => dlg.querySelector('[data-kt]')?.focus(), 0);
  dlg.querySelector('[data-go]').onclick = async () => {
    const title = dlg.querySelector('[data-kt]').value.trim();
    const msg = dlg.querySelector('[data-msg]');
    if (!title) { msg.textContent = 'Nhập tiêu đề công việc.'; dlg.querySelector('[data-kt]').focus(); return; }
    try {
      const r = await api('/api/kanban', {
        card: {
          title,
          owner: dlg.querySelector('[data-ko]').value,
          col: dlg.querySelector('[data-kc]').value,
          disc: dlg.querySelector('[data-kd]').value,
          prio: dlg.querySelector('[data-kp]').value,
          tag: dlg.querySelector('[data-ktag]').value.trim(),
          note: dlg.querySelector('[data-kn]').value,
        },
      });
      dlg.close();
      toast(`Đã tạo thẻ ${r.card.id} cho ${who(r.card.owner)}`);
      await refresh();
    } catch (err) { msg.textContent = err.message; }
  };
}

export function kanbanDialog(id) {
  const card = (S.d.state.kanban || []).find((x) => x.id === id);
  if (!card) return toast(`Không có thẻ việc ${id}`, 'bad');
  const checks = structuredClone(card.checks || []);
  const canDel = S.as === 'chau' || S.as === card.by || S.as === card.owner;
  $('#dlg').addEventListener('close', () => {
    S.kanbanHash = null;
    if (/[?&]k=/.test(location.hash)) history.replaceState(null, '', location.hash.replace(/([?&])k=[^&]*&?/, '$1').replace(/[?&]$/, ''));
  }, { once: true });

  const renderChecks = () => h`${checks.length ? checks.map((c, i) => h`<div class="kb-chk-row ${c.done ? 'done' : ''}">
    <input type="checkbox" data-kchk="${i}" ${c.done ? 'checked' : ''} aria-label="${c.text}">
    <span>${c.text}</span>
    <button type="button" class="icon-x" data-kchkdel="${i}" aria-label="Xóa bước">×</button>
  </div>`) : h`<p class="small muted">Chưa có bước kiểm nhỏ. Thêm bước bên dưới để theo dõi tiến độ.</p>`}`;

  const dlg = openDialog(`Thẻ ${card.id} · ${card.title}`, h`<div class="form" style="padding:0">
    <div class="row small muted">${avatar(card.owner)}<span>Tạo bởi <b>${who(card.by)}</b> · ${when(card.at)}</span></div>
    <label>Tiêu đề<input data-kt value="${card.title}"></label>
    <div class="row2">
      <label>Người phụ trách<select data-ko>${Object.entries(PEOPLE).map(([k, p]) => h`<option value="${k}" ${k === card.owner ? 'selected' : ''}>${p.name}</option>`)}</select></label>
      <label>Cột trạng thái<select data-kc>${KANBAN_COLS.map(([k, l]) => h`<option value="${k}" ${k === card.col ? 'selected' : ''}>${l}</option>`)}</select></label>
    </div>
    <div class="row2">
      <label>Ngành<select data-kd>${Object.entries(DISC).map(([k, l]) => h`<option value="${k}" ${k === card.disc ? 'selected' : ''}>${l}</option>`)}</select></label>
      <label>Độ ưu tiên<select data-kp>${Object.entries(PRIO).map(([k, l]) => h`<option value="${k}" ${k === card.prio ? 'selected' : ''}>${l}</option>`)}</select></label>
    </div>
    <label>Nhãn mốc / mã bài<input data-ktag value="${card.tag || ''}" placeholder="Ví dụ: lv-cable-sizing, v2"></label>
    <label>Ghi chú chi tiết<textarea rows="3" data-kn>${card.note || ''}</textarea></label>
    <div class="stack" style="gap:6px">
      <span class="small"><b>Danh sách việc nhỏ (checklist)</b></span>
      <div class="kb-checks" data-kchks>${renderChecks()}</div>
      <div class="row"><input type="text" data-knewchk placeholder="Thêm bước nhỏ rồi bấm Thêm…" style="flex:1"><button type="button" class="btn sm" data-kaddchk>Thêm</button></div>
    </div>
  </div>
  ${commentsHtml('kanban', card.id)}`,
  h`<span class="small tag-bad" data-msg></span>
    ${canDel ? h`<button type="button" class="quiet-act danger" data-kdel style="margin-right:auto">Xóa thẻ</button>` : ''}
    <button type="button" class="btn primary" data-ksave>Lưu thay đổi</button>`);

  const repaintChecks = () => { const box = dlg.querySelector('[data-kchks]'); if (box) box.innerHTML = renderChecks().s; };
  dlg.onchange = (e) => {
    if (e.target.matches('[data-kchk]')) {
      checks[Number(e.target.dataset.kchk)].done = e.target.checked;
      repaintChecks();
    }
  };
  dlg.onclick = async (e) => {
    const b = e.target.closest('button, a'); if (!b) return;
    if (b.tagName === 'A') { dlg.close(); return; }
    if (b.dataset.act === 'cmt-at') { insertMention(b.dataset.target, b.dataset.name, dlg); return; }
    if (b.dataset.act === 'cmt-send') { try { await sendComment(b.dataset.target, dlg); } catch (err) { dlg.querySelector('[data-msg]').textContent = err.message; } return; }
    if (b.matches('[data-kchkdel]')) { checks.splice(Number(b.dataset.kchkdel), 1); repaintChecks(); return; }
    if (b.matches('[data-kaddchk]')) {
      const inp = dlg.querySelector('[data-knewchk]');
      const t = inp.value.trim(); if (!t) return;
      checks.push({ id: `c${Date.now().toString(36)}`, text: t, done: false });
      inp.value = ''; repaintChecks(); inp.focus(); return;
    }
    const msg = dlg.querySelector('[data-msg]');
    try {
      if (b.matches('[data-kdel]')) {
        await api('/api/kanban-delete', { id });
        dlg.close(); toast(`Đã xóa thẻ ${id}`); await refresh(); return;
      }
      if (b.matches('[data-ksave]')) {
        const title = dlg.querySelector('[data-kt]').value.trim();
        if (!title) { msg.textContent = 'Nhập tiêu đề thẻ.'; dlg.querySelector('[data-kt]').focus(); return; }
        await api('/api/kanban', {
          card: {
            id, title,
            owner: dlg.querySelector('[data-ko]').value,
            col: dlg.querySelector('[data-kc]').value,
            disc: dlg.querySelector('[data-kd]').value,
            prio: dlg.querySelector('[data-kp]').value,
            tag: dlg.querySelector('[data-ktag]').value.trim(),
            note: dlg.querySelector('[data-kn]').value,
            checks,
          },
        });
        dlg.close(); toast(`Đã lưu thẻ ${id}`); await refresh();
      }
    } catch (err) { msg.textContent = err.message; }
  };
}

// ---------- Actions, Filters, Quick-Add & Drag-and-Drop ----------
actions['kb-new'] = (t) => newKanbanDialog({ owner: t.dataset.owner || '' });
actions['kb-open'] = (t) => kanbanDialog(t.dataset.id);
actions['kb-owner'] = (t) => { S.kanbanFilter.owner = t.dataset.owner || ''; render(); };
actions['kb-view'] = (t) => { S.kanbanFilter.view = t.dataset.v || 'cols'; render(); };
actions['kb-mv'] = (t) => moveCard(t.dataset.src, t.dataset.id, t.dataset.col);

changes['kb-q'] = (el) => {
  S.kanbanFilter.q = el.value;
  const surface = document.getElementById('kb-surface');
  if (!surface) return render();
  const filtered = filterCards(boardCards());
  surface.innerHTML = (S.kanbanFilter.view === 'swim' ? swimlaneHtml(filtered) : columnsHtml(filtered)).s;
};
changes['kb-src'] = (el) => { S.kanbanFilter.src = el.value; render(); };
changes['kb-disc'] = (el) => { S.kanbanFilter.disc = el.value; render(); };

// Inline quick-add submit per column
document.addEventListener('submit', async (e) => {
  const form = e.target.closest?.('form.kb-qform');
  if (!form) return;
  e.preventDefault();
  const inp = form.querySelector('input');
  const title = inp.value.trim();
  if (!title) return;
  const col = form.dataset.col;
  const owner = S.kanbanFilter.owner || S.as;
  const disc = S.kanbanFilter.disc || PEOPLE[owner]?.discs?.[0] || 'G';
  try {
    const r = await api('/api/kanban', { card: { title, col, owner, disc, prio: 'vua' } });
    inp.value = '';
    toast(`Đã thêm ${r.card.id} cho ${who(owner)}`);
    await refresh();
  } catch (err) { toast(err.message, 'bad'); }
});

// Delegated HTML5 drag-and-drop across columns and swimlane cells
let dragging = null;
document.addEventListener('dragstart', (e) => {
  const card = e.target.closest?.('.kb-card[draggable="true"]');
  if (!card) return;
  dragging = { src: card.dataset.src, id: card.dataset.id };
  card.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  try { e.dataTransfer.setData('text/plain', `${dragging.src}:${dragging.id}`); } catch {}
});
document.addEventListener('dragend', () => {
  dragging = null;
  for (const el of document.querySelectorAll('.kb-card.dragging')) el.classList.remove('dragging');
  for (const el of document.querySelectorAll('.kb-drop-over')) el.classList.remove('kb-drop-over');
});
// The whole column takes a drop (header and quick-add too), not only the card list, so a slightly short drop still lands.
const zoneOf = (t) => t.closest?.('[data-drop-col]') || t.closest?.('.kb-col')?.querySelector('[data-drop-col]');
document.addEventListener('dragover', (e) => {
  if (!dragging) return;
  const zone = zoneOf(e.target);
  if (!zone) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const host = zone.closest('.kb-col') || zone;
  for (const el of document.querySelectorAll('.kb-drop-over')) if (el !== host) el.classList.remove('kb-drop-over');
  host.classList.add('kb-drop-over');
});
document.addEventListener('dragleave', (e) => {
  const host = e.target.closest?.('.kb-col, .kb-lane-cell');
  if (host && !host.contains(e.relatedTarget)) host.classList.remove('kb-drop-over');
});
document.addEventListener('drop', (e) => {
  if (!dragging) return;
  const zone = zoneOf(e.target);
  if (!zone) return;
  e.preventDefault();
  const col = zone.dataset.dropCol;
  const owner = zone.dataset.dropOwner || '';
  const { src, id } = dragging;
  dragging = null;
  for (const el of document.querySelectorAll('.kb-drop-over')) el.classList.remove('kb-drop-over');
  moveCard(src, id, col, owner).catch((err) => toast(err.message, 'bad'));
});

window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/kanban')) S.kanbanHash = null; });

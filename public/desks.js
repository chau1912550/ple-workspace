// Bàn của tôi: one desk per role (docs/REDESIGN.md §3). Everyone sees their next steps and the team's activity;
// Châu reviews, Phương watches routing and tool flags, Học watches the run machine, Tuấn and Hưng judge the agent's
// engineering calls on their own tasks.
import { S, h, raw, api, toast, refresh, render, copy, PEOPLE, DISC, OWNER_OF, STATUS, NEXT, TSTATUS, JUDGE, VERDICT, HARNESS_TODO, who, when, ago, scoreHtml, avatar, discDot,
  allItems, testsOf, taskOf, myTaskDiscs, bestRecent, runInfo, verdictOf, ticketOfFlag, flagMeta, clsChip, st, meter, actions, changes,
  unreadMentions, hrefOfItem, labelOfItem, openDialog, esc, taskLink, taskHref } from './core.js';
import { checklist, taskStages } from './progress.js';
import { newTicketDialog, ownerFor } from './runs.js';
import { projectMap } from './map.js';
import { COMPARE_HREF } from './routes.js';
import { packBox } from './packs.js';
import { teamChatSection } from './chat.js';

const ORDER = { tra_lai: 0, dang_thu: 2, nhap: 3, cho_duyet: 4, da_duyet: 5 };
const fmt = (n) => Number(n || 0).toLocaleString('vi-VN');
// Turn raw markdown table/pipe excerpts into scannable plain text on the desk card.
function cleanExcerpt(s) {
  return String(s || '')
    .replace(/\|/g, ' · ')
    .replace(/[`*_#]/g, '')
    .replace(/\s*·\s*(?:·\s*)+/g, ' · ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s·]+|[\s·]+$/g, '');
}

export function viewDesk() {
  const me = PEOPLE[S.as];
  const role = me.role;
  const head = header(me, role);
  const cols = role === 'review' ? [myWork(), stuck(), engReview(), coverageCard(), activity()]
    : role === 'harness' ? [myWork(), toolFlags(), routing(), harnessTodo(), myNotes(), activity()]
      : role === 'infra' ? [machineCard(), myWork(), infraFlags(), recentRuns(), testQueue(), myNotes(), activity()]
        : [myWork(), coverageCard(), engReview(), myNotes(), activity()];
  // Order of the desk (Châu, 2026-12-17): 1 the box where a member hands their project to the team (packs.js); 2 where
  // the team is (the project map, map.js); then the blocks each person opens the desk for, made to stand out: Châu's
  // review queue and the tasks of my discipline; then the team's talk (chat.js) and the rest.
  const spot = [role === 'review' ? reviewQueue() : '', engTasks()];
  return h`${head}${pinBox()}${packBox()}${projectMap()}${spot}${teamChatSection()}${kpiStrip(role)}${flowStrip()}<div class="desk">${mentionsCard()}${cols}</div>`;
}
// "Chốt mới nhất của đội": two or three lines Châu pins at the top of every desk (which harness the team runs, what
// this week is for). Not a chat: one short notice, replaced when the decision changes. `text` in backticks is code.
const PIN_LINES = 3; const PIN_CHARS = 400;
const pinLine = (t) => raw(esc(t).replace(/`([^`]+)`/g, '<code>$1</code>'));
function pinBox() {
  const pin = S.d.state.pin;
  const chau = S.as === 'chau';
  // No pin yet: nothing here. Châu's step "Cập nhật chốt của đội" in the project map says so and has the button.
  if (!pin?.text) return '';
  return h`<section class="pin-box" aria-label="Chốt mới nhất của đội">
    <div class="pin-h"><b>Chốt mới nhất của đội</b><span>${who(pin.by)} ghim ${ago(pin.at)}</span>${chau ? h`<button class="quiet-act" data-act="pin-edit">Sửa</button>` : ''}</div>
    ${pin.text.split('\n').map((l) => h`<p>${pinLine(l)}</p>`)}</section>`;
}
actions['pin-edit'] = () => {
  const cur = S.d.state.pin?.text || '';
  const pack = S.d.builds?.[0]; // the example names the newest pack, never a fixed commit
  const dlg = openDialog('Chốt mới nhất của đội', h`<p class="small muted">Hiện ở đầu Bàn của tôi của cả đội. Giữ thật ngắn: đang dùng bản harness nào, tuần này tập trung việc gì. Chữ trong dấu \`…\` hiện thành mã.</p>
    <label class="f">Nội dung, tối đa ${PIN_LINES} dòng<textarea rows="4" maxlength="${PIN_CHARS}" data-pin placeholder="Đang dùng bản harness \`${pack ? pack.commit || pack.id : '…'}\`.&#10;Tuần này tập trung soát các bài Điện và Cơ khí.">${cur}</textarea></label>
    <p class="small muted pin-count" data-count></p>`,
  h`<span class="small tag-bad" data-msg role="alert"></span>${cur ? h`<button class="btn" data-drop>Gỡ bảng tin</button>` : ''}<button class="btn primary" data-yes>Ghim</button>`);
  const ta = dlg.querySelector('[data-pin]');
  const lines = () => ta.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const count = () => { dlg.querySelector('[data-count]').textContent = `${lines().length}/${PIN_LINES} dòng · ${lines().join('\n').length}/${PIN_CHARS} ký tự`; };
  const say = (m) => { dlg.querySelector('[data-msg]').textContent = m; };
  const send = async (text) => {
    try { S.d.state.pin = (await api('/api/pin', { text })).pin; dlg.close(); toast(text ? 'Đã ghim chốt của đội' : 'Đã gỡ bảng tin'); render(); } catch (e) { say(e.message); }
  };
  dlg.oninput = count; count();
  dlg.querySelector('[data-yes]').onclick = () => {
    if (!lines().length) { say('Viết ít nhất một dòng, hoặc bấm Gỡ bảng tin.'); ta.focus(); return; }
    if (lines().length > PIN_LINES) { say(`Tối đa ${PIN_LINES} dòng: giữ lại điều cả đội cần nhớ trong tuần này.`); ta.focus(); return; }
    send(lines().join('\n'));
  };
  const drop = dlg.querySelector('[data-drop]'); if (drop) drop.onclick = () => send('');
  ta.focus();
};
function kpiStrip(role) {
  const myKb = (S.d.state.kanban || []).filter((k) => k.owner === S.as && k.col !== 'done').length;
  const mineTotal = myItems().length + myTickets().length + myKb;
  const teamKbActive = (S.d.state.kanban || []).filter((k) => k.col !== 'done').length;
  const teamKbDoing = (S.d.state.kanban || []).filter((k) => k.col === 'doing').length;
  const waiting = allItems().filter((x) => x.status === 'cho_duyet').length;
  const conflicts = Object.values(S.d.proposalMeta || {}).filter((m) => m.mergeStatus === 'conflict').length;
  const ver = S.d.state.published.version;
  return h`<section class="kpi-strip" aria-label="Tổng quan nhanh">
    <a class="kpi" href="#/kanban"><span class="kl">Việc của tôi</span><span class="kn">${mineTotal}</span><span class="ks">${myKb} thẻ Kanban · ${myTickets().length} phiếu · ${myItems().length} mục</span></a>
    <a class="kpi k-brass" href="#/kanban"><span class="kl">Bảng việc cả đội</span><span class="kn">${teamKbActive}</span><span class="ks">${teamKbDoing} đang làm · mở bảng Kanban</span></a>
    <a class="kpi ${conflicts ? 'k-bad' : ''}" href="#/don?tab=cho_duyet"><span class="kl">Chờ duyệt</span><span class="kn">${waiting}</span><span class="ks">${conflicts ? `${conflicts} đơn đang xung đột` : 'Không có xung đột dòng'}</span></a>
    <a class="kpi k-ok" href="#/don?tab=xuat-ban"><span class="kl">Kiến thức hiện hành</span><span class="kn">v${ver}</span><span class="ks">${S.d.notes.length} note · ${S.d.state.lessons.length} bài học</span></a>
  </section>`;
}
function header(me, role) {
  const myKb = (S.d.state.kanban || []).filter((k) => k.owner === S.as && k.col !== 'done').length;
  const mineOpen = myItems().length + myTickets().length + myKb;
  const waiting = allItems().filter((x) => x.status === 'cho_duyet');
  // One primary button, always to a page on the menu (2026-12-16: never Bài học, Skill or Agent thấy gì). An engineer's
  // follows the project map's steps (progress.js checklist): my open tickets first, else the first task to review.
  const review = role === 'eng' ? checklist(S.d, { id: S.as, role, discs: me.tasks }, Date.now())[0] : null;
  const primary = role === 'review' ? (waiting.length ? h`<button class="btn primary" data-flow="review:${waiting[0].type}:${waiting[0].id}">Duyệt mục đầu tiên</button>`
      : h`<a class="btn primary" href="#/don">Mở Đơn &amp; Duyệt</a>`)
    : role === 'harness' ? h`<a class="btn primary" href="#/don">Mở Đơn &amp; Duyệt</a>`
      : role === 'infra' ? h`<button class="btn primary" data-act="machine">Kiểm máy chạy bài</button>`
        : myTickets().length ? h`<a class="btn primary" href="#/phieu">Mở phiếu của tôi</a>`
          : review?.task ? h`<a class="btn primary" href="${taskHref(review.task, review.tab)}">Soát ${review.task}</a>`
            : h`<a class="btn primary" href="#/phieu">Mở Phiếu lỗi</a>`;
  const second = h`<a class="btn" href="#/kanban">Bảng Kanban</a>`;
  return h`<div class="ph"><div><h1 tabindex="-1">Chào ${me.name}</h1><p>${me.line}. ${mineOpen ? `${mineOpen} việc đang mở.` : 'Không có việc nào đang mở.'}</p></div><div class="row">${second}${primary}</div></div>`;
}
// The shared loop, always visible: where errors come from and where knowledge goes.
function flowStrip() {
  // Collapsed to one line by default so the desk starts straight at the work; expandable per browser.
  if (localStorage.getItem('ws.flowMini') !== '0') {
    return h`<section class="card how-mini"><span><b>Vòng sửa lỗi:</b> Thấy lỗi → Phiếu lỗi → Đơn sửa → Thử → Duyệt → Vào harness → Đo lại</span><button class="quiet-act" data-act="flow-toggle">Xem chi tiết</button></section>`;
  }
  return h`<section class="card how"><div class="how-i"><div class="how-head"><b>Vòng sửa lỗi của đội</b><button class="quiet-act" data-act="flow-toggle">Thu gọn</button></div><span class="small muted">Mọi đơn sửa và tài nguyên đi cùng một đường.</span></div>
    <ol class="how-s how6"><li><b>Thấy lỗi</b><span>Cờ lỗi trong <a href="#/luot?tab=luot">lượt có log</a> thành phiếu.</span></li><li><b>Tạo đơn</b><span>Sửa kiến thức bằng <a href="#/don">Đơn sửa</a> riêng, không đè nhau.</span></li>
    <li><b>Thử</b><span>Hỏi thử, chạy thử ngay trong đơn.</span></li><li><b>Duyệt</b><span>Châu xem Trước ↔ Sau, ghép an toàn.</span></li>
    <li><b>Vào harness</b><span>Xuất bản phiên bản kiến thức.</span></li><li><b>Đo lại</b><span><a href="${COMPARE_HREF}">So sánh phiên bản</a>; phiếu chờ đo, điểm lên thì đóng.</span></li></ol></section>`;
}
const myItems = () => allItems().filter((x) => x.by === S.as && !['trong_harness', 'da_gop'].includes(x.status) && !(x.type === 'lesson' && x.seed && x.by !== S.as));
// #5: someone wrote @me on a ticket, lesson or note; opening the item marks it read.
function mentionsCard() {
  const list = unreadMentions();
  if (!list.length) return '';
  return h`<section class="card stack wide attn-card"><h2>Nhắc tên bạn · ${list.length}</h2>
    <div class="list-rows">${list.slice().reverse().map((c) => h`<a class="lrow attn" href="${hrefOfItem(c.type, c.item)}"><div><div><b>${who(c.by)}</b> nhắc bạn ở ${labelOfItem(c.type, c.item, c.ref)}</div><div class="sub clamp">${c.text}</div></div><span class="small muted">${ago(c.at)}</span></a>`)}</div></section>`;
}
const myTickets = () => S.d.state.tickets.filter((t) => t.owner === S.as && ['mo', 'dang_sua'].includes(t.status));

function myWork() {
  const items = myItems().sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const tks = myTickets();
  const kbs = (S.d.state.kanban || []).filter((k) => k.owner === S.as && k.col !== 'done');
  const KB_COL = { todo: 'Cần làm', doing: 'Đang làm', review: 'Chờ kiểm' };
  const rows = [
    ...items.filter((x) => x.status === 'tra_lai').map(itemRow),
    ...kbs.map((k) => h`<a class="lrow" href="#/kanban?k=${k.id}"><div><div class="row" style="gap:6px">${discDot(k.disc)}<span class="mono small">${k.id}</span><span>${k.title}</span></div><div class="sub">Bảng việc · ${DISC[k.disc] || 'Chung'}${k.tag ? ` · ${k.tag}` : ''}</div></div><span class="st ${k.col === 'doing' ? 'dang_thu' : k.col === 'review' ? 'cho_duyet' : 'nhap'}">${KB_COL[k.col] || k.col}</span></a>`),
    ...tks.map((t) => h`<a class="lrow" href="#/phieu?p=${t.id}"><div><div>${t.id} · ${t.title}</div><div class="sub">Phiếu lỗi · ${t.task || 'chung'} · <b>${t.status === 'mo' ? 'Nhận việc rồi sửa' : 'Đang sửa: tạo đơn sửa hay ghi cách sửa'}</b></div></div><span class="st ${t.status === 'mo' ? 'tra_lai' : 'dang_thu'}">${TSTATUS[t.status]}</span></a>`),
    ...items.filter((x) => x.status !== 'tra_lai').map(itemRow),
  ];
  return h`<section class="card stack"><div class="row" style="justify-content:space-between"><h2>Việc của tôi · ${rows.length}</h2><a class="small" href="#/kanban">Mở bảng Kanban</a></div>
    ${rows.length ? h`<div class="list-rows">${rows}</div>` : h`<div class="empty"><p>Không có việc nào. Mở <a href="#/kanban">Bảng việc</a> hoặc <a href="#/luot">các bài dev</a> để thêm việc mới.</p></div>`}</section>`;
}
function itemRow(x) {
  const n = testsOf(x.type, x.id).length;
  return h`<a class="lrow" href="${x.href}"><div><div class="row" style="gap:6px">${discDot(x.disc)}<span>${x.title}</span></div><div class="sub">${x.kind} · ${DISC[x.disc]} · <b>${NEXT[x.status]}</b>${x.status === 'dang_thu' ? ` · ${n} bằng chứng thử` : ''}${x.status === 'tra_lai' && x.review?.comment ? ` · Châu: ${x.review.comment}` : ''}</div></div>${st(x.status)}</a>`;
}

// ---------- Châu ----------
function reviewQueue() {
  const list = allItems().filter((x) => x.status === 'cho_duyet');
  const reqs = S.d.state.requests.filter((r) => r.status === 'cho_bat');
  const approved = allItems().filter((x) => x.status === 'da_duyet').length;
  return h`<section class="card spot" aria-labelledby="rq-h"><div class="spot-h"><div class="row"><h2 id="rq-h">Chờ anh duyệt · <span class="spot-n">${list.length}</span></h2>
      <div class="row small">${reqs.length ? h`<a href="#/don?tab=chay">${reqs.length} yêu cầu chạy thử chờ bật</a> · ` : ''}<a href="#/don?tab=xuat-ban">${approved} mục đã duyệt chờ xuất bản (phiên bản ${S.d.state.published.version + 1})</a></div></div>
      <p>${list.length ? 'Bài học, skill và đơn sửa cả đội gửi lên. Duyệt xong mới vào được bản kiến thức tiếp theo.' : 'Cả đội chưa gửi mục nào lên.'}</p></div>
    ${list.length ? h`<div class="list-rows">${list.map((x) => { const ev = testsOf(x.type, x.id); const harm = ev.some((t) => t.verdict === 'co_hai'); const pm = x.type === 'proposal' ? S.d.proposalMeta?.[x.id] : null;
      return h`<div class="lrow"><div><div class="row"><a href="${x.href}">${x.title}</a>
          ${pm?.mergeStatus === 'conflict' ? h`<span class="st tra_lai">Xung đột (${pm.conflicts})</span>` : pm?.autoMerged ? h`<span class="st da_duyet">Tự ghép sạch</span>` : ''}
          ${pm?.otherCount ? h`<span class="chip">Cùng sửa với ${pm.otherCount} đơn khác</span>` : ''}</div>
        <div class="sub">${x.kind} · ${DISC[x.disc]} · ${who(x.by)}${pm ? ` · +${pm.added}/-${pm.removed}` : ''} · ${ev.length} bằng chứng thử${ev.length ? `: ${[...new Set(ev.map((t) => `${t.kind === 'hoi_thu' ? 'hỏi thử' : t.kind === 'chay_thu' ? 'chạy thử' : 'agent thấy gì'} ${VERDICT[t.verdict] || ''}`.trim()))].join(', ')}` : ''}</div>
        ${harm ? h`<span class="small tag-bad">Có lần hỏi thử kết luận "có hại": đọc kỹ trước khi nhận.</span>` : ''}</div><button class="btn sm" data-flow="review:${x.type}:${x.id}">Duyệt</button></div>`; })}</div>`
      : h`<p class="empty">Không có mục nào chờ duyệt.</p>`}</section>`;
}
function stuck() {
  const day = 864e5; const now = Date.now();
  const rows = [];
  for (const x of allItems()) {
    const at = Date.parse(x.review?.at || 0);
    if (x.status === 'tra_lai' && now - at > day) rows.push(h`<a class="lrow flat" href="${x.href}"><div>${x.title}<div class="sub">${who(x.by)} · bị trả lại ${ago(x.review.at)}, chưa sửa</div></div></a>`);
    if (x.status === 'dang_thu' && !testsOf(x.type, x.id).length) rows.push(h`<a class="lrow flat" href="${x.href}"><div>${x.title}<div class="sub">${who(x.by)} · đang thử, chưa có bằng chứng nào</div></div></a>`);
  }
  for (const t of S.d.state.tickets) if (t.status === 'mo' && now - Date.parse(t.at) > 2 * day) rows.push(h`<a class="lrow flat" href="#/phieu?p=${t.id}"><div>${t.id} · ${t.title}<div class="sub">${who(t.owner)} · mở ${ago(t.at)}, chưa ai nhận</div></div></a>`);
  return h`<section class="card stack"><h2>Đội đang kẹt · ${rows.length}</h2>
    <p class="small muted">Mục bị trả lại quá 1 ngày, mục đang thử chưa có bằng chứng, phiếu mở quá 2 ngày.</p>
    ${rows.length ? h`<div class="list-rows">${rows}</div>` : h`<p class="small ok-line">Không ai kẹt.</p>`}</section>`;
}
function coverageCard() {
  const cov = S.d.coverage; const max = Math.max(...Object.values(cov).map((c) => c.perTask));
  const low = Object.entries(cov).sort((a, b) => a[1].perTask - b[1].perTask).slice(0, 2).map(([k]) => k);
  const mineD = myTaskDiscs();
  return h`<section class="card stack"><h2>Độ phủ kiến thức</h2>
    <p class="small muted">Chữ kiến thức trên mỗi bài ẩn (note ngành, note tham khảo, bài học đã duyệt). Vàng: hai ngành mỏng nhất.</p>
    <div class="cov">${Object.entries(cov).map(([k, c]) => h`<div class="r ${mineD.includes(k) ? 'me' : ''}"><span>${DISC[k]}${k === 'M' ? ' + Phòng cháy' : ''}<br><span class="small muted">${c.hidden} bài ẩn · ${c.lessons} bài học · ${c.resources} tài nguyên</span></span>
      <div class="bar ${low.includes(k) ? 'low' : ''}"><span style="width:${Math.round((100 * c.perTask) / max)}%"></span></div><span class="n">${fmt(c.perTask)}</span></div>`)}</div></section>`;
}
function activity() {
  const list = S.d.state.activity.slice(0, 12);
  return h`<section class="card stack"><h2>Hoạt động của đội</h2>
    ${list.length ? h`<ul class="act">${list.map((a) => h`<li><span class="row" style="gap:8px;align-items:flex-start;flex-wrap:nowrap">${avatar(a.by)}<span><b>${who(a.by)}</b> ${a.href ? h`<a href="${a.href}">${a.what}</a>` : a.what}</span></span><span class="small muted">${ago(a.at)}</span></li>`)}</ul>`
      : h`<p class="small muted">Chưa có hoạt động nào từ khi có bản sửa này.</p>`}</section>`;
}

// ---------- engineers (Tuấn, Hưng; Châu for Điện) ----------
function myRuns() { const d = myTaskDiscs(); return S.d.runs.filter((r) => d.includes(taskOf(r.task)?.disc)); }
function engTasks() {
  const d = myTaskDiscs();
  if (!d.length) return '';
  const tasks = S.d.tasks.filter((t) => d.includes(t.disc));
  const stages = taskStages(S.d);
  const scored = tasks.filter((t) => stages[t.id]?.bestHermes != null).length;
  return h`<section class="card spot" aria-labelledby="et-h"><div class="spot-h"><div class="row"><h2 id="et-h">Bài ngành của tôi · <span class="spot-n">${tasks.length}</span></h2>
      <a class="small" href="#/luot">Mở 29 bài dev</a></div>
      <p>${scored}/${tasks.length} bài đã có điểm Hermes. Bấm tên bài để chạy, đọc bài làm hay soát.</p></div>
    <div style="overflow-x:auto"><table class="tbl et-tbl"><tr><th>Bài</th><th>Ngành</th><th>Đang ở</th><th class="num">Điểm Hermes tốt nhất</th><th class="num">Lượt</th><th>Log</th><th>Cần kỹ sư xem</th></tr>
      ${tasks.map((t) => { const s = stages[t.id]; const b = bestRecent(t.id); const run = runInfo(t.id); const rev = run ? run.flags.filter((f) => f.cls === 'ky_su') : []; const left = rev.filter((f) => !verdictOf(run.trace, f.key)).length;
        return h`<tr><td>${taskLink(t.id)}</td><td>${DISC[t.disc]}</td><td class="small">${s?.label || ''}</td>
          <td class="num et-score">${s?.bestHermes != null ? scoreHtml(s.bestHermes, true) : h`<span class="muted">chưa có</span>`}${b.latest && /^harness/.test(b.latest.status) ? h` <span class="small tag-bad">lỗi harness</span>` : ''}</td>
          <td class="num">${b.count || ''}</td><td>${run ? h`<a href="#/luot/${run.trace}">mở</a>` : h`<span class="small muted">chưa có</span>`}</td>
          <td>${rev.length ? h`<span class="${left ? 'tag-warn' : 'tag-ok'}">${left ? `${left}/${rev.length} chưa chấm` : 'đã chấm hết'}</span>` : ''}</td></tr>`; })}</table></div></section>`;
}
function engReview() {
  const items = myRuns().flatMap((r) => r.flags.filter((f) => f.cls === 'ky_su').map((f) => ({ r, f })));
  const left = items.filter(({ r, f }) => !verdictOf(r.trace, f.key));
  const ordered = [...left, ...items.filter((x) => !left.includes(x))];
  const show = S.engReviewAll ? ordered : ordered.slice(0, 3);
  return h`<section class="card stack wide"><div class="row" style="justify-content:space-between"><h2>Cần kỹ sư xem · ${left.length} chưa chấm</h2><span class="small muted">Giả định và lựa chọn tài liệu agent ghi lại. Chỉ người ngành biết đúng hay sai.</span></div>
    ${show.length ? h`<div class="list-rows">${show.map(({ r, f }) => { const v = verdictOf(r.trace, f.key); const tk = ticketOfFlag(r.trace, f.key);
      return h`<div class="judge"><div class="stack" style="gap:4px"><div class="row"><span class="chip mono">${f.id}</span><b>${f.title}</b><span class="small">${taskLink(r.task)}</span></div>
        <p class="small clamp">${cleanExcerpt(f.excerpt)}</p><a class="small" href="#/luot/${r.trace}?f=${f.key}">Mở trong lượt chạy</a>${tk ? h` <a class="small" href="#/phieu?p=${tk.id}">· phiếu ${tk.id}</a>` : ''}</div>
        <div class="seg seg3" role="group" aria-label="Chấm">${Object.entries(JUDGE).map(([k, l]) => h`<button data-act="desk-judge" data-trace="${r.trace}" data-key="${f.key}" data-v="${k}" aria-pressed="${v?.v === k}">${l}</button>`)}</div></div>`; })}</div>
      ${ordered.length > 3 ? h`<div class="step-foot"><button class="quiet-act" data-act="eng-more">${S.engReviewAll ? 'Thu gọn (hiện 3 mục)' : `Hiện tất cả (${ordered.length} mục)`}</button></div>` : ''}`
      : h`<p class="empty">Chưa có lượt nào có log cho bài ngành của bạn. Khi có, giả định của agent hiện ở đây để chấm.</p>`}</section>`;
}
actions['eng-more'] = () => { S.engReviewAll = !S.engReviewAll; render(); };
actions['desk-judge'] = async (t) => {
  const run = S.d.runs.find((r) => r.trace === t.dataset.trace); const f = run.flags.find((x) => x.key === t.dataset.key);
  const v = verdictOf(run.trace, f.key)?.v === t.dataset.v ? '' : t.dataset.v;
  await api('/api/verdict', { trace: run.trace, key: f.key, v, task: run.task });
  await refresh();
  if (v === 'sai' && !ticketOfFlag(run.trace, f.key)) {
    newTicketDialog({ title: `${f.title} · ${run.task}`, code: f.id, cls: f.cls, sev: f.sev, trace: run.trace, key: f.key, task: run.task, disc: taskOf(run.task)?.disc || '',
      step: f.step ?? null, excerpt: f.excerpt, owner: ownerFor(f.cls, run.task), note: 'Kỹ sư chấm sai: ' }, 'Agent làm sai chỗ này. Mở phiếu để có người sửa.');
  } else toast(v ? `Đã chấm: ${JUDGE[v].toLowerCase()}` : 'Đã bỏ chấm');
};
function myNotes() {
  const mineD = Object.entries(OWNER_OF).filter(([, u]) => u === S.as).map(([d]) => d);
  const discs = S.as === 'hoc' ? ['G'] : mineD;
  const notes = S.d.notes.filter((n) => discs.includes(n.disc) && n.type !== 'lessons');
  if (!notes.length) return '';
  const opened = (n) => S.d.runs.filter((r) => r.opened.includes(n) || r.pushed.includes(n)).length;
  return h`<section class="card stack"><h2>Note tôi giữ · ${notes.length}</h2>
    <p class="small muted">Chữ trên ngân sách, và số lượt có log mà agent nhận hay mở note đó (trên ${S.d.runs.length} lượt).</p>
    <ul class="nlist" style="max-height:360px;padding:0">${notes.map((n) => h`<li><div class="lrow flat"><div><div class="mono small">${n.name}</div>${meter(n.words, n.limit)}</div><span class="small muted">${n.words}/${n.limit} · ${opened(n.name)} lượt</span></div></li>`)}</ul></section>`;
}

// ---------- Phương ----------
function unticketed(classes) {
  const out = {};
  for (const r of S.d.runs) for (const f of r.flags) {
    if (!classes.includes(f.cls) || ticketOfFlag(r.trace, f.key)) continue;
    (out[f.id] ||= { id: f.id, cls: f.cls, title: f.title, n: 0, runs: new Set(), first: { trace: r.trace, key: f.key } });
    out[f.id].n++; out[f.id].runs.add(r.task);
  }
  return Object.values(out).sort((a, b) => b.n - a.n);
}
function flagGroups(title, classes, hint) {
  const groups = unticketed(classes);
  const tks = S.d.state.tickets.filter((t) => classes.includes(t.cls) && t.status !== 'dong');
  return h`<section class="card stack"><h2>${title}</h2><p class="small muted">${hint}</p>
    ${groups.length ? h`<div class="list-rows">${groups.map((g) => h`<a class="lrow" href="#/luot/${g.first.trace}?f=${g.first.key}"><div><div class="row"><span class="chip mono">${g.id}</span>${g.title}</div>
      <div class="sub">${g.n} lần ở ${g.runs.size} lượt (${[...g.runs].join(', ')}) · chưa có phiếu</div></div>${clsChip(g.cls)}</a>`)}</div>` : h`<p class="small ok-line">Mọi cờ đã có phiếu.</p>`}
    ${tks.length ? h`<p class="small"><a href="#/phieu?tab=mo">${tks.length} phiếu đang mở hay chờ đo</a></p>` : ''}</section>`;
}
const toolFlags = () => flagGroups('Cờ công cụ và nhịp chưa có phiếu', ['cong_cu', 'nhip', 'ket_thuc', 'code_agent'], 'Gom theo mã cờ trên mọi lượt có log. Bấm để mở cờ đầu tiên rồi tạo phiếu.');
function routing() {
  if (!S.routes) { S.routes = { loading: true }; api('/api/routes').then((r) => { S.routes = r; render(); }).catch((e) => { S.routes = { error: e.message }; render(); }); }
  const R = S.routes.loading || S.routes.error ? null : S.routes;
  if (!R) return h`<section class="card stack"><h2>Định tuyến note</h2><p class="small muted">${S.routes.error || 'Đang ghép prompt cho 29 bài…'}</p></section>`;
  const off = R.matrix.filter((m) => !m.routeOk).length;
  const weak = R.matrix.filter((m) => m.picked[1] && m.hits[m.picked[1]] < 0.3 * m.hits[m.picked[0]]);
  const never = R.lint.filter((n) => n.type === 'ref' && !n.opened).length;
  const dup = R.lint.filter((n) => n.overlaps.length).length;
  return h`<section class="card stack"><h2>Định tuyến note</h2>
    <ul class="facts-list"><li><b class="${off ? 'tag-bad' : 'tag-ok'}">${off}</b> bài harness chọn lệch ngành</li>
      <li><b class="${weak.length ? 'tag-warn' : ''}">${weak.length}</b> bài có ngành thứ hai yếu: ${weak.slice(0, 4).map((m) => m.task).join(', ')}${weak.length > 4 ? '…' : ''}</li>
      <li><b>${never}</b> note tham khảo agent chưa mở lần nào (${R.runsCount} lượt có log)</li>
      <li><b>${dup}</b> note có dòng "Use when" gần trùng note khác</li></ul></section>`;
}
function harnessTodo() {
  const can = ['phuong', 'chau'].includes(S.as);
  const t = S.d.state.harnessTodo;
  return h`<section class="card stack"><h2>4 việc sửa harness</h2><p class="small muted">Theo WORKSPACE.md mục 4. Xong việc số 1 thì harness ghép file bài học vào prompt.</p>
    <div class="checks5">${HARNESS_TODO.map((x, i) => h`<label><input type="checkbox" data-chg="hx-todo" data-n="${i + 1}" ${t[i + 1]?.done ? 'checked' : ''} ${can ? '' : 'disabled'}> ${i + 1} · ${x}${t[i + 1]?.done ? h` <span class="small muted">(${who(t[i + 1].by)}, ${ago(t[i + 1].at)})</span>` : ''}</label>`)}</div>
    ${can ? '' : h`<p class="small muted">Chỉ Phương hay Châu đánh dấu.</p>`}</section>`;
}
changes['hx-todo'] = async (el) => { await api('/api/harness-todo', { n: Number(el.dataset.n), done: el.checked }); toast(el.checked ? 'Đã đánh dấu xong' : 'Đã mở lại'); await refresh(); };

// ---------- Học ----------
function machineCard() {
  const m = S.machine;
  const last = S.d.scores[0];
  const recent = S.d.scores.slice(0, 10);
  return h`<section class="card stack"><h2>Máy chạy bài</h2>
    ${m?.loading ? h`<p class="small muted">Đang hỏi WSL…</p>` : m ? h`<div class="row"><span class="dot ${m.ok ? (m.alive ? 'ok' : 'bad') : 'warn'}"></span><b>${m.ok ? (m.alive ? 'Hàng đợi đang chạy (ALIVE)' : 'Hàng đợi đã dừng (DEAD)') : 'Không đọc được'}</b><span class="small muted">${when(m.at)}</span></div>
      ${m.last ? h`<pre class="log">${m.last}</pre>` : ''}${m.error ? h`<p class="small tag-bad">${m.error}</p>` : ''}`
      : h`<p class="small muted">Bấm "Kiểm máy chạy bài" để đọc dòng cuối log hàng đợi và xem nó còn sống không (tools/queue_alive.sh, chỉ đọc).</p>`}
    <dl class="kv"><dt>Lượt mới nhất</dt><dd>${last ? h`${taskLink(last.task)} · ${when(last.date)}` : '—'}</dd>
      <dt>10 lượt gần nhất</dt><dd>${recent.filter((r) => !r.valid).length} không hợp lệ · ${recent.filter((r) => /quota/i.test(r.status)).length} vì hạn mức</dd></dl></section>`;
}
actions.machine = async () => {
  S.machine = { loading: true }; render();
  try { S.machine = (await api('/api/machine', {})).machine; } catch (e) { S.machine = { ok: false, error: e.message, at: new Date().toISOString() }; }
  render();
};
const infraFlags = () => flagGroups('Cờ hạ tầng chưa có phiếu', ['ha_tang'], 'Hết hạn mức, lỗi model hay mạng, hết bộ nhớ. Lượt có cờ đỏ ở đây không hợp lệ.');
function recentRuns() {
  return h`<section class="card stack wide"><div class="row" style="justify-content:space-between"><h2>Lượt gần đây</h2><a class="small" href="#/luot">Mọi lượt</a></div>
    <div style="overflow-x:auto"><table class="tbl"><tr><th>Bài</th><th>Lúc</th><th>Harness</th><th class="num">Phút</th><th class="num">Điểm</th><th>Trạng thái</th></tr>
      ${S.d.scores.slice(0, 8).map((r) => h`<tr><td>${taskLink(r.task)}</td><td>${when(r.date)}</td><td class="mono small">${r.harness}</td><td class="num">${r.minutes}</td><td class="num">${scoreHtml(r.score, r.valid)}</td><td class="small muted">${String(r.status || '').slice(0, 40)}</td></tr>`)}</table></div>
    <div class="row small"><span class="muted">Nhập lượt mới vào web: chạy trong WSL</span><code>bash tools/digest_recent.sh</code><button class="btn sm" data-act="copy-digest">Chép lệnh</button></div></section>`;
}
actions['copy-digest'] = () => copy('bash tools/digest_recent.sh', 'Đã chép lệnh. Chạy trong WSL ở thư mục dự án hackathon.');
function testQueue() {
  const reqs = S.d.state.requests.filter((r) => r.status === 'cho_bat').slice().reverse();
  const res = S.d.state.files.filter((f) => f.target === 'harness' && f.status !== 'tra_lai');
  const mb = res.reduce((s, f) => s + f.size, 0) / 1048576;
  let t = Date.now();
  return h`<section class="card stack"><h2>Hàng chạy thử · ${reqs.length}</h2>
    ${reqs.length ? h`<ol class="small">${reqs.map((r) => { t += r.tasks.length * 50 * 60e3; return h`<li>${r.tasks.join(', ')} · ${who(r.by)} · dự kiến xong khoảng ${when(new Date(t).toISOString())}</li>`; })}</ol>
      <p class="small muted">Ước 50 phút mỗi bài, chạy sau bài hiện tại của hàng đợi chính, không song song bài 8–12 GB (L31).</p>` : h`<p class="small muted">Không có yêu cầu chạy thử nào.</p>`}
    <span class="small"><b>Ngân sách tài nguyên vào harness</b></span>
    <div class="row small"><span>${res.length}/${S.d.limits.resCount} tệp</span>${meter(res.length, S.d.limits.resCount)}<span>${mb.toFixed(2)}/${S.d.limits.resTotal / 1048576} MB</span>${meter(mb, S.d.limits.resTotal / 1048576)}</div></section>`;
}
actions['flow-toggle'] = () => { localStorage.setItem('ws.flowMini', localStorage.getItem('ws.flowMini') !== '0' ? '0' : '1'); render(); };

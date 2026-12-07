// Bàn của tôi: one desk per role (docs/REDESIGN.md §3). Everyone sees their next steps and the team's activity;
// Châu reviews, Phương watches routing and tool flags, Học watches the run machine, Tuấn and Hưng judge the agent's
// engineering calls on their own tasks.
import { S, h, raw, api, toast, refresh, render, copy, PEOPLE, DISC, OWNER_OF, STATUS, NEXT, TSTATUS, JUDGE, VERDICT, HARNESS_TODO, who, when, ago, scoreHtml,
  allItems, testsOf, taskOf, myTaskDiscs, bestRecent, runInfo, verdictOf, ticketOfFlag, flagMeta, clsChip, st, meter, actions, changes,
  unreadMentions, hrefOfItem, labelOfItem } from './core.js';
import { newTicketDialog, ownerFor } from './runs.js';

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
  const cols = role === 'review' ? [reviewQueue(), myWork(), stuck(), engReview(), engTasks(), coverageCard(), activity()]
    : role === 'harness' ? [myWork(), toolFlags(), routing(), harnessTodo(), myNotes(), activity()]
      : role === 'infra' ? [machineCard(), myWork(), infraFlags(), recentRuns(), testQueue(), myNotes(), activity()]
        : [myWork(), coverageCard(), engReview(), engTasks(), myNotes(), activity()];
  return h`${head}${flowStrip()}<div class="desk">${mentionsCard()}${cols}</div>`;
}
function header(me, role) {
  const mineOpen = myItems().length + myTickets().length;
  const waiting = allItems().filter((x) => x.status === 'cho_duyet');
  const primary = role === 'review' && waiting.length ? h`<button class="btn primary" data-flow="review:${waiting[0].type}:${waiting[0].id}">Duyệt mục đầu tiên</button>`
    : role === 'harness' ? h`<a class="btn primary" href="#/agent?tab=ma-tran">Xem ma trận định tuyến</a>`
      : role === 'infra' ? h`<button class="btn primary" data-act="machine">Kiểm máy chạy bài</button>`
        : h`<a class="btn primary" href="#/bai-hoc/moi">Viết bài học</a>`;
  const second = role === 'review' || role === 'eng' ? h`<a class="btn" href="#/don">Đơn sửa</a>` : h`<a class="btn" href="#/don">Đơn sửa</a>`;
  return h`<div class="ph"><div><h1 tabindex="-1">Chào ${me.name}</h1><p>${me.line}. ${mineOpen ? `${mineOpen} việc đang mở.` : 'Không có việc nào đang mở.'}</p></div><div class="row">${second}${primary}</div></div>`;
}
// The shared loop, always visible: where errors come from and where knowledge goes.
function flowStrip() {
  // Compact by choice (kept per browser): the loop stays visible as one line instead of being hidden.
  if (localStorage.getItem('ws.flowMini') === '1') {
    return h`<section class="card how-mini"><span><b>Vòng sửa lỗi:</b> Thấy lỗi → Tạo đơn sửa / Viết → Thử → Duyệt → Vào harness → Đo lại</span><button class="btn sm" data-act="flow-toggle">Hiện chi tiết</button></section>`;
  }
  return h`<section class="card how"><div class="how-i"><div class="how-head"><b>Vòng sửa lỗi của đội</b><button class="btn sm" data-act="flow-toggle">Thu gọn</button></div><span class="small muted">Mọi đơn sửa, bài học, tài nguyên đi cùng một đường.</span></div>
    <ol class="how-s how6"><li><b>Thấy lỗi</b><span>Cờ lỗi trong <a href="#/luot">Lượt chạy</a> thành phiếu.</span></li><li><b>Tạo đơn</b><span>Sửa Note/Bài học tạo <a href="#/don">Đơn sửa</a> riêng, không đè nhau.</span></li>
    <li><b>Thử</b><span><a href="#/agent">Agent thấy gì</a>, hỏi thử, chạy thử.</span></li><li><b>Duyệt</b><span>Châu xem Trước ↔ Sau, ghép an toàn.</span></li>
    <li><b>Vào harness</b><span>Xuất bản phiên bản kiến thức.</span></li><li><b>Đo lại</b><span><a href="#/do">So sánh phiên bản</a>; phiếu chờ đo, điểm lên thì đóng.</span></li></ol></section>`;
}
const myItems = () => allItems().filter((x) => x.by === S.as && !['trong_harness', 'da_gop'].includes(x.status) && !(x.type === 'lesson' && x.seed && x.by !== S.as));
// #5: someone wrote @me on a ticket, lesson or note; opening the item marks it read.
function mentionsCard() {
  const list = unreadMentions();
  if (!list.length) return '';
  return h`<section class="card stack wide attn-card"><h2>Nhắc tên bạn · ${list.length}</h2>
    <div class="list-rows">${list.slice().reverse().map((c) => h`<a class="lrow attn" href="${hrefOfItem(c.type, c.item)}"><div><div><b>${who(c.by)}</b> nhắc bạn ở ${labelOfItem(c.type, c.item)}</div><div class="sub clamp">${c.text}</div></div><span class="small muted">${ago(c.at)}</span></a>`)}</div></section>`;
}
const myTickets = () => S.d.state.tickets.filter((t) => t.owner === S.as && ['mo', 'dang_sua'].includes(t.status));

function myWork() {
  const items = myItems().sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const tks = myTickets();
  const rows = [
    ...items.filter((x) => x.status === 'tra_lai').map(itemRow),
    ...tks.map((t) => h`<a class="lrow" href="#/phieu?p=${t.id}"><div><div>${t.id} · ${t.title}</div><div class="sub">Phiếu lỗi · ${t.task || 'chung'} · <b>${t.status === 'mo' ? 'Nhận việc, viết bài học hay sửa' : 'Đang sửa: gắn bài học hay ghi cách sửa'}</b></div></div><span class="st ${t.status === 'mo' ? 'tra_lai' : 'dang_thu'}">${TSTATUS[t.status]}</span></a>`),
    ...items.filter((x) => x.status !== 'tra_lai').map(itemRow),
  ];
  return h`<section class="card stack"><h2>Việc của tôi · ${rows.length}</h2>
    <div class="quick-bar"><a class="btn sm" href="#/bai-hoc/moi">+ Bài học</a><a class="btn sm" href="#/don?moi=1">+ Đơn sửa Note</a><a class="btn sm" href="#/tai-lieu">+ Tải tài liệu</a><a class="btn sm" href="#/luot">Xem lượt chạy</a></div>
    ${rows.length ? h`<div class="list-rows">${rows}</div>` : h`<div class="empty"><p>Không có việc nào. Mở <a href="#/luot">Lượt chạy</a> xem agent sai ở đâu, hoặc tạo đơn sửa / viết bài học ở các nút trên.</p></div>`}</section>`;
}
function itemRow(x) {
  const n = testsOf(x.type, x.id).length;
  return h`<a class="lrow" href="${x.href}"><div><div>${x.title}</div><div class="sub">${x.kind} · ${DISC[x.disc]} · <b>${NEXT[x.status]}</b>${x.status === 'dang_thu' ? ` · ${n} bằng chứng thử` : ''}${x.status === 'tra_lai' && x.review?.comment ? ` · Châu: ${x.review.comment}` : ''}</div></div>${st(x.status)}</a>`;
}

// ---------- Châu ----------
function reviewQueue() {
  const list = allItems().filter((x) => x.status === 'cho_duyet');
  const reqs = S.d.state.requests.filter((r) => r.status === 'cho_bat');
  const approved = allItems().filter((x) => x.status === 'da_duyet').length;
  return h`<section class="card stack wide"><div class="row" style="justify-content:space-between"><h2>Chờ anh duyệt · ${list.length}</h2>
      <div class="row small">${reqs.length ? h`<a href="#/thu?tab=chay">${reqs.length} yêu cầu chạy thử chờ bật</a> · ` : ''}<a href="#/thu?tab=xuat-ban">${approved} mục đã duyệt chờ xuất bản (phiên bản ${S.d.state.published.version + 1})</a></div></div>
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
    <div class="cov">${Object.entries(cov).map(([k, c]) => h`<a class="r ${mineD.includes(k) ? 'me' : ''}" href="#/bai-hoc/moi?disc=${k}" title="Viết bài học cho ${DISC[k]}"><span>${DISC[k]}${k === 'M' ? ' + Phòng cháy' : ''}<br><span class="small muted">${c.hidden} bài ẩn · ${c.lessons} bài học · ${c.resources} tài nguyên</span></span>
      <div class="bar ${low.includes(k) ? 'low' : ''}"><span style="width:${Math.round((100 * c.perTask) / max)}%"></span></div><span class="n">${fmt(c.perTask)}</span></a>`)}</div></section>`;
}
function activity() {
  const list = S.d.state.activity.slice(0, 12);
  return h`<section class="card stack"><h2>Hoạt động của đội</h2>
    ${list.length ? h`<ul class="act">${list.map((a) => h`<li><span><b>${who(a.by)}</b> ${a.href ? h`<a href="${a.href}">${a.what}</a>` : a.what}</span><span class="small muted">${ago(a.at)}</span></li>`)}</ul>`
      : h`<p class="small muted">Chưa có hoạt động nào từ khi có bản sửa này.</p>`}</section>`;
}

// ---------- engineers (Tuấn, Hưng; Châu for Điện) ----------
function myRuns() { const d = myTaskDiscs(); return S.d.runs.filter((r) => d.includes(taskOf(r.task)?.disc)); }
function engTasks() {
  const d = myTaskDiscs();
  if (!d.length) return '';
  const tasks = S.d.tasks.filter((t) => d.includes(t.disc));
  return h`<section class="card stack wide"><h2>Bài ngành của tôi · ${tasks.length}</h2>
    <div style="overflow-x:auto"><table class="tbl"><tr><th>Bài</th><th>Ngành</th><th class="num">Điểm mới nhất</th><th class="num">Lượt</th><th>Log</th><th>Cần kỹ sư xem</th></tr>
      ${tasks.map((t) => { const b = bestRecent(t.id); const run = runInfo(t.id); const rev = run ? run.flags.filter((f) => f.cls === 'ky_su') : []; const left = rev.filter((f) => !verdictOf(run.trace, f.key)).length;
        return h`<tr><td><a class="mono" href="#/agent?tab=bai&task=${t.id}" title="Agent thấy gì ở bài này">${t.id}</a></td><td>${DISC[t.disc]}</td><td class="num">${b.latest ? h`${scoreHtml(b.latest.score, b.latest.valid)}${/^harness/.test(b.latest.status) ? h` <span class="small tag-bad">lỗi harness</span>` : ''}` : h`<span class="muted">chưa chạy</span>`}</td>
          <td class="num">${b.count || ''}</td><td>${run ? h`<a href="#/luot/${run.trace}">mở</a>` : h`<span class="small muted">chưa có</span>`}</td>
          <td>${rev.length ? h`<span class="${left ? 'tag-warn' : 'tag-ok'}">${left ? `${left}/${rev.length} chưa chấm` : 'đã chấm hết'}</span>` : ''}</td></tr>`; })}</table></div></section>`;
}
function engReview() {
  const items = myRuns().flatMap((r) => r.flags.filter((f) => f.cls === 'ky_su').map((f) => ({ r, f })));
  const left = items.filter(({ r, f }) => !verdictOf(r.trace, f.key));
  const show = [...left, ...items.filter((x) => !left.includes(x))].slice(0, 8);
  return h`<section class="card stack wide"><div class="row" style="justify-content:space-between"><h2>Cần kỹ sư xem · ${left.length} chưa chấm</h2><span class="small muted">Giả định và lựa chọn tài liệu agent ghi lại. Chỉ người ngành biết đúng hay sai.</span></div>
    ${show.length ? h`<div class="list-rows">${show.map(({ r, f }) => { const v = verdictOf(r.trace, f.key); const tk = ticketOfFlag(r.trace, f.key);
      return h`<div class="judge"><div class="stack" style="gap:4px"><div class="row"><span class="chip mono">${f.id}</span><b>${f.title}</b><span class="small muted">${r.task}</span></div>
        <p class="small clamp">${cleanExcerpt(f.excerpt)}</p><a class="small" href="#/luot/${r.trace}?f=${f.key}">Mở trong lượt chạy</a>${tk ? h` <a class="small" href="#/phieu?p=${tk.id}">· phiếu ${tk.id}</a>` : ''}</div>
        <div class="seg seg3" role="group" aria-label="Chấm">${Object.entries(JUDGE).map(([k, l]) => h`<button data-act="desk-judge" data-trace="${r.trace}" data-key="${f.key}" data-v="${k}" aria-pressed="${v?.v === k}">${l}</button>`)}</div></div>`; })}</div>`
      : h`<p class="empty">Chưa có lượt nào có log cho bài ngành của bạn. Khi có, giả định của agent hiện ở đây để chấm.</p>`}</section>`;
}
actions['desk-judge'] = async (t) => {
  const run = S.d.runs.find((r) => r.trace === t.dataset.trace); const f = run.flags.find((x) => x.key === t.dataset.key);
  const v = verdictOf(run.trace, f.key)?.v === t.dataset.v ? '' : t.dataset.v;
  await api('/api/verdict', { trace: run.trace, key: f.key, v, task: run.task });
  await refresh();
  if (v === 'sai' && !ticketOfFlag(run.trace, f.key)) {
    newTicketDialog({ title: `${f.title} · ${run.task}`, code: f.id, cls: f.cls, sev: f.sev, trace: run.trace, key: f.key, task: run.task, disc: taskOf(run.task)?.disc || '',
      step: f.step ?? null, excerpt: f.excerpt, owner: ownerFor(f.cls, run.task), note: 'Kỹ sư chấm sai: ' }, 'Agent làm sai chỗ này. Mở phiếu để có bài học hay note sửa.');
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
    <ul class="nlist" style="max-height:360px;padding:0">${notes.map((n) => h`<li><a class="lrow flat" href="#/skill/${n.name}"><div><div class="mono small">${n.name}</div>${meter(n.words, n.limit)}</div><span class="small muted">${n.words}/${n.limit} · ${opened(n.name)} lượt</span></a></li>`)}</ul></section>`;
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
      <li><b>${dup}</b> note có dòng "Use when" gần trùng note khác</li></ul>
    <div class="row"><a class="btn" href="#/agent?tab=ma-tran">Ma trận 29 bài</a><a class="btn" href="#/agent?tab=danh-muc">Danh mục note</a></div></section>`;
}
function harnessTodo() {
  const can = ['phuong', 'chau'].includes(S.as);
  const t = S.d.state.harnessTodo;
  return h`<section class="card stack"><h2>4 việc sửa harness</h2><p class="small muted">Theo WORKSPACE.md mục 4. Xong việc số 1 thì trang Agent thấy gì ghép file bài học vào prompt.</p>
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
    <dl class="kv"><dt>Lượt mới nhất</dt><dd>${last ? h`<span class="mono">${last.task}</span> · ${when(last.date)}` : '—'}</dd>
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
      ${S.d.scores.slice(0, 8).map((r) => h`<tr><td class="mono">${r.task}</td><td>${when(r.date)}</td><td class="mono small">${r.harness}</td><td class="num">${r.minutes}</td><td class="num">${scoreHtml(r.score, r.valid)}</td><td class="small muted">${String(r.status || '').slice(0, 40)}</td></tr>`)}</table></div>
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
actions['flow-toggle'] = () => { localStorage.setItem('ws.flowMini', localStorage.getItem('ws.flowMini') === '1' ? '0' : '1'); render(); };

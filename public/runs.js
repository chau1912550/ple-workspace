// Lượt chạy (run room: what the agent did, which notes it used, its flags) and Phiếu lỗi (each flag gets one fixer).
// Data: run_digest.py digests and results summaries through server.mjs. Never grader output.
import { S, $, h, raw, api, toast, refresh, render, openDialog, DISC, PEOPLE, OWNER_OF, TSTATUS, JUDGE, who, when, ago, scoreHtml, taskOf, myTaskDiscs,
  flagMeta, clsName, clsChip, verdictOf, ticketOfFlag, actions, changes, md, itemOf, st, later, commentsHtml, sendComment, insertMention, allItems } from './core.js';
import { viewCompare } from './compare.js';

const CLS_ORDER = ['ky_su', 'ha_tang', 'cong_cu', 'nhip', 'ket_thuc', 'code_agent'];
const CLASS_OWNER = { ha_tang: 'hoc', cong_cu: 'phuong', nhip: 'phuong', ket_thuc: 'phuong', code_agent: 'phuong' };
export const ownerFor = (cls, task) => CLASS_OWNER[cls] || OWNER_OF[taskOf(task)?.disc] || 'chau';
const STATUS_LABEL = { nhap: 'nháp', dang_thu: 'đang thử', cho_duyet: 'chờ duyệt', da_duyet: 'đã duyệt', trong_harness: 'trong harness', tra_lai: 'bị trả lại' };
const ENDED = { answered: 'Có câu trả lời', quota: 'Hết hạn mức', no_answer: 'Không có câu trả lời', stalled: 'Bị kẹt' };
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
const fmtN = (n) => (typeof n === 'number' ? n.toLocaleString('vi-VN') : '—');
const digestOf = (task, date) => S.d.runs.find((r) => r.task === task && Math.abs(Date.parse(String(r.started).replace(' ', 'T')) - Date.parse(String(date).replace(' ', 'T'))) < 6 * 60e3);
const loading = (t) => h`<div class="ph"><div><h1 tabindex="-1">Lượt chạy</h1><p>${t}</p></div></div>`;

// ---------- list ----------
export function viewRuns(trace, query) {
  if (trace) return runDetail(trace, query);
  const tab = new URLSearchParams(query).get('tab') || 'luot';
  const tabs = h`<div class="tabs page-tabs" role="tablist" style="margin-bottom:16px">
    <a role="tab" href="#/luot" aria-selected="${tab !== 'so-sanh'}">Danh sách lượt · ${S.d.runs.length}</a>
    <a role="tab" href="#/luot?tab=so-sanh" aria-selected="${tab === 'so-sanh'}">So sánh phiên bản</a>
  </div>`;
  if (tab === 'so-sanh') {
    return h`<div class="ph"><div><h1 tabindex="-1">Lượt chạy</h1><p>Đối chiếu điểm giữa hai mốc trên cả ${S.d.tasks.length} bài dev để biết bản sửa giúp tăng hay tụt điểm.</p></div>
      <button class="btn primary" data-act="cmp-copy">Chép bảng so sánh</button></div>${tabs}${viewCompare(true)}`;
  }
  const f = S.runsFilter; const myD = myTaskDiscs();
  const keep = (task) => { const t = taskOf(task); return (!f.disc || t?.disc === f.disc) && (!f.mine || myD.includes(t?.disc)); };
  const runs = S.d.runs.filter((r) => keep(r.task));
  const scores = S.d.scores.filter((r) => keep(r.task));
  return h`<div class="ph"><div><h1 tabindex="-1">Lượt chạy</h1><p>Agent đã làm gì trong từng lượt: bước nào, mở note nào, sai ở đâu. Bấm một cờ lỗi để mở phiếu cho đúng người sửa.</p></div></div>
  ${tabs}
  <div class="row" style="margin-bottom:16px"><select data-chg="runs-disc" aria-label="Lọc theo ngành"><option value="">Mọi ngành</option>${['E', 'M', 'C', 'S'].map((k) => h`<option value="${k}" ${f.disc === k ? 'selected' : ''}>${DISC[k]}</option>`)}</select>
    ${myD.length ? h`<label class="row small"><input type="checkbox" data-chg="runs-mine" ${f.mine ? 'checked' : ''}> Bài ngành của tôi</label>` : ''}</div>
  <section class="stack"><h2>Lượt có log tóm tắt · ${runs.length}</h2>
    ${runs.length ? h`<div class="runs">${runs.map(runCard)}</div>` : h`<p class="empty">Chưa có lượt nào có log tóm tắt cho bộ lọc này. Học tạo bằng <span class="mono">tools/digest_recent.sh</span> trên máy chạy bài.</p>`}
  </section>
  <section class="card stack" style="margin-top:24px"><div class="row" style="justify-content:space-between"><h2>Mọi lượt có điểm · ${scores.length}</h2><span class="small muted">* lượt không hợp lệ (hết hạn mức, lỗi máy): không dùng để so điểm</span></div>
    <div style="overflow-x:auto"><table class="tbl"><tr><th>Bài</th><th>Ngành</th><th>Lúc</th><th>Harness</th><th class="num">Phút</th><th class="num">Điểm</th><th>Trạng thái</th><th>Log</th></tr>
      ${scores.map((r) => { const d = digestOf(r.task, r.date); return h`<tr><td class="mono">${r.task}</td><td>${DISC[taskOf(r.task)?.disc] || '—'}</td><td>${when(r.date)}</td><td class="mono small">${r.harness}</td>
        <td class="num">${r.minutes}</td><td class="num">${scoreHtml(r.score, r.valid)}</td><td class="small muted">${String(r.status || '').slice(0, 48)}</td>
        <td>${d ? h`<a href="#/luot/${d.trace}">Mở</a>` : h`<span class="small muted">chưa có</span>`}</td></tr>`; })}</table></div>
  </section>`;
}
function runCard(r) {
  const review = r.flags.filter((x) => x.cls === 'ky_su');
  const judged = review.filter((x) => verdictOf(r.trace, x.key)).length;
  const tks = S.d.state.tickets.filter((t) => t.trace === r.trace).length;
  const ec = S.d.state.engChecks[r.trace];
  return h`<a class="run" href="#/luot/${r.trace}"><div><div class="t">${r.task}</div>
      <div class="meta">${DISC[taskOf(r.task)?.disc] || ''} · ${when(r.started)} · ${r.model} (${r.effort}) · ${r.minutes}/${r.limit} phút · ${r.rounds} vòng · ${ENDED[r.ended] || r.ended}</div></div>
    <div>${scoreHtml(r.score, r.valid !== false)}</div>
    <div class="counts">${CLS_ORDER.filter((c) => r.classes[c]).map((c) => clsChip(c, r.classes[c]))}
      ${review.length ? h`<span class="chip">Kỹ sư đã chấm ${judged}/${review.length}</span>` : ''}${tks ? h`<span class="chip">${tks} phiếu lỗi</span>` : ''}
      ${ec?.rows.length ? h`<span class="chip">Đối chiếu kỹ sư ${ec.rows.length} hạng mục${ec.rows.some((x) => x.ok === 'sai') ? `, ${ec.rows.filter((x) => x.ok === 'sai').length} sai` : ''}</span>` : ''}</div></a>`;
}

// ---------- one run ----------
function runDetail(trace, query) {
  const c = S.runCache[trace];
  if (!c) {
    S.runCache[trace] = { loading: true };
    api(`/api/run/${trace}`).then((r) => { S.runCache[trace] = r; render(); }).catch((e) => { S.runCache[trace] = { error: e.message }; render(); });
    return loading('Đang đọc bản tóm tắt log…');
  }
  if (c.loading) return loading('Đang đọc bản tóm tắt log…');
  if (c.error) return h`${loading(`Không đọc được lượt này: ${c.error}`)}<a class="btn" href="#/luot">Về danh sách lượt</a>`;
  const r = c.run; const v = S.runView;
  if (v.trace !== trace || v.query !== query) {
    const f = new URLSearchParams(query).get('f');
    if (v.trace !== trace) Object.assign(v, { tab: 'tl', round: '', kind: '', flagged: false, open: null, flag: '', wide: null });
    if (f) Object.assign(v, { flag: f, tab: 'tl', scroll: true, wide: null });
    const tq = new URLSearchParams(query).get('tab'); if (tq) { v.tab = tq; v.wide = null; }
    v.trace = trace; v.query = query;
  }
  const wide = v.wide !== null && v.wide !== undefined ? v.wide : v.tab === 'dc';
  const t = taskOf(r.task);
  const flag = r.flags.find((x) => x.key === v.flag);
  const total = S.d.notes.length;
  const tks = S.d.state.tickets.filter((x) => x.trace === trace);
  if (v.scroll) setTimeout(() => { $('.tl li.sel')?.scrollIntoView({ block: 'center' }); v.scroll = false; }, 0);
  return h`<div class="reader">
  <div class="rhead"><div class="stack" style="gap:4px"><div class="row"><a class="small" href="#/luot">Mọi lượt</a><span class="muted">/</span><h1 tabindex="-1" class="mono" style="font-size:20px">${r.task}</h1>
      ${t ? h`<span class="chip">${DISC[t.disc]}</span><span class="chip">${t.grading}</span>` : ''}</div>
    <div class="facts"><span>Bắt đầu <b>${when(r.started)}</b></span><span>Model <b>${r.model}</b> (${r.effort})</span><span>Phút <b>${r.minutes_used}</b>/${r.minutes_limit}</span>
      <span>Vòng <b>${r.rounds.length}</b></span><span>Bước <b>${fmtN(r.tool_calls)}</b></span><span>Token <b>${fmtN(r.usage?.total_tokens)}</b></span><span>Kết thúc <b>${ENDED[r.ended] || r.ended}</b></span>
      <span>Điểm ${scoreHtml(c.score?.score, c.score?.valid !== false)}</span></div></div>
    <a class="btn" href="#/agent?task=${r.task}">Agent thấy gì ở bài này</a></div>
  <div class="panes ${wide ? 'wide-mid' : ''}">
    <aside class="pane sticky"><div class="pane-h"><h3>Cờ lỗi · ${r.flags.length}</h3></div>
      ${r.flags.length ? h`<ul class="flist">${CLS_ORDER.filter((cl) => r.flags.some((x) => x.class === cl)).map((cl) => h`<li class="fgroup"><span class="cls ${cl}"></span>${clsName(cl)} → ${who(ownerFor(cl, r.task))}</li>
        ${r.flags.filter((x) => x.class === cl).map((x) => { const done = verdictOf(trace, x.key) || ticketOfFlag(trace, x.key); return h`<li><button class="fitem ${done ? 'rated' : ''}" data-act="run-flag" data-key="${x.key}" aria-current="${v.flag === x.key}">
          <span class="dot ${x.sev}"></span><span class="ft">${x.title}</span><span class="fm">${x.step != null ? `Bước #${x.step} · vòng ${x.round}` : 'Trong tin nhắn cuối'}${x.recovered ? ' · agent tự sửa' : ''}</span></button></li>`; })}`)}</ul>`
        : h`<p class="detail small muted">Lượt này không có cờ lỗi.</p>`}
      <p class="detail small muted">✓ = đã chấm hoặc đã có phiếu.</p></aside>
    <section class="pane">${flag ? flagPanel(r, flag) : ''}
      <div class="tabs" role="tablist">${[['tl', `Dòng thời gian · ${r.timeline.length}`], ['nb', `Sổ tay agent · ${Object.keys(r.notebook || {}).length}`], ['fm', 'Tin nhắn cuối'], ['dc', `Đối chiếu kỹ sư · ${S.d.state.engChecks[trace]?.rows.length || 0}`], ['rd', `Vòng · ${r.rounds.length}`]]
        .map(([k, l]) => h`<button role="tab" data-act="run-tab" data-tab="${k}" aria-selected="${v.tab === k}">${l}</button>`)}</div>
      <div class="tabbody">${wide ? h`<div class="row" style="justify-content:flex-end;margin-bottom:8px"><button class="quiet-act" data-act="run-wide">Hiện 2 cột bên (cờ lỗi & note)</button></div>`
        : v.tab === 'dc' ? h`<div class="row" style="justify-content:flex-end;margin-bottom:8px"><button class="quiet-act" data-act="run-wide">Mở rộng bảng</button></div>` : ''}
        ${v.tab === 'nb' ? notebook(r) : v.tab === 'dc' ? engCheck(r) : v.tab === 'fm' ? h`<div class="doc">${raw(md(r.final_message || 'Không có tin nhắn cuối.'))}</div>` : v.tab === 'rd' ? rounds(r) : timeline(r, flag)}</div></section>
    <aside class="pane sticky"><div class="pane-h"><h3>Kiến thức agent dùng</h3></div><div class="detail">
      <div class="stack" style="gap:4px"><span class="small"><b>Đẩy sẵn vào prompt · ${r.notes_pushed.length}</b></span><div class="row">${r.notes_pushed.map((n) => h`<a class="chip" href="#/skill/${n}">${n}</a>`)}</div></div>
      <div class="stack" style="gap:4px"><span class="small"><b>Agent tự mở thêm · ${r.opened.length}</b></span>${r.opened.length ? h`<div class="row">${r.opened.map((n) => h`<a class="chip" href="#/skill/${n}">${n}</a>`)}</div>` : h`<p class="small muted">Không mở note nào trong danh mục.</p>`}</div>
      <p class="small muted">${Math.max(0, total - r.notes_pushed.length - r.opened.length)}/${total} note còn lại agent chỉ thấy dòng danh mục và không mở. Note của bạn không được mở? Sửa dòng "Use when" cho giống chữ đề hay dùng.</p>
      <a class="small" href="#/agent?task=${r.task}">Xem prompt ghép của bài này</a>
      ${(r.images || []).length ? h`<p class="small muted">Agent dựng ${r.images.length} ảnh trong lượt này.</p>` : ''}</div>
      <div class="pane-h"><h3>Phiếu lỗi từ lượt này · ${tks.length}</h3></div><div class="detail">${tks.length ? h`<div class="list-rows">${tks.map((x) => h`<a class="lrow flat" href="#/phieu?p=${x.id}"><div>${x.id} · ${x.title}<div class="sub">${who(x.owner)} · ${TSTATUS[x.status]}</div></div></a>`)}</div>` : h`<p class="small muted">Chưa có phiếu nào. Chọn một cờ ở cột trái rồi bấm Tạo phiếu lỗi.</p>`}</div>
    </aside>
  </div></div>`;
}
function flagPanel(r, x) {
  const m = flagMeta(x.id); const tk = ticketOfFlag(r.trace, x.key); const vd = verdictOf(r.trace, x.key);
  const owner = ownerFor(x.class, r.task);
  return h`<div class="detail flagbox"><div class="row" style="justify-content:space-between"><div class="row"><span class="dot ${x.sev}"></span><b>${x.title}</b><span class="chip mono">${x.id}</span>${clsChip(x.class)}</div>
      <button class="btn sm" data-act="run-flag" data-key="">Bỏ chọn</button></div>
    <dl class="kv"><dt>Nghĩa là</dt><dd>${m.means}</dd><dt>Nên làm</dt><dd>${m.do}</dd><dt>Người sửa</dt><dd>${who(owner)}</dd>
      <dt>Ở đâu</dt><dd>${x.step != null ? `Bước #${x.step}, vòng ${x.round}` : 'Tin nhắn cuối của agent'}</dd></dl>
    ${x.excerpt ? h`<pre>${x.excerpt}</pre>` : ''}
    ${x.class === 'ky_su' ? h`<div class="stack" style="gap:6px"><span class="small"><b>Kỹ sư chấm:</b> agent làm vậy có đúng không?</span>
      <div class="seg seg3">${Object.entries(JUDGE).map(([k, l]) => h`<button data-act="flag-judge" data-key="${x.key}" data-v="${k}" aria-pressed="${vd?.v === k}">${l}</button>`)}</div>
      ${vd ? h`<span class="small muted">${who(vd.by)} chấm ${JUDGE[vd.v].toLowerCase()} · ${ago(vd.at)}</span>` : ''}</div>` : ''}
    <div class="row">${tk ? h`<a class="btn" href="#/phieu?p=${tk.id}">Phiếu ${tk.id} · ${TSTATUS[tk.status]}</a>`
      : h`<button class="btn primary" data-act="flag-ticket" data-key="${x.key}">Tạo phiếu lỗi</button>`}
      ${x.class === 'ky_su' || x.class === 'cong_cu' ? h`<button class="btn" data-act="flag-lesson" data-key="${x.key}">Viết bài học từ cờ này</button>` : ''}</div></div>`;
}
function timeline(r, flag) {
  const v = S.runView;
  const rounds = [...new Set(r.timeline.map((x) => x.round))];
  const kinds = [...new Set(r.timeline.map((x) => x.kind))];
  const list = r.timeline.filter((x) => (v.round === '' || String(x.round) === v.round) && (!v.kind || x.kind === v.kind) && (!v.flagged || x.flags.length));
  const why = Object.fromEntries(r.rounds.map((x) => [x.n, x.why]));
  let last = null;
  const rows = [];
  for (const x of list) {
    if (x.round !== last) { rows.push(h`<li class="rnd">Vòng ${x.round}${why[x.round] ? ` · ${why[x.round]}` : ' · lượt đầu'}</li>`); last = x.round; }
    const bad = x.flags.some((c) => flagMeta(c).sev === 'bad') || x.state === 'ERROR';
    const sel = flag && flag.step === x.i;
    rows.push(h`<li class="${x.flags.length ? `flag ${bad ? 'bad' : ''}` : ''} ${sel ? 'sel' : ''}"><button data-act="run-step" data-i="${x.i}" aria-expanded="${v.open === x.i || sel}">
      <span class="at">${clock(x.t)}</span><span class="kind">${x.kind}</span><span class="w" title="${x.what}">${x.what}${x.flags.length ? h` <span class="chip mono">${x.flags.join(' ')}</span>` : ''}</span><span class="s">${x.secs}s</span></button>
      ${(v.open === x.i || sel) && (x.out || x.exit != null) ? h`<pre>${x.exit != null ? `exit ${x.exit}\n` : ''}${x.out || ''}</pre>` : ''}</li>`);
  }
  return h`<div class="row" style="margin-bottom:12px"><select data-chg="run-round" aria-label="Lọc theo vòng"><option value="">Mọi vòng</option>${rounds.map((x) => h`<option value="${x}" ${v.round === String(x) ? 'selected' : ''}>Vòng ${x}</option>`)}</select>
    <select data-chg="run-kind" aria-label="Lọc theo loại bước"><option value="">Mọi loại bước</option>${kinds.map((k) => h`<option value="${k}" ${v.kind === k ? 'selected' : ''}>${k}</option>`)}</select>
    <label class="row small"><input type="checkbox" data-chg="run-flagged" ${v.flagged ? 'checked' : ''}> Chỉ bước có cờ</label><span class="small muted">${list.length} bước · bấm một bước để xem output</span></div>
    <ul class="tl">${rows}</ul>`;
}
function notebook(r) {
  const nb = Object.entries(r.notebook || {});
  if (!nb.length) return h`<p class="muted">Agent không để lại sổ tay trong thư mục làm việc.</p>`;
  return h`<p class="small muted" style="margin-bottom:12px">Sổ tay agent tự viết trong lúc làm (log của agy không có chữ suy nghĩ, nên đây là chỗ dễ đọc nhất: agent hiểu đề thế nào, dùng nguồn nào).</p>
    ${nb.map(([name, text]) => h`<div class="doc"><h4 class="mono">${name}</h4>${raw(md(text))}</div>`)}`;
}
function rounds(r) {
  return h`<table class="tbl"><tr><th>Vòng</th><th>Vì sao</th><th>Trạng thái</th><th class="num">Phút</th><th>Công cụ dùng</th><th class="num">Token</th></tr>
    ${r.rounds.map((x) => h`<tr><td>${x.n}</td><td>${x.why || 'lượt đầu'}</td><td>${x.status}${x.answered ? ' · có trả lời' : ''}${x.stalled ? ' · kẹt' : ''}${x.error ? h`<div class="small tag-bad">${String(x.error).slice(0, 160)}</div>` : ''}</td>
      <td class="num">${Math.round(x.secs / 6) / 10}</td><td class="small mono">${Object.entries(x.tools || {}).map(([k, n]) => `${k.replace(/^mcp_task_/, '')} ${n}`).join(', ')}</td><td class="num">${fmtN(x.usage?.total_tokens)}</td></tr>`)}</table>`;
}
// ---------- Đối chiếu kỹ sư (#4): the engineer recomputes the agent's key numbers; a wrong row opens a ticket ----------
// Catches the errors no flag can see: a confident wrong factor, formula or unit with no "assumption" in the log.
// Reads 120, 0,875, 1.5, 1.200, 1,200, 1 200, 1.234,5 and 1,234.5. With both marks, the last one is the decimal mark.
// With one mark: used twice or more, or one mark followed by exactly 3 digits after 1-3 non-zero leading digits,
// it is a thousands mark (1,200 and 1.200 are 1200); otherwise it is the decimal mark. The cell shows what was read.
function num(x) {
  let t = String(x).trim().replace(/\s/g, '');
  if (!t) return null;
  const c = t.includes(','); const d = t.includes('.');
  if (c && d) { const dec = t.lastIndexOf(',') > t.lastIndexOf('.') ? ',' : '.'; t = t.split(dec === ',' ? '.' : ',').join('').replace(dec, '.'); }
  else if (c || d) {
    const parts = t.split(c ? ',' : '.');
    t = parts.length > 2 || (parts[1].length === 3 && /^-?[1-9]\d{0,2}$/.test(parts[0])) ? parts.join('') : parts.join('.');
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
const TOL = 1; // % difference the web still calls "đúng" when it suggests a result
function gap(r) { const a = num(r.agent); const m = num(r.mine); if (a === null || m === null) return null; return m === 0 ? (a === 0 ? 0 : Infinity) : (Math.abs(a - m) / Math.abs(m)) * 100; }
const gapText = (r) => { const g = gap(r); return g === null ? '' : g === Infinity ? 'khác 0' : `${g < 10 ? g.toFixed(1) : Math.round(g)}%`; };
const vn = (n) => n.toLocaleString('vi-VN', { maximumFractionDigits: 6 });
const gapCell = (r) => { const g = gapText(r); return g ? `${g} · đọc ${vn(num(r.agent))} / ${vn(num(r.mine))}` : ''; };
const engRows = (trace) => (S.engEdit[trace] ||= structuredClone(S.d.state.engChecks[trace]?.rows || []));
function actionCell(trace, r) {
  if (r.ok !== 'sai') return h`<span class="muted">—</span>`;
  const tk = ticketOfFlag(trace, `chk-${r.id}`);
  if (tk) return h`<a href="#/phieu?p=${tk.id}">Phiếu ${tk.id}</a>`;
  const saved = (S.d.state.engChecks[trace]?.rows || []).some((x) => x.id === r.id && x.ok === 'sai');
  return h`<button class="btn sm" data-act="ec-ticket" data-row="${r.id}" ${saved ? '' : raw('disabled title="Đang lưu dòng này"')}>Mở phiếu lỗi</button>`;
}
function engCheck(r) {
  const rows = engRows(r.trace); const saved = S.d.state.engChecks[r.trace];
  const ok = { '': 'Chưa chấm', dung: 'Đúng', sai: 'Sai', chua_ro: 'Chưa rõ' };
  return h`<p class="small muted" style="margin-bottom:12px">Đọc Tin nhắn cuối và Sổ tay agent, tự tính lại những số quan trọng nhất (dòng cho phép, sụt áp, tải, hệ số…). Máy chỉ báo cờ khi agent tự ghi "giả định"; lỗi tính sai mà agent tự tin thì chỉ kỹ sư bắt được. Lệch tới ${TOL}% web gợi ý Đúng, hơn thì gợi ý Sai; bạn đổi được.</p>
    <div style="overflow-x:auto"><table class="tbl ec"><tr><th>Hạng mục</th><th>Agent tính ra</th><th>Kỹ sư tính</th><th>Đơn vị</th><th class="num">Lệch</th><th>Kết quả</th><th>Ghi chú</th><th>Thao tác</th><th><span class="sr">Xóa</span></th></tr>
      ${rows.map((x) => h`<tr data-ecrow="${x.id}">
        <td><input data-inp="ec" data-row="${x.id}" data-f="what" value="${x.what}" placeholder="Ví dụ: dòng cho phép cáp nhánh" aria-label="Hạng mục"></td>
        <td><input data-inp="ec" data-row="${x.id}" data-f="agent" value="${x.agent}" inputmode="decimal" aria-label="Agent tính ra"></td>
        <td><input data-inp="ec" data-row="${x.id}" data-f="mine" value="${x.mine}" inputmode="decimal" aria-label="Kỹ sư tính"></td>
        <td><input data-inp="ec" data-row="${x.id}" data-f="unit" value="${x.unit}" placeholder="A" aria-label="Đơn vị" class="unit"></td>
        <td class="num small" data-gap="${x.id}">${gapCell(x)}</td>
        <td><select data-chg="ec-ok" data-row="${x.id}" aria-label="Kết quả" class="ok-${x.ok}">${Object.entries(ok).map(([k, l]) => h`<option value="${k}" ${k === x.ok ? 'selected' : ''}>${l}</option>`)}</select></td>
        <td><input data-inp="ec" data-row="${x.id}" data-f="note" value="${x.note}" placeholder="Vì sao sai, tính theo gì" aria-label="Ghi chú"></td>
        <td data-ecact="${x.id}">${actionCell(r.trace, x)}</td>
        <td><button class="icon-x" data-act="ec-del" data-row="${x.id}" aria-label="Xóa dòng ${x.what || ''}" title="Xóa dòng">×</button></td></tr>`)}</table></div>
    ${rows.length ? '' : h`<p class="empty" style="margin-top:8px">Chưa đối chiếu hạng mục nào. Thêm một dòng cho con số quan trọng nhất của bài.</p>`}
    <div class="row" style="margin-top:12px"><button class="btn" data-act="ec-add">Thêm dòng</button><span class="small muted" id="ec-state">${saved ? `Đã lưu lúc ${when(saved.updatedAt)} · ${who(saved.by)}` : 'Tự lưu khi gõ'}</span></div>`;
}
function refreshRowUi(trace, x) {
  const g = document.querySelector(`[data-gap="${x.id}"]`); if (g) g.textContent = gapCell(x);
  const sel = document.querySelector(`select[data-row="${x.id}"]`); if (sel) { sel.value = x.ok; sel.className = `ok-${x.ok}`; }
  const a = document.querySelector(`[data-ecact="${x.id}"]`); if (a) a.innerHTML = actionCell(trace, x).s;
}
async function saveEng() {
  const run = curRun(); if (!run) return;
  const rows = engRows(run.trace);
  const st = document.getElementById('ec-state'); if (st) st.textContent = 'Đang lưu…';
  const r = await api('/api/eng-check', { trace: run.trace, task: run.task, rows: rows.map(({ auto, ...x }) => x) });
  S.d.state.engChecks[run.trace] = r.engCheck;
  if (st) st.textContent = `Đã lưu lúc ${when(r.engCheck.updatedAt)}`;
  for (const x of rows) refreshRowUi(run.trace, x);
}
changes.ec = (el) => {
  const run = curRun(); const x = engRows(run.trace).find((y) => y.id === el.dataset.row); if (!x) return;
  x[el.dataset.f] = el.value;
  // Suggest the result while the engineer has not chosen one by hand.
  if (['agent', 'mine'].includes(el.dataset.f) && (!x.ok || x.auto)) { const g = gap(x); if (g !== null) { x.ok = g <= TOL ? 'dung' : 'sai'; x.auto = true; } }
  refreshRowUi(run.trace, x);
  later('ec-save', () => saveEng().catch((e) => toast(e.message, 'bad')), 900);
};
changes['ec-ok'] = (el) => {
  const run = curRun(); const x = engRows(run.trace).find((y) => y.id === el.dataset.row); if (!x) return;
  x.ok = el.value; x.auto = false; refreshRowUi(run.trace, x);
  return saveEng();
};
actions['ec-add'] = () => {
  const run = curRun(); const rows = engRows(run.trace);
  const id = `r${Date.now().toString(36)}`;
  rows.push({ id, what: '', agent: '', mine: '', unit: '', ok: '', note: '' });
  render();
  setTimeout(() => document.querySelector(`[data-row="${id}"][data-f="what"]`)?.focus(), 0);
};
actions['ec-del'] = async (t) => {
  const run = curRun(); const rows = engRows(run.trace);
  const i = rows.findIndex((x) => x.id === t.dataset.row); if (i < 0) return;
  rows.splice(i, 1); await saveEng(); render(); toast('Đã xóa dòng');
};
actions['ec-ticket'] = (t) => {
  const run = curRun(); const x = engRows(run.trace).find((y) => y.id === t.dataset.row);
  const u = x.unit ? ` ${x.unit}` : '';
  newTicketDialog({ title: `Sai ${x.what || 'một con số'} · ${run.task}`, code: 'KS', cls: 'ky_su', sev: 'bad', trace: run.trace, key: `chk-${x.id}`, task: run.task,
    disc: taskOf(run.task)?.disc || '', step: null, excerpt: `${x.what}: agent tính ${x.agent}${u}, kỹ sư tính ${x.mine}${u} (lệch ${gapText(x) || '?'}).${x.note ? ` ${x.note}` : ''}`,
    owner: ownerFor('ky_su', run.task) }, 'Kỹ sư tính lại ra số khác agent. Phiếu gắn sẵn bài và chỗ lệch, để viết bài học sửa.');
};

const curRun = () => S.runCache[S.runView.trace]?.run;

actions['run-flag'] = (t) => { Object.assign(S.runView, { flag: t.dataset.key, tab: 'tl', round: '', kind: '', scroll: !!t.dataset.key, wide: null }); render(); };
actions['run-tab'] = (t) => { S.runView.tab = t.dataset.tab; S.runView.wide = null; render(); };
actions['run-wide'] = () => { const cur = S.runView.wide !== null && S.runView.wide !== undefined ? S.runView.wide : S.runView.tab === 'dc'; S.runView.wide = !cur; render(); };
actions['run-step'] = (t) => { const i = Number(t.dataset.i); S.runView.open = S.runView.open === i ? null : i; render(); };
changes['runs-disc'] = (el) => { S.runsFilter.disc = el.value; render(); };
changes['runs-mine'] = (el) => { S.runsFilter.mine = el.checked; render(); };
changes['run-round'] = (el) => { S.runView.round = el.value; render(); };
changes['run-kind'] = (el) => { S.runView.kind = el.value; render(); };
changes['run-flagged'] = (el) => { S.runView.flagged = el.checked; render(); };
const flagTicket = (r, x, extra = {}) => ({ title: `${x.title} · ${r.task}`, code: x.id, cls: x.class, sev: x.sev, trace: r.trace, key: x.key, task: r.task,
  disc: taskOf(r.task)?.disc || '', step: x.step ?? null, excerpt: x.excerpt || '', owner: ownerFor(x.class, r.task), ...extra });
actions['flag-ticket'] = (t) => { const r = curRun(); const x = r.flags.find((f) => f.key === t.dataset.key); newTicketDialog(flagTicket(r, x)); };
actions['flag-judge'] = async (t) => {
  const r = curRun(); const x = r.flags.find((f) => f.key === t.dataset.key);
  const cur = verdictOf(r.trace, x.key)?.v;
  const v = cur === t.dataset.v ? '' : t.dataset.v;
  await api('/api/verdict', { trace: r.trace, key: x.key, v, task: r.task });
  await refresh();
  if (v === 'sai' && !ticketOfFlag(r.trace, x.key)) newTicketDialog(flagTicket(r, x, { note: 'Kỹ sư chấm sai: ' }), 'Agent làm sai chỗ này. Mở phiếu để có bài học hay note sửa.');
  else toast(v ? `Đã chấm: ${JUDGE[v].toLowerCase()}` : 'Đã bỏ chấm');
};
actions['flag-lesson'] = async (t) => {
  const r = curRun(); const x = r.flags.find((f) => f.key === t.dataset.key);
  let tk = ticketOfFlag(r.trace, x.key);
  if (!tk) tk = (await api('/api/ticket', { ticket: flagTicket(r, x, { owner: S.as }) })).ticket;
  await refresh();
  location.hash = `#/bai-hoc/moi?ticket=${tk.id}`;
};

// ---------- tickets ----------
export function newTicketDialog(pre = {}, lead = '') {
  const dlg = openDialog(pre.trace ? 'Tạo phiếu lỗi từ cờ' : 'Mở phiếu lỗi', h`${lead ? h`<p class="note-info" style="margin:0">${lead}</p>` : ''}
    ${pre.code ? h`<div class="row">${clsChip(pre.cls)}<span class="chip mono">${pre.code}</span><span class="small muted">${pre.task} · ${pre.step != null ? `bước #${pre.step}` : 'tin nhắn cuối'}</span></div>` : ''}
    ${pre.excerpt ? h`<pre class="log">${pre.excerpt}</pre>` : ''}
    <div class="form" style="padding:0"><label>Tiêu đề<input data-t value="${pre.title || ''}" placeholder="Agent làm sai gì, ở loại bài nào"></label>
      <div class="row2"><label>Người sửa<select data-o>${Object.entries(PEOPLE).map(([k, p]) => h`<option value="${k}" ${k === (pre.owner || S.as) ? 'selected' : ''}>${p.name} · ${p.line}</option>`)}</select><span class="help">Gợi ý theo lớp lỗi và ngành của bài.</span></label>
        <label>Bài<select data-k><option value="">Chung, không gắn bài</option>${S.d.tasks.map((t) => h`<option value="${t.id}" ${t.id === pre.task ? 'selected' : ''}>${t.id}</option>`)}</select></label></div>
      <label>Ghi chú<textarea rows="3" data-n placeholder="Cần sửa gì: bài học, note, hay code harness">${pre.note || ''}</textarea></label></div>`,
  h`<span class="small tag-bad" data-msg></span><button class="btn primary" data-go>Mở phiếu</button>`);
  dlg.querySelector('[data-go]').onclick = async () => {
    const title = dlg.querySelector('[data-t]').value.trim();
    if (!title) { dlg.querySelector('[data-msg]').textContent = 'Ghi tiêu đề.'; dlg.querySelector('[data-t]').focus(); return; }
    const task = dlg.querySelector('[data-k]').value;
    try {
      const r = await api('/api/ticket', { ticket: { ...pre, title, owner: dlg.querySelector('[data-o]').value, task, disc: pre.disc || taskOf(task)?.disc || '', note: dlg.querySelector('[data-n]').value } });
      dlg.close(); toast(`Đã mở phiếu ${r.ticket.id} cho ${who(r.ticket.owner)}`); await refresh();
    } catch (e) { dlg.querySelector('[data-msg]').textContent = e.message; }
  };
}
// Score of the task when the ticket was opened vs the newest valid score: the "measure" step of the loop.
function measure(tk) {
  if (!tk.task) return null;
  const list = S.d.scores.filter((s) => s.task === tk.task && s.valid);
  const opened = Date.parse(tk.at);
  const before = list.find((s) => Date.parse(String(s.date).replace(' ', 'T')) <= opened);
  const now = list[0];
  return { before, now, newer: now && before && now !== before };
}
const measureHtml = (tk) => {
  const m = measure(tk);
  if (!m) return h`<span class="muted">—</span>`;
  return h`${scoreHtml(m.before?.score)} → ${m.newer ? scoreHtml(m.now.score) : h`<span class="small muted">chưa có lượt mới</span>`}`;
};
export function viewTickets(query) {
  const q = new URLSearchParams(query);
  const tab = q.get('tab') || 'mo';
  const f = S.ticketFilter;
  const all = S.d.state.tickets.filter((t) => !f.mine || t.owner === S.as || t.by === S.as);
  const list = all.filter((t) => t.status === tab);
  const open = q.get('p');
  // ?p=<id> opens the ticket once per arrival at that address: repaints (after a save) do not reopen it.
  if (open && S.ticketHash !== location.hash) { S.ticketHash = location.hash; setTimeout(() => ticketDialog(open), 0); }
  return h`<div class="ph"><div><h1 tabindex="-1">Phiếu lỗi</h1><p>Mỗi lỗi agent gặp có một người sửa. Phiếu đi: Mở → Đang sửa → Chờ đo lại (sau khi xuất bản) → Đã đóng. Phiếu mở từ cờ lỗi ở trang Lượt chạy, hoặc mở tay ở đây.</p></div>
    <button class="btn primary" data-act="tk-new">Mở phiếu lỗi</button></div>
  <div class="row" style="justify-content:space-between"><div class="tabs page-tabs" role="tablist">${Object.entries(TSTATUS).map(([k, l]) => h`<a role="tab" href="#/phieu?tab=${k}" aria-selected="${tab === k}">${l} · ${all.filter((t) => t.status === k).length}</a>`)}</div>
    <label class="row small"><input type="checkbox" data-chg="tk-mine" ${f.mine ? 'checked' : ''}> Chỉ phiếu của tôi</label></div>
  <div style="margin-top:16px;overflow-x:auto">${list.length ? h`<table class="tbl"><tr><th>Mã</th><th>Lỗi</th><th>Bài</th><th>Người sửa</th><th>Mở</th><th>Gắn với</th><th>Điểm lúc mở → mới nhất</th></tr>
    ${list.map((t) => h`<tr><td class="mono">${t.id}</td><td><button class="linkbtn" data-act="tk-open" data-id="${t.id}">${t.title}</button>
        <div class="row" style="margin-top:4px">${t.cls ? clsChip(t.cls) : ''}${t.code ? h`<span class="chip mono">${t.code}</span>` : ''}</div></td>
      <td class="mono small">${t.task || 'chung'}</td><td>${who(t.owner)}</td><td class="small">${ago(t.at)}</td><td class="small">${(t.links || []).length ? `${t.links.length} mục` : '—'}</td><td>${measureHtml(t)}</td></tr>`)}</table>`
    : h`<div class="empty"><p>${tab === 'mo' ? 'Không có phiếu nào đang mở. Mở trang Lượt chạy, chọn một cờ lỗi rồi bấm Tạo phiếu lỗi.' : `Không có phiếu nào ở mục ${TSTATUS[tab]}.`}</p>${tab === 'mo' ? h`<a class="btn" href="#/luot" style="margin-top:8px">Mở Lượt chạy</a>` : ''}</div>`}</div>`;
}
export function ticketDialog(id) {
  const tk = S.d.state.tickets.find((t) => t.id === id);
  if (!tk) return toast(`Không có phiếu ${id}`, 'bad');
  const m = measure(tk);
  const links = (tk.links || []).map((k) => ({ k, x: itemOf(k.type, k.id) }));
  const cands = allItems().filter((x) => !['da_gop'].includes(x.status) && !(tk.links || []).some((k) => k.type === x.type && k.id === x.id));
  $('#dlg').addEventListener('close', () => {
    S.ticketHash = null;
    if (/[?&]p=/.test(location.hash)) history.replaceState(null, '', location.hash.replace(/([?&])p=[^&]*&?/, '$1').replace(/[?&]$/, ''));
  }, { once: true });
  const next = { mo: ['dang_sua', 'Nhận việc'], dang_sua: ['cho_do', 'Chuyển sang chờ đo'], cho_do: ['dong', 'Đóng phiếu'], dong: ['mo', 'Mở lại'] }[tk.status];
  const dlg = openDialog(`Phiếu ${tk.id} · ${tk.title}`, h`<dl class="kv"><dt>Trạng thái</dt><dd>${TSTATUS[tk.status]}${tk.version ? ` · vào harness ở phiên bản ${tk.version}` : ''}</dd>
      ${tk.cls ? h`<dt>Lớp lỗi</dt><dd>${clsChip(tk.cls)} ${tk.code ? h`<span class="chip mono">${tk.code}</span>` : ''}</dd>` : ''}
      <dt>Bài</dt><dd class="mono">${tk.task || 'chung'}</dd>
      ${tk.trace ? h`<dt>Lượt</dt><dd><a href="#/luot/${tk.trace}?f=${tk.key || ''}">${tk.trace}${tk.step != null ? ` · bước #${tk.step}` : ''}</a></dd>` : ''}
      <dt>Người mở</dt><dd>${who(tk.by)} · ${when(tk.at)}</dd>
      <dt>Người sửa</dt><dd><select data-o aria-label="Người sửa">${Object.entries(PEOPLE).map(([k, p]) => h`<option value="${k}" ${k === tk.owner ? 'selected' : ''}>${p.name}</option>`)}</select></dd>
      <dt>Đo lại</dt><dd>${m ? h`Lúc mở ${scoreHtml(m.before?.score)} · mới nhất ${scoreHtml(m.now?.score)}${m.newer ? '' : ' (chưa có lượt mới sau khi mở phiếu)'}` : 'Phiếu chung, không gắn bài'}</dd></dl>
    ${tk.excerpt ? h`<pre class="log">${tk.excerpt}</pre>` : ''}
    ${tk.note ? h`<p class="small"><b>Ghi chú:</b> ${tk.note}</p>` : ''}
    <div class="stack" style="gap:6px"><span class="small"><b>Gắn với · ${links.length}</b></span>
      ${links.length ? h`<div class="list-rows">${links.map(({ k, x }) => h`<a class="lrow" href="${x?.href || '#'}"><div>${x?.title || k.id}<div class="sub">${x?.kind || k.type}</div></div>${x ? st(x.status) : ''}</a>`)}</div>`
        : h`<p class="small muted">Chưa gắn mục nào. Viết bài học hay tạo đơn sửa từ phiếu, hoặc gắn mục đang sửa bên dưới.</p>`}
      ${tk.status !== 'dong' ? h`<div class="row small" style="gap:14px"><a href="#/bai-hoc/moi?ticket=${tk.id}" data-close>+ Viết bài học từ phiếu</a><a href="#/don?moi=1&ticket=${tk.id}" data-close>+ Tạo đơn sửa từ phiếu</a></div>` : ''}
      ${tk.status !== 'dong' && cands.length ? h`<div class="row"><select data-link aria-label="Mục để gắn vào phiếu">${cands.map((x) => h`<option value="${x.type}:${x.id}">${x.kind} · ${x.title} (${STATUS_LABEL[x.status] || x.status})</option>`)}</select><button class="btn sm" data-linkgo>Gắn vào phiếu</button></div>` : ''}</div>
    ${tk.resolution ? h`<p class="small"><b>Kết quả:</b> ${tk.resolution}</p>` : ''}
    <label class="f">${tk.status === 'cho_do' || tk.status === 'dang_sua' ? 'Ghi kết quả hay cách đã sửa' : 'Ghi chú thêm'}<textarea rows="2" data-res placeholder="${tk.status === 'cho_do' ? 'Bắt buộc khi đóng: điểm có lên không, lỗi còn không' : 'Không bắt buộc'}">${tk.resolution || ''}</textarea></label>
    ${commentsHtml('ticket', tk.id)}`,
  h`<span class="small tag-bad" data-msg></span>${next ? h`<button class="btn primary" data-next="${next[0]}">${next[1]}</button>` : ''}`);
  dlg.onchange = async (e) => {
    if (!e.target.matches('[data-o]')) return;
    try {
      await api('/api/ticket', { ticket: { id, owner: e.target.value } });
      toast(`Đã chuyển phiếu cho ${who(e.target.value)}`);
      await refresh();
    } catch (err) { dlg.querySelector('[data-msg]').textContent = err.message; }
  };
  dlg.onclick = async (e) => {
    const b = e.target.closest('button, a'); if (!b) return;
    if (b.tagName === 'A') { dlg.close(); return; }
    if (b.dataset.act === 'cmt-at') { insertMention(b.dataset.target, b.dataset.name, dlg); return; }
    if (b.dataset.act === 'cmt-send') { try { if (await sendComment(b.dataset.target, dlg)) ticketDialog(id); } catch (err) { dlg.querySelector('[data-msg]').textContent = err.message; } return; }
    const msg = dlg.querySelector('[data-msg]');
    const res = dlg.querySelector('[data-res]').value.trim();
    try {
      if (b.matches('[data-linkgo]')) {
        const [type, iid] = dlg.querySelector('[data-link]').value.split(/:(.*)/s);
        await api('/api/ticket', { ticket: { id, link: { type, id: iid } } }); toast('Đã gắn vào phiếu'); await refresh(); ticketDialog(id); return;
      }
      if (b.dataset.next) {
        if (b.dataset.next === 'dong' && !res) { msg.textContent = 'Ghi kết quả trước khi đóng phiếu.'; dlg.querySelector('[data-res]').focus(); return; }
        await api('/api/ticket', { ticket: { id, status: b.dataset.next, resolution: res || undefined } });
        toast(`Phiếu ${id}: ${TSTATUS[b.dataset.next].toLowerCase()}`);
      } else return;
      dlg.close(); await refresh();
    } catch (err) { msg.textContent = err.message; }
  };
}
actions['tk-new'] = () => newTicketDialog({ owner: S.as });
actions['tk-open'] = (t) => ticketDialog(t.dataset.id);
changes['tk-mine'] = (el) => { S.ticketFilter.mine = el.checked; render(); };
// Leaving the tickets page forgets the opened address, so a link to the same ticket opens it again.
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/phieu')) S.ticketHash = null; });

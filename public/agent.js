// "Agent thấy gì": the prompt the harness would build for a dev task, with the knowledge being tried in place.
// The server replays harness.py's note choice on the task text; the task text itself never reaches the browser.
import { S, h, api, toast, refresh, render, DISC, STATUS, VERDICT, allItems, itemOf, taskOf, myTaskDiscs, runInfo, actions, changes, meter } from './core.js';

const HD = { electrical: 'Điện', mechanical: 'Cơ khí', fire: 'Phòng cháy', structural: 'Kết cấu', civil: 'Xây dựng' };
const fmt = (n) => Number(n || 0).toLocaleString('vi-VN');
const WHERE = { prompt: 'ok', catalog: 'warn', later: 'muted', none: 'muted' };
const testable = () => allItems().filter((x) => ['nhap', 'tra_lai', 'dang_thu', 'cho_duyet', 'da_duyet'].includes(x.status) && (x.by === S.as || S.as === 'chau'));

function defaultTask(item) {
  const tasks = S.d.tasks;
  const pick = (discs) => { const list = tasks.filter((t) => discs.includes(t.disc)); return (list.find((t) => runInfo(t.id)) || list[0])?.id; };
  if (item && item.disc !== 'G') return pick([item.disc === 'F' ? 'M' : item.disc]) || tasks[0].id;
  return (myTaskDiscs().length && pick(myTaskDiscs())) || (tasks.find((t) => runInfo(t.id)) || tasks[0]).id;
}
function loadRoute(task, itemKey) {
  const key = `${task}|${itemKey}`;
  const c = S.routeCache[key];
  if (!c) {
    S.routeCache[key] = { loading: true };
    const [type, id] = itemKey.split(':');
    api(`/api/route?task=${encodeURIComponent(task)}${type && id ? `&type=${type}&id=${encodeURIComponent(id)}` : ''}`)
      .then((r) => { S.routeCache[key] = r; render(); }).catch((e) => { S.routeCache[key] = { error: e.message }; render(); });
    return null;
  }
  return c.loading ? null : c;
}

export function viewAgent(query) {
  const q = new URLSearchParams(query);
  const tab = q.get('tab') || 'bai';
  if (q.has('item')) S.agentItem = q.get('item');
  const itemKey = S.agentItem || '';
  const [itype, iid] = itemKey.split(':');
  const item = itype && iid ? itemOf(itype, iid) : null;
  if (q.get('task')) S.agentTask = q.get('task');
  if (!S.agentTask || !taskOf(S.agentTask) || (q.has('item') && !q.get('task') && S.agentFor !== itemKey)) S.agentTask = defaultTask(item);
  S.agentFor = itemKey;
  const tabs = [['bai', 'Một bài'], ['ma-tran', 'Ma trận 29 bài'], ['danh-muc', 'Danh mục note']];
  const body = tab === 'ma-tran' ? matrix() : tab === 'danh-muc' ? catalogLint() : oneTask(S.agentTask, itemKey, item);
  return h`<div class="ph"><div><h1 tabindex="-1">Agent thấy gì</h1><p>Prompt harness ghép cho một bài dev: note nào được đẩy sẵn, note nào chỉ nằm trong danh mục, và mục bạn đang thử nằm ở đâu. Máy chủ chạy đúng luật chọn note của harness trên đề; đề không gửi xuống trình duyệt. Không tốn lượt chạy.</p></div></div>
  <div class="tabs page-tabs" role="tablist">${tabs.map(([k, l]) => h`<a role="tab" href="#/agent?tab=${k}" aria-selected="${tab === k}">${l}</a>`)}</div>
  <div style="margin-top:16px">${body}</div>`;
}

function oneTask(task, itemKey, item) {
  const r = loadRoute(task, itemKey);
  const mine = testable();
  const groups = ['E', 'M', 'C', 'S'].map((d) => [d, S.d.tasks.filter((t) => t.disc === d)]);
  const controls = h`<div class="row2 ctl"><label class="f">Bài dev<select data-chg="ag-task">${groups.map(([d, list]) => h`<optgroup label="${DISC[d]}">${list.map((t) => h`<option value="${t.id}" ${t.id === task ? 'selected' : ''}>${t.id}</option>`)}</optgroup>`)}</select></label>
    <label class="f">Mục đang thử<select data-chg="ag-item"><option value="">Không chọn: xem bản đang thử của cả đội</option>${mine.map((x) => h`<option value="${x.type}:${x.id}" ${`${x.type}:${x.id}` === itemKey ? 'selected' : ''}>${x.kind} · ${x.title} (${STATUS[x.status]})</option>`)}</select></label></div>`;
  if (!r) return h`${controls}<p class="muted">Đang ghép prompt…</p>`;
  if (r.error) return h`${controls}<p class="empty">Không ghép được: ${r.error}</p>`;
  const R = r.route;
  const maxHit = Math.max(1, ...Object.values(R.hits));
  const run = runInfo(task);
  const realDiff = run ? { miss: R.pushed.map((p) => p.name).filter((n) => !run.pushed.includes(n)), gone: run.pushed.filter((n) => !R.pushed.some((p) => p.name === n)) } : null;
  const second = R.picked[1] && R.hits[R.picked[1]] < 0.3 * R.hits[R.picked[0]];
  return h`${controls}
  <div class="two" style="margin-top:16px">
    <section class="card stack"><div class="row" style="justify-content:space-between"><h2>Prompt của agent ở bài này</h2><span class="chip">${fmt(R.words)} chữ note</span></div>
      <dl class="kv"><dt>Ngành của bài</dt><dd>${DISC[R.disc]} · ${R.grading}</dd><dt>Dạng bài</dt><dd>${R.families.join(', ')}</dd><dt>Có app (MCP)</dt><dd>${R.hasApps ? 'Có: bài được coi là dạng hồ sơ' : 'Không'}</dd>
        <dt>Ngành harness chọn</dt><dd>${R.picked.map((p) => `${HD[p]} (${R.hits[p]} từ khớp)`).join(', ') || 'không ngành nào'}</dd></dl>
      ${R.routeOk ? '' : h`<p class="note-bad">Harness không chọn ngành của bài (${DISC[R.disc]}). Note ngành và bài học ngành sẽ không được đẩy: báo Phương.</p>`}
      ${second ? h`<p class="note-info" style="margin:0">Ngành thứ hai (${HD[R.picked[1]]}) chỉ có ${R.hits[R.picked[1]]} từ khớp so với ${R.hits[R.picked[0]]}: note đó có thể chiếm chỗ trong prompt mà ít giúp. Phương xem ở tab Ma trận.</p>` : ''}
      <div class="hits">${Object.entries(R.hits).map(([k, n]) => h`<div class="hit ${R.picked.includes(k) ? 'on' : ''}"><span>${HD[k]}</span><div class="bar"><span style="width:${Math.round((100 * n) / maxHit)}%"></span></div><span class="n">${n}</span></div>`)}</div>
      <ol class="pushed">${R.pushed.map((p) => h`<li class="${p.item ? 'mine' : ''}"><a class="mono" href="#/skill/${p.name}">${p.name}.md</a><span class="chip">${p.why}</span>${p.staged ? h`<span class="chip ev">bản đang thử</span>` : ''}<span class="n">${fmt(p.words)} chữ</span></li>`)}</ol>
      ${realDiff ? h`<p class="small muted">Lượt thật gần nhất (<a href="#/luot/${run.trace}">${run.trace}</a>) đẩy ${run.pushed.length} note.
        ${realDiff.miss.length || realDiff.gone.length ? `Khác bây giờ: thêm ${realDiff.miss.join(', ') || 'không'}; bớt ${realDiff.gone.join(', ') || 'không'}.` : 'Giống hệt bản ghép ở đây.'}</p>` : h`<p class="small muted">Bài này chưa có lượt nào có log để so.</p>`}
    </section>
    <section class="stack">
      <div class="card stack"><h2>Mục của bạn nằm ở đâu</h2>
        ${item ? h`<p><b>${item.kind}: ${item.title}</b></p><p class="place ${WHERE[R.placement.where]}">${R.placement.text}</p>
          <button class="btn primary" data-act="ag-evidence">Ghi làm bằng chứng thử</button>
          <p class="small muted">Lưu kết quả này vào mục (Agent thấy gì · ${VERDICT[R.placement.where]}) để Châu thấy khi duyệt.</p>`
        : h`<p class="small muted">Chọn một mục ở ô "Mục đang thử" để xem nó vào prompt, chỉ nằm trong danh mục, hay chưa vào.</p>`}
        ${!r.lessonsPushed ? h`<p class="small muted">Harness hiện chưa đẩy file bài học (sửa đổi số 1 của Phương chưa xong): lessons-*.md chỉ nằm trong danh mục.</p>` : ''}</div>
      <div class="card stack"><div class="row" style="justify-content:space-between"><h2>Danh mục agent thấy</h2><span class="chip">${R.catalog.length} dòng</span></div>
        <p class="small muted">Note không được đẩy sẵn chỉ hiện một dòng. Agent đọc dòng "Use when" rồi tự quyết có mở hay không.</p>
        <ul class="catlist">${R.catalog.map((c) => h`<li class="${c.item ? 'mine' : ''} ${c.staged ? 'staged' : ''}">${c.line}</li>`)}</ul></div>
    </section>
  </div>`;
}
changes['ag-task'] = (el) => { S.agentTask = el.value; render(); };
changes['ag-item'] = (el) => { S.agentItem = el.value; history.replaceState(null, '', '#/agent'); render(); };
actions['ag-evidence'] = async () => {
  const [type, id] = (S.agentItem || '').split(':');
  const r = S.routeCache[`${S.agentTask}|${S.agentItem}`]?.route;
  if (!r || !type) return;
  await api('/api/test', { type, id, kind: 'xem_prompt', task: r.task, verdict: r.placement.where, summary: r.placement.text });
  toast('Đã ghi bằng chứng: Agent thấy gì');
  await refresh();
};

function loadRoutes() {
  if (!S.routes) {
    S.routes = { loading: true };
    api('/api/routes').then((r) => { S.routes = r; render(); }).catch((e) => { S.routes = { error: e.message }; render(); });
  }
  return S.routes.loading ? null : S.routes;
}
function matrix() {
  const R = loadRoutes();
  if (!R) return h`<p class="muted">Đang ghép prompt cho 29 bài…</p>`;
  if (R.error) return h`<p class="empty">${R.error}</p>`;
  const off = R.matrix.filter((m) => !m.routeOk);
  const weak = R.matrix.filter((m) => m.picked[1] && m.hits[m.picked[1]] < 0.3 * m.hits[m.picked[0]]);
  const unused = R.lint.filter((n) => ['core', 'family'].includes(n.type) && !n.pushedIn);
  const avg = Math.round(R.matrix.reduce((s, m) => s + m.words, 0) / R.matrix.length);
  return h`<div class="status-grid" style="margin-bottom:16px">
      <div class="card stat"><div class="n">${R.matrix.length}</div><div class="l">bài dev đã ghép</div></div>
      <div class="card stat"><div class="n ${off.length ? 'tag-bad' : ''}">${off.length}</div><div class="l">bài harness chọn lệch ngành</div></div>
      <div class="card stat"><div class="n ${weak.length ? 'tag-warn' : ''}">${weak.length}</div><div class="l">bài có ngành thứ hai yếu (dưới 30% từ khớp)</div></div>
      <div class="card stat"><div class="n">${fmt(avg)}</div><div class="l">chữ note trung bình mỗi prompt</div></div></div>
    ${unused.length ? h`<p class="note-info" style="margin:0 0 16px">Note lõi hay note dạng bài không bài nào nhận: ${unused.map((n) => n.name).join(', ')}.</p>` : ''}
    <section class="card" style="overflow-x:auto"><table class="tbl"><tr><th>Bài</th><th>Ngành</th><th>Dạng bài</th><th>App</th><th>Ngành harness chọn (từ khớp)</th><th class="num">Chữ note</th><th>Khớp ngành</th><th>Log</th></tr>
      ${R.matrix.map((m) => { const w = m.picked[1] && m.hits[m.picked[1]] < 0.3 * m.hits[m.picked[0]]; const run = runInfo(m.task); return h`<tr>
        <td><a class="mono" href="#/agent?tab=bai&task=${m.task}">${m.task}</a></td><td>${DISC[m.disc]}</td><td class="small">${m.families.map((f) => f.replace('family-', '')).join(', ')}</td><td>${m.hasApps ? 'có' : ''}</td>
        <td class="small">${m.picked.map((p, i) => h`<span class="${i === 1 && w ? 'tag-warn' : ''}">${HD[p]} ${m.hits[p]}</span>${i < m.picked.length - 1 ? ', ' : ''}`)}</td>
        <td class="num">${fmt(m.words)}</td><td>${m.routeOk ? h`<span class="tag-ok">khớp</span>` : h`<span class="tag-bad">lệch</span>`}</td><td>${run ? h`<a href="#/luot/${run.trace}">mở</a>` : ''}</td></tr>`; })}</table>
      <p class="small muted" style="margin-top:8px">Ghép bằng kiến thức đang thử của cả đội. Bấm tên bài để xem prompt chi tiết.</p></section>`;
}
function catalogLint() {
  const R = loadRoutes();
  if (!R) return h`<p class="muted">Đang đọc danh mục…</p>`;
  if (R.error) return h`<p class="empty">${R.error}</p>`;
  const refs = R.lint.filter((n) => n.type === 'ref');
  const never = refs.filter((n) => !n.opened);
  const TYPE = { always: 'Luôn đẩy', family: 'Dạng bài', core: 'Ngành', ref: 'Tham khảo', lessons: 'Bài học' };
  return h`<p class="small muted" style="margin-bottom:12px">${refs.length} note tham khảo chỉ hiện trong danh mục. Trong ${R.runsCount} lượt có log, agent chưa mở ${never.length} note. Dòng "Use when" trùng nhiều với note khác làm agent khó chọn đúng note.</p>
    <section class="card" style="overflow-x:auto"><table class="tbl"><tr><th>Note</th><th>Loại</th><th>Use when</th><th class="num">Đẩy ở bài</th><th class="num">Agent tự mở</th><th>Use when gần trùng với</th></tr>
      ${R.lint.map((n) => h`<tr><td><a class="mono" href="#/skill/${n.name}">${n.name}</a><div class="small muted">${DISC[n.disc]}</div></td><td class="small">${TYPE[n.type] || n.type}</td>
        <td class="small">${n.use || h`<span class="tag-bad">thiếu</span>`}${n.useWords > 30 ? h` <span class="tag-bad">(${n.useWords} chữ)</span>` : ''}</td>
        <td class="num">${n.pushedIn || ''}</td><td class="num">${n.type === 'ref' ? h`<span class="${n.opened ? '' : 'muted'}">${n.opened}/${R.runsCount}</span>` : ''}</td>
        <td class="small">${n.overlaps.map((o) => h`<span class="chip">${o.name} · ${o.score}%</span> `)}</td></tr>`)}</table></section>`;
}

// Harness & Tool (#/harness): what the team downloads to run tasks, and who runs what. Three tabs, in the order a
// member needs them:
//   1 Tải harness        the team's Hermes harness, packed on Châu's machine, with how to use it;
//   2 Tool và người chạy  the project's tool groups and the tools members post, each with the people who run it;
//   3 Kết quả đã chạy     the work of every run (final message, delivered files) by route: paid API or Antigravity plan.
// Sources: GET /api/dist (read-only project data, made by tools/pack_for_team.py of the hackathon project), and the
// team's own data in S.d.state.tools and S.d.state.toolRunners. Never grader output.
// Every text from either source goes through h`` (escaped); the final message goes through md(), which escapes too.
import { S, h, raw, api, toast, refresh, render, openDialog, copy, avatar, who, when, ago, scoreHtml, md, actions, changes, PEOPLE, OWNER_OF } from './core.js';

const TEAM = ['chau', 'phuong', 'hoc', 'tuan', 'hung'];
const ROUTE = { api: 'API Vertex (trả tiền)', plan: 'Gói Antigravity', cu: 'Harness cũ' };
const TOOL_ACCEPT = '.zip,.py,.sh,.mjs,.js,.ps1,.md,.txt,.json,.yaml,.yml,.toml,.ipynb';
const MAX_TOOL = 3 * 1024 * 1024;

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const dec = (x, d = 1) => (isNum(x) ? x.toFixed(d).replace('.', ',') : '—');
const size = (n) => (!isNum(n) ? '—' : n >= 1048576 ? `${dec(n / 1048576, 1)} MB` : `${Math.max(1, Math.round(n / 1024)).toLocaleString('vi-VN')} KB`);
const here = () => (location.hash || '').split('?')[0] === '#/harness';

// The packs, loaded once per page load: null → { loading } → { data } or { error } ("Tải lại" loads again).
let DI = null;
function load() {
  DI = { loading: true };
  api('/api/dist').then((d) => { DI = { data: d }; }, (e) => { DI = { error: e.message }; }).then(() => { if (here()) render(); });
}
const packs = () => DI?.data || null;
// Who runs a tool: what the team set on the web, else the default that came with the pack.
const runnersOf = (t) => S.d.state.toolRunners?.[t.id] ?? t.runners ?? [];
const canAssign = (t) => S.as === 'chau' || (!!t.by && t.by === S.as);
const allTools = (d) => [...d.tools.map((t) => ({ ...t, kind: 'doi' })), ...(S.d.state.tools || []).map((t) => ({ ...t, what: t.purpose, kind: 'tv' }))];
const toolById = (id) => { const d = packs(); return d ? allTools(d).find((t) => t.id === id) : null; };

export function harnessFacts() {
  const d = packs();
  if (!d) return [];
  return [[d.harness.length ? when(d.harness[0].made).slice(0, 5) : '—', 'bản harness mới nhất', '#/harness'],
    [`${d.tools.length + (S.d.state.tools || []).length}`, 'tool', '#/harness?tab=tool'], [`${d.works.length}`, 'lượt có bài làm', '#/harness?tab=ket-qua']];
}

export function viewHarness(query) {
  const q = new URLSearchParams(query || '');
  const tab = ['tool', 'ket-qua'].includes(q.get('tab')) ? q.get('tab') : 'tai';
  if (!DI) load();
  const d = packs();
  const latest = d?.harness[0];
  const lead = {
    tai: 'Harness Hermes đội đang dùng, đóng gói từ máy Châu. Tải về, kiểm offline miễn phí, rồi chạy bài trên máy của bạn.',
    tool: 'Các tool của đội và tool từng người tự viết. Mỗi tool ghi rõ ai chạy, để không ai chạy trùng và không việc nào bị bỏ sót.',
    'ket-qua': 'Bài làm của từng lượt Châu đã chạy: lời đáp cuối của agent và các tệp nộp, chia theo đường chạy qua API Vertex hay qua gói Antigravity.',
  }[tab];
  const main = tab === 'tai' ? (latest ? h`<a class="btn primary" href="/api/dist/harness/${latest.id}" download>Tải gói harness (.zip)</a>` : '')
    : tab === 'tool' ? h`<button class="btn primary" data-act="hz-tool-new">Đăng tool</button>` : '';
  const body = !DI || DI.loading ? h`<p class="empty" role="status">Đang tải danh sách gói…</p>`
    : DI.error ? h`<div class="empty stack"><p>Không tải được danh sách gói: ${DI.error}</p><div><button class="btn" data-act="hz-reload">Tải lại</button></div></div>`
      : tab === 'tai' ? tabDownload(d) : tab === 'tool' ? tabTools(d) : tabWorks(d, q);
  return h`<div class="ph"><div><h1 tabindex="-1">Harness &amp; Tool</h1><p>${lead}</p></div>${main}</div>
  <div class="tabs page-tabs" role="tablist" style="margin-bottom:16px">
    <a role="tab" href="#/harness" aria-selected="${tab === 'tai'}">1 · Tải harness</a>
    <a role="tab" href="#/harness?tab=tool" aria-selected="${tab === 'tool'}">2 · Tool và người chạy${d ? ` · ${d.tools.length + (S.d.state.tools || []).length}` : ''}</a>
    <a role="tab" href="#/harness?tab=ket-qua" aria-selected="${tab === 'ket-qua'}">3 · Kết quả đã chạy${d ? ` · ${d.works.length}` : ''}</a>
  </div>${body}`;
}

// ---------- 1 · Tải harness ----------
function tabDownload(d) {
  const v = d.harness[0];
  if (!v) {
    return h`<div class="empty stack"><p><b>Chưa có gói harness trên web.</b></p>
      <p>Châu tạo gói trên máy chạy bài: ở dự án hackathon chạy <span class="mono">python tools/pack_for_team.py</span>, rồi ở ple-workspace chạy <span class="mono">node --env-file=.env.vercel tools/sync-vercel.mjs</span>.</p></div>`;
  }
  const step = (n, title, text) => h`<li class="kit-step"><span class="kit-no">${n}</span><div class="stack" style="gap:6px"><h3>${title}</h3><p class="small muted">${text}</p></div></li>`;
  return h`<div class="hz">
    <section class="card stack">
      <div class="row" style="justify-content:space-between;gap:12px"><h2>Bản mới nhất</h2><span class="chip">Đóng gói ${when(v.made)}${v.commit ? ` · commit ${v.commit}` : ''}</span></div>
      <p class="mono hz-id">${v.id}.zip</p>
      <p class="small muted">${size(v.bytes)} nén · ${size(v.raw_bytes)} sau khi giải nén · ${v.files ?? '—'} tệp</p>
      <div style="overflow-x:auto"><table class="tbl"><tr><th>Trong gói</th><th class="num">Số tệp</th><th>Để làm gì</th></tr>
        <tr><td class="mono">DOC-TRUOC.md</td><td class="num">1</td><td>Hướng dẫn dùng gói. Đọc tệp này trước tiên.</td></tr>
        ${v.parts.map((p) => h`<tr><td class="mono">${p.name}/</td><td class="num">${p.files ?? '—'}</td><td>${p.what}</td></tr>`)}</table></div>
      <div class="row"><button class="btn" data-act="hz-howto">Đọc hướng dẫn trong gói</button>
        <span class="small muted hz-sha">SHA-256 <span class="mono">${v.sha256.slice(0, 16)}…</span> <button class="quiet-act" data-act="hz-copy" data-text="${v.sha256}">Chép mã đầy đủ</button></span></div>
    </section>
    <h2 class="sec-h">Dùng thế nào</h2>
    <ol class="kit-steps">
      ${step(1, 'Tải gói và giải nén', h`Đặt ở <span class="mono">D:\\Local\\Projects\\Active\\hackathon</span> thì các lệnh trong <span class="mono">tools/</span> chạy được ngay. ${v.hard_paths ?? 'Một số'} lệnh ghi cứng đường dẫn máy Châu: đặt chỗ khác thì đổi các đường dẫn đó (danh sách ở cuối DOC-TRUOC.md).`)}
      ${step(2, 'Kiểm offline, miễn phí', h`Chạy <span class="mono">python tools/test_hermes_harness.py</span> và <span class="mono">python tools/test_hermes_toolkit.py</span>. Hai lệnh này không cần khóa và không gọi model.`)}
      ${step(3, 'Sửa kiến thức hay prompt', h`Sửa <span class="mono">skills/*.md</span> hoặc <span class="mono">prompts/task-agent.md</span>, rồi chạy <span class="mono">python tools/build_hermes_team.py</span> để sinh lại skill và prompt của Hermes. Không sửa lõi Hermes.`)}
      ${step(4, 'Chạy một bài (trả tiền, có trần)', h`Trong WSL: <span class="mono">bash tools/run_hermes_vertex.sh &lt;bài&gt; &lt;trần USD&gt;</span>. Mỗi lượt gọi Gemini 4 Neon qua API trả tiền: hỏi Châu trước và luôn đặt trần.`)}
      ${step(5, 'Gửi kết quả lên web', h`Vào <a href="#/luot">Lượt chạy</a>, mở bài vừa chạy, làm bước 2 đến 4 (đọc log, đóng gói, tải lên). Có bản sửa harness thì báo Châu hoặc Phương: đội giữ một bản harness duy nhất.`)}
    </ol>
    <section class="card stack"><h2>Luật khi dùng gói</h2>
      <ul class="hz-rules"><li>Gói chỉ dùng trong đội Kaggle. Không gửi ra ngoài đội, không đưa lên kho công khai.</li>
        <li>Harness và skill không đọc grader, đáp án hay <span class="mono">artifacts/</span>; không rẽ nhánh theo tên bài.</li>
        <li>Không dán khóa hay token vào chat, vào tệp trong gói hay lên web. Khóa do mỗi người tự nhập trên máy mình.</li></ul></section>
    ${d.harness.length > 1 ? h`<section class="card stack"><h2>Các bản trước · ${d.harness.length - 1}</h2>
      <div style="overflow-x:auto"><table class="tbl"><tr><th>Bản</th><th>Đóng gói</th><th class="num">Dung lượng</th><th></th></tr>
        ${d.harness.slice(1).map((o) => h`<tr><td class="mono small">${o.id}</td><td>${when(o.made)}${o.commit ? ` · ${o.commit}` : ''}</td><td class="num">${size(o.bytes)}</td><td><a href="/api/dist/harness/${o.id}" download>Tải về</a></td></tr>`)}</table></div></section>` : ''}
  </div>`;
}
actions['hz-reload'] = () => { DI = null; render(); };
actions['hz-copy'] = (t) => copy(t.dataset.text || '', 'Đã chép.');
actions['hz-howto'] = () => {
  const v = packs()?.harness[0]; if (!v) return;
  openDialog('DOC-TRUOC.md', h`<div class="doc">${raw(md(v.howto || 'Gói này không kèm hướng dẫn.'))}</div>`, h`<a class="btn primary" href="/api/dist/harness/${v.id}" download>Tải gói harness (.zip)</a>`);
};

// ---------- 2 · Tool và người chạy ----------
function tabTools(d) {
  const all = allTools(d);
  const own = all.filter((t) => t.kind === 'tv');
  const free = all.filter((t) => !runnersOf(t).length);
  return h`<section class="card assign"><h2>Ai chạy gì</h2>
    <div class="assign-rows">${TEAM.map((u) => {
      const mine = all.filter((t) => runnersOf(t).includes(u));
      const tasks = S.d.tasks.filter((t) => OWNER_OF[t.disc] === u).length;
      return h`<div class="assign-row ${u === S.as ? 'me' : ''}">${avatar(u, 'lg')}<span><b>${who(u)}</b><span class="small muted"> · ${PEOPLE[u].line}${tasks ? ` · ${tasks} bài dev` : ''}</span></span>
        <span class="hz-chips">${mine.length ? mine.map((t) => h`<span class="chip">${t.name}</span>`) : h`<span class="small muted">chưa chạy tool nào</span>`}</span></div>`; })}</div>
    ${free.length ? h`<p class="small"><b>Chưa giao ai:</b> ${free.map((t) => t.name).join(', ')}.</p>` : ''}
    <p class="small muted">Người chạy ban đầu lấy theo bảng phân việc của đội. ${S.as === 'chau' ? 'Bấm "Đổi người chạy" ở từng tool để sửa.' : 'Châu đổi được người chạy của mọi tool; bạn đổi được ở tool mình đăng.'} Bài dev của từng người: trang <a href="#/luot">Lượt chạy</a>.</p></section>
  <h2 class="sec-h">Tool trong gói của đội · ${d.tools.length} nhóm</h2>
  ${d.tools.length ? h`<div class="hz-tools">${all.filter((t) => t.kind === 'doi').map(toolCard)}</div>` : h`<p class="empty">Chưa có nhóm tool nào trên web. Châu chạy <span class="mono">python tools/pack_for_team.py</span> rồi đồng bộ lên web.</p>`}
  <h2 class="sec-h">Tool thành viên đăng · ${own.length}</h2>
  ${own.length ? h`<div class="hz-tools">${own.map(toolCard)}</div>`
    : h`<p class="empty">Chưa ai đăng tool riêng. Có script tự viết (tính toán, đọc bản vẽ, kiểm tệp nộp) thì bấm <b>Đăng tool</b> ở đầu trang để cả đội dùng và biết ai chạy.</p>`}`;
}
function toolCard(t) {
  const rs = runnersOf(t);
  const href = t.kind === 'doi' ? `/api/dist/tools/${t.id}` : `/api/tool-file/${t.id}`;
  return h`<article class="card stack hz-tool">
    <div class="row" style="justify-content:space-between;gap:8px"><h3>${t.name}</h3>${t.paid ? h`<span class="chip hz-paid">Trả tiền · cần Châu đồng ý</span>` : ''}</div>
    <p class="small">${t.what}</p>
    ${t.cmd ? h`<p class="mono small hz-cmd">${t.cmd}</p>` : ''}
    <p class="small muted">${t.kind === 'doi' ? `${t.files.length} tool · ${size(t.bytes)}` : `${t.fileName} · ${size(t.size)} · ${who(t.by)} đăng ${ago(t.at)}`}</p>
    <div class="row hz-run"><span class="small muted">Người chạy:</span>${rs.length ? rs.map((u) => h`<span class="row hz-who">${avatar(u)}${who(u)}</span>`) : h`<b class="small">chưa giao ai</b>`}</div>
    <div class="row"><a class="btn sm" href="${href}" download>Tải về</a>
      ${t.kind === 'doi' ? h`<button class="btn sm" data-act="hz-files" data-id="${t.id}">Xem ${t.files.length} tool</button>` : ''}
      ${canAssign(t) ? h`<button class="btn sm" data-act="hz-runners" data-id="${t.id}">Đổi người chạy</button>` : ''}
      ${t.kind === 'tv' && canAssign(t) ? h`<button class="quiet-act danger" data-act="hz-tool-del" data-id="${t.id}">Xóa</button>` : ''}</div>
  </article>`;
}
actions['hz-files'] = (el) => {
  const t = toolById(el.dataset.id); if (!t) return;
  openDialog(`${t.name} · ${t.files.length} tool`, h`<p class="small muted">${t.what} Dòng mô tả lấy từ chú thích đầu mỗi tệp (tiếng Anh, như trong mã).</p>
    <div style="overflow-x:auto"><table class="tbl"><tr><th>Tool</th><th>Làm gì</th></tr>
    ${t.files.map((f) => h`<tr><td class="mono small">${f.name}${f.hard_path ? h`<br><span class="chip">ghi cứng đường dẫn</span>` : ''}</td><td class="small">${f.what || '—'}</td></tr>`)}</table></div>`,
  h`<a class="btn primary" href="/api/dist/tools/${t.id}" download>Tải nhóm này (.zip)</a>`);
};
const pickPeople = (picked) => h`<fieldset class="hz-pick"><legend>Ai chạy tool này</legend>
  ${TEAM.map((u) => h`<label class="hz-opt"><input type="checkbox" name="runner" value="${u}" ${picked.includes(u) ? 'checked' : ''}>${avatar(u)}<span>${who(u)} <span class="small muted">· ${PEOPLE[u].line}</span></span></label>`)}</fieldset>`;
const pickedIn = (dlg) => [...dlg.querySelectorAll('input[name="runner"]:checked')].map((x) => x.value);
actions['hz-runners'] = (el) => {
  const t = toolById(el.dataset.id); if (!t) return;
  const dlg = openDialog(`Ai chạy ${t.name}`, h`<p class="small muted">${t.what}</p>${pickPeople(runnersOf(t))}`,
    h`<span class="small tag-bad" data-msg role="alert"></span><button class="btn primary" data-yes>Lưu người chạy</button>`);
  dlg.querySelector('[data-yes]').onclick = async () => {
    try { await api('/api/tool-runners', { id: t.id, runners: pickedIn(dlg) }); dlg.close(); toast('Đã lưu người chạy'); await refresh(); } catch (e) { dlg.querySelector('[data-msg]').textContent = e.message; }
  };
};
actions['hz-tool-new'] = () => {
  const dlg = openDialog('Đăng tool', h`<form class="form" style="padding:0" novalidate>
    <label>Tệp tool<input type="file" name="file" accept="${TOOL_ACCEPT}"><span class="help">Một tệp script hoặc một gói .zip, tối đa 3 MB. Không để khóa, token hay tệp .env trong gói: web kiểm và từ chối.</span></label>
    <label>Tên tool<input name="name" maxlength="80" autocomplete="off" placeholder="Ví dụ: Kiểm lớp bản vẽ DXF"></label>
    <label>Dùng để làm gì<textarea name="purpose" rows="3" maxlength="400" placeholder="Một hai câu: tool làm gì, dùng khi nào"></textarea></label>
    <label>Lệnh chạy (không bắt buộc)<input name="cmd" maxlength="300" autocomplete="off" placeholder="python ten_tool.py &lt;tệp&gt;"></label>
    ${pickPeople([S.as])}</form>`,
  h`<span class="small tag-bad" data-msg role="alert"></span><button class="btn primary" data-yes>Đăng tool</button>`);
  const say = (m) => { dlg.querySelector('[data-msg]').textContent = m; };
  dlg.querySelector('[data-yes]').onclick = async (ev) => {
    const f = dlg.querySelector('input[name="file"]').files[0];
    const val = (n) => dlg.querySelector(`[name="${n}"]`).value.trim();
    if (!f) return say('Chọn tệp tool trước.');
    if (f.size > MAX_TOOL) return say('Tệp quá 3 MB: bỏ bớt tệp lớn rồi nén lại.');
    if (val('name').length < 3) return say('Đặt tên tool, ít nhất 3 ký tự.');
    if (val('purpose').length < 10) return say('Viết một câu: tool này dùng để làm gì.');
    const btn = ev.currentTarget; btn.disabled = true; say('');
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      await api('/api/tool', { name: val('name'), purpose: val('purpose'), cmd: val('cmd'), runners: pickedIn(dlg), fileName: f.name, data: btoa(bin) });
      dlg.close(); toast(`Đã đăng tool ${val('name')}`); await refresh();
    } catch (e) { say(e.message); btn.disabled = false; }
  };
};
actions['hz-tool-del'] = (el) => {
  const t = toolById(el.dataset.id); if (!t) return;
  const dlg = openDialog('Xóa tool?', h`<p>Xóa <b>${t.name}</b> (${t.fileName}) khỏi web. Không lấy lại được; muốn có lại thì đăng lần nữa.</p>`,
    h`<span class="small tag-bad" data-msg role="alert"></span><button class="btn primary" data-yes>Xóa hẳn</button>`);
  dlg.querySelector('[data-yes]').onclick = async () => {
    try { await api('/api/tool-delete', { id: t.id }); dlg.close(); toast('Đã xóa tool'); await refresh(); } catch (e) { dlg.querySelector('[data-msg]').textContent = e.message; }
  };
};

// ---------- 3 · Kết quả đã chạy ----------
const worksHref = (route, task) => `#/harness?tab=ket-qua${route ? `&duong=${route}` : ''}${task ? `&bai=${encodeURIComponent(task)}` : ''}`;
const usdCell = (w) => (isNum(w.usd) ? h`$${dec(w.usd, 2)}${w.usd_is_estimate ? h` <span class="small muted">ước</span>` : ''}` : h`<span class="muted">—</span>`);
function tabWorks(d, q) {
  if (!d.works.length) return h`<p class="empty">Chưa có bài làm nào trên web. Châu chạy <span class="mono">python tools/pack_for_team.py</span> ở dự án hackathon rồi đồng bộ lên web.</p>`;
  const route = ['api', 'plan', 'cu'].includes(q.get('duong')) ? q.get('duong') : '';
  const tasks = [...new Set(d.works.map((w) => w.task))].sort();
  const task = tasks.includes(q.get('bai')) ? q.get('bai') : '';
  const base = d.works.filter((w) => !task || w.task === task);
  const list = base.filter((w) => !route || w.route === route);
  return h`<div class="row hz-filter" role="group" aria-label="Lọc theo đường chạy">
    ${[['', 'Tất cả'], ['api', ROUTE.api], ['plan', ROUTE.plan], ['cu', ROUTE.cu]].map(([r, label]) => h`<a class="chip hz-f" href="${worksHref(r, task)}" ${route === r ? raw('aria-current="true"') : ''}>${label} · ${base.filter((w) => !r || w.route === r).length}</a>`)}
    <select data-chg="hz-task" data-route="${route}" aria-label="Lọc theo bài"><option value="">Mọi bài · ${tasks.length}</option>${tasks.map((t) => h`<option value="${t}" ${t === task ? 'selected' : ''}>${t}</option>`)}</select></div>
  <section class="card stack"><div class="row" style="justify-content:space-between"><h2>${list.length} lượt có bài làm</h2><span class="small muted">Đóng gói ${when(d.made)}</span></div>
    ${list.length ? h`<div style="overflow-x:auto"><table class="tbl hz-works"><tr><th>Bài</th><th>Lúc chạy</th><th>Đường chạy</th><th>Harness · model</th><th class="num">Phút</th><th class="num">USD</th><th class="num">Điểm</th><th>Bài làm</th></tr>
      ${list.map((w) => h`<tr><td class="mono">${w.task}</td><td>${when(w.date)}</td><td><span class="chip hz-r-${w.route}">${ROUTE[w.route]}</span></td>
        <td class="small"><span class="mono">${w.harness}</span><br><span class="muted">${w.model}</span></td><td class="num">${isNum(w.minutes) ? dec(w.minutes, 1) : '—'}</td><td class="num">${usdCell(w)}</td>
        <td class="num">${scoreHtml(w.score, w.measured)}</td>
        <td><div class="row" style="flex-wrap:nowrap"><button class="btn sm" data-act="hz-work" data-id="${w.id}">Xem</button><a class="quiet-act" href="/api/dist/works/${w.id}" download aria-label="Tải bài làm của ${w.task} lúc ${when(w.date)}">Tải</a></div></td></tr>`)}</table></div>`
      : h`<p class="empty">Không có lượt nào cho bộ lọc này. <a href="${worksHref('', '')}">Bỏ lọc</a></p>`}
    <p class="small muted">Bài làm gồm lời đáp cuối của agent và các tệp nộp; không có output của bộ chấm. USD của lượt qua API là số proxy của đội đo theo giá niêm yết, chưa đối chiếu hóa đơn Google; chữ "ước" là lượt chạy bằng gói, tính theo cùng giá đó (gói không tính tiền từng lượt); ô trống là lượt chưa đo chi phí. Điểm có dấu * là lượt không hợp lệ. So điểm và chi phí giữa các lượt: trang <a href="#/bang-diem">Bảng điểm</a>.</p></section>`;
}
changes['hz-task'] = (el) => { location.hash = worksHref(el.dataset.route || '', el.value); };
actions['hz-work'] = async (el) => {
  const w = packs()?.works.find((x) => x.id === el.dataset.id); if (!w) return;
  const t0 = Date.parse(String(w.date).replace(' ', 'T'));
  const log = S.d.runs.find((r) => r.task === w.task && Math.abs(Date.parse(String(r.started).replace(' ', 'T')) - t0) < 6 * 60e3);
  const dlg = openDialog(`Bài làm · ${w.task}`, h`<p class="small muted"><span class="mono">${w.run}</span></p>
    <div class="row hz-run"><span class="chip hz-r-${w.route}">${ROUTE[w.route]}</span><span class="small">Điểm ${scoreHtml(w.score, w.measured)}</span>
      <span class="small muted">${isNum(w.minutes) ? `${dec(w.minutes, 1)} phút` : ''}${isNum(w.usd) ? ` · $${dec(w.usd, 2)}${w.usd_is_estimate ? ' (ước)' : ''}` : ''}</span></div>
    <h3 class="hz-h">Tệp nộp · ${w.files.length}</h3>
    ${w.files.length ? h`<ul class="hz-rules">${w.files.map((f) => h`<li><span class="mono">${f.name}</span> <span class="small muted">${size(f.bytes)}</span></li>`)}</ul>` : h`<p class="small muted">Lượt này không có tệp nộp.</p>`}
    <h3 class="hz-h">Lời đáp cuối${isNum(w.final_chars) && w.final_chars ? ` · ${w.final_chars.toLocaleString('vi-VN')} ký tự` : ''}</h3>
    <div class="doc hz-final" data-final tabindex="0"><p class="muted" role="status">Đang tải lời đáp cuối…</p></div>`,
  h`${log ? h`<a class="btn" href="#/luot/${log.trace}" data-close>Xem từng bước của lượt này</a>` : ''}<a class="btn primary" href="/api/dist/works/${w.id}" download>Tải bài làm (.zip)</a>`);
  const box = dlg.querySelector('[data-final]');
  try {
    const r = await api(`/api/work/${w.id}`);
    if (box.isConnected) box.innerHTML = r.final ? md(r.final) : '<p class="muted">Lượt này không có lời đáp cuối, chỉ có tệp nộp.</p>';
  } catch (e) { if (box.isConnected) box.textContent = `Không tải được lời đáp cuối: ${e.message}`; }
};

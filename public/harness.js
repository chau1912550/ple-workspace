// Harness & Tool (#/harness): what the team downloads to run tasks, and who runs what. The tabs, in the order a
// member needs them:
//   1 Tải harness        the team's Hermes harness, packed on Châu's machine, with how to use it;
//   2 Tool của agent     the tools the agent has in that harness, and a page for each (what it does, when, how);
//   3 Tool và người chạy  the project's tool groups and the tools members post, each with the people who run it;
//   4 Bảng theo dõi       the run monitor.
// This file also holds what the pack index brings for the 29 dev tasks (stage 02 of the nav):
//   the table "Bài làm đã chạy" (tab of #/luot): the work of the runs worth opening (valid, finished, score above 0);
//   the work panel: the delivered file (Word, workbook, code) and the final message, with the task ("Đề & yêu cầu")
//   and the engineers' remarks beside it, and two buttons that start a ticket or a lesson from that run. One code for
//   both places it shows: inside a task dossier (#/bai/<task>?tab=bai-lam, dossier.js) and in a dialog (a run's page).
// Sources: GET /api/dist (read-only project data, made by tools/pack_for_team.py of the hackathon project), and the
// team's own data in S.d.state.tools and S.d.state.toolRunners. Never grader output.
// Every text from either source goes through h`` (escaped); the final message goes through md(), which escapes too.
import { S, $, h, raw, api, toast, refresh, render, openDialog, copy, avatar, who, when, ago, scoreHtml, md, actions, changes, PEOPLE, DISC, OWNER_OF,
  taskOf, commentsOf, commentsHtml, sendComment, insertMention, pullCmd } from './core.js';
import { newTicketDialog, BENCH } from './runs.js';
import { workHref, worksHref, taskHref } from './routes.js';

const TEAM = ['chau', 'phuong', 'hoc', 'tuan', 'hung'];
export const ROUTE = { api: 'API Vertex (trả tiền)', plan: 'Gói Antigravity', cu: 'Harness cũ' };
const ROUTES = ['api', 'plan', 'cu'];
const TOOL_ACCEPT = '.zip,.py,.sh,.mjs,.js,.ps1,.md,.txt,.json,.yaml,.yml,.toml,.ipynb';
const MAX_TOOL = 3 * 1024 * 1024;

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const dec = (x, d = 1) => (isNum(x) ? x.toFixed(d).replace('.', ',') : '—');
const size = (n) => (!isNum(n) ? '—' : n >= 1048576 ? `${dec(n / 1048576, 1)} MB` : `${Math.max(1, Math.round(n / 1024)).toLocaleString('vi-VN')} KB`);
const here = () => (location.hash || '').split('?')[0] === '#/harness';
// The pages that show something from the pack index: painted again when it arrives.
const packPage = () => /^#\/(harness|luot|bai)(\/|\?|$)/.test(location.hash || '');

// The packs: null → { loading } → { data } or { error } ("Tải lại" loads again). They are loaded once, and again when
// the page's data names a newer pack (the bell's light check brings that in): the list on screen stays until the new
// one has arrived.
let DI = null;
const newestPack = () => { const b = S.d.builds?.[0]; return b ? `${b.id}|${b.made}` : ''; };
function load() {
  const key = newestPack();
  DI = { data: DI?.data, loading: !DI?.data, busy: true, key };
  api('/api/dist').then((d) => { DI = { data: d, key }; }, (e) => { DI = DI.data ? { data: DI.data, key } : { error: e.message, key }; }).then(() => { if (packPage()) render(); });
}
export const packs = () => DI?.data || null;
// For a page that needs the index: starts loading it when needed. { data } once there, { loading } or { error } before.
export function packState() {
  if (!DI || (!DI.busy && DI.key !== newestPack())) load();
  return DI;
}
// The work of a run that matches a run with a log (same task, started within 6 minutes), and the other way round.
const near = (a, b) => Math.abs(Date.parse(String(a).replace(' ', 'T')) - Date.parse(String(b).replace(' ', 'T'))) < 6 * 60e3;
export const logOfWork = (w) => S.d.runs.find((r) => r.task === w.task && near(r.started, w.date));
export const workOfLog = (r) => packs()?.works.find((w) => w.task === r.task && near(r.started, w.date));
// Who runs a tool: what the team set on the web, else the default that came with the pack.
const runnersOf = (t) => S.d.state.toolRunners?.[t.id] ?? t.runners ?? [];
const canAssign = (t) => S.as === 'chau' || (!!t.by && t.by === S.as);
const allTools = (d) => [...d.tools.map((t) => ({ ...t, kind: 'doi' })), ...(S.d.state.tools || []).map((t) => ({ ...t, what: t.purpose, kind: 'tv' }))];
const toolById = (id) => { const d = packs(); return d ? allTools(d).find((t) => t.id === id) : null; };

export function harnessFacts() {
  const d = packs();
  if (!d) return [];
  return [[d.harness.length ? when(d.harness[0].made).slice(0, 5) : '—', 'bản harness mới nhất', '#/harness'],
    [`${d.tools.length + (S.d.state.tools || []).length}`, 'tool', '#/harness?tab=tool']];
}

export function viewHarness(query) {
  const q = new URLSearchParams(query || '');
  // The third tab of old, "Kết quả đã chạy", is now "Bài làm đã chạy" under 29 bài dev: its addresses move there
  // before this view is reached (routes.js, legacyTarget).
  const tab = ['agent', 'tool', 'theo-doi'].includes(q.get('tab')) ? q.get('tab') : 'tai';
  packState();
  const d = packs();
  const latest = d?.harness[0];
  // ?t=<tool> goes to that tool, once per arrival at the address (a link from a mention or the activity log): repaints
  // after a save do not move the page again.
  const target = tab === 'tool' ? q.get('t') : '';
  if (target && d && S.hzHash !== location.hash) {
    S.hzHash = location.hash;
    setTimeout(() => goToTool(target), 0);
  }
  const lead = {
    tai: 'Harness Hermes đội đang dùng, đóng gói từ máy Châu. Tải về, kiểm offline miễn phí, rồi chạy bài trên máy của bạn.',
    agent: 'Những tool agent có trong harness của đội khi làm bài: tool đội viết thêm, lệnh đội đặt sẵn trong máy bài, và tool có sẵn của Hermes.',
    tool: 'Các tool của đội và tool từng người tự viết. Mỗi tool ghi rõ ai chạy, để không ai chạy trùng và không việc nào bị bỏ sót.',
    'theo-doi': 'Xem một lượt Hermes đang chạy trên máy bạn: từng lời gọi model, token, trúng cache và tiền đã tiêu so với trần.',
  }[tab];
  const main = tab === 'tai' || tab === 'agent' ? (latest ? h`<a class="btn primary" href="/api/dist/harness/${latest.id}" download>Tải gói harness (.zip)</a>` : '')
    : tab === 'tool' ? h`<button class="btn primary" data-act="hz-tool-new">Đăng tool</button>` : h`<button class="btn primary" data-act="hz-monitor-copy">Chép prompt dựng bảng</button>`;
  const body = tab === 'theo-doi' ? tabMonitor() : !DI || DI.loading ? h`<p class="empty" role="status">Đang tải danh sách gói…</p>`
    : DI.error ? h`<div class="empty stack"><p>Không tải được danh sách gói: ${DI.error}</p><div><button class="btn" data-act="hz-reload">Tải lại</button></div></div>`
      : tab === 'tai' ? tabDownload(d) : tab === 'agent' ? tabAgent(d, q.get('id') || '') : tabTools(d);
  return h`<div class="ph"><div><h1 tabindex="-1">Harness &amp; Tool</h1><p>${lead}</p></div>${main}</div>
  <div class="tabs page-tabs in-nav" role="tablist" style="margin-bottom:16px">
    <a role="tab" href="#/harness" aria-selected="${tab === 'tai'}">1 · Tải harness</a>
    <a role="tab" href="#/harness?tab=agent" aria-selected="${tab === 'agent'}">2 · Tool của agent${d?.agent_tools?.length ? ` · ${d.agent_tools.length}` : ''}</a>
    <a role="tab" href="#/harness?tab=tool" aria-selected="${tab === 'tool'}">3 · Tool và người chạy${d ? ` · ${d.tools.length + (S.d.state.tools || []).length}` : ''}</a>
    <a role="tab" href="#/harness?tab=theo-doi" aria-selected="${tab === 'theo-doi'}">4 · Bảng theo dõi lượt chạy</a>
  </div>${body}`;
}

// ---------- 1 · Tải harness ----------
// Which knowledge version of the web a pack carries: tools/pull_knowledge_web.py of the project records the version it
// pulled, and the pack copies that mark. When the newest published version is not in the pack yet the box says so,
// with the commands that put it there.
export const knowledgeOf = (v) => Number(v?.knowledge_version) || 0;
function knowledgeHtml(v) {
  const pub = S.d.state.published?.version || 0;
  const kv = knowledgeOf(v);
  if (!pub && !kv) return h`<p class="small muted"><b>Kiến thức từ web:</b> chưa có phiên bản nào được xuất bản. Gói này chỉ có kiến thức viết ở máy Châu.</p>`;
  if (kv >= pub) return h`<p class="small"><b>Kiến thức từ web:</b> <span class="tag-ok">bản v${kv} đã đóng vào gói này</span>${v.knowledge_pulled ? h`<span class="muted"> · kéo về ${when(v.knowledge_pulled)}</span>` : ''}</p>`;
  return h`<div class="hz-kn stack"><p><b>Web đã xuất bản kiến thức v${pub}</b>, ${kv ? `gói này mới mang v${kv}` : 'gói này chưa mang bản nào'}: bài học và note vừa duyệt chưa vào harness thật.</p>
    <p class="small">Châu chạy trên máy chạy bài: <span class="mono">${pullCmd()}</span>, kiểm xong thì <span class="mono">python tools/pack_for_team.py</span> rồi đồng bộ lên web.</p></div>`;
}
function tabDownload(d) {
  const v = d.harness[0];
  if (!v) {
    return h`<div class="empty stack"><p><b>Chưa có gói harness trên web.</b></p>
      <p>Châu tạo gói trên máy chạy bài: ở dự án hackathon chạy <span class="mono">python tools/pack_for_team.py</span>, rồi ở ple-workspace chạy <span class="mono">node --env-file=.env.vercel tools/sync-vercel.mjs</span>.</p></div>`;
  }
  const step = (n, title, text) => h`<li class="kit-step"><span class="kit-no">${n}</span><div class="stack" style="gap:6px"><h3>${title}</h3>${text ? h`<p class="small muted">${text}</p>` : ''}</div></li>`;
  return h`<div class="hz">
    <section class="card stack">
      <div class="row" style="justify-content:space-between;gap:12px"><h2>Bản mới nhất</h2><span class="chip">Đóng gói ${when(v.made)}${v.commit ? ` · commit ${v.commit}` : ''}</span></div>
      <p class="mono hz-id">${v.id}.zip</p>
      <p class="small muted">${size(v.bytes)} nén · ${size(v.raw_bytes)} sau khi giải nén · ${v.files ?? '—'} tệp</p>
      ${knowledgeHtml(v)}
      <div style="overflow-x:auto"><table class="tbl"><tr><th>Trong gói</th><th class="num">Số tệp</th><th>Để làm gì</th></tr>
        <tr><td class="mono">DOC-TRUOC.md</td><td class="num">1</td><td>Hướng dẫn dùng gói. Đọc tệp này trước tiên.</td></tr>
        ${v.parts.map((p) => h`<tr><td class="mono">${p.name}/</td><td class="num">${p.files ?? '—'}</td><td>${p.what}</td></tr>`)}</table></div>
      ${d.agent_tools?.length ? h`<p class="small">Trong harness này agent có <b>${d.agent_tools.length} tool</b>, ${d.agent_tools.filter((t) => t.kind !== 'hermes').length} cái do đội viết. <a href="#/harness?tab=agent">Xem từng tool làm gì</a></p>` : ''}
      <div class="row"><button class="btn" data-act="hz-howto">Đọc hướng dẫn trong gói</button>
        <span class="small muted hz-sha">SHA-256 <span class="mono">${v.sha256.slice(0, 16)}…</span> <button class="quiet-act" data-act="hz-copy" data-text="${v.sha256}">Chép mã đầy đủ</button></span></div>
    </section>
    <h2 class="sec-h">Dùng thế nào</h2>
    <ol class="kit-steps">
      ${step(1, 'Tải gói và giải nén')}
      ${step(2, 'Kiểm offline, miễn phí', h`Chạy <span class="mono">python tools/test_hermes_harness.py</span> và <span class="mono">python tools/test_hermes_toolkit.py</span>. Hai lệnh này không cần khóa và không gọi model.`)}
      ${step(3, 'Sửa kiến thức hay prompt', h`Sửa <span class="mono">skills/*.md</span> hoặc <span class="mono">prompts/task-agent.md</span>, rồi chạy <span class="mono">python tools/build_hermes_team.py</span> để sinh lại skill và prompt của Hermes. Không sửa lõi Hermes.`)}
      ${step(4, 'Chạy một bài (trả tiền, có trần)')}
      ${step(5, 'Gửi kết quả lên web', h`Vào <a href="#/luot">29 bài dev</a>, mở hồ sơ bài vừa chạy, làm bước 2 đến 4 (đọc log, đóng gói, tải lên). Có bản sửa harness thì báo Châu hoặc Phương: đội giữ một bản harness duy nhất.`)}
    </ol>
    <section class="card stack"><h2>Luật khi dùng gói</h2>
      <ul class="hz-rules"><li>Gói chỉ dùng trong đội Kaggle. Không gửi ra ngoài đội, không đưa lên kho công khai.</li>
        <li>Harness và skill không đọc grader, đáp án hay <span class="mono">artifacts/</span>; không rẽ nhánh theo tên bài.</li>
        <li>Không dán khóa hay token vào chat, vào tệp trong gói hay lên web. Khóa do mỗi người tự nhập trên máy mình.</li></ul></section>
    ${d.harness.length > 1 ? h`<section class="card stack"><h2>Các bản trước · ${d.harness.length - 1}</h2>
      <div style="overflow-x:auto"><table class="tbl"><tr><th>Bản</th><th>Đóng gói</th><th>Kiến thức từ web</th><th class="num">Dung lượng</th><th></th></tr>
        ${d.harness.slice(1).map((o) => h`<tr><td class="mono small">${o.id}</td><td>${when(o.made)}${o.commit ? ` · ${o.commit}` : ''}</td><td>${knowledgeOf(o) ? `v${knowledgeOf(o)}` : h`<span class="muted">chưa mang</span>`}</td><td class="num">${size(o.bytes)}</td><td><a href="/api/dist/harness/${o.id}" download>Tải về</a></td></tr>`)}</table></div></section>` : ''}
  </div>`;
}
// ---------- 2 · Tool của agent: what the agent can call in the harness, and a page for each tool ----------
// The list comes with the pack index (agent_tools: the team's description of each tool, and for the team's own tools
// what the tool says about itself in its code). A tool's name is a link to its page (#/harness?tab=agent&id=<tool>).
const AT_KIND = {
  doi: ['Tool của đội, model gọi trực tiếp', 'Đội viết thêm vào Hermes. Model gọi bằng tên như mọi tool khác.'],
  lenh: ['Lệnh của đội trong máy bài', 'Script đội chép vào /tmp/team của máy bài. Model chạy bằng terminal hay edit_and_run.'],
  hermes: ['Tool có sẵn của Hermes', 'Đi kèm Hermes Agent, đội không sửa. Tên và số lượng đúng như model nhận trong lượt chạy 11/12.'],
};
const atHref = (id) => `#/harness?tab=agent&id=${encodeURIComponent(id)}`;
const dayVi = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '');
const atDates = (t) => [t.added ? `thêm ${dayVi(t.added)}` : '', t.changed && t.changed !== t.added ? `sửa ${dayVi(t.changed)}` : ''].filter(Boolean).join(' · ');
function tabAgent(d, id) {
  const list = d.agent_tools || [];
  if (id) return agentToolPage(d, list, id);
  if (!list.length) {
    return h`<p class="empty">Gói trên web chưa kèm danh sách tool của agent. Châu chạy <span class="mono">python tools/pack_for_team.py</span> ở dự án hackathon rồi đồng bộ lên web.</p>`;
  }
  const v = d.harness[0];
  return h`<div class="hz agt">
    ${v ? h`<p class="small muted">Theo gói <span class="mono">${v.id}</span>, đóng ${when(v.made)}. Bấm tên một tool để mở trang của nó: làm gì, dùng khi nào, gọi thế nào, đã đo được gì.</p>` : ''}
    ${Object.keys(AT_KIND).map((kind) => {
      const rows = list.filter((t) => t.kind === kind);
      if (!rows.length) return '';
      const dated = rows.some((t) => atDates(t));
      return h`<section class="card stack"><div><h2>${AT_KIND[kind][0]} · ${rows.length}</h2><p class="small muted">${AT_KIND[kind][1]}</p></div>
        <div style="overflow-x:auto"><table class="tbl at-tbl"><tr><th>Tool</th><th>Làm gì</th><th>Dùng khi</th>${dated ? h`<th>Cập nhật</th>` : ''}</tr>
          ${rows.map((t) => h`<tr><td><a class="mono at-link" href="${atHref(t.id)}">${t.name}</a>${t.title ? h`<span class="at-t">${t.title}</span>` : ''}</td>
            <td>${t.what || h`<span class="muted">chưa có mô tả tiếng Việt</span>`}</td><td class="small">${t.when || '—'}</td>${dated ? h`<td class="small at-d">${atDates(t) || '—'}</td>` : ''}</tr>`)}</table></div></section>`; })}
  </div>`;
}
function agentToolPage(d, list, id) {
  const i = list.findIndex((t) => t.id === id);
  const back = h`<p class="at-back"><a href="#/harness?tab=agent">← Tất cả tool của agent</a></p>`;
  if (i < 0) return h`${back}<p class="empty">Tool <span class="mono">${id}</span> không có trong gói hiện tại.</p>`;
  const t = list[i];
  const fact = (k, v) => (v ? h`<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
  const near = (x, label) => (x ? h`<a href="${atHref(x.id)}"><span class="small muted">${label}</span><span class="mono">${x.name}</span></a>` : h`<span></span>`);
  return h`<div class="hz agt">${back}
    <section class="card stack">
      <div class="row" style="justify-content:space-between;gap:12px"><h2 class="mono at-name">${t.name}</h2><span class="chip">${AT_KIND[t.kind][0]}</span></div>
      ${t.title ? h`<p class="at-title">${t.title}</p>` : ''}
      ${t.what ? h`<p>${t.what}</p>` : h`<p class="muted">Tool này chưa có mô tả tiếng Việt; phần mô tả gốc trong mã ở cuối trang.</p>`}
      <dl class="at-facts">${fact('Dùng khi', t.when)}${fact('Trả về', t.gives)}${fact('Giới hạn', t.limits)}${fact('Đã đo, đã kiểm', t.proof)}
        ${fact('Cập nhật', atDates(t))}${t.source ? h`<div><dt>Trong gói</dt><dd class="mono small">${t.source}</dd></div>` : ''}</dl>
    </section>
    ${t.how ? h`<section class="card stack"><h3>Cách gọi</h3><pre class="at-pre">${t.how}</pre></section>` : ''}
    ${t.doc ? h`<details class="card at-doc"><summary>Lời tool tự mô tả trong mã (tiếng Anh) · ${t.doc.length.toLocaleString('vi-VN')} ký tự</summary><pre class="at-pre">${t.doc}</pre></details>` : ''}
    <nav class="at-near" aria-label="Tool trước và tool sau">${near(list[i - 1], 'Tool trước')}${near(list[i + 1], 'Tool sau')}</nav>
  </div>`;
}
// ---------- 4 · Bảng theo dõi lượt chạy: sample pictures, how to read the board, and a prompt for the member's AI ----------
// The monitor (http://localhost:8791) reads the logs of a run on the machine that runs it, so the web cannot show a
// member's run. What the web gives instead: what the board looks like (public/kit/monitor.png, made from sample words
// by tools/make_monitor_sample.py of the project) and a prompt that has the member's AI build the same board over the
// member's own logs. The prompt names no task and holds no key.
export const MONITOR_PROMPT = `Bạn là kỹ sư phần mềm làm việc ngay trên máy tôi. Tôi là thành viên đội PLE, chạy bài bằng gói harness Hermes của đội: model Gemini 4 Neon mức XHIGH qua API Vertex (trả tiền, có trần). Hãy dựng cho tôi một bảng theo dõi lượt chạy, mở ở http://localhost:8791, bố cục như ảnh mẫu tôi đính kèm (monitor.png).

1. DỮ LIỆU CÓ SẴN, CHỈ ĐỌC
Lệnh tools/run_hermes_vertex.sh <bài> <trần USD> bật proxy tools/trace_proxy.py. Mỗi lượt có một thư mục /root/ple/api-trace/<nhãn>/ trong WSL:
- state.json: label, started, cap_usd, spent_usd, calls, errors, blocked, tokens { prompt, cached, output, thoughts }.
- calls.jsonl: mỗi dòng một lời gọi model: i, t (giây epoch lúc bắt đầu), secs, model, judge, status, sent (lượt mới nhất harness gửi: đề, hoặc kết quả tool ở parts[].result_of và parts[].result), thoughts (suy nghĩ tóm tắt của Neon), text, calls [{ name, args }], tokens, usd, usd_total, error.
- task.txt (tên bài), harness.txt, run.out (nhật ký bộ kit).
Trước khi viết, đọc tools/trace_proxy.py để lấy đúng tên trường. Mã khác mô tả này thì theo mã. Thư mục nằm chỗ khác trên máy tôi thì hỏi tôi một câu rồi làm tiếp.

2. VIỆC CẦN LÀM
a) Một server Python chỉ dùng thư viện chuẩn, một tệp, chỉ nghe 127.0.0.1:8791, chỉ đọc log:
   - /api/runs: các lượt, mới nhất trước; lượt có log đổi trong 180 giây gần đây là "đang chạy".
   - /api/run?id=<nhãn>: tổng của lượt và từng lời gọi.
b) Một trang HTML một tệp (HTML, CSS, JavaScript thuần; không thư viện, không tải gì từ mạng), chữ tiếng Việt, số kiểu Việt Nam, tự làm mới mỗi 6 giây và giữ nguyên các ô người xem đang mở.
c) Bố cục từ trên xuống, theo ảnh mẫu:
   - Thanh đầu: tên bảng, ô chọn bài, ô chọn lượt (giờ bắt đầu, số lời gọi, tiền đã tiêu), chấm trạng thái, giờ cập nhật và nút "Làm mới".
   - "Lượt API đang xem": năm ô, mỗi ô một con số kèm mốc so và trạng thái bằng chữ (không chỉ bằng màu):
     1. Tiền so với trần: thanh tiến độ có vạch ở 80%; chữ "Trong trần", "Sắp chạm trần" (từ 80%) hay "Đã chạm trần"; tiền mỗi phút; khi lượt còn chạy thì ước số phút còn lại tới trần.
     2. Đọc từ cache: phần trăm, chữ "Tốt" (từ 80%), "Cần xem", "Kém" (dưới 50%); đường nhỏ vẽ phần trăm cache của từng lời gọi; số lời gọi trượt cache (dưới 50%, không tính lời gọi đầu) và tiền của chúng.
     3. Thời gian: số phút; "Đang chạy", "Đã xong", hoặc "Có thể đang đứng" khi lượt còn chạy mà hơn 10 phút chưa có lời gọi mới; lời gọi gần nhất xong cách đây bao lâu.
     4. Lời gọi: số lời gọi model và tool, số giây trung bình, lời gọi chậm nhất, số lỗi.
     5. Điểm: điểm của lượt nếu đã có trong kết quả của tôi, không thì ghi vì sao chưa có.
   - Dưới năm ô, các ô gập (nhớ ô nào đang mở): "Tiền đi đâu" (biểu đồ cột, mỗi cột một lời gọi, cột trượt cache tô màu khác và có chữ trong chú giải, bấm cột thì cuộn tới bước đó; bảng 5 lời gọi tốn nhất); "5 lời gọi chậm nhất"; "Tool theo tên" kèm "Skill agent đã mở" (tên lấy từ tham số của tool skill) và "Tệp agent ghi hay sửa nhiều nhất" (đường dẫn lấy từ tham số); "Lỗi và lần bị chặn".
   - Bảng chỉ số: trạng thái; thời gian; trong đó chờ model (tổng secs); lời gọi model (kèm số lần bị chặn vì trần); lời gọi tool; theo loại; token vào; tỉ lệ đọc từ cache (cached chia prompt); token ra; token suy nghĩ; số ký tự suy nghĩ đọc được; chi phí so với trần.
   - "Nhịp làm việc theo thời gian": một làn ngang, mỗi lời gọi tool một vạch tô màu theo loại, vạch vàng ở bước có suy nghĩ; rê chuột hiện giờ và tên, bấm thì cuộn tới bước đó.
   - "Từng bước": mỗi lời gọi một khối: giờ mm:ss, số thứ tự, số giây, token vào và phần trăm cache, token ra và suy nghĩ, tiền của bước và tổng; hộp "Neon nghĩ"; lời model nói; mỗi lời gọi tool là một ô gập (tên, tham số); ô gập "Nhận vào" cho kết quả tool. Có ô lọc theo chữ.
   - Cuối trang: ô gập nhật ký bộ kit (run.out).
d) Ảnh mẫu có hai cột "Gói" và "API" vì máy trưởng nhóm có cả lượt chạy bằng gói Antigravity. Máy tôi chỉ có lượt API: chỉ làm cột API, bỏ cột "Gói" và cột so sánh.
e) Phân loại tool theo tên (chuỗi con, không phân biệt hoa thường): shell, run_command, terminal, process là "lệnh"; read, view, list, search là "đọc"; write, create là "ghi"; edit, replace, patch là "sửa"; còn lại là "khác".
f) Tiền lấy từ usd và usd_total của log, không tự tính lại.
g) Khi không đọc được server: giữ nguyên số đang hiện, hiện một dải báo "mất kết nối" kèm giờ của lần đọc cuối, và tự thử lại. Không để trang trắng.

3. LUẬT, KHÔNG ĐƯỢC LÀM KHÁC
- Chỉ đọc. Không sửa harness, skill, prompt, log hay kết quả.
- Không đọc grader/, đáp án, artifacts/, tests/ của bộ dữ liệu.
- Không mở, không in, không chép khóa hay token (local.env, các tệp .env).
- Không gọi model, không gọi API trả tiền, không chạy bài.
- Mọi chuỗi lấy từ log phải thoát HTML trước khi chèn vào trang: log có lệnh shell và nội dung tệp.
- Không gửi log hay nội dung đề ra ngoài máy.

4. KIỂM TRƯỚC KHI BÁO XONG
- Mở http://localhost:8791 được, console không lỗi; nền sáng và nền tối đều đọc rõ.
- Chưa có lượt nào thì trang ghi "Chưa có lượt API nào", không lỗi.
- Với một lượt có thật: chi phí và số lời gọi trên trang khớp state.json; số khối ở "Từng bước" khớp số dòng của calls.jsonl.

Xong thì báo tôi: các tệp đã tạo (đặt trong thư mục dashboard/ của dự án), lệnh bật và lệnh tắt bảng, và những gì chưa kiểm được.`;
// One part of the board: its picture, what it shows, and what to do about what it shows.
const MONITOR_PARTS = [
  ['monitor-tong-quan', 1440, 656, 'Lượt API đang xem', 'Năm con số của lượt, mỗi số kèm mốc so và trạng thái bằng chữ. Nhìn chỗ này trước.',
    [['Tiền so với trần', 'Thanh có vạch ở 80% trần. "Trong trần", "Sắp chạm trần" hay "Đã chạm trần"; khi lượt còn chạy, bảng ước còn bao nhiêu phút tới trần ở tốc độ tiêu hiện tại. Chạm trần thì proxy chặn các lời gọi tiếp theo.'],
      ['Đọc từ cache', 'Trên 80% là tốt, dưới 50% là kém. Bảng đếm số lời gọi trượt cache và số tiền chúng tốn: đây thường là chỗ mất tiền nhiều nhất.'],
      ['Thời gian', 'Khi lượt còn chạy, bảng ghi lời gọi gần nhất xong cách đây bao lâu. Hơn 10 phút không có lời gọi mới thì ghi "Có thể đang đứng": xem nhật ký bộ kit ở cuối bảng.'],
      ['Tiền đi đâu', 'Mỗi cột là một lời gọi model, cột vàng là lời gọi trượt cache; bấm cột để tới đúng bước. Dưới đó là 5 lời gọi tốn nhất, 5 lời gọi chậm nhất, tool theo tên, skill agent đã mở và tệp agent sửa nhiều nhất.']]],
  ['monitor-chi-so', 1440, 670, 'Chỉ số của lượt', 'Bảng đủ các tổng: thời gian, lời gọi, token, chi phí, điểm.',
    [['Chờ model và chạy tool', 'Phần lớn thời gian của một lượt Hermes là chờ model.'],
      ['Lời gọi tool theo loại', 'Đọc, lệnh, sửa, ghi. Nhiều lần "sửa" trên cùng một tệp là dấu hiệu agent làm lại việc.'],
      ['Token suy nghĩ', 'Tính tiền như token ra. Lượt nghĩ nhiều mà ít gọi tool thì đọc hộp "Neon nghĩ" xem nó vướng ở đâu.']]],
  ['monitor-nhip', 1440, 188, 'Nhịp làm việc theo thời gian', 'Mỗi vạch là một lời gọi tool, tô màu theo loại; vạch vàng là bước có suy nghĩ của Neon.',
    [['Khoảng trống dài', 'Agent đang chờ model, hoặc một lệnh chạy lâu. Rê chuột lên vạch ngay trước đó để biết lệnh nào.'],
      ['Cụm vạch dày ở cuối', 'Thường là vòng soát và sửa tệp nộp. Bấm một vạch để nhảy tới đúng bước ở phần dưới.']]],
  ['monitor-buoc', 1440, 893, 'Từng bước', 'Mỗi lời gọi model một khối: giờ, token vào và phần trăm cache, token ra, tiền của bước và tổng.',
    [['Hộp "Neon nghĩ"', 'Suy nghĩ tóm tắt của model ở bước đó. Đây là chỗ thấy agent hiểu đề thế nào và vì sao chọn cách làm.'],
      ['Các ô gập tool', 'Tên tool và tham số; mở ra để xem lệnh hay nội dung ghi. "Nhận vào" là kết quả tool gửi lại cho model.'],
      ['Ô lọc', 'Gõ tên tệp hay một chữ trong lệnh để chỉ còn các bước liên quan.']]],
];
// The page follows the team's layout rules and three of the taste skill's that fit a work tool: no caption under a
// picture (what a picture is stands beside it), a linked picture answers the pointer (it grows a little inside its
// frame), and one action is offered at most twice on a screen.
function tabMonitor() {
  // A picture of the board, in a frame that reads as the page it is: its address on top, the picture linked to full size.
  const shot = (name, w, hgt, alt) => h`<a class="mo-win" href="/kit/${name}.png" target="_blank" rel="noopener" aria-label="${alt} Mở ảnh cỡ thật ở thẻ mới.">
      <span class="mo-bar" aria-hidden="true">localhost:8791</span>
      <span class="mo-pic"><img src="/kit/${name}.png" width="${w}" height="${hgt}" loading="lazy" alt=""></span></a>`;
  const step = (n, title, body) => h`<li class="mo-step"><span class="kit-no">${n}</span><h3>${title}</h3>${body}</li>`;
  const b = BENCH.hermes;
  return h`<div class="hz mo">
    <section class="mo-top">
      <div class="stack">
        <h2 class="mo-h">Thấy agent đang làm gì khi lượt còn chạy</h2>
        <p>Trong lúc một lượt Hermes chạy, bộ kit chỉ in vài dòng. Bảng theo dõi đọc log của proxy trên máy bạn và cho thấy từng lời gọi model: Neon nghĩ gì, gọi tool nào, đã tiêu bao nhiêu. Bạn dừng sớm được một lượt đi sai hướng, không phải chờ tới điểm số.</p>
        <dl class="mo-facts">
          <div><dt>${b.min} phút</dt><dd>một bài dev, trung bình công khai của Neon trên Hermes</dd></div>
          <div><dt>$${b.usd.toFixed(2).replace('.', ',')}</dt><dd>tiền API một bài, cùng nguồn</dd></div>
          <div><dt>6 giây</dt><dd>bảng tự làm mới một lần</dd></div>
        </dl>
        <p class="small muted">Bảng đọc log trên máy đang chạy bài, nên web này không hiện được lượt của bạn: mỗi người dựng bảng trên máy mình. Dựng bảng không gọi model, không tốn tiền API.</p>
        <p class="small muted">Ảnh bên là ảnh mẫu: chữ mẫu thay cho nội dung bài, con số là số đo thật của một lượt của đội. Hai cột "Gói" và "API" là của máy Châu; bảng trên máy bạn chỉ có cột API.</p>
      </div>
      ${shot('monitor', 1440, 1700, 'Ảnh mẫu cả bảng theo dõi: năm ô tổng quan của lượt, tiền của từng lời gọi, bảng chỉ số, rồi làn thời gian.')}
    </section>
    <h2 class="sec-h">Đọc bảng thế nào</h2>
    <ol class="mo-parts">${MONITOR_PARTS.map(([name, w, hgt, title, what, rows], i) => h`<li class="card mo-part">
      <div class="stack"><div class="mo-pt"><span class="kit-no">${i + 1}</span><h3>${title}</h3></div><p>${what}</p>
        <dl class="mo-read">${rows.map(([k, v]) => h`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></div>
      ${shot(name, w, hgt, `Ảnh mẫu phần ${title}.`)}</li>`)}</ol>
    <h2 class="sec-h">Dựng trên máy bạn · 4 bước</h2>
    <ol class="mo-steps">
      ${step(1, 'Chuẩn bị', h`<p>Gói harness của đội đã giải nén (tab <a href="#/harness">Tải harness</a>), WSL nơi bạn chạy <span class="mono">run_hermes_vertex.sh</span>, và một AI chạy được lệnh trên máy bạn, như Claude Code. AI chỉ chat trong trình duyệt không đọc được log trên máy.</p>`)}
      ${step(2, 'Tải ảnh mẫu', h`<p>AI nhìn ảnh để làm đúng bố cục.</p><a class="btn" href="/kit/monitor.png" download="bang-theo-doi-mau.png">Tải ảnh mẫu (.png)</a>`)}
      ${step(3, 'Dán prompt kèm ảnh', h`<p>Mở AI trong thư mục dự án, nơi có <span class="mono">tools/</span>. Chép prompt ở khung bên dưới, dán vào và đính ảnh mẫu. AI viết một server Python nhỏ và một trang HTML trong <span class="mono">dashboard/</span>, rồi báo lệnh bật và tắt.</p>`)}
      ${step(4, 'Chạy bài, mở bảng', h`<p>Bật bảng, mở <span class="mono">localhost:8791</span>, rồi chạy bài như thường: mỗi lượt cần Châu đồng ý và có trần. Lượt mới hiện sau lời gọi model đầu tiên.</p>`)}
    </ol>
    <section class="mo-prompt" aria-labelledby="mo-prompt-h">
      <div class="mo-ph"><div><h2 id="mo-prompt-h">Prompt</h2>
          <p class="small muted">${MONITOR_PROMPT.length.toLocaleString('vi-VN')} ký tự · chỉ đọc log · chỉ nghe trên máy bạn · không đọc grader hay khóa · không gọi API trả tiền · không nhắc tên bài nào</p></div>
        <button class="btn" data-act="hz-monitor-copy">Chép prompt</button></div>
      <textarea class="mo-text" readonly rows="18" aria-label="Nội dung prompt dựng bảng theo dõi">${MONITOR_PROMPT}</textarea>
    </section>
    <h2 class="sec-h">Nếu bảng dựng xong mà không đúng</h2>
    <dl class="mo-fix">
      <div><dt>Không thấy lượt nào</dt><dd>Hỏi AI thư mục <span class="mono">/root/ple/api-trace/</span> có trên máy bạn không. Lượt chỉ có log khi chạy qua <span class="mono">run_hermes_vertex.sh</span>.</dd></div>
      <div><dt>Số tiền lệch</dt><dd>Số đúng là <span class="mono">spent_usd</span> trong <span class="mono">state.json</span> của lượt. Bảo AI lấy thẳng số đó, không tự tính.</dd></div>
      <div><dt>Bố cục khác ảnh</dt><dd>Mở ảnh của đúng phần bị lệch ở mục "Đọc bảng thế nào", lưu về, dán cho AI và nói rõ khác chỗ nào.</dd></div>
      <div><dt>Muốn đội xem lượt của bạn</dt><dd>Bảng chỉ ở máy bạn. Làm bước 2 đến 4 trong hồ sơ bài (đọc log, đóng gói, tải lên) để lượt hiện trên web.</dd></div>
    </dl>
  </div>`;
}
actions['hz-monitor-copy'] = () => copy(MONITOR_PROMPT);
actions['hz-reload'] = () => { DI = null; render(); };
actions['hz-copy'] = (t) => copy(t.dataset.text || '', 'Đã chép.');
actions['hz-howto'] = () => {
  const v = packs()?.harness[0]; if (!v) return;
  openDialog('DOC-TRUOC.md', h`<div class="doc">${raw(md(v.howto || 'Gói này không kèm hướng dẫn.'))}</div>`, h`<a class="btn primary" href="/api/dist/harness/${v.id}" download>Tải gói harness (.zip)</a>`);
};

// ---------- 3 · Tool và người chạy ----------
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
    <p class="small muted">Người chạy ban đầu lấy theo bảng phân việc của đội. ${S.as === 'chau' ? 'Bấm "Đổi người chạy" ở từng tool để sửa.' : 'Châu đổi được người chạy của mọi tool; bạn đổi được ở tool mình đăng.'} Bài dev của từng người: trang <a href="#/luot">29 bài dev</a>.</p></section>
  <h2 class="sec-h">Tool trong gói của đội · ${d.tools.length} nhóm</h2>
  ${d.tools.length ? h`<div class="hz-tools">${all.filter((t) => t.kind === 'doi').map(toolCard)}</div>` : h`<p class="empty">Chưa có nhóm tool nào trên web. Châu chạy <span class="mono">python tools/pack_for_team.py</span> rồi đồng bộ lên web.</p>`}
  <h2 class="sec-h">Tool thành viên đăng · ${own.length}</h2>
  ${own.length ? h`<div class="hz-tools">${own.map(toolCard)}</div>`
    : h`<p class="empty">Chưa ai đăng tool riêng. Có script tự viết (tính toán, đọc bản vẽ, kiểm tệp nộp) thì bấm <b>Đăng tool</b> ở đầu trang để cả đội dùng và biết ai chạy.</p>`}`;
}
// A member's tool keeps its id across versions ("Cập nhật bản mới"), so its runners, its remarks and the earlier
// versions stay on the card. The last few earlier versions can still be downloaded (the server keeps their bytes).
function toolCard(t) {
  const rs = runnersOf(t);
  const own = t.kind === 'tv';
  const href = own ? `/api/tool-file/${t.id}` : `/api/dist/tools/${t.id}`;
  const hist = own ? t.history || [] : [];
  const v = t.v || 1;
  return h`<article class="card stack hz-tool" id="tool-${t.id}">
    <div class="row" style="justify-content:space-between;gap:8px"><h3 tabindex="-1">${t.name}</h3>${t.paid ? h`<span class="chip hz-paid">Trả tiền · cần Châu đồng ý</span>` : ''}</div>
    <p class="small">${t.what}</p>
    ${t.cmd ? h`<p class="mono small hz-cmd">${t.cmd}</p>` : ''}
    <p class="small muted">${own ? `Bản ${v} · ${t.fileName} · ${size(t.size)} · ${t.updatedAt ? `${who(t.updatedBy)} cập nhật ${ago(t.updatedAt)}` : `${who(t.by)} đăng ${ago(t.at)}`}` : `${t.files.length} tool · ${size(t.bytes)}`}</p>
    ${own && v > 1 && t.note ? h`<p class="small"><b>Bản ${v} đổi gì:</b> ${t.note}</p>` : ''}
    <div class="row hz-run"><span class="small muted">Người chạy:</span>${rs.length ? rs.map((u) => h`<span class="row hz-who">${avatar(u)}${who(u)}</span>`) : h`<b class="small">chưa giao ai</b>`}</div>
    <div class="row"><a class="btn sm" href="${href}" download>Tải về</a>
      ${own ? '' : h`<button class="btn sm" data-act="hz-files" data-id="${t.id}">Xem ${t.files.length} tool</button>`}
      ${own && canAssign(t) ? h`<button class="btn sm" data-act="hz-tool-up" data-id="${t.id}">Cập nhật bản mới</button>` : ''}
      ${canAssign(t) ? h`<button class="btn sm" data-act="hz-runners" data-id="${t.id}">Đổi người chạy</button>` : ''}
      ${own && canAssign(t) ? h`<button class="quiet-act danger" data-act="hz-tool-del" data-id="${t.id}">Xóa</button>` : ''}</div>
    ${hist.length ? h`<details class="hz-hist"><summary>${hist.length} bản trước</summary>
      <ul>${hist.map((x) => h`<li><span><b>Bản ${x.v}</b> · ${x.fileName} · ${size(x.size)} · ${who(x.by)} · ${when(x.at)}${x.note ? h`<br><span class="muted">${x.note}</span>` : ''}</span>
        ${x.file ? h`<a href="/api/tool-file/${t.id}?v=${x.v}" download aria-label="Tải bản ${x.v} của ${t.name}">Tải bản ${x.v}</a>` : h`<span class="muted">không còn giữ tệp</span>`}</li>`)}</ul></details>` : ''}
    ${commentsHtml('tool', t.id)}
  </article>`;
}
// A link to one tool (#/harness?tab=tool&t=<id>, from a mention or the activity log): bring its card into view.
function goToTool(id) {
  const card = document.getElementById(`tool-${id}`);
  if (!card) return toast('Tool này không còn trên web.', 'bad');
  card.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  card.querySelector('h3')?.focus({ preventScroll: true });
}
// The bytes of a chosen file as base64, in chunks (a spread over the whole file overflows the call stack).
async function fileB64(f) {
  const bytes = new Uint8Array(await f.arrayBuffer());
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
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
      await api('/api/tool', { name: val('name'), purpose: val('purpose'), cmd: val('cmd'), runners: pickedIn(dlg), fileName: f.name, data: await fileB64(f) });
      dlg.close(); toast(`Đã đăng tool ${val('name')}`); await refresh();
    } catch (e) { say(e.message); btn.disabled = false; }
  };
};
actions['hz-tool-up'] = (el) => {
  const t = toolById(el.dataset.id); if (!t) return;
  const v = (t.v || 1) + 1;
  const dlg = openDialog(`Cập nhật ${t.name} lên bản ${v}`, h`<p class="small muted">Bản đang dùng: bản ${v - 1} · ${t.fileName} · ${size(t.size)}. Người chạy, phần trao đổi và các bản trước được giữ nguyên; bản ${v - 1} vẫn tải lại được ở mục "bản trước".</p>
    <form class="form" style="padding:0" novalidate>
    <label>Tệp của bản mới<input type="file" name="file" accept="${TOOL_ACCEPT}"><span class="help">Một tệp script hoặc một gói .zip, tối đa 3 MB. Không để khóa, token hay tệp .env trong gói: web kiểm và từ chối.</span></label>
    <label>Bản này đổi gì<textarea name="note" rows="2" maxlength="300" placeholder="Ví dụ: sửa lỗi đọc lớp có dấu cách; thêm cột đơn vị"></textarea></label>
    <label>Dùng để làm gì<textarea name="purpose" rows="3" maxlength="400">${t.purpose || ''}</textarea></label>
    <label>Lệnh chạy (không bắt buộc)<input name="cmd" maxlength="300" autocomplete="off" value="${t.cmd || ''}"></label></form>`,
  h`<span class="small tag-bad" data-msg role="alert"></span><button class="btn primary" data-yes>Đăng bản ${v}</button>`);
  const say = (m) => { dlg.querySelector('[data-msg]').textContent = m; };
  dlg.querySelector('[data-yes]').onclick = async (ev) => {
    const f = dlg.querySelector('input[name="file"]').files[0];
    const val = (n) => dlg.querySelector(`[name="${n}"]`).value.trim();
    if (!f) return say('Chọn tệp của bản mới trước.');
    if (f.size > MAX_TOOL) return say('Tệp quá 3 MB: bỏ bớt tệp lớn rồi nén lại.');
    if (val('note').length < 5) return say('Viết một câu: bản này đổi gì so với bản trước.');
    if (val('purpose').length < 10) return say('Viết một câu: tool này dùng để làm gì.');
    const btn = ev.currentTarget; btn.disabled = true; say('');
    try {
      const r = await api('/api/tool-update', { id: t.id, note: val('note'), purpose: val('purpose'), cmd: val('cmd'), fileName: f.name, data: await fileB64(f) });
      dlg.close(); toast(`${t.name} đã lên bản ${r.tool.v}`); await refresh();
    } catch (e) { say(e.message); btn.disabled = false; }
  };
};
actions['hz-tool-del'] = (el) => {
  const t = toolById(el.dataset.id); if (!t) return;
  const dlg = openDialog('Xóa tool?', h`<p>Xóa <b>${t.name}</b> (${t.fileName}) khỏi web, cùng các bản trước và phần trao đổi của nó. Không lấy lại được; muốn có lại thì đăng lần nữa.</p>`,
    h`<span class="small tag-bad" data-msg role="alert"></span><button class="btn primary" data-yes>Xóa hẳn</button>`);
  dlg.querySelector('[data-yes]').onclick = async () => {
    try { await api('/api/tool-delete', { id: t.id }); dlg.close(); toast('Đã xóa tool'); await refresh(); } catch (e) { dlg.querySelector('[data-msg]').textContent = e.message; }
  };
};

/// ---------- Bài làm đã chạy (a tab of #/luot) ----------
export const usdCell = (w) => (isNum(w.usd) ? h`$${dec(w.usd, 2)}${w.usd_is_estimate ? h` <span class="small muted">ước</span>` : ''}` : h`<span class="muted">—</span>`);
const leftOut = (d) => (d.works_left_out || []).reduce((n, x) => n + x.n, 0);
// The works of every task, filtered by route and task. "Xem bài" opens the run's work in its task dossier.
export function tabWorks(d, q) {
  if (!d.works.length) return h`<p class="empty">Chưa có bài làm nào trên web. Châu chạy <span class="mono">python tools/pack_for_team.py</span> ở dự án hackathon rồi đồng bộ lên web.</p>`;
  const routes = ROUTES.filter((r) => d.works.some((w) => w.route === r));
  const route = routes.includes(q.get('duong')) ? q.get('duong') : '';
  const tasks = [...new Set(d.works.map((w) => w.task))].sort();
  const task = tasks.includes(q.get('bai')) ? q.get('bai') : '';
  const base = d.works.filter((w) => !task || w.task === task);
  const list = base.filter((w) => !route || w.route === route);
  const out = leftOut(d);
  return h`<div class="row hz-filter" role="group" aria-label="Lọc theo đường chạy">
    ${[['', 'Tất cả'], ...routes.map((r) => [r, ROUTE[r]])].map(([r, label]) => h`<a class="chip hz-f" href="${worksHref(r, task)}" ${route === r ? raw('aria-current="true"') : ''}>${label} · ${base.filter((w) => !r || w.route === r).length}</a>`)}
    <select data-chg="hz-task" data-route="${route}" aria-label="Lọc theo bài"><option value="">Mọi bài · ${tasks.length}</option>${tasks.map((t) => h`<option value="${t}" ${t === task ? 'selected' : ''}>${t}</option>`)}</select></div>
  <section class="card stack"><div class="row" style="justify-content:space-between"><h2>${list.length} lượt có bài làm</h2><span class="small muted">Đóng gói ${when(d.made)}</span></div>
    ${list.length ? h`<div style="overflow-x:auto"><table class="tbl hz-works"><tr><th>Bài</th><th>Lúc chạy</th><th>Đường chạy</th><th>Harness · model</th><th class="num">Phút</th><th class="num">USD</th><th class="num">Điểm</th><th>Bài làm</th></tr>
      ${list.map((w) => h`<tr><td><a class="mono task-link" href="${taskHref(w.task)}">${w.task}</a></td><td>${when(w.date)}</td><td><span class="chip hz-r-${w.route}">${ROUTE[w.route]}</span></td>
        <td class="small"><span class="mono">${w.harness}</span><br><span class="muted">${w.model}</span></td><td class="num">${isNum(w.minutes) ? dec(w.minutes, 1) : '—'}</td><td class="num">${usdCell(w)}</td>
        <td class="num">${scoreHtml(w.score, w.measured)}</td>
        <td><div class="row" style="flex-wrap:nowrap"><a class="btn sm" href="${workHref(w.id, w.task)}" aria-label="Xem bài làm của ${w.task} lúc ${when(w.date)}">Xem bài</a><a class="quiet-act" href="/api/dist/works/${w.id}" download aria-label="Tải bài làm của ${w.task} lúc ${when(w.date)}">Tải</a></div></td></tr>`)}</table></div>`
      : h`<p class="empty">Không có lượt nào cho bộ lọc này. <a href="${worksHref('', '')}">Bỏ lọc</a></p>`}
    <p class="small muted"><b>Chỉ hiện lượt dùng được:</b> lượt hợp lệ, chạy xong, có bài làm thật và điểm trên 0.${out ? h` ${out} lượt khác không đưa lên: ${(d.works_left_out || []).map((x) => `${x.n} ${x.why}`).join('; ')}.` : ''} Điểm của mọi lượt vẫn ở trang <a href="#/bang-diem">Bảng điểm &amp; So sánh</a>.</p>
    <p class="small muted">Bài làm gồm lời đáp cuối của agent và các tệp nộp; không có output của bộ chấm. USD của lượt qua API là số proxy của đội đo theo giá niêm yết, chưa đối chiếu hóa đơn Google; chữ "ước" là lượt chạy bằng gói, tính theo cùng giá đó (gói không tính tiền từng lượt); ô trống là lượt chưa đo chi phí.</p></section>`;
}
changes['hz-task'] = (el) => { location.hash = worksHref(el.dataset.route || '', el.value); };

// The panel "Xem bài" opens: the work itself, ready to read. The server sends plain data (lib/workview.mjs: blocks of a
// Word file, grids of a workbook, text); the markup is built here and every value goes through h`` (escaped).
const runsHtml = (rs) => (rs || []).map((r) => (r.b ? h`<b>${r.t}</b>` : h`${r.t}`));
// Markdown as md() shows it, plus what md() does not know: a part between ``` fences is shown as code, as written.
function mdHtml(text) {
  const out = []; let buf = []; let code = false;
  const flush = () => { if (buf.length) out.push(code ? h`<pre class="wv-pre wv-code" tabindex="0">${buf.join('\n')}</pre>` : raw(md(buf.join('\n')))); buf = []; };
  for (const line of String(text).split(/\r?\n/)) {
    if (/^\s*```/.test(line)) { flush(); code = !code; } else buf.push(line);
  }
  flush();
  return out;
}
const cutNote = (what) => h`<p class="small muted wv-note">${what} Tải bài làm về để xem đủ.</p>`;
function docHtml(v) {
  return h`<div class="wv-doc">${v.blocks.map((b) => (b.t === 'h' ? (b.n <= 1 ? h`<h3 class="wv-h1">${runsHtml(b.runs)}</h3>` : h`<h4 class="wv-h2">${runsHtml(b.runs)}</h4>`)
    : b.t === 'li' ? h`<p class="wv-li">${runsHtml(b.runs)}</p>`
      : b.t === 'table' ? h`<div class="wv-tw"><table class="tbl wv-t">${b.rows.map((r) => h`<tr>${r.cells.map((c) => {
        const inner = c.lines.map((l) => h`<div>${runsHtml(l)}</div>`);
        return r.head ? h`<th colspan="${c.span}">${inner}</th>` : h`<td colspan="${c.span}">${inner}</td>`; })}</tr>`)}</table></div>`
        : h`<p>${runsHtml(b.runs)}</p>`))}
    ${v.blocks.length ? '' : h`<p class="muted">Tệp Word này không có chữ.</p>`}
    ${v.cut ? cutNote('Tệp dài, ở đây chỉ hiện phần đầu.') : ''}${v.pictures ? cutNote(`Tệp có ${v.pictures} hình, hình không hiện ở đây.`) : ''}</div>`;
}
function sheetsHtml(v) {
  return h`<div class="wv-sheets">${v.sheets.map((s) => h`<section class="stack"><h4 class="wv-h2">${s.name} <span class="small muted">· ${s.rows.length} dòng × ${s.rows[0]?.length ?? 0} cột</span></h4>
    ${s.rows.length ? h`<div class="wv-tw"><table class="tbl wv-t wv-grid">${s.rows.map((r, i) => h`<tr>${r.map((c) => (i ? h`<td>${c}</td>` : h`<th>${c}</th>`))}</tr>`)}</table></div>` : h`<p class="small muted">Sheet trống.</p>`}
    ${s.formulas ? h`<p class="small muted wv-note">${s.formulas} ô là công thức chưa có kết quả lưu sẵn (tệp do script ghi, chưa mở bằng Excel): ở đây hiện công thức.</p>` : ''}
    ${s.cut ? cutNote('Sheet lớn, ở đây chỉ hiện 400 dòng và 40 cột đầu.') : ''}</section>`)}
    ${v.sheets.length ? '' : h`<p class="muted">Tệp không có sheet nào đọc được.</p>`}${v.more ? cutNote(`Còn ${v.more} sheet nữa.`) : ''}</div>`;
}
function viewHtml(w, it, n) {
  const v = it.view;
  if (v.kind === 'doc') return docHtml(v);
  if (v.kind === 'sheets') return sheetsHtml(v);
  if (v.kind === 'md') return h`<div class="doc wv-doc">${mdHtml(v.text)}${v.cut ? cutNote('Tệp dài, ở đây chỉ hiện phần đầu.') : ''}</div>`;
  if (v.kind === 'text') return h`<pre class="wv-pre" tabindex="0">${v.text}</pre>${v.cut ? cutNote('Tệp dài, ở đây chỉ hiện phần đầu.') : ''}`;
  if (v.kind === 'pdf') return h`<div class="empty stack"><p><b>${it.name}</b> là tệp PDF, ${size(it.bytes)}.</p><div><a class="btn primary" href="/api/work/${w.id}/pdf/${n}" target="_blank" rel="noopener">Mở PDF ở thẻ mới</a></div></div>`;
  return h`<div class="empty stack"><p><b>${it.name}</b> · ${size(it.bytes)}</p><p>${v.why || 'Tệp này chưa xem được trên web.'}</p></div>`;
}
const KIND_LABEL = { doc: 'Word', sheets: 'Bảng tính', md: 'Markdown', text: 'Chữ, mã', pdf: 'PDF', none: 'Tải về để mở' };
// What the panel has asked the server for, kept for this page load: the work of the last few runs opened (going back
// to a run from its ticket form does not load it again) and each task's brief.
const WORKS = new Map(); const BRIEFS = new Map();
function cached(map, key, path, keep) {
  if (!map.has(key)) {
    const p = api(path);
    p.catch(() => map.delete(key));
    map.set(key, p);
    if (map.size > keep) map.delete(map.keys().next().value);
  }
  return map.get(key);
}
// One task's brief, asked once per page load (the work panel and the dossier's first tab share it).
export const briefOf = (task) => cached(BRIEFS, task, `/api/task-brief/${encodeURIComponent(task)}`, 40);
// The task next to the agent's work: what is asked, what must be delivered, what went in. Text as the agent gets it.
// `fold` (the dossier's first tab): the full text sits closed under its own line, so the steps to run the task stay near
// the top; beside a work it stays open, because there it is what the reader checks the work against.
export function briefHtml(b, { fold = false } = {}) {
  const rows = b.inputs || [];
  const full = b.instruction ? h`<div class="doc wv-doc">${mdHtml(b.instruction)}</div>` : h`<p class="small muted">Hồ sơ bài này không có phần đề.</p>`;
  const note = h`<p class="small muted wv-note">Nguyên văn tiếng Anh từ hồ sơ bài của bộ dữ liệu, đúng như agent nhận.</p>`;
  return h`<div class="wv-brief">
    <h3 class="wv-h1">${b.title || b.task}</h3>
    ${b.summary ? h`<p class="small muted">${b.summary}</p>` : ''}
    ${b.limits ? h`<p class="small"><b>Giới hạn thời gian:</b> ${b.limits}</p>` : ''}
    ${b.deliver ? h`<h4 class="wv-h2">Phải nộp</h4><div class="doc wv-doc">${mdHtml(b.deliver)}</div>` : ''}
    ${rows.length ? h`<details class="wv-in"><summary>Tài liệu đầu vào · ${rows.length} tệp</summary>
      <div class="wv-tw"><table class="tbl wv-t"><tr><th>Tệp</th><th>Loại</th><th>Dung lượng</th></tr>
      ${rows.map((f) => h`<tr><td class="mono">${f.path}</td><td>${f.format || '—'}</td><td>${size(f.bytes)}</td></tr>`)}</table></div></details>` : ''}
    ${fold && b.instruction ? h`<details class="wv-in"><summary>Đề bài agent nhận · nguyên văn</summary>${full}${note}</details>`
      : h`<h4 class="wv-h2">Đề bài agent nhận</h4>${full}${note}`}</div>`;
}
const WIDE = matchMedia('(min-width: 980px)'); // from here the work and the side panel sit next to each other
// The work panel, in two places with one code: the dialog (openWork, from a run's page) and the task dossier's tab
// "Bài làm & Soát" (dossier.js). workHtml is its body, workActions its buttons, mountWork brings both to life.
export function workHtml(w) {
  return h`<div class="row hz-run wv-meta"><span class="chip hz-r-${w.route}">${ROUTE[w.route]}</span><span class="small">Điểm ${scoreHtml(w.score, w.measured)}</span>
      <span class="small muted">${when(w.date)}${isNum(w.minutes) ? ` · ${dec(w.minutes, 1)} phút` : ''}${isNum(w.usd) ? ` · $${dec(w.usd, 2)}${w.usd_is_estimate ? ' (ước)' : ''}` : ''} · <span class="mono">${w.harness}</span> · ${w.model}</span></div>
    <div class="wv-split" data-split>
      <div class="wv-side-tabs" data-tabs role="group" aria-label="Chọn phần để xem"></div>
      <div class="wv-nav" data-nav role="group" aria-label="Chọn tệp của bài làm để xem"></div>
      <div class="wv-pane" data-pane><p class="muted" role="status">Đang mở bài làm…</p></div>
      <div class="wv-side-body" data-side><div data-de><p class="muted" role="status">Đang mở đề…</p></div><div data-nx hidden>${commentsHtml('work', w.id)}</div></div>
    </div>`;
}
// steps: false where the reader already is on that run's page.
export function workActions(w, { steps = true } = {}) {
  const disc = taskOf(w.task)?.disc || '';
  const log = steps ? logOfWork(w) : null;
  return h`${log ? h`<a class="btn" href="#/luot/${log.trace}" data-close><span>Xem từng bước<span class="wv-long"> của lượt này</span></span></a>` : ''}
    <button class="btn" data-act="wv-ticket"><span>Mở phiếu lỗi<span class="wv-long"> từ lượt này</span></span></button>
    <a class="btn" href="#/bai-hoc/moi?disc=${disc}&work=${w.id}&bai=${w.task}" data-close><span>Viết bài học<span class="wv-long"> từ lượt này</span></span></a>
    <a class="btn primary" href="/api/dist/works/${w.id}" download>Tải bài làm (.zip)</a>`;
}
actions['hz-work'] = (el) => openWork(el.dataset.id);
// side: '' opens on the work; 'de' or 'nx' opens with that side panel in front (a link from a mention uses 'nx').
export function openWork(id, side = '') {
  const w = packs()?.works.find((x) => x.id === id);
  if (!w) return toast('Bài làm này không còn trên web: lượt đã bị thay khi đóng gói lại.', 'bad');
  $('#dlg').addEventListener('close', () => {
    S.hzHash = null;
    if (here() && /&xem=/.test(location.hash)) history.replaceState(null, '', location.hash.replace(/&(xem|o)=[^&]*/g, ''));
  }, { once: true });
  const dlg = openDialog(`Bài làm · ${w.task}`, workHtml(w), workActions(w, { steps: !location.hash.startsWith('#/luot/') }));
  // Saved or closed, the ticket form gives the screen back to the work it came from.
  mountWork(dlg, w, { side, afterTicket: (st) => openWork(w.id, st.front === 'side' ? st.cur : '') });
}
// root: the dialog, or the element in the page that holds workHtml and workActions.
// at: where to open. side '' (the work), 'de' or 'nx'; cur: the side panel shown next to the work on a wide screen;
// part: the file read last. onState(st) hears every change, so a page painted again opens where the reader was.
// afterTicket(st): what to show when the ticket form closes (the dialog opens the work again; the page is still there).
// onRemark(): a remark was sent. Only the remark box is painted again here; the page around it repaints what the remark
// changed (the task's state in the dossier head).
export async function mountWork(root, w, { side = '', cur: cur0 = '', part = '', onState = () => {}, afterTicket = null, onRemark = () => {} } = {}) {
  const disc = taskOf(w.task)?.disc || '';
  const pane = root.querySelector('[data-pane]'); const nav = root.querySelector('[data-nav]');
  const split = root.querySelector('[data-split]'); const tabs = root.querySelector('[data-tabs]');
  const de = root.querySelector('[data-de]'); const nx = root.querySelector('[data-nx]');
  // Wide: the work stays on the left and the side panel shows "Đề & yêu cầu" or the remarks. Narrow: one of the three
  // at a time. Both side panels stay in the page, so a remark being typed survives a look at the task.
  let cur = ['de', 'nx'].includes(cur0) ? cur0 : side === 'nx' ? 'nx' : 'de';
  let front = side ? 'side' : 'work';
  let shown = part;
  const tell = () => onState({ cur, front, part: shown });
  const paintTabs = () => {
    const n = commentsOf('work', w.id).length;
    const on = (k) => (k === 'work' ? front === 'work' : cur === k && (WIDE.matches || front === 'side'));
    // On a phone the three names are cut to their first words (.wv-long is hidden there), so all three fit in one row;
    // the full name stays as the button's label for a screen reader.
    const count = n ? ` · ${n}` : '';
    tabs.innerHTML = h`${[['work', 'Bài làm', h`Bài làm`], ['de', 'Đề & yêu cầu', h`Đề<span class="wv-long"> &amp; yêu cầu</span>`], ['nx', `Nhận xét kỹ sư${count}`, h`Nhận xét<span class="wv-long"> kỹ sư</span>${count}`]]
      .map(([k, name, label]) => h`<button class="wv-st" data-side-tab="${k}" aria-pressed="${on(k)}" aria-label="${name}">${label}</button>`)}`.s;
    split.dataset.front = front;
    de.hidden = cur !== 'de'; nx.hidden = cur !== 'nx';
  };
  paintTabs();
  WIDE.onchange = () => { if (split.isConnected) paintTabs(); };
  briefOf(w.task).then((b) => { if (de.isConnected) de.innerHTML = h`${briefHtml(b)}`.s; },
    (e) => { if (de.isConnected) de.innerHTML = h`<p class="empty">Không mở được đề của bài này: ${e.message}</p>`.s; });
  // Set before the work loads, so the side panel and the buttons answer while it does.
  let showPart = () => {};
  // The panel answers its own clicks. In the page they stop here, so the page-wide handlers (a remark sent by
  // actions['cmt-send']) do not act on them a second time.
  root.onclick = async (e) => {
    const part = e.target.closest('[data-part]');
    if (part) { e.stopPropagation(); showPart(part.dataset.part); root.querySelector(`[data-part="${part.dataset.part}"]`)?.focus(); return; }
    const tab = e.target.closest('[data-side-tab]');
    if (tab) {
      e.stopPropagation();
      const k = tab.dataset.sideTab;
      if (k === 'work') front = 'work'; else { cur = k; front = 'side'; }
      paintTabs(); tell(); root.querySelector(`[data-side-tab="${k}"]`)?.focus(); return;
    }
    const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
    if (b.dataset.act === 'cmt-at') { e.stopPropagation(); insertMention(b.dataset.target, b.dataset.name, root); return; }
    if (b.dataset.act === 'cmt-send') { e.stopPropagation(); try { if (await sendComment(b.dataset.target, root)) { paintTabs(); onRemark(); } } catch (err) { toast(err.message, 'bad'); } return; }
    if (b.dataset.act === 'wv-ticket') {
      e.stopPropagation();
      const build = S.d.builds?.[0];
      newTicketDialog({ task: w.task, disc, owner: OWNER_OF[disc] || S.as, work: w.id, harness: `${w.harness} · ${w.model}`,
        note: `Lượt ${when(w.date)} · ${ROUTE[w.route]} · ${w.harness} · ${w.model}${isNum(w.score) ? ` · điểm ${w.score.toFixed(3)}` : ''}.${build ? ` Gói harness mới nhất trên web lúc mở phiếu: ${build.commit ? `commit ${build.commit}` : build.id}.` : ''}\nSai hay thiếu ở: ` },
      `Phiếu gắn với bài làm của ${w.task}${disc ? ` (${DISC[disc]})` : ''}. Ghi rõ agent sai hay thiếu chỗ nào so với đề.`);
      if (afterTicket) $('#dlg').addEventListener('close', () => afterTicket({ cur, front, part: shown }), { once: true });
    }
  };
  let r;
  try { r = await cached(WORKS, w.id, `/api/work/${w.id}`, 4); } catch (e) { if (pane.isConnected) pane.innerHTML = h`<p class="empty">Không mở được bài làm: ${e.message}</p>`.s; return; }
  if (!pane.isConnected) return;
  // The parts to read: each delivered file and the final message, the readable ones first. Opened at once: the file a
  // person reads (a Word memo, a Markdown report), else a workbook, else text; the final message when no file reads.
  const parts = (r.items || []).map((it, n) => ({ key: `f${n}`, label: it.name, sub: `${it.in ? `trong ${it.in} · ` : ''}${KIND_LABEL[it.view.kind] || ''}`, kind: it.view.kind, html: () => viewHtml(w, it, n) }));
  if (r.final || !parts.length) parts.push({ key: 'final', label: 'Lời đáp cuối', sub: r.final ? `${r.final.length.toLocaleString('vi-VN')} ký tự` : 'không có', kind: 'final', html: () => (r.final ? h`<div class="doc wv-doc">${mdHtml(r.final)}</div>` : h`<p class="empty">Lượt này không có lời đáp cuối.</p>`) });
  const RANK = ['doc', 'md', 'sheets', 'text', 'pdf', 'final', 'none']; // files that only download come last
  parts.sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind));
  const first = parts[0];
  showPart = (key) => {
    const p = parts.find((x) => x.key === key) || first;
    nav.innerHTML = h`${parts.map((x) => h`<button class="wv-tab" data-part="${x.key}" aria-pressed="${x.key === p.key}"><span class="wv-tab-n">${x.label}</span><span class="small">${x.sub}</span></button>`)}`.s;
    pane.innerHTML = p.html().s; pane.scrollTop = 0;
    shown = p.key; tell();
  };
  showPart(part || first.key);
}
// Leaving the page forgets the opened address, so a link to the same run or tool opens it again.
window.addEventListener('hashchange', () => { if (!here()) S.hzHash = null; });

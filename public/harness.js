// Harness (#/harness): what the team downloads to run tasks. Two sub-pages since 2026-12-16 (Châu):
//   1 Tải harness   the team's Hermes harness, packed on Châu's machine, with how to use it;
//   2 Run Insights  the team's run-analysis web, which runs on each member's own machine: its public repo, what the
//                   board shows (pictures of a sample set) and the fast way in (public/runinsights.js).
// "Tool của agent", "Tool và người chạy" and "Sức khỏe Tool & Skill" left the page; their addresses go to #/harness and
// the old monitor address to Run Insights (routes.js, legacyTarget). The server endpoints stay.
// This file also holds what the pack index brings for the 29 dev tasks (stage 03 of the nav):
//   the table "Bài làm đã chạy" (tab of #/luot): the work of the runs worth opening (valid, finished, score above 0);
//   the work panel: the delivered file (Word, workbook, code) and the final message, with the task ("Đề & yêu cầu")
//   and the engineers' remarks beside it, and a button that starts a ticket from that run. One code for both places it
//   shows: inside a task dossier (#/bai/<task>?tab=bai-lam, dossier.js) and in a dialog (a run's page).
// Source: GET /api/dist (read-only project data, made by tools/pack_for_team.py of the hackathon project). Never grader
// output. Every text goes through h`` (escaped); the final message goes through md(), which escapes too.
import { S, $, h, raw, api, toast, render, openDialog, copy, who, when, ago, scoreHtml, md, actions, changes, DISC, OWNER_OF, PEOPLE,
  taskOf, commentsOf, commentsHtml, sendComment, insertMention, pullCmd } from './core.js';
import { newTicketDialog } from './runs.js';
import { harnessCheckSection } from './harnesscheck.js';
import { tabRunInsights, riLang } from './runinsights.js';
import { workHref, worksHref, taskHref, subHref } from './routes.js';
import { TAGS, LEVELS, CHECKS, MIN_QUOTE, anchorFromRange, cellKey, findCell, applyHighlightsToRoot, removeHighlight, blindMismatch, MISMATCH } from './annotate.js';

export const ROUTE = { api: 'API Vertex (trả tiền)', plan: 'Gói Antigravity', cu: 'Harness cũ' };
const ROUTES = ['api', 'plan', 'cu'];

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
// A harness Châu just dropped on his card may be the newest one now: read the list again (harnesscheck.js sends this).
window.addEventListener('ple:harness-uploaded', () => { DI = null; if (packPage()) render(); });
// For a page that needs the index: starts loading it when needed. { data } once there, { loading } or { error } before.
export function packState() {
  if (!DI || (!DI.busy && DI.key !== newestPack())) load();
  return DI;
}
// The work of a run that matches a run with a log (same task, started within 6 minutes), and the other way round.
const near = (a, b) => Math.abs(Date.parse(String(a).replace(' ', 'T')) - Date.parse(String(b).replace(' ', 'T'))) < 6 * 60e3;
export const logOfWork = (w) => S.d.runs.find((r) => r.task === w.task && near(r.started, w.date));
export const workOfLog = (r) => packs()?.works.find((w) => w.task === r.task && near(r.started, w.date));
export function harnessFacts() {
  const d = packs();
  if (!d) return [];
  const top = versionFeed(d)[0];
  return [[top ? when(top.at).slice(0, 5) : '—', 'bản harness mới nhất', '#/harness']];
}

export function viewHarness(query) {
  const q = new URLSearchParams(query || '');
  const tab = q.get('tab') === 'run-insights' ? 'run-insights' : 'github';
  const lead = {
    github: 'Kho nguồn duy nhất trên GitHub (kaggle-harness/hermes-bundle): mỗi người làm việc trên nhánh riêng, AI tự đồng bộ main và mở PR — không cần đóng gói hay tải file .zip thủ công.',
    'run-insights': riLang() === 'en' ? 'Live Run Insights & 2-Run / Code Comparator powered directly by kaggle-harness/ple-runs.' : 'Phân tích lượt chạy trực tiếp từ kaggle-harness/ple-runs, chọn bất kỳ 2 lượt (hoặc nhánh GitHub) để so sánh log & code.',
  }[tab];
  const main = tab === 'github'
    ? h`<a class="btn primary" href="https://github.com/kaggle-harness/hermes-bundle/pulls" target="_blank" rel="noopener noreferrer">Mở Pull Requests trên GitHub</a>`
    : '';
  const body = tab === 'run-insights' ? tabRunInsights() : tabGithubHarness();
  return h`<div class="ph"><div><h1 tabindex="-1">Harness</h1><p>${lead}</p></div>${main}</div>
  <div class="tabs page-tabs in-nav" role="tablist" style="margin-bottom:16px">
    <a role="tab" href="${subHref('harness')}" aria-selected="${tab === 'github'}">GitHub &amp; PRs</a>
    <a role="tab" href="${subHref('harness', 'run-insights')}" aria-selected="${tab === 'run-insights'}">Run Insights</a>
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
// A member's own harness (a pack row with "by", tools/add_member_pack.py of the project): its name, what it holds and how
// it differs, written out, then the parts and the download. Plain text, escaped by h``; line breaks kept by CSS.
function memberPack(o) {
  const name = PEOPLE[o.by]?.name || o.by;
  return h`<section class="card stack hz-member" aria-labelledby="hzm-${o.id}">
    <div class="row" style="justify-content:space-between;gap:12px"><h3 id="hzm-${o.id}">Harness của ${name}${o.label ? h` · <span class="hz-label">${o.label}</span>` : ''}</h3>
      <span class="chip">Đóng gói ${when(o.made)}${o.commit ? ` · commit ${o.commit}` : ''}</span></div>
    <p class="small muted">${size(o.bytes)} nén · ${size(o.raw_bytes)} sau khi giải nén · ${o.files ?? '—'} tệp</p>
    ${o.note ? h`<p class="hz-note">${o.note}</p>` : ''}
    ${o.parts.length ? h`<div style="overflow-x:auto"><table class="tbl"><tr><th>Trong gói</th><th class="num">Số tệp</th><th>Để làm gì</th></tr>
      ${o.parts.map((p) => h`<tr><td class="mono">${p.name}/</td><td class="num">${p.files ?? '—'}</td><td>${p.what}</td></tr>`)}</table></div>` : ''}
    <div class="row"><a class="btn" href="/api/dist/harness/${o.id}" download>Tải gói của ${name} (.zip)</a>
      <span class="small muted hz-sha">SHA-256 <span class="mono">${o.sha256.slice(0, 16)}…</span> <button class="quiet-act" data-act="hz-copy" data-text="${o.sha256}">Chép mã đầy đủ</button></span></div>
  </section>`;
}
// The main harness: the pack the index names (tools/publish_harness.py: the newer of Châu's machine and the bundle repo),
// else the newest of the team's own packs. A candidate for it is a team pack or a bundle pack; a member's own pack is not.
export const isCandidate = (x) => !x.by || x.source === 'bundle';
export function mainPack(d) {
  return d?.harness.find((x) => x.id === d.main && isCandidate(x)) || d?.harness.find((x) => !x.by) || null;
}
const SOURCE = { 'may-chau': 'máy Châu', bundle: 'repo hermes-bundle' };
// Every version on the page in one list, newest first (Châu, 2026-12-18: "mọi người có thể tải các bản của mọi người lên
// chung"): what each member last dropped on their own card (server: /api/dist "uploads") and the packs (the main one and the
// earlier ones). Number 1 is the newest of the whole team, whoever sent it; the big button at the top downloads it.
const stamp = (x) => Date.parse(String(x || '').replace(' ', 'T')) || 0;
export function versionFeed(d) {
  if (!d) return [];
  const main = mainPack(d);
  const packs = d.harness.filter((x) => isCandidate(x));
  return [
    ...(d.uploads || []).filter((u) => u.at).map((u) => ({ kind: 'up', at: u.at, u, href: `/api/harness-zip?member=${encodeURIComponent(u.member)}` })),
    // A pack counts from when it was put on the web (made), like an upload, not from when its files last changed.
    ...packs.map((p) => ({ kind: 'pack', at: p.made || p.changed, p, main: p === main, href: `/api/dist/harness/${p.id}` })),
  ].sort((a, b) => stamp(b.at) - stamp(a.at)).map((x, i) => ({ ...x, rank: i + 1 }));
}
// The rank of a version, newest first (Châu, 2026-12-18: "đánh số, mới nhất là 1"): a large number beside the title;
// number 1 also carries a "Mới nhất" tag with a slow pulsing dot (still when the reader asks for less motion).
function rankHead(n, title, at) {
  return h`<div class="hz-head"><span class="hz-rank${n === 1 ? ' is-new' : ''}" aria-hidden="true">${n}</span>
    <div class="hz-head-t"><h2><span class="sr">Thứ ${n}: </span>${title}</h2>
      <p class="small muted">${n === 1 ? h`<span class="hz-newtag"><span class="hz-pulse" aria-hidden="true"></span>Mới nhất</span> · ` : ''}${at ? ago(at) : ''}</p></div></div>`;
}
function uploadCard(x) {
  const u = x.u; const name = PEOPLE[u.member]?.name || u.member;
  return h`<section class="card stack hz-pack">
    <div class="row" style="justify-content:space-between;gap:12px">${rankHead(x.rank, h`${x.rank === 1 ? 'Bản mới nhất · ' : ''}Bản của ${name}${u.by && u.by !== u.member ? h` <span class="hz-label">(${PEOPLE[u.by]?.name || u.by} gửi thay)</span>` : ''}`, u.at)}<span class="chip">Tải lên ${when(u.at)}</span></div>
    <p class="mono hz-id">${u.name}</p>
    ${u.label ? h`<p><b>${u.label}</b></p>` : ''}
    ${u.note ? h`<p class="hz-note">${u.note}</p>` : ''}
    <p class="small muted">${size(u.bytes)} · ${u.files} tệp${u.root ? h` · thư mục gốc <span class="mono">${u.root}/</span>` : ''}</p>
    <div class="row"><a class="btn" href="${x.href}" download>Tải bản của ${name} (.zip)</a>
      <span class="small muted hz-sha">Mã harness <span class="mono">${u.overall.slice(0, 16)}…</span></span></div>
  </section>`;
}
function tabDownload(dAll) {
  // One list, newest first (versionFeed): the members' uploads and the main pack as cards, the other packs in a table.
  const v = mainPack(dAll);
  const feed = versionFeed(dAll);
  const members = dAll.harness.filter((x) => !isCandidate(x));
  if (!feed.length) {
    return h`<div class="empty stack"><p><b>Chưa có bản harness nào trên web.</b></p>
      <p>Thả tệp .zip harness của bạn vào thẻ của bạn ở mục so harness bên dưới, hoặc Châu đóng gói trên máy (<span class="mono">python tools/publish_harness.py</span> ở dự án hackathon).</p></div>
      ${repoSection()}
      ${harnessCheckSection()}`;
  }
  const cards = feed.filter((x) => x.kind === 'up' || x.main || x.rank === 1);
  const earlier = feed.filter((x) => !cards.includes(x));
  const step = (n, title, text) => h`<li class="kit-step"><span class="kit-no">${n}</span><div class="stack" style="gap:6px"><h3>${title}</h3>${text ? h`<p class="small muted">${text}</p>` : ''}</div></li>`;
  const mainCard = (x) => { const v = x.p; return h`<section class="card stack hz-pack">
      <div class="row" style="justify-content:space-between;gap:12px">${rankHead(x.rank, h`${x.rank === 1 ? 'Bản mới nhất · ' : ''}Gói đóng của đội${v.source ? h` · <span class="hz-label">${SOURCE[v.source]}</span>` : ''}`, x.at)}<span class="chip">${v.changed ? `Đổi lúc ${when(v.changed)}` : `Đóng gói ${when(v.made)}`}${v.commit ? ` · commit ${v.commit}` : ''}</span></div>
      <p class="mono hz-id">${v.id}.zip</p>
      ${v.note ? h`<p class="hz-note">${v.note}</p>` : ''}
      <p class="small muted">${size(v.bytes)} nén · ${size(v.raw_bytes)} sau khi giải nén · ${v.files ?? '—'} tệp</p>
      ${knowledgeHtml(v)}
      <div style="overflow-x:auto"><table class="tbl"><tr><th>Trong gói</th><th class="num">Số tệp</th><th>Để làm gì</th></tr>
        <tr><td class="mono">DOC-TRUOC.md</td><td class="num">1</td><td>Hướng dẫn dùng gói. Đọc tệp này trước tiên.</td></tr>
        ${v.parts.map((p) => h`<tr><td class="mono">${p.name}/</td><td class="num">${p.files ?? '—'}</td><td>${p.what}</td></tr>`)}</table></div>
      <div class="row"><button class="btn" data-act="hz-howto">Đọc hướng dẫn trong gói</button>
        <span class="small muted hz-sha">SHA-256 <span class="mono">${v.sha256.slice(0, 16)}…</span> <button class="quiet-act" data-act="hz-copy" data-text="${v.sha256}">Chép mã đầy đủ</button></span></div>
    </section>`; };
  return h`<div class="hz">
    <p class="hz-intro">Ai cũng đưa được bản harness của mình lên: thả tệp .zip vào thẻ của bạn ở mục <a href="#hc-h">so harness</a> bên dưới. Mọi bản xếp chung theo giờ, mới nhất là số 1.</p>
    ${cards.map((x) => (x.kind === 'up' ? uploadCard(x) : mainCard(x)))}
    ${members.length ? h`<h2 class="sec-h">Harness của thành viên · ${members.length}</h2>${members.map(memberPack)}` : ''}
    ${repoSection()}
    ${harnessCheckSection()}
    <h2 class="sec-h">Dùng thế nào</h2>
    <ol class="kit-steps">
      ${step(1, 'Tải gói và giải nén')}
      ${step(2, 'Kiểm offline, miễn phí', h`Chạy <span class="mono">python tools/test_hermes_harness.py</span> và <span class="mono">python tools/test_hermes_toolkit.py</span>. Hai lệnh này không cần khóa và không gọi model.`)}
      ${step(3, 'Sửa kiến thức hay prompt', h`Sửa <span class="mono">skills/*.md</span> hoặc <span class="mono">prompts/task-agent.md</span>, rồi chạy <span class="mono">python tools/build_hermes_team.py</span> để sinh lại skill và prompt của Hermes. Không sửa lõi Hermes.`)}
      ${step(4, 'Chạy một bài (trả tiền, có trần)')}
      ${step(5, 'Gửi kết quả lên web', h`Vào <a href="#/bang-diem">Bảng điểm</a>, bấm Chép prompt, dán cho AI agent trên máy bạn để nó đóng gói lượt thành một tệp .zip, rồi kéo tệp đó vào trang. Có bản sửa harness thì báo Châu hoặc Phương, và gửi lại tệp .zip harness vào thẻ của bạn ở mục so harness phía trên: đội giữ một bản harness duy nhất.`)}
    </ol>
    <section class="card stack"><h2>Luật khi dùng gói</h2>
      <ul class="hz-rules"><li>Gói chỉ dùng trong đội Kaggle. Ngoài thư mục <span class="mono">harness/</span>, <span class="mono">tool/</span>, <span class="mono">prompt/</span>, <span class="mono">skill/</span> của kho ple-workspace (Châu cho phép, kho này công khai), không đưa gói lên kho công khai nào khác.</li>
        <li>Harness và skill không đọc grader, đáp án hay <span class="mono">artifacts/</span>; không rẽ nhánh theo tên bài.</li>
        <li>Không dán khóa hay token vào chat, vào tệp trong gói hay lên web. Khóa do mỗi người tự nhập trên máy mình.</li></ul></section>
    ${earlier.length ? h`<section class="card stack"><h2>Các bản trước · ${earlier.length}</h2>
      <div style="overflow-x:auto"><table class="tbl"><tr><th class="num">Thứ</th><th>Bản</th><th>Đóng gói</th><th>Kiến thức từ web</th><th class="num">Dung lượng</th><th></th></tr>
        ${earlier.map(({ p: o, rank }) => h`<tr><td class="num"><span class="hz-rank sm">${rank}</span></td><td class="mono small">${o.id}${o.source ? h`<div class="small muted">${SOURCE[o.source]}</div>` : ''}</td><td>${when(o.changed || o.made)}${o.commit ? ` · ${o.commit}` : ''}</td><td>${knowledgeOf(o) ? `v${knowledgeOf(o)}` : h`<span class="muted">chưa mang</span>`}</td><td class="num">${size(o.bytes)}</td><td><a href="/api/dist/harness/${o.id}" download>Tải về</a></td></tr>`)}</table></div></section>` : ''}
  </div>`;
}
// ---------- Harness trên GitHub: the members' folders of the public repo (lib/harnessrepo.mjs, /api/harness-repo) ----------
// Each member uploads to harness/<member>/{tool,prompt,skill}/ on GitHub; the team's chosen copies sit in tool/, prompt/,
// skill/ at the root. The table counts the files (READMEs not counted), links every cell to that folder on GitHub, and
// says how many files differ from the base member's folder. Loaded once per visit; "Đọc lại" asks GitHub again.
const REPO_PARTS = [['tool', 'Tool'], ['prompt', 'Prompt'], ['skill', 'Skill']];
let RP = null; // null → { loading } → { data } or { error }
function loadRepo(fresh = false, base = RP?.base || 'chau') {
  RP = { ...RP, loading: !RP?.data, busy: true, base };
  api(`/api/harness-repo?base=${encodeURIComponent(base)}${fresh ? '&fresh=1' : ''}`)
    .then((d) => { RP = { data: d, base }; }, (e) => { RP = RP?.data ? { data: RP.data, base, error: e.message } : { error: e.message, base }; })
    .then(() => { if (here()) render(); });
}
const ext = (url, text, label = '') => h`<a href="${url}" target="_blank" rel="noopener noreferrer"${label ? h` aria-label="${label}"` : ''}>${text}</a>`;
const countCell = (n, url, label) => (n ? ext(url, String(n), label) : h`<a class="muted" href="${url}" target="_blank" rel="noopener noreferrer" aria-label="${label}">0</a>`);
function diffText(m, baseName) {
  if (!m.files) return h`<span class="muted">chưa tải lên</span>`;
  if (!m.diff) return m.id === RP?.data?.base ? h`<span class="chip">bản gốc để so</span>` : h`<span class="muted">${baseName} chưa có tệp để so</span>`;
  const d = m.diff; const off = d.changed + d.onlyHere + d.onlyBase;
  if (!off) return h`<span class="tag-ok">giống hệt ${baseName}</span>`;
  const bits = [d.changed && `${d.changed} tệp sửa`, d.onlyHere && `${d.onlyHere} tệp chỉ ${m.name} có`, d.onlyBase && `${d.onlyBase} tệp chỉ ${baseName} có`].filter(Boolean).join(', ');
  return h`<details class="hz-diff"><summary>${bits}</summary><ul class="small mono">${d.files.map((f) => h`<li>${f}</li>`)}</ul></details>`;
}
export function repoSection() {
  if (!RP || (!RP.busy && !RP.data && !RP.error)) loadRepo();
  const head = h`<h2 class="sec-h">Harness trên GitHub</h2>`;
  if (!RP.data) {
    return RP.error ? h`${head}<div class="empty stack"><p>${RP.error}</p><div><button class="btn" data-act="hr-reload">Đọc lại</button></div></div>`
      : h`${head}<p class="empty" role="status">Đang đọc kho GitHub…</p>`;
  }
  const d = RP.data;
  const baseName = d.members.find((m) => m.id === d.base)?.name || d.base;
  const sharedTotal = REPO_PARTS.reduce((n, [p]) => n + d.shared[p].files, 0);
  return h`${head}<section class="card stack hz-repo">
    <p class="small">Mỗi người tải tool, prompt, skill của mình vào ${ext(d.url, h`<span class="mono">harness/&lt;tên&gt;/</span>`)} trên GitHub
      (<b>Add file → Upload files</b>); bảng dưới tự đọc kho đó. Bấm một con số để mở thư mục ấy trên GitHub.
      Hướng dẫn và luật: ${ext(`${d.url}/README.md`, 'harness/README.md')}.</p>
    <div class="row small" style="gap:10px"><label>So với <select data-chg="hr-base" aria-label="So với harness của ai">
      ${d.members.map((m) => h`<option value="${m.id}"${m.id === d.base ? ' selected' : ''}>${m.name}</option>`)}</select></label>
      <span class="muted">Đọc lúc ${when(d.at)}${d.commit ? ` · cây ${d.commit}` : ''}${d.stale ? ` · GitHub đang lỗi (${d.stale}), đây là lần đọc trước` : ''}</span>
      <button class="quiet-act" data-act="hr-reload">Đọc lại</button></div>
    ${d.risky.length ? h`<div class="hz-kn stack"><p><b>${d.risky.length} tệp không nên có trong kho công khai.</b> Gỡ khỏi GitHub (và đổi khóa nếu là khóa thật):</p>
      <ul class="small mono">${d.risky.map((r) => h`<li>${r.path} <span class="muted">(${r.why})</span></li>`)}</ul></div>` : ''}
    ${d.truncated ? h`<p class="small muted">Kho quá lớn, GitHub chỉ trả một phần cây: số đếm có thể thiếu.</p>` : ''}
    <div style="overflow-x:auto"><table class="tbl"><tr><th>Harness của</th>${REPO_PARTS.map(([, t]) => h`<th class="num">${t}</th>`)}<th class="num">Tệp khác</th><th>So với ${baseName}</th></tr>
      ${d.members.map((m) => h`<tr><td>${ext(m.url, m.name, `Mở thư mục harness của ${m.name} trên GitHub`)}</td>
        ${REPO_PARTS.map(([p, t]) => h`<td class="num">${countCell(m.parts[p].files, m.parts[p].url, `${t} của ${m.name} trên GitHub: ${m.parts[p].files} tệp`)}</td>`)}
        <td class="num">${m.other ? ext(m.url, String(m.other)) : h`<span class="muted">0</span>`}</td><td>${diffText(m, baseName)}</td></tr>`)}
      <tr><td><b>Chung của đội</b> <span class="small muted">(bản đã chốt)</span></td>
        ${REPO_PARTS.map(([p, t]) => h`<td class="num">${countCell(d.shared[p].files, d.shared[p].url, `${t} chung của đội trên GitHub: ${d.shared[p].files} tệp`)}</td>`)}
        <td class="num"><span class="muted">—</span></td><td>${sharedTotal ? '' : h`<span class="muted">chưa có bản chốt</span>`}</td></tr></table></div>
    <p class="small muted">So theo mã của từng tệp trên git: cùng tên, cùng nội dung là giống. Tệp lưu khác kiểu xuống dòng (Windows và Linux) cũng tính là sửa.</p>
  </section>`;
}
actions['hr-reload'] = () => loadRepo(true);
changes['hr-base'] = (t) => loadRepo(false, t.value);

// ---------- GitHub & Nhánh (kaggle-harness/hermes-bundle + kaggle-harness/ple-runs) ----------
let BR = null; // null → { loading } → { data } | { error }
let PRUNS = null;
function loadBranches(fresh = false) {
  BR = { ...BR, loading: !BR?.data, busy: true };
  api(`/api/harness-branches${fresh ? '?fresh=1' : ''}`)
    .then((d) => { BR = { data: d }; }, (e) => { BR = BR?.data ? { data: BR.data, error: e.message } : { error: e.message }; })
    .then(() => { if (here()) render(); });
}
function loadPleRuns(fresh = false) {
  PRUNS = { ...PRUNS, loading: !PRUNS?.data, busy: true };
  api(`/api/ple-runs${fresh ? '?fresh=1' : ''}`)
    .then((d) => { PRUNS = { data: d }; }, (e) => { PRUNS = PRUNS?.data ? { data: PRUNS.data, error: e.message } : { error: e.message }; })
    .then(() => { if (here()) render(); });
}
function baselineDeltaFor(r) {
  if (!isNum(r.score)) return null;
  const rDate = String(r.started || '');
  const seen = new Set([r.trace]);
  const prev = [];
  for (const x of (S.d?.runs || [])) {
    if (x.task !== r.task || seen.has(x.trace) || !isNum(x.score)) continue;
    seen.add(x.trace);
    if (rDate && x.started && String(x.started) < rDate) {
      prev.push({ score: x.score, date: String(x.started), mine: Boolean(r.uploaded?.by && x.uploaded?.by === r.uploaded.by) });
    }
  }
  for (const x of (S.d?.scores || [])) {
    if (x.task !== r.task || seen.has(x.run) || !isNum(x.score)) continue;
    seen.add(x.run);
    if (rDate && x.date && String(x.date) < rDate) {
      prev.push({ score: x.score, date: String(x.date), mine: Boolean(r.uploaded?.by && x.uploaded === r.uploaded.by) });
    }
  }
  if (!prev.length) return null;
  prev.sort((a, b) => Number(b.mine) - Number(a.mine) || b.date.localeCompare(a.date));
  return r.score - prev[0].score;
}
function memberRunBadgesHtml(m) {
  const all = S.d?.runs || [];
  const commit = String(m.commit || '').trim();
  const matched = all.filter((r) => r.uploaded?.by === m.id || (commit.length >= 6 && r.harness_commit && String(r.harness_commit).startsWith(commit)));
  if (!matched.length) return '';
  const ordered = [...matched].sort((a, b) =>
    Number(b.uploaded?.by === m.id) - Number(a.uploaded?.by === m.id)
    || String(b.started || '').localeCompare(String(a.started || '')));
  const picked = [];
  const seenTasks = new Set();
  for (const r of ordered) {
    if (seenTasks.has(r.task)) continue;
    seenTasks.add(r.task);
    picked.push(r);
    if (picked.length >= 3) break;
  }
  return h`<div class="row" style="gap:4px;flex-wrap:wrap">${picked.map((r) => {
    const delta = baselineDeltaFor(r);
    const scoreStr = isNum(r.score) ? r.score.toFixed(3) : '—';
    const deltaStr = delta != null ? ` (${delta >= 0 ? '+' : '-'}${Math.abs(delta).toFixed(3)})` : '';
    const cleanTag = r.clean_no_agy === true ? ' ✓CLEAN' : r.clean_no_agy === false ? ' !AGY' : '';
    const tone = r.clean_no_agy === false ? 'out-miss' : (delta != null && delta > 0) || (isNum(r.score) && r.score >= 0.7) ? 'out-ok' : '';
    return h`<a class="chip small ${tone}" href="#/luot/${encodeURIComponent(r.trace)}" title="${r.task}: ${scoreStr}${deltaStr} · mở nhật ký lượt (${when(r.started)})" style="text-decoration:none"><span class="mono">${r.task}</span><b>${scoreStr}</b>${deltaStr || cleanTag ? h`<span class="small muted">${deltaStr.trim()}${cleanTag}</span>` : ''}</a>`;
  })}</div>`;
}
// Each member's copy of the harness, said in plain words (Châu, 2026-12-19: "khó nhìn quá để hiểu"): one card per member
// with what their copy is compared with the team's copy (main), and the one thing to do next. No git words in the
// headline; the commit and the file list stay below for whoever wants them.
const PART_OF = (f) => (String(f).split('/').length > 1 ? String(f).split('/')[0] : 'gốc');
function branchState(m) {
  if (!m.exists) return { tone: 'idle', head: 'Chưa có bản riêng', next: 'Bảo AI agent chạy bước 1 bên dưới để tạo bản riêng.' };
  if (m.pr) return { tone: 'wait', head: `Đang chờ duyệt: ${m.ahead} thay đổi`, next: 'Châu hoặc người được giao mở yêu cầu duyệt, xem rồi gộp vào bản chung.' };
  if (m.ahead) return { tone: 'todo', head: `Có ${m.ahead} thay đổi chưa gửi duyệt`, next: 'Bảo AI agent chạy bước 3 (gửi bản sửa lên đội).' };
  if (m.behind) return { tone: 'old', head: 'Đang dùng bản cũ', next: 'Bảo AI agent chạy bước 2 (kéo bản mới nhất).' };
  return { tone: 'ok', head: 'Giống bản chung', next: '' };
}
function memberCard(m, rank) {
  const st = branchState(m);
  const parts = {};
  for (const f of m.files || []) parts[PART_OF(f.filename)] = (parts[PART_OF(f.filename)] || 0) + 1;
  return h`<article class="card gb-card gb-${st.tone}" aria-labelledby="gb-${m.id}">
    <div class="gb-top">${rank ? h`<span class="hz-rank sm${rank === 1 ? ' is-new' : ''}" aria-hidden="true">${rank}</span>` : ''}<h3 id="gb-${m.id}"><span class="sr">${rank ? `Thứ ${rank} theo lần cập nhật: ` : ''}</span>${m.name}</h3><span class="gb-dot" aria-hidden="true"></span></div>
    ${m.updatedAt ? h`<p class="small gb-when">${rank === 1 ? h`<span class="hz-newtag"><span class="hz-pulse" aria-hidden="true"></span>Mới cập nhật nhất</span> · ` : ''}<span title="${when(m.updatedAt)}">Cập nhật ${ago(m.updatedAt)}</span></p>${m.message ? h`<p class="small gb-msg" title="${m.message}">“${m.message}”</p>` : ''}` : ''}
    <p class="gb-head">${st.head}</p>
    ${m.exists && m.behind && st.tone !== 'old' ? h`<p class="small gb-warn">Thiếu ${m.behind} cập nhật mới của bản chung.</p>` : ''}
    ${st.next ? h`<p class="small muted">${st.next}</p>` : ''}
    ${m.files?.length ? h`<details class="gb-files"><summary>Sửa ${m.files.length} tệp: ${Object.entries(parts).map(([k, n]) => `${k} ${n}`).join(', ')}</summary>
      <ul class="small mono">${m.files.map((f) => h`<li>${f.filename} <span class="muted">(+${f.additions}/-${f.deletions})</span></li>`)}</ul></details>` : ''}
    ${(() => { const runs = memberRunBadgesHtml(m); return runs ? h`<div class="gb-runs"><span class="small muted">Điểm test gần nhất</span>${runs}</div>` : ''; })()}
    <div class="row gb-acts">
      ${m.pr ? h`<a class="btn sm primary" href="${m.pr.url}" target="_blank" rel="noopener noreferrer">Mở yêu cầu duyệt #${m.pr.number}</a>`
        : m.ahead && m.compareUrl ? h`<a class="btn sm" href="${m.compareUrl}" target="_blank" rel="noopener noreferrer">Xem thay đổi</a>` : ''}
      ${m.exists ? h`<a class="quiet-act" href="${m.url}" target="_blank" rel="noopener noreferrer">Bản của ${m.name} trên GitHub</a>` : ''}
    </div>
  </article>`;
}
function teamSentence(d) {
  const ms = d.members;
  const same = ms.filter((m) => branchState(m).tone === 'ok').length;
  const wait = ms.filter((m) => m.pr).length;
  const todo = ms.filter((m) => !m.pr && m.ahead).length;
  const old = ms.filter((m) => m.exists && m.behind).length;
  const none = ms.filter((m) => !m.exists).length;
  const bits = [wait && `${wait} bản sửa đang chờ duyệt`, todo && `${todo} người có thay đổi chưa gửi`, old && `${old} người đang dùng bản cũ`, none && `${none} người chưa có bản riêng`].filter(Boolean);
  const latest = [...ms].filter((m) => m.updatedAt).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
  return { same, total: ms.length, latest, text: bits.length ? bits.join(' · ') : 'Cả đội đang dùng đúng bản chung.' };
}
function tabGithubHarness() {
  if (!BR || (!BR.busy && !BR.data && !BR.error)) loadBranches();
  if (!PRUNS || (!PRUNS.busy && !PRUNS.data && !PRUNS.error)) loadPleRuns();
  const me = S.as || 'hoc';
  const archivedRunsCount = PRUNS?.data ? PRUNS.data.count : (S.d?.runs || []).filter((r) => r.uploaded?.source === 'ple-runs').length;
  const ts = BR?.data ? teamSentence(BR.data) : null;
  const summaryBar = h`<div class="prop-bar" style="gap:10px">
    <span>${ts?.latest ? h`<span class="hz-newtag"><span class="hz-pulse" aria-hidden="true"></span>Mới nhất:</span> <b>${ts.latest.name}</b> cập nhật ${ago(ts.latest.updatedAt)}${ts.latest.message ? h` · <span class="gb-msg-inline">“${ts.latest.message}”</span>` : ''}<br>` : ''}${ts ? h`<b>${ts.same}/${ts.total}</b> người giống bản chung · ${ts.text}` : 'Đang đọc bản của từng người…'} · <b>${archivedRunsCount}</b> lượt chạy đã lưu</span>
    <a class="btn sm primary" href="${subHref('harness', 'run-insights')}">Mở Run Insights &amp; So sánh</a>
  </div>`;
  const brBody = !BR?.data
    ? (BR?.error ? h`<div class="empty stack"><p>${BR.error}</p><p class="small muted">Đảm bảo đã đặt biến môi trường <span class="mono">GITHUB_TOKEN</span> (quyền đọc repo riêng tư <span class="mono">kaggle-harness/hermes-bundle</span> và <span class="mono">kaggle-harness/ple-runs</span>).</p><div><button class="btn" data-act="hb-reload">Thử lại</button></div></div>`
      : h`<p class="empty" role="status">Đang đọc bản của từng người từ GitHub…</p>`)
    : h`<section class="stack">
        <div class="row" style="justify-content:space-between;gap:12px;align-items:flex-end">
          <div><h2>Bản harness của từng người</h2>
            <p class="small muted"><b>Bản chung</b> là bản cả đội dùng để nộp (${ext(BR.data.main.url, h`<span class="mono">main</span>`)}${BR.data.main.updatedAt ? `, cập nhật ${ago(BR.data.main.updatedAt)}` : ''}). Thẻ xếp theo lần cập nhật, <b>số 1 là mới nhất</b>. Mỗi người sửa trên <b>bản riêng</b> mang tên mình, rồi gửi duyệt để gộp vào bản chung.</p></div>
          <button class="btn sm" data-act="hb-reload">Đọc lại</button>
        </div>
        <ul class="gb-legend small" aria-label="Chú giải">
          <li><span class="gb-dot gb-ok"></span>Giống bản chung</li><li><span class="gb-dot gb-todo"></span>Có thay đổi chưa gửi</li>
          <li><span class="gb-dot gb-wait"></span>Đang chờ duyệt</li><li><span class="gb-dot gb-old"></span>Đang dùng bản cũ</li><li><span class="gb-dot gb-idle"></span>Chưa có bản riêng</li></ul>
        <div class="gb-cards">${(() => {
          // Newest update first; a member with no branch goes last. Rank = place in that order (1 = newest).
          const ordered = [...BR.data.members].sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
          return ordered.map((m, i) => memberCard(m, m.updatedAt ? i + 1 : 0));
        })()}</div>
      </section>`;
  const runsBody = !PRUNS?.data
    ? (PRUNS?.error ? h`<section class="card stack"><h2>Kho kết quả chạy · <span class="mono">kaggle-harness/ple-runs</span></h2><p class="small muted">${PRUNS.error}</p></section>`
      : h`<section class="card"><p class="small muted" role="status">Đang đọc kho kết quả chạy…</p></section>`)
    : h`<section class="card stack">
        <div class="row" style="justify-content:space-between;gap:12px">
          <div><h2>Kho kết quả chạy · <span class="mono">${PRUNS.data.repo}</span></h2>
            <p class="small muted">${PRUNS.data.count} lượt chạy đã tự động merge vào kho riêng tư · cập nhật ${when(PRUNS.data.at)}</p></div>
          <button class="btn sm" data-act="hpr-reload">Đọc lại</button>
        </div>
        ${PRUNS.data.runs.length ? h`<div style="overflow-x:auto"><table class="tbl">
          <tr><th>Bài</th><th>Người chạy</th><th>Commit harness</th><th>Thư mục lượt</th></tr>
          ${PRUNS.data.runs.slice(0, 30).map((r) => h`<tr>
            <td><a class="mono task-link" href="${taskHref(r.task)}">${r.task}</a></td>
            <td>${PEOPLE[r.member]?.name || r.member || '—'}</td>
            <td class="mono">${r.commit || '—'}</td>
            <td class="mono small">${ext(r.url, r.folder)}</td>
          </tr>`)}
        </table></div>` : h`<p class="small muted">Chưa có lượt chạy nào được upload. Chạy xong hãy bảo AI agent: "upload kết quả chạy này lên ple-runs".</p>`}
      </section>`;
  const cmdInit = `bash tools/team_git.sh init ${me}`;
  const cmdSync = 'bash tools/team_git.sh sync';
  const cmdPr = 'bash tools/team_git.sh pr "Mô tả ngắn thay đổi"';
  const cmdUpload = `bash tools/upload_run_gh.sh <thư_mục_lượt> --member ${me}`;
  return h`<div class="hz stack">
    ${summaryBar}
    ${brBody}
    ${runsBody}
    <section class="card stack">
      <h2>Cách làm: chỉ cần nói với AI agent</h2>
      <p class="small muted">Kỹ sư chỉ cần nói chuyện với AI agent trong thư mục <span class="mono">hermes-bundle</span>. Agent tự commit trên nhánh riêng, tự merge <span class="mono">origin/main</span>, chỉ mở PR (không bao giờ tự merge vào <span class="mono">main</span>), và tự động upload + merge kết quả chạy vào <span class="mono">ple-runs</span>.</p>
      <div style="overflow-x:auto"><table class="tbl">
        <tr><th>Bước</th><th>Khi nào</th><th>Lệnh AI agent chạy</th><th></th></tr>
        <tr><td class="num">1</td><td>Lần đầu: tạo bản riêng của ${PEOPLE[me]?.name || me}</td><td class="mono small">${cmdInit}</td><td><button class="quiet-act" data-act="hz-copy" data-text="${cmdInit}">Chép</button></td></tr>
        <tr><td class="num">2</td><td>Lấy bản chung mới nhất về máy</td><td class="mono small">${cmdSync}</td><td><button class="quiet-act" data-act="hz-copy" data-text="${cmdSync}">Chép</button></td></tr>
        <tr><td class="num">3</td><td>Gửi bản sửa lên đội để duyệt</td><td class="mono small">${cmdPr}</td><td><button class="quiet-act" data-act="hz-copy" data-text="${cmdPr}">Chép</button></td></tr>
        <tr><td class="num">4</td><td>Lưu kết quả một lượt chạy</td><td class="mono small">${cmdUpload}</td><td><button class="quiet-act" data-act="hz-copy" data-text="${cmdUpload}">Chép</button></td></tr>
      </table></div>
    </section>
  </div>`;
}
actions['hb-reload'] = () => loadBranches(true);
actions['hpr-reload'] = () => loadPleRuns(true);

// ---------- 2 · Run Insights: its own file since 2026-12-16 (public/runinsights.js: repo, pictures, the fast way) ----------
actions['hz-reload'] = () => { DI = null; render(); };
actions['hz-copy'] = (t) => copy(t.dataset.text || '', 'Đã chép.');
actions['hz-howto'] = () => {
  const v = mainPack(packs()); if (!v) return;
  openDialog('DOC-TRUOC.md', h`<div class="doc">${raw(md(v.howto || 'Gói này không kèm hướng dẫn.'))}</div>`, h`<a class="btn primary" href="/api/dist/harness/${v.id}" download>Tải gói harness (.zip)</a>`);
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
        <td class="num">${workScore(w)}</td>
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
// The address of a cell as Excel writes it (row 0, column 2 → C1), and an Excel error value (#REF!, #DIV/0!…): the same
// rules as lib/worklint.mjs, so a cell the scan counts is the cell painted here.
const colName = (c) => { let s = ''; let n = c + 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const cellRef = (row, col) => `${colName(col)}${row + 1}`;
const EXCEL_ERR = /^#(REF|DIV\/0|VALUE|NAME\?|N\/A|NUM|NULL|SPILL|CALC)!?$/i;
function mediaHtml(w, n, v) {
  const list = v.media || [];
  if (!list.length) return v.pictures ? cutNote(`Tệp có ${v.pictures} hình ở dạng web không hiện được.`) : '';
  const src = (m) => `/api/work/${w.id}/docx-media/${n}/${m.idx}`;
  return h`<section class="stack wv-media"><h4 class="wv-h2">Hình trong tệp Word · ${list.length}</h4>
    <div class="wv-media-grid">${list.map((m) => h`<a class="wv-media-a" href="${src(m)}" target="_blank" rel="noopener" aria-label="Mở hình ${m.name} ở thẻ mới"><img src="${src(m)}" alt="${m.name}" loading="lazy" decoding="async"><span class="small">${m.name}</span></a>`)}</div>
    ${v.pictures > list.length ? cutNote(`Còn ${v.pictures - list.length} hình ở dạng web không hiện được.`) : ''}</section>`;
}
function docHtml(v, w, n) {
  return h`<div class="wv-doc">${v.blocks.map((b) => (b.t === 'h' ? (b.n <= 1 ? h`<h3 class="wv-h1">${runsHtml(b.runs)}</h3>` : h`<h4 class="wv-h2">${runsHtml(b.runs)}</h4>`)
    : b.t === 'li' ? h`<p class="wv-li">${runsHtml(b.runs)}</p>`
      : b.t === 'table' ? h`<div class="wv-tw"><table class="tbl wv-t">${b.rows.map((r) => h`<tr>${r.cells.map((c) => {
        const inner = c.lines.map((l) => h`<div>${runsHtml(l)}</div>`);
        return r.head ? h`<th colspan="${c.span}">${inner}</th>` : h`<td colspan="${c.span}">${inner}</td>`; })}</tr>`)}</table></div>`
        : h`<p>${runsHtml(b.runs)}</p>`))}
    ${v.blocks.length ? '' : h`<p class="muted">Tệp Word này không có chữ.</p>`}
    ${v.cut ? cutNote('Tệp dài, ở đây chỉ hiện phần đầu.') : ''}${w ? mediaHtml(w, n, v) : ''}</div>`;
}
// A workbook: one sheet at a time behind a row of sheet buttons (rows × columns, and a red count of the Excel error
// cells the scan found there), a filter for the rows of the sheet in view, error cells in red, formulas saved without a
// result marked. Every cell carries its address (data-cell-ref), so the scan's chip can scroll to it.
function sheetsHtml(v, n = 0, lint = null) {
  const errs = lint?.issues?.find((i) => i.kind === 'excel_error')?.bySheet || {};
  const many = v.sheets.length > 1;
  return h`<div class="wv-sheets" data-sheets>
    ${many ? h`<div class="wv-sheet-tabs" role="group" aria-label="Chọn sheet">${v.sheets.map((s, i) => { const e = errs[`${n}|${s.name}`] || 0; return h`<button class="wv-sheet-tab" data-sheet="${i}" aria-pressed="${i === 0}"><span>${s.name}</span> <span class="small">${s.rows.length}×${s.rows[0]?.length ?? 0}</span>${e ? h`<span class="wv-err-n" aria-label="${e} ô lỗi công thức">${e}</span>` : ''}</button>`; })}</div>` : ''}
    ${v.sheets.some((s) => s.rows.length > 1) ? h`<label class="wv-filter"><span class="sr">Lọc dòng trong sheet đang xem</span><input type="search" data-sheet-filter placeholder="Lọc dòng trong sheet đang xem…" autocomplete="off"></label>` : ''}
    ${v.sheets.map((s, i) => h`<section class="stack wv-sheet" data-sheet-i="${i}" data-sheet-name="${s.name}" ${i ? h`hidden` : ''}><h4 class="wv-h2">${s.name} <span class="small muted">· ${s.rows.length} dòng × ${s.rows[0]?.length ?? 0} cột</span></h4>
    ${s.rows.length ? h`<div class="wv-tw"><table class="tbl wv-t wv-grid">${s.rows.map((r, ri) => h`<tr>${r.map((c, ci) => {
      const cls = EXCEL_ERR.test(String(c).trim()) ? 'wv-err' : String(c).startsWith('=') ? 'wv-formula' : '';
      return ri ? h`<td data-cell-ref="${cellRef(ri, ci)}" class="${cls}">${c}</td>` : h`<th data-cell-ref="${cellRef(ri, ci)}" class="${cls}">${c}</th>`; })}</tr>`)}</table></div>` : h`<p class="small muted">Sheet trống.</p>`}
    ${s.formulas ? h`<p class="small muted wv-note">${s.formulas} ô là công thức chưa có kết quả lưu sẵn (tệp do script ghi, chưa mở bằng Excel): ở đây hiện công thức, tô nền nhạt.</p>` : ''}
    ${s.cut ? cutNote('Sheet lớn, ở đây chỉ hiện 400 dòng và 40 cột đầu.') : ''}</section>`)}
    ${v.sheets.length ? '' : h`<p class="muted">Tệp không có sheet nào đọc được.</p>`}${v.more ? cutNote(`Còn ${v.more} sheet nữa.`) : ''}</div>`;
}
const ZOOMS = [['fit', 'Vừa khung'], ['1', '100%'], ['1.5', '150%'], ['2', '200%']];
function viewHtml(w, it, n, lint = null) {
  const v = it.view;
  if (v.kind === 'doc') return docHtml(v, w, n);
  if (v.kind === 'sheets') return sheetsHtml(v, n, lint);
  if (v.kind === 'image') {
    const src = `/api/work/${w.id}/asset/${n}`;
    return h`<div class="wv-img" data-img><div class="row wv-zoom" role="group" aria-label="Thu phóng ảnh">
      ${ZOOMS.map(([z, label]) => h`<button class="btn sm" data-zoom-to="${z}" aria-pressed="${z === 'fit'}">${label}</button>`)}
      <a class="quiet-act" href="${src}" target="_blank" rel="noopener">Mở ảnh ở thẻ mới</a><span class="small muted">${size(it.bytes)}</span></div>
      <div class="wv-img-box"><img src="${src}" alt="${it.name}" decoding="async"></div></div>`;
  }
  if (v.kind === 'md') return h`<div class="doc wv-doc">${mdHtml(v.text)}${v.cut ? cutNote('Tệp dài, ở đây chỉ hiện phần đầu.') : ''}</div>`;
  if (v.kind === 'text') return h`<pre class="wv-pre" tabindex="0">${v.text}</pre>${v.cut ? cutNote('Tệp dài, ở đây chỉ hiện phần đầu.') : ''}`;
  if (v.kind === 'pdf') {
    // The browser's own PDF reader in the panel; the new-tab link stays for a browser that does not show it there.
    return h`<div class="wv-pdf-wrap stack"><div class="row"><a class="btn sm" href="/api/work/${w.id}/pdf/${n}" target="_blank" rel="noopener">Mở PDF ở thẻ mới</a><span class="small muted">${it.name} · ${size(it.bytes)}</span></div>
      <iframe class="wv-pdf" src="/api/work/${w.id}/pdf/${n}" title="PDF ${it.name}" loading="lazy"></iframe></div>`;
  }
  return h`<div class="empty stack"><p><b>${it.name}</b> · ${size(it.bytes)}</p><p>${v.why || 'Tệp này chưa xem được trên web.'}</p></div>`;
}
const KIND_LABEL = { doc: 'Word', sheets: 'Bảng tính', md: 'Markdown', text: 'Chữ, mã', pdf: 'PDF', image: 'Ảnh', none: 'Tải về để mở' };
// "Quét nhanh kỹ thuật" above the work (lint from GET /api/work/<id>): one quiet line when nothing was found, else one
// chip per kind of finding; a chip opens the file (and the sheet and cell) of its first finding.
const LINT_CHIP = {
  excel_error: (i) => [`${i.count} ô lỗi công thức`, `${[...new Set(i.samples.map((s) => s.value.toUpperCase()))].slice(0, 3).join(', ')}`, 'bad'],
  unsaved_formula: (i) => [`${i.count} ô công thức chưa có kết quả`, i.list.map((x) => x.sheet).slice(0, 2).join(', '), 'warn'],
  empty: (i) => [`${i.count} tệp hay sheet trống`, i.list.map((x) => x.sheet || x.file).slice(0, 2).join(', '), 'warn'],
  placeholder: (i) => [`${i.count} chữ giữ chỗ quên điền`, 'TODO, TBD…', 'warn'],
};
export function lintHtml(lint) {
  if (!lint) return '';
  if (!lint.issues?.length) return h`<p class="wv-lint-ok small"><b>Quét nhanh:</b> không thấy lỗi công thức hay chỗ bỏ trống.</p>`;
  return h`<span class="small"><b>Quét nhanh:</b></span>${lint.issues.map((i, k) => { const [t, sub, tone] = LINT_CHIP[i.kind]?.(i) || [i.kind, '', 'warn']; return h`<button class="wv-lint-chip ${tone}" data-lint-go="${k}">${t}${sub ? h` <span class="small">· ${sub}</span>` : ''}</button>`; })}`;
}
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
// One run's work (GET /api/work/<id>), shared by the panel and "So sánh 2 lượt" (workdiff.js).
export const workData = (id) => cached(WORKS, id, `/api/work/${id}`, 4);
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
const NARROW = matchMedia('(max-width: 860px)'); // the phone layout of ws.js: the note bar sits at the bottom
const cutText = (s, n) => { const t = String(s ?? ''); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
// "Soát mù": the scores of the runs' work stay hidden until the reader has judged the work (or chose to see the score).
// On or off for this browser (localStorage); a score seen without a judgement stays seen for this page load.
const BLIND_KEY = 'ple_blind_review';
export const blindOn = () => localStorage.getItem(BLIND_KEY) === '1';
export const toggleBlind = () => localStorage.setItem(BLIND_KEY, blindOn() ? '0' : '1');
const REVEALED = new Set();
const myBlind = (w) => (S.d.state.blindReviews || []).find((r) => r.work === w.id && r.by === S.as);
export const scoreHidden = (w) => blindOn() && !myBlind(w) && !REVEALED.has(w.id);
// A run's score where a list shows it: the score, or the hidden mark while blind review keeps it back.
export const workScore = (w) => (scoreHidden(w) ? h`<span class="wv-hidden-score" title="Soát mù đang bật: đánh giá bài làm để mở điểm">ẩn</span>` : scoreHtml(w.score, w.measured));
const scoreLine = (w) => (scoreHidden(w) ? h`<span class="wv-hidden-score">Điểm đang ẩn · soát xong để mở</span>` : h`Điểm ${scoreHtml(w.score, w.measured)}`);
const blindLabel = () => (blindOn() ? 'Soát mù: đang bật' : 'Soát mù');
actions['wv-blind'] = () => { toggleBlind(); render(); };
// The box above the work: the form "Đánh giá trước khi lật điểm" while the score is hidden (or when judging again), the
// judgement next to the score once there is one, and '' when there is nothing to show.
function blindHtml(w, redo = false) {
  const mine = myBlind(w);
  if (mine && !redo) {
    const ok = Object.keys(CHECKS).filter((k) => mine.checks?.[k]);
    const mm = blindMismatch(mine.level, w.score);
    return h`<div class="row wv-blind-res"><span class="small"><b>Bạn đánh giá:</b> mức ${LEVELS[mine.level] || mine.level} · ${ok.length}/3 điều đạt${ok.length ? ` (${ok.map((k) => CHECKS[k].toLowerCase()).join(', ')})` : ''}</span>
      <span class="small"><b>Điểm chấm:</b> ${scoreHtml(w.score, w.measured)}</span>
      ${mm ? h`<span class="wv-mismatch" role="note">${MISMATCH[mm]}</span>` : ''}
      <button class="quiet-act" data-act="wv-blind-redo">Đánh giá lại</button></div>`;
  }
  if (!redo && !blindOn()) return '';
  if (!redo && REVEALED.has(w.id)) return h`<div class="row wv-blind-res"><span class="small muted">Bạn đã mở điểm mà chưa đánh giá bài này.</span><button class="quiet-act" data-act="wv-blind-redo">Đánh giá bài này</button></div>`;
  const pre = mine || { checks: {}, level: '' };
  return h`<div class="stack wv-blind-form" role="group" aria-labelledby="wv-bh-${w.id}">
    <div class="row wv-blind-head"><h4 class="wv-h2" id="wv-bh-${w.id}">Đánh giá trước khi lật điểm</h4><span class="small muted">${mine ? 'Sửa đánh giá của bạn: lưu lại thì thay bản cũ.' : 'Điểm của lượt này đang ẩn. Tự đánh giá theo ba điều rồi lật điểm, để so mắt kỹ sư với bộ chấm.'}</span></div>
    <div class="row wv-blind-checks">${Object.entries(CHECKS).map(([k, label]) => h`<label class="wv-check"><input type="checkbox" data-blind-check="${k}" ${pre.checks?.[k] ? h`checked` : ''}> ${label}</label>`)}</div>
    <fieldset class="row wv-blind-level"><legend class="small">Theo bạn, bài này đạt mức</legend>${Object.entries(LEVELS).map(([k, label]) => h`<label class="wv-check"><input type="radio" name="wv-level-${w.id}" value="${k}" data-blind-level ${pre.level === k ? h`checked` : ''}> ${label}</label>`)}</fieldset>
    <div class="row"><button class="btn sm" data-act="wv-blind-save">Lưu đánh giá &amp; Lật điểm</button>${mine || REVEALED.has(w.id) ? h`<button class="quiet-act" data-act="wv-blind-cancel">Thôi</button>` : h`<button class="quiet-act" data-act="wv-blind-skip">Mở điểm luôn không đánh giá</button>`}<span class="small tag-bad" data-blind-msg role="status"></span></div></div>`;
}
// The work panel, in two places with one code: the dialog (openWork, from a run's page) and the task dossier's tab
// "Bài làm & Soát" (dossier.js). workHtml is its body, workActions its buttons, mountWork brings both to life.
export function workHtml(w) {
  const blind = blindHtml(w);
  return h`<div class="row hz-run wv-meta"><span class="chip hz-r-${w.route}">${ROUTE[w.route]}</span><span class="small" data-score>${scoreLine(w)}</span>
      <span class="small muted">${when(w.date)}${isNum(w.minutes) ? ` · ${dec(w.minutes, 1)} phút` : ''}${isNum(w.usd) ? ` · $${dec(w.usd, 2)}${w.usd_is_estimate ? ' (ước)' : ''}` : ''} · <span class="mono">${w.harness}</span> · ${w.model}</span>
      <button class="quiet-act wv-blind-btn" data-act="wv-blind" aria-pressed="${blindOn()}" title="Ẩn điểm tới khi bạn tự đánh giá bài làm">${blindLabel()}</button>
      <button class="quiet-act wv-widen" data-act="wv-widen" aria-pressed="false">Mở rộng khung đọc</button></div>
    <div class="row wv-lint" data-lint role="group" aria-label="Quét nhanh kỹ thuật" hidden></div>
    <div class="wv-blind" data-blind ${blind ? '' : h`hidden`}>${blind}</div>
    <div class="wv-split" data-split>
      <div class="wv-side-tabs" data-tabs role="group" aria-label="Chọn phần để xem"></div>
      <div class="wv-nav" data-nav role="group" aria-label="Chọn tệp của bài làm để xem"></div>
      <div class="wv-pane" data-pane><p class="muted" role="status">Đang mở bài làm…</p></div>
      <div class="wv-side-body" data-side><div data-de><p class="muted" role="status">Đang mở đề…</p></div><div data-nx hidden><section class="stack wv-anns" data-anns></section>${commentsHtml('work', w.id)}</div></div>
    </div>
    <div class="wv-anno-bar" data-anno-bar role="group" aria-label="Gắn ghi chú lên đoạn đã chọn" hidden></div>`;
}
// steps: false where the reader already is on that run's page.
// "Viết bài học từ lượt này" left on 2026-12-16 (Bài học has no menu entry any more): a ticket is the way to report.
export function workActions(w, { steps = true } = {}) {
  const log = steps ? logOfWork(w) : null;
  return h`${log ? h`<a class="btn" href="#/luot/${log.trace}" data-close><span>Xem từng bước<span class="wv-long"> của lượt này</span></span></a>` : ''}
    <button class="btn" data-act="wv-ticket"><span>Mở phiếu lỗi<span class="wv-long"> từ lượt này</span></span></button>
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
// onRemark(): a remark, a note on the work or a blind judgement was saved. Only the panel's own parts are painted again
// here; the page around it repaints what that changed (the task's state in the dossier head).
// onBlind(): blind review was turned on or off, or a score was revealed: the page repaints the scores it shows.
let lastTag = ''; // the label of the last note saved, chosen again for the next one
export async function mountWork(root, w, { side = '', cur: cur0 = '', part = '', onState = () => {}, afterTicket = null, onRemark = () => {}, onBlind = () => {} } = {}) {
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
  const annsOf = () => (S.d.state.annotations || []).filter((a) => a.work === w.id);
  const paintTabs = () => {
    const n = commentsOf('work', w.id).length + annsOf().length;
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
  // ---------- notes on the work (inline review, annotate.js) ----------
  // A selection of at least MIN_QUOTE characters in the work (or text in one cell of a workbook) opens the note bar; the
  // anchor is read at once, because a click in the bar's own field clears the selection. Saved notes are painted on the
  // part in view after each paint of it, listed above the remarks, and a click on a painted note opens that list.
  const annBox = root.querySelector('[data-anns]'); const bar = root.querySelector('[data-anno-bar]');
  let pending = null; let partsList = []; let kindShown = ''; const lost = new Set();
  const partName = (key) => partsList.find((p) => p.key === key)?.label || (key === 'final' ? 'Lời đáp cuối' : 'tệp của bài làm');
  const mayDel = (a) => a.by === S.as || S.as === 'chau';
  const annListHtml = () => {
    const list = annsOf().sort((a, b) => String(a.at).localeCompare(String(b.at)));
    return h`<h4 class="wv-h2">Ghi chú gắn trên bài · ${list.length}</h4>
      ${list.length ? h`<ul class="wv-ann-list">${list.map((a) => h`<li class="wv-ann" data-ann-item="${a.id}" tabindex="-1">
        <div class="row wv-ann-top"><span class="wv-tag wv-tag-${TAGS[a.tag] ? a.tag : 'thieu'}">${TAGS[a.tag] || a.tag}</span><span class="small muted">${who(a.by)} · ${ago(a.at)} · ${partName(a.part)}</span></div>
        ${a.cellRef ? h`<p class="small"><span class="mono">Ô ${a.cellRef}</span>${a.quote ? h`: ${cutText(a.quote, 120)}` : ''}</p>` : h`<blockquote class="wv-ann-q">${cutText(a.quote, 220)}</blockquote>`}
        ${a.note ? h`<p class="wv-ann-note">${a.note}</p>` : ''}
        ${lost.has(a.id) ? h`<p class="small tag-bad">Không còn thấy đoạn này trong tệp: tệp đã đổi khi đóng gói lại.</p>` : ''}
        <div class="row wv-ann-acts"><button class="btn sm" data-ann-go="${a.id}">Đi tới vị trí</button>
          ${a.ticketId ? h`<a class="btn sm" href="#/phieu?p=${a.ticketId}" data-close>Phiếu ${a.ticketId}</a>` : h`<button class="btn sm" data-ann-ticket="${a.id}">Tạo phiếu lỗi</button>`}
          ${mayDel(a) ? h`<button class="quiet-act" data-ann-del="${a.id}">Xóa</button>` : ''}</div>
        ${mayDel(a) ? h`<div class="row wv-ann-confirm" data-ann-confirm hidden><span class="small">Xóa ghi chú này? Không lấy lại được.</span><button class="btn sm" data-ann-del-yes="${a.id}">Xóa hẳn</button><button class="quiet-act" data-ann-del-no>Giữ</button></div>` : ''}</li>`)}</ul>`
        : h`<p class="small muted">Bôi đen một đoạn trong bài làm (ít nhất ${MIN_QUOTE} ký tự) hay chữ trong một ô bảng tính, rồi gắn nhãn Sai vật lý, Thiếu hay Tốt kèm một câu ghi chú. Ghi chú hiện ở đây và tô màu ngay trên bài.</p>`}`;
  };
  const paintAnns = () => { if (annBox?.isConnected) annBox.innerHTML = h`${annListHtml()}`.s; };
  // The notes of the part in view, painted on it; the ones whose passage is gone are told in the list.
  const paintMarks = () => {
    const mine = annsOf().filter((a) => a.part === shown);
    mine.forEach((a) => lost.delete(a.id));
    applyHighlightsToRoot(pane, mine).missing.forEach((id) => lost.add(id));
  };
  const closeBar = () => { pending = null; bar.hidden = true; bar.style.cssText = ''; bar.innerHTML = h``.s; };
  const openBar = (rect) => {
    const what = pending.cellRef ? h`ô <b class="mono">${pending.cellRef}</b>${pending.quote ? h`: “${cutText(pending.quote, 90)}”` : ''}`
      : h`“${cutText(pending.quote, 140)}”${pending.cut ? ' (giữ 400 ký tự đầu)' : ''}`;
    bar.innerHTML = h`<p class="small wv-ab-q"><span class="muted">Ghi chú cho</span> ${what}</p>
      <div class="row wv-ab-tags" role="group" aria-label="Nhãn của ghi chú">${Object.entries(TAGS).map(([k, label]) => h`<button type="button" class="wv-ab-tag wv-tag-${k}" data-ann-tag="${k}" aria-pressed="${k === lastTag}">${label}</button>`)}</div>
      <label class="wv-ab-note"><span class="sr">Ghi chú</span><textarea rows="2" maxlength="1000" data-ann-note placeholder="Một câu ghi chú cho đoạn này (không bắt buộc)…"></textarea></label>
      <div class="row wv-ab-acts"><button class="btn sm primary" data-act="ann-save">Lưu ghi chú</button><button class="btn sm" data-act="ann-cancel">Bỏ</button><span class="small tag-bad" data-ann-msg role="status"></span></div>`.s;
    bar.hidden = false;
    if (NARROW.matches || !rect) { bar.style.cssText = ''; return; }
    // Wide screens: just under the selection (above it when there is no room), inside the window.
    const bw = Math.min(440, innerWidth - 24);
    bar.style.width = `${bw}px`;
    const bh = bar.offsetHeight;
    const top = rect.bottom + 8 + bh > innerHeight - 8 ? Math.max(8, rect.top - bh - 8) : rect.bottom + 8;
    bar.style.top = `${Math.round(top)}px`; bar.style.left = `${Math.round(Math.min(Math.max(12, rect.left), innerWidth - bw - 12))}px`;
  };
  const TEXT_KINDS = ['doc', 'md', 'text', 'sheets', 'final'];
  const readSelection = () => {
    if (!pane.isConnected) { document.removeEventListener('selectionchange', onSelection); return; }
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || !TEXT_KINDS.includes(kindShown)) return;
    const range = sel.getRangeAt(0);
    if (!pane.contains(range.commonAncestorContainer)) return;
    const elOf = (n) => (n?.nodeType === 1 ? n : n?.parentElement);
    const cell = elOf(range.startContainer)?.closest('[data-cell-ref]');
    let at = null;
    if (cell && cell === elOf(range.endContainer)?.closest('[data-cell-ref]')) at = { cellRef: cellKey(cell), quote: cell.textContent.trim().slice(0, 400), prefix: '', suffix: '' };
    else { at = anchorFromRange(pane, range); if (!at || at.quote.length < MIN_QUOTE) return; }
    pending = { ...at, part: shown };
    openBar(range.getBoundingClientRect());
  };
  let selWait = 0;
  const onSelection = () => { clearTimeout(selWait); selWait = setTimeout(readSelection, 220); };
  document.addEventListener('selectionchange', onSelection);
  bar.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); closeBar(); } };
  // A painted note: open the list of notes at it.
  const showNote = (id) => {
    cur = 'nx'; front = 'side'; paintTabs(); tell();
    const li = [...root.querySelectorAll('[data-ann-item]')].find((x) => x.dataset.annItem === id);
    if (!li) return;
    li.scrollIntoView({ block: 'nearest' }); li.focus({ preventScroll: true });
    li.classList.add('wv-flash-item'); setTimeout(() => li.classList.remove('wv-flash-item'), 2400);
  };
  // "Đi tới vị trí": the part of the note, its sheet, then the cell or passage itself.
  const goToNote = (a) => {
    front = 'work'; paintTabs(); tell();
    if (shown !== a.part) showPart(a.part);
    let el = a.cellRef ? findCell(pane, a.cellRef) : null;
    const sec = el?.closest('[data-sheet-i]');
    if (sec?.hidden) pickSheet(sec.closest('[data-sheets]'), sec.dataset.sheetI);
    el ||= [...pane.querySelectorAll('[data-ann]')].find((x) => x.dataset.ann === a.id);
    if (!el) { toast('Không còn thấy đoạn này trong bài làm: tệp đã đổi khi đóng gói lại.', 'bad'); paintAnns(); return; }
    el.scrollIntoView({ block: 'center', inline: 'nearest' }); el.focus({ preventScroll: true });
    el.classList.add('wv-flash'); setTimeout(() => el.classList.remove('wv-flash'), 2400);
  };
  // ---------- Soát mù ----------
  let redo = false;
  const paintBlind = () => {
    const sc = root.querySelector('[data-score]'); if (sc) sc.innerHTML = h`${scoreLine(w)}`.s;
    const bb = root.querySelector('[data-act="wv-blind"]'); if (bb) { bb.setAttribute('aria-pressed', String(blindOn())); bb.textContent = blindLabel(); }
    const box = root.querySelector('[data-blind]'); if (!box) return;
    const html = blindHtml(w, redo);
    box.innerHTML = h`${html}`.s; box.hidden = !html;
  };
  paintAnns();
  // Set before the work loads, so the side panel and the buttons answer while it does.
  let showPart = () => {};
  let lint = null; let jump = () => {};
  // "Mở rộng khung đọc" (wide screens): the work and the side panel at half and half; remembered on this browser.
  const even = () => { const on = localStorage.getItem('ple_wv_even') === '1'; split.toggleAttribute('data-even', on); root.querySelector('[data-act="wv-widen"]')?.setAttribute('aria-pressed', String(on)); };
  even();
  // One sheet of a workbook in view; the filter applies to the sheet in view.
  const pickSheet = (box, i) => {
    box.querySelectorAll('[data-sheet]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sheet === String(i))));
    box.querySelectorAll('[data-sheet-i]').forEach((s) => { s.hidden = s.dataset.sheetI !== String(i); });
    const f = box.querySelector('[data-sheet-filter]'); if (f?.value) filterRows(box, f.value);
  };
  const filterRows = (box, term) => {
    const t = term.trim().toLowerCase();
    const sheet = box.querySelector('[data-sheet-i]:not([hidden])');
    sheet?.querySelectorAll('tr').forEach((tr, i) => { tr.hidden = !!t && i > 0 && !tr.textContent.toLowerCase().includes(t); });
  };
  root.onkeydown = (e) => {
    const mk = (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('[data-ann]');
    if (mk && pane.contains(mk)) { e.preventDefault(); showNote(mk.dataset.ann); }
  };
  root.oninput = (e) => { const f = e.target.closest?.('[data-sheet-filter]'); if (f) filterRows(f.closest('[data-sheets]'), f.value); };
  // The panel answers its own clicks. In the page they stop here, so the page-wide handlers (a remark sent by
  // actions['cmt-send']) do not act on them a second time.
  root.onclick = async (e) => {
    const part = e.target.closest('[data-part]');
    if (part) { e.stopPropagation(); showPart(part.dataset.part); root.querySelector(`[data-part="${part.dataset.part}"]`)?.focus(); return; }
    const sh = e.target.closest('[data-sheet]');
    if (sh) { e.stopPropagation(); pickSheet(sh.closest('[data-sheets]'), sh.dataset.sheet); return; }
    const zb = e.target.closest('[data-zoom-to]');
    if (zb) {
      e.stopPropagation();
      const box = zb.closest('[data-img]'); const img = box?.querySelector('img'); if (!img) return;
      const z = zb.dataset.zoomTo;
      if (z === 'fit') { img.style.width = ''; img.style.maxWidth = ''; } else { img.style.maxWidth = 'none'; img.style.width = `${Math.round((img.naturalWidth || img.width) * Number(z))}px`; }
      box.querySelectorAll('[data-zoom-to]').forEach((b) => b.setAttribute('aria-pressed', String(b === zb)));
      return;
    }
    const lg = e.target.closest('[data-lint-go]');
    if (lg) { e.stopPropagation(); jump(lint?.issues?.[+lg.dataset.lintGo]); return; }
    const tg = e.target.closest('[data-ann-tag]');
    if (tg) { e.stopPropagation(); bar.querySelectorAll('[data-ann-tag]').forEach((x) => x.setAttribute('aria-pressed', String(x === tg))); return; }
    const go = e.target.closest('[data-ann-go]');
    if (go) { e.stopPropagation(); const a = annsOf().find((x) => x.id === go.dataset.annGo); if (a) goToNote(a); return; }
    const del = e.target.closest('[data-ann-del]');
    if (del) { e.stopPropagation(); const li = del.closest('[data-ann-item]'); li.querySelector('[data-ann-confirm]').hidden = false; li.querySelector('[data-ann-del-yes]').focus(); return; }
    if (e.target.closest('[data-ann-del-no]')) { e.stopPropagation(); e.target.closest('[data-ann-confirm]').hidden = true; return; }
    const yes = e.target.closest('[data-ann-del-yes]');
    if (yes) {
      e.stopPropagation(); yes.disabled = true;
      const id = yes.dataset.annDelYes;
      try {
        const r = await api('/api/annotation', { id, work: w.id }, { method: 'DELETE' });
        S.d.state.annotations = r.annotations; removeHighlight(pane, id); lost.delete(id);
        paintAnns(); paintTabs(); onRemark(); toast('Đã xóa ghi chú');
      } catch (err) { yes.disabled = false; toast(err.message, 'bad'); }
      return;
    }
    const tk = e.target.closest('[data-ann-ticket]');
    if (tk) {
      e.stopPropagation();
      const a = annsOf().find((x) => x.id === tk.dataset.annTicket); if (!a) return;
      const where = a.cellRef ? `ô ${a.cellRef}` : `"${cutText(a.quote, 160)}"`;
      const pre = { task: w.task, disc, owner: OWNER_OF[disc] || S.as, work: w.id, harness: `${w.harness} · ${w.model}`,
        title: cutText(a.note || `${TAGS[a.tag] || ''}: ${a.quote || a.cellRef}`, 90),
        note: `Ghi chú gắn trên bài (${TAGS[a.tag] || a.tag}) ở ${partName(a.part)}, ${where}.${a.note ? `\n${a.note}` : ''}\nLượt ${when(w.date)} · ${ROUTE[w.route]} · ${w.harness} · ${w.model}.` };
      // The note links itself to the ticket when its writer (or Châu) opens it.
      newTicketDialog(pre, `Phiếu mở từ ghi chú của ${who(a.by)} trên bài làm ${w.task}. Ghi rõ agent sai hay thiếu chỗ nào so với đề.`,
        mayDel(a) ? async (t) => { try { await api('/api/annotation', { id: a.id, work: w.id, ticketId: t.id }); } catch { /* the ticket stands without the link */ } } : null);
      if (afterTicket) $('#dlg').addEventListener('close', () => afterTicket({ cur, front, part: shown }), { once: true });
      return;
    }
    const mk = e.target.closest('[data-ann]');
    if (mk && pane.contains(mk) && document.getSelection()?.isCollapsed !== false) { e.stopPropagation(); showNote(mk.dataset.ann); return; }
    const tab = e.target.closest('[data-side-tab]');
    if (tab) {
      e.stopPropagation();
      const k = tab.dataset.sideTab;
      if (k === 'work') front = 'work'; else { cur = k; front = 'side'; }
      paintTabs(); tell(); root.querySelector(`[data-side-tab="${k}"]`)?.focus(); return;
    }
    const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
    if (b.dataset.act === 'wv-widen') { e.stopPropagation(); localStorage.setItem('ple_wv_even', localStorage.getItem('ple_wv_even') === '1' ? '0' : '1'); even(); return; }
    if (b.dataset.act === 'ann-cancel') { e.stopPropagation(); closeBar(); return; }
    if (b.dataset.act === 'ann-save') {
      e.stopPropagation();
      const tag = bar.querySelector('[data-ann-tag][aria-pressed="true"]')?.dataset.annTag;
      const msg = bar.querySelector('[data-ann-msg]');
      if (!tag) { msg.textContent = 'Chọn một nhãn: sai vật lý, thiếu, hay tốt.'; return; }
      if (!pending) { closeBar(); return; }
      const { cut, ...anchor } = pending;
      b.disabled = true;
      try {
        const r = await api('/api/annotation', { work: w.id, ...anchor, tag, note: bar.querySelector('[data-ann-note]').value });
        S.d.state.annotations = r.annotations; lastTag = tag;
        if (r.annotation.part === shown) applyHighlightsToRoot(pane, [r.annotation]).missing.forEach((id) => lost.add(id));
        closeBar(); document.getSelection()?.removeAllRanges();
        paintAnns(); paintTabs(); onRemark(); toast('Đã gắn ghi chú lên bài làm');
      } catch (err) { msg.textContent = err.message; b.disabled = false; }
      return;
    }
    if (b.dataset.act === 'wv-blind') { e.stopPropagation(); toggleBlind(); redo = false; paintBlind(); onBlind(); return; }
    if (b.dataset.act === 'wv-blind-skip') { e.stopPropagation(); REVEALED.add(w.id); redo = false; paintBlind(); onBlind(); return; }
    if (b.dataset.act === 'wv-blind-redo') { e.stopPropagation(); redo = true; paintBlind(); root.querySelector('[data-blind] input')?.focus(); return; }
    if (b.dataset.act === 'wv-blind-cancel') { e.stopPropagation(); redo = false; paintBlind(); return; }
    if (b.dataset.act === 'wv-blind-save') {
      e.stopPropagation();
      const box = root.querySelector('[data-blind]'); const msg = box.querySelector('[data-blind-msg]');
      const level = box.querySelector('[data-blind-level]:checked')?.value;
      if (!level) { msg.textContent = 'Chọn mức: cao, trung bình hay thấp.'; box.querySelector('[data-blind-level]')?.focus(); return; }
      const checks = Object.fromEntries([...box.querySelectorAll('[data-blind-check]')].map((x) => [x.dataset.blindCheck, x.checked]));
      b.disabled = true;
      try {
        const r = await api('/api/blind-review', { work: w.id, checks, level });
        S.d.state.blindReviews = r.blindReviews; redo = false;
        paintBlind(); onRemark(); onBlind(); toast('Đã lưu đánh giá, điểm đã lật');
      } catch (err) { msg.textContent = err.message; b.disabled = false; }
      return;
    }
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
  try { r = await workData(w.id); } catch (e) { if (pane.isConnected) pane.innerHTML = h`<p class="empty">Không mở được bài làm: ${e.message}</p>`.s; return; }
  if (!pane.isConnected) return;
  // The parts to read: each delivered file and the final message, the readable ones first. Opened at once: the file a
  // person reads (a Word memo, a Markdown report), else a workbook, else text; the final message when no file reads.
  lint = r.lint || null;
  const lintBox = root.querySelector('[data-lint]');
  if (lintBox && lint) { lintBox.innerHTML = h`${lintHtml(lint)}`.s; lintBox.hidden = false; }
  const parts = (r.items || []).map((it, n) => ({ key: `f${n}`, label: it.name, sub: `${it.in ? `trong ${it.in} · ` : ''}${KIND_LABEL[it.view.kind] || ''}`, kind: it.view.kind, html: () => viewHtml(w, it, n, lint) }));
  if (r.final || !parts.length) parts.push({ key: 'final', label: 'Lời đáp cuối', sub: r.final ? `${r.final.length.toLocaleString('vi-VN')} ký tự` : 'không có', kind: 'final', html: () => (r.final ? h`<div class="doc wv-doc">${mdHtml(r.final)}</div>` : h`<p class="empty">Lượt này không có lời đáp cuối.</p>`) });
  const RANK = ['doc', 'md', 'sheets', 'text', 'pdf', 'image', 'final', 'none']; // files that only download come last
  parts.sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind));
  const first = parts[0];
  partsList = parts;
  showPart = (key) => {
    const p = parts.find((x) => x.key === key) || first;
    if (pending && pending.part !== p.key) closeBar();
    nav.innerHTML = h`${parts.map((x) => h`<button class="wv-tab" data-part="${x.key}" aria-pressed="${x.key === p.key}"><span class="wv-tab-n">${x.label}</span><span class="small">${x.sub}</span></button>`)}`.s;
    pane.innerHTML = p.html().s; pane.scrollTop = 0;
    shown = p.key; kindShown = p.kind; tell();
    paintMarks(); paintAnns();
  };
  showPart(part || first.key);
  // A scan chip: open the file of the first finding; for a cell (an Excel error), its sheet, then the cell itself.
  jump = (issue) => {
    if (!issue) return;
    const at = issue.samples?.[0] || issue.list?.[0];
    if (!at) return;
    front = 'work'; paintTabs();
    showPart(at.itemIdx === -1 ? 'final' : `f${at.itemIdx}`);
    const box = pane.querySelector('[data-sheets]');
    if (box && at.sheet != null) {
      const sheets = r.items[at.itemIdx]?.view?.sheets || [];
      const i = sheets.findIndex((s) => s.name === at.sheet);
      if (i >= 0) pickSheet(box, i);
    }
    const cell = at.ref ? pane.querySelector(`[data-sheet-i]:not([hidden]) [data-cell-ref="${at.ref}"]`) : null;
    if (cell) { cell.scrollIntoView({ block: 'center', inline: 'center' }); cell.classList.add('wv-flash'); setTimeout(() => cell.classList.remove('wv-flash'), 2400); }
  };
}
// Leaving the page forgets the opened address, so a link to the same run or tool opens it again.
window.addEventListener('hashchange', () => { if (!here()) S.hzHash = null; });

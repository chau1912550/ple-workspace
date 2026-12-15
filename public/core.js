// Shared state, helpers and the item lifecycle for every page (docs/WORKSPACE.md, docs/REDESIGN.md).
// Views import from here; ws.js owns the shell, routing and the global event handlers.
import { taskHref, workHref } from './routes.js';
export const PEOPLE = {
  chau: { name: 'Châu', line: 'Trưởng nhóm, Điện, người duyệt', discs: ['E'], role: 'review', tasks: ['E'] },
  phuong: { name: 'Phương', line: 'Harness và note chung', discs: ['G'], role: 'harness', tasks: [] },
  hoc: { name: 'Học', line: 'Hạ tầng và note chung', discs: ['G'], role: 'infra', tasks: [] },
  tuan: { name: 'Tuấn', line: 'Xây dựng và Kết cấu, phụ Cơ khí', discs: ['C', 'S'], role: 'eng', tasks: ['C', 'S'] },
  hung: { name: 'Hưng', line: 'Cơ khí và Phòng cháy', discs: ['M', 'F'], role: 'eng', tasks: ['M'] },
};
export const DISC = { E: 'Điện', M: 'Cơ khí', F: 'Phòng cháy', C: 'Xây dựng', S: 'Kết cấu', G: 'Chung' };
export const OWNER_OF = { E: 'chau', M: 'hung', F: 'hung', C: 'tuan', S: 'tuan', G: 'phuong' };
export const STATUS = { nhap: 'Nháp', dang_thu: 'Đang thử', cho_duyet: 'Chờ duyệt', da_duyet: 'Đã duyệt', trong_harness: 'Trong harness', tra_lai: 'Bị trả lại', da_gop: 'Đã gộp vào note' };
export const NEXT = { tra_lai: 'Sửa theo nhận xét', nhap: 'Hoàn thiện rồi gửi thử', dang_thu: 'Tự thử rồi gửi duyệt', cho_duyet: 'Chờ Châu duyệt', da_duyet: 'Chờ xuất bản' };
export const KIND = { tieu_chuan: 'Tiêu chuẩn', sach: 'Sách', catalogue: 'Catalogue hãng', bang_tra: 'Bảng tra', script: 'Script tính', mau: 'Mẫu', vi_du: 'Ví dụ đã giải', ghi_chu: 'Ghi chú' };
export const LICENSE = { tu_lam: 'Tự làm', cong_khai: 'Công khai miễn phí', ban_quyen: 'Có bản quyền (chỉ đội đọc)' };
export const TARGET = { tham_khao: 'Chỉ tham khảo', harness: 'Vào harness' };
export const TPL = {
  quy_trinh: ['Quy trình', 'Dấu hiệu trong đề hay tài liệu cho thấy cần làm việc này', 'Các bước, theo thứ tự', 'Bước nào kiểm lại, kiểm bằng gì'],
  cong_thuc: ['Công thức và đơn vị', 'Đại lượng cần tính, đề cho dữ kiện gì', 'Công thức, đơn vị từng đại lượng', 'Tính lại bằng đơn vị khác hay cách khác'],
  bay: ['Bẫy hay gặp', 'Dấu hiệu dễ làm sai', 'Cách tránh', 'Cách phát hiện nếu đã sai'],
  doc_tai_lieu: ['Cách đọc tài liệu hay bản vẽ', 'Loại tài liệu, bản vẽ gặp trong đề', 'Đọc chỗ nào, theo thứ tự nào', 'Đối chiếu với tài liệu nào'],
  mac_dinh: ['Giá trị mặc định có nguồn', 'Khi đề không cho giá trị này', 'Dùng giá trị nào, lấy từ đâu', 'Ghi rõ là giả định trong bài nộp'],
};
export const CHECKS5 = ['Chung cho mọi bài cùng loại (không tên bài, không số riêng)', 'Không nội dung đề hay đáp án', 'Không mâu thuẫn với skill hiện có',
  'Agent làm được: dấu hiệu → hành động → kiểm', 'Đã tự thử (có bằng chứng thử bên dưới)'];
export const FLOW = [['nhap', 'Viết'], ['dang_thu', 'Tự thử'], ['cho_duyet', 'Chờ duyệt'], ['da_duyet', 'Đã duyệt'], ['trong_harness', 'Trong harness']];
export const TSTATUS = { mo: 'Mở', dang_sua: 'Đang sửa', cho_do: 'Chờ đo lại', dong: 'Đã đóng' };
export const TEST_KIND = { xem_prompt: 'Agent thấy gì', hoi_thu: 'Hỏi thử', chay_thu: 'Chạy thử' };
export const VERDICT = { co_ich: 'có ích', khong_ro: 'không rõ', co_hai: 'có hại', mau: 'lượt mẫu', prompt: 'vào prompt', catalog: 'trong danh mục', none: 'không vào', later: 'chờ harness' };
export const JUDGE = { dung: 'Đúng', sai: 'Sai', chua_ro: 'Chưa rõ' };
// The 4 harness changes the workspace needs (WORKSPACE.md §4), kept by Phương.
export const HARNESS_TODO = ['Đẩy lessons-<ngành> cùng note ngành được chọn', 'Chép resources/ vào container, thêm INDEX.md vào prompt',
  'Biến môi trường cho bản kiến thức đang thử (chỉ máy chạy thử)', 'Luật kiểm mới cho lessons-*.md và resources/'];
const ICON = {
  ban: '<path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  kanban: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="14" rx="1"/>',
  harness: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  luot: '<path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="16" r="3"/>',
  do: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  'bang-diem': '<path d="M9 20V6h6v14M3 20v-8h6M15 15h6v5M2 20h20"/>',
  phieu: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  agent: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  'tai-lieu': '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  'bai-hoc': '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.4 1 2.5h6c0-1.1.4-1.9 1-2.5A6 6 0 0 0 12 3z"/>',
  skill: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7M8 11h7"/>',
  don: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M6 8.5v7M18 15.5V9a3 3 0 0 0-3-3h-3m2-2-2 2 2 2"/>',
  thu: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11"/>',
};
export const icon = (k) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ''}</svg>`;

export const S = { as: localStorage.getItem('ws.as') || 'chau', d: null, lesson: null, note: null, noteText: '', noteCur: '', noteTab: 'edit', noteFilter: '', noteMine: false,
  staged: [], meta: { disc: 'G', topic: '', kind: 'ghi_chu', license: 'tu_lam', target: 'tham_khao' }, filter: { disc: '', target: '', kind: '', by: '', q: '' }, lessonFilter: { q: '', disc: '', status: '', mine: false }, issues: [], route: '',
  runCache: {}, runView: { flag: '', tab: 'tl', round: '', kind: '', flagged: false, wide: false }, runsFilter: { disc: '', mine: false },
  routeCache: {}, routes: null, ticketFilter: { mine: true }, similar: [], machine: null, engEdit: {}, cmp: null, sim: null,
  propCache: {}, propFilter: { q: '', mine: false }, propView: { id: '', tab: 'diff', mode: 'effective', choices: {}, manual: false },
  kanbanFilter: { owner: '', disc: '', src: '', q: '', view: 'cols' }, kanbanHash: null };
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class Raw { constructor(s) { this.s = s; } }
export const raw = (s) => new Raw(s);
export function h(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < vals.length) {
      const v = vals[i];
      out += v instanceof Raw ? v.s : Array.isArray(v) ? v.map((x) => (x instanceof Raw ? x.s : esc(x))).join('') : esc(v);
    }
  });
  return raw(out);
}
export function toast(t, kind = 'ok') {
  const el = $('#toast');
  el.innerHTML = h`<span class="dot ${kind === 'bad' ? 'bad' : 'ok'}"></span>${t}`.s;
  el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3800);
}
// On the web (Vercel) every call needs a login: the server answers 401 (login), 403 mustChange (temporary password) or
// 503 setup (store not connected); ws.js shows the matching screen. The header marks calls made by this page.
let authHook = () => {};
export const setAuthHook = (fn) => { authHook = fn; };
// method: 'DELETE' for the one call that takes something back (/api/annotation); a body always goes as POST otherwise.
export async function api(path, body, { method = 'POST' } = {}) {
  const headers = { 'x-requested-with': 'ple' };
  const r = await fetch(path, body ? { method, headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ ...body, by: S.as }) } : { headers });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = Object.assign(new Error(j.error || `Lỗi ${r.status}`), { status: r.status, info: j });
    if (j.login || j.mustChange || j.setup || j.setupNeeded) authHook(e);
    throw e;
  }
  return j;
}
// ws.js sets the painter; views call render() after async loads.
let painter = () => {};
let navPainter = () => {};
export const setNavPainter = (fn) => { navPainter = fn; };
// Lifecycle steps (gửi thử, gửi duyệt, rút về, duyệt) live in ws.js; the Kanban board runs them through this hook.
let flowRunner = async () => {};
export const setFlowRunner = (fn) => { flowRunner = fn; };
export const runFlow = (spec) => flowRunner(spec);
export const paintNav = () => navPainter();
export const setRender = (fn) => { painter = fn; };
export const render = () => painter();
let hostPainter = () => {};
export const setHostPainter = (fn) => { hostPainter = fn; };
// Load the data again. quiet = true: keep the page as it is (someone is reading or typing) and repaint only the nav
// and the bell (bell.js uses it for its light check).
export async function refresh(quiet) {
  S.d = await api('/api/state'); S.routes = null; S.routeCache = {}; S.propCache = {};
  // Logged in on the web: the person is the account, not the "Xem như" choice.
  if (S.d.host?.hosted && S.d.host.me) S.as = S.d.host.me;
  hostPainter();
  if (quiet === true) paintNav(); else render();
}
export async function copy(text, msg = 'Đã chép prompt. Dán vào AI của bạn.') {
  try { await navigator.clipboard.writeText(text); } catch { const t = Object.assign(document.createElement('textarea'), { value: text }); document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
  toast(msg);
}
// The command, in the hackathon project, that brings the published knowledge version into skills/ and resources/.
// It reads the web's store by default; a page served from this machine publishes into .data/, hence --local.
export const pullCmd = () => `python tools/pull_knowledge_web.py${S.d?.host?.hosted ? '' : ' --local'}`;
// Click handlers of the new views, keyed by data-act (ws.js dispatches); change handlers keyed by data-chg.
export const actions = {};
export const changes = {};

export const st = (s) => h`<span class="st ${s}">${STATUS[s] || s}</span>`;
export const issuesHtml = (list) => (list.length ? h`<ul class="issues">${list.map((i) => h`<li><span class="dot ${i.level === 'bad' ? 'bad' : 'warn'}"></span><span>${i.msg}</span></li>`)}</ul>`
  : h`<p class="ok-line">Qua hết các kiểm.</p>`);
export function meter(used, limit) {
  const p = Math.min(100, Math.round((100 * used) / limit));
  return h`<div class="meter ${used > limit ? 'over' : used > 0.9 * limit ? 'near' : ''}" role="meter" aria-valuenow="${used}" aria-valuemin="0" aria-valuemax="${limit}"><span style="width:${p}%"></span></div>`;
}
export const mine = (x) => x.by === S.as;
export const who = (u) => PEOPLE[u]?.name || u || '—';
const AV_INIT = { chau: 'C', phuong: 'P', hoc: 'H', tuan: 'T', hung: 'Hư' };
export const avatar = (u, cls = '') => h`<span class="av av-${u || 'hoc'} ${cls}" title="${who(u)}" aria-hidden="true">${AV_INIT[u] || (who(u)[0] || '?').toUpperCase()}</span>`;
export const discDot = (d) => h`<span class="ddot d-${d || 'G'}" title="${DISC[d] || 'Chung'}" aria-hidden="true"></span>`;
export const lessonTitle = (l) => l.topic || (l.khi || '').slice(0, 60) || 'Bài học chưa đặt tên';
export const hhmm = (iso) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const pad = (n) => String(n).padStart(2, '0');
// dd/mm/yyyy HH:mm (DESIGN.md); accepts ISO or "YYYY-MM-DD HH:MM" from the run machine.
export function when(v) {
  const d = new Date(String(v).replace(' ', 'T'));
  return Number.isNaN(+d) ? String(v || '') : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'vừa xong'; if (m < 60) return `${m} phút trước`;
  const hh = Math.round(m / 60); if (hh < 24) return `${hh} giờ trước`;
  return `${Math.round(hh / 24)} ngày trước`;
}
export const today = (iso) => new Date(iso).toDateString() === new Date().toDateString();
export const scoreHtml = (s, valid = true) => (typeof s === 'number' ? h`<span class="score ${!valid ? 'muted' : s >= 0.7 ? 'ok' : s < 0.5 ? 'bad' : ''}" title="${valid ? 'Lượt hợp lệ' : 'Lượt không hợp lệ'}">${s.toFixed(3)}${valid ? '' : ' *'}</span>` : h`<span class="muted">—</span>`);
export function openDialog(title, body, foot = '') {
  const dlg = $('#dlg');
  dlg.onclick = null; dlg.onchange = null; dlg.oninput = null; // a dialog never inherits the previous one's handlers
  dlg.innerHTML = h`<div class="dh"><h2 id="dlg-title">${title}</h2><button class="btn sm" data-close aria-label="Đóng hộp thoại">Đóng</button></div><div class="db">${body}</div>${foot ? h`<div class="df">${foot}</div>` : ''}`.s;
  if (!dlg.open) dlg.showModal();
  return dlg;
}
// Every dialog's "Đóng" button (and links marked data-close) closes it. Lost in the split of 6aae651, restored here.
document.addEventListener('click', (e) => { if (e.target.closest('#dlg [data-close]')) $('#dlg').close(); });
const timers = {};
const pendingFns = {};
export const later = (key, fn, ms = 350) => {
  clearTimeout(timers[key]);
  pendingFns[key] = fn;
  timers[key] = setTimeout(() => { delete pendingFns[key]; fn(); }, ms);
};
export function flushLater(keys = ['save', 'prop-save', 'ec-save']) {
  for (const k of keys) {
    if (pendingFns[k]) {
      clearTimeout(timers[k]);
      const fn = pendingFns[k];
      delete pendingFns[k];
      try { fn(); } catch {}
    }
  }
}

// Unified Before/After hunks renderer (used by Proposal page and Review dialog).
export function hunksHtml(d, emptyMsg = 'Chưa có thay đổi nào so với bản trước.') {
  if (!d || !d.hunks?.length) return h`<p class="small muted">${emptyMsg}</p>`;
  return h`<div class="hunks">${d.hunks.map((hk, idx) => {
    const firstA = hk.find((r) => r.aLine != null)?.aLine;
    const firstB = hk.find((r) => r.bLine != null)?.bLine;
    return h`<div class="hunk"><div class="hunk-h">Đoạn ${idx + 1}${firstA ? ` · Trước dòng ${firstA}` : ''}${firstB ? ` → Sau dòng ${firstB}` : ''}</div>
      ${hk.map((r) => h`<div class="hunk-row ${r.op}"><span class="ln">${r.aLine ?? ''}</span><span class="ln">${r.bLine ?? ''}</span><span class="sg">${r.op === 'add' ? '+' : r.op === 'del' ? '−' : ''}</span><span>${r.line || ' '}</span></div>`)}</div>`;
  })}</div>`;
}
export const FIELD_LABEL = { disc: 'Ngành', topic: 'Chủ đề', tpl: 'Mẫu', khi: 'Khi', lam: 'Làm', kiem: 'Kiểm', visao: 'Vì sao', source: 'Nguồn', en: 'Bản tiếng Anh' };
export const fmtFieldVal = (k, v) => (k === 'disc' ? (DISC[v] || v) : k === 'tpl' ? (TPL[v]?.[0] || v) : k === 'source' ? (v?.file ? `Tệp ${v.file}${v.where ? ` · ${v.where}` : ''}` : `Kinh nghiệm cá nhân${v?.where ? ` · ${v.where}` : ''}`) : String(v || '—'));
export function fieldDiffHtml(list, emptyMsg = 'Chưa có mục nào thay đổi.') {
  if (!list?.length) return h`<p class="small muted">${emptyMsg}</p>`;
  return h`<div class="field-diff">${list.map((c) => h`<div class="fd-row"><b>${FIELD_LABEL[c.field] || c.field}</b>
    <div class="fd-del"><span class="small muted">Trước:</span> ${fmtFieldVal(c.field, c.before)}</div>
    <div class="fd-add"><span class="small muted">Sau:</span> ${fmtFieldVal(c.field, c.after)}</div></div>`)}</div>`;
}

// Minimal Markdown preview (headings, lists, tables, code, bold); formulas stay as text.
export function md(text) {
  const inline = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  const out = []; let list = null; let table = null;
  const flush = () => { if (list) out.push(`<ul>${list.join('')}</ul>`); if (table) out.push(`<table>${table.join('')}</table>`); list = table = null; };
  for (const line of String(text).split(/\r?\n/)) {
    if (/^\s*\|/.test(line)) { if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; } if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue; table = table || []; table.push(`<tr>${line.trim().replace(/^\||\|$/g, '').split('|').map((c) => `<td>${inline(c.trim())}</td>`).join('')}</tr>`); continue; }
    if (table) { out.push(`<table>${table.join('')}</table>`); table = null; }
    if (!line.trim()) { flush(); continue; }
    const hd = line.match(/^#{1,6}\s+(.*)$/); if (hd) { flush(); out.push(`<h4>${inline(hd[1])}</h4>`); continue; }
    const li = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/); if (li) { list = list || []; list.push(`<li>${inline(li[1])}</li>`); continue; }
    flush(); out.push(`<p>${inline(line)}</p>`);
  }
  flush();
  return out.join('');
}
// Line diff by longest common subsequence: enough for notes of a few hundred lines.
export function diff(a, b) {
  const x = a.split(/\r?\n/); const y = b.split(/\r?\n/);
  const n = x.length; const m = y.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0; let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) { i++; j++; continue; }
    if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { out.push(`<span class="add">+ ${esc(y[j])}</span>`); j++; } else { out.push(`<span class="del">- ${esc(x[i])}</span>`); i++; }
  }
  return { html: out.join(''), changed: out.length };
}

// ---------- tasks, runs and scores ----------
export const taskOf = (id) => S.d.tasks.find((t) => t.id === id);
// One page per dev task (dossier.js). Every task name on the web links there; `tab` is de, bai-lam, nhat-ky, agent or phieu.
// The addresses themselves live in routes.js (no DOM there, so the tests read them as they are).
export { taskHref, workHref };
export const taskLink = (id, tab = '') => h`<a class="mono task-link" href="${taskHref(id, tab)}">${id}</a>`;
export const myTaskDiscs = (u = S.as) => PEOPLE[u]?.tasks || [];
export const runsOf = (task) => S.d.runs.filter((r) => r.task === task);
export const scoresOf = (task) => S.d.scores.filter((r) => r.task === task);
export function bestRecent(task) {
  const list = scoresOf(task);
  return { latest: list.find((r) => r.valid) || list[0] || null, count: list.length, valid: list.filter((r) => r.valid).length };
}
export function runInfo(task) {
  return S.d.runs.filter((r) => r.task === task).sort((a, b) => String(b.started).localeCompare(String(a.started)))[0];
}
export const flagMeta = (code) => S.d.flagCatalog.flags[code] || { title: code, means: '', do: '', class: '', sev: 'info' };
export const clsName = (cls) => S.d.flagCatalog.classes[cls]?.name || cls;
export const clsChip = (cls, n) => h`<span class="chip cls-chip c-${cls}"><span class="cls ${cls}"></span>${clsName(cls)}${n !== undefined ? ` · ${n}` : ''}</span>`;
export const verdictOf = (trace, key) => S.d.state.verdicts[`${trace}:${key}`];
export const ticketOfFlag = (trace, key) => S.d.state.tickets.find((t) => t.trace === trace && t.key === key);

// ---------- items and their lifecycle (shared by every page) ----------
export function allItems() {
  const d = S.d;
  const pm = d.proposalMeta || {};
  return [
    ...(d.state.proposals || []).map((p) => ({ type: 'proposal', id: p.id, kind: 'Đơn sửa', title: `${p.id} · ${p.title} (${p.targetType === 'note' ? `${p.targetId}.md` : p.targetId})`,
      disc: pm[p.id]?.disc || 'G', by: p.by, status: p.status, review: p.review, sentAt: p.sentAt || p.updatedAt || p.at, text: p.reason || '', href: `#/don/${p.id}`,
      ticket: p.ticket, targetType: p.targetType, targetId: p.targetId, contentUpdatedAt: p.contentUpdatedAt, mergeLessons: p.mergeLessons })),
    ...d.state.lessons.map((l) => ({ type: 'lesson', id: l.id, kind: 'Bài học', title: lessonTitle(l), disc: l.disc, by: l.by, status: l.status, review: l.review, sentAt: l.sentAt || l.updatedAt || l.at,
      text: l.en || [l.khi, l.lam, l.kiem].join(' · '), href: `#/bai-hoc/${l.id}`, seed: l.seed, ticket: l.ticket, mergeInto: l.mergeInto, mergedIn: l.mergedIn, live: l.live })),
    ...d.notes.filter((n) => n.draft && !(n.draft.status === 'da_duyet' && n.draft.proposals?.length)).map((n) => ({ type: 'note', id: n.name, kind: 'Note', title: `${n.name}.md`, disc: n.disc, by: n.draft.by, status: n.draft.status, review: n.draft.review, sentAt: n.draft.sentAt || n.draft.at, href: `#/skill/${n.name}` })),
    ...d.state.files.filter((f) => f.target === 'harness').map((f) => ({ type: 'file', id: f.id, kind: 'Tài nguyên', title: f.name, disc: f.disc, by: f.by, status: f.status, review: f.review, sentAt: f.sentAt || f.at, text: f.use, href: `#/tai-lieu?f=${f.id}` })),
  ];
}
export const itemOf = (type, id) => allItems().find((x) => x.type === type && x.id === id);
export const testsOf = (type, id) => S.d.state.tests.filter((t) => t.type === type && t.item === id);
export function lifecycle(status) {
  const idx = status === 'tra_lai' || !status ? 0 : status === 'da_gop' ? FLOW.length - 1 : FLOW.findIndex(([k]) => k === status);
  return h`<ol class="flow" aria-label="Vòng đời">${FLOW.map(([k, l], i) => h`<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}" ${i === idx ? raw('aria-current="step"') : ''}><span class="fd"></span><span class="fl">${l}</span></li>`)}</ol>`;
}
export function requestsHtml(type, id) {
  const reqs = S.d.state.requests.filter((r) => r.type === type && r.item === id && ['cho_bat', 'tu_choi'].includes(r.status));
  if (!reqs.length) return '';
  return h`<div class="stack" style="gap:6px">${reqs.map((r) => (r.status === 'cho_bat'
    ? h`<div class="row small"><span class="st cho_duyet">Chờ Châu bật</span><span class="muted">Chạy thử ${r.tasks.join(', ')} · ${ago(r.at)}</span></div>`
    : h`<div class="row small"><span class="st tra_lai">Châu từ chối</span><span class="muted">Chạy thử ${r.tasks.join(', ')}: ${r.reason}</span></div>`))}</div>`;
}
// Test evidence on an item: what was tried, by whom, with what result. Shown on the item, in review, on desks.
export function evidenceHtml(type, id, full = false) {
  const list = testsOf(type, id);
  if (!list.length) return h`<p class="small muted">Chưa có bằng chứng thử.</p>`;
  return h`<ul class="evid">${list.slice(0, full ? 20 : 4).map((t) => h`<li><span class="chip ev ${t.verdict}">${TEST_KIND[t.kind]}${t.verdict ? ` · ${VERDICT[t.verdict] || t.verdict}` : ''}</span>
    <span class="small muted">${t.task ? `${t.task} · ` : ''}${who(t.by)} · ${ago(t.at)}</span>
    ${t.summary ? h`<span class="small ev-sum">${t.summary}</span>` : ''}
    ${t.kind === 'chay_thu' ? h`<span class="small">${(t.runs || []).filter((x) => x.trace).map((x) => h`<a href="#/luot/${x.trace}">Mở lượt ${x.task}</a> `)}</span>` : ''}
    ${full && t.answer ? h`<details class="small"><summary>Câu trả lời đã dán</summary><pre class="log">${t.answer}</pre></details>` : ''}</li>`)}</ul>`;
}
// The next step of an item, where the member works on it. bad = number of red check issues.
export function nextStep(x, bad = 0, inList = false) {
  const chau = S.as === 'chau';
  const main = inList ? 'btn block' : 'btn primary block'; // one primary button per view: cards in a list use the plain style
  const own = !x.by || x.by === S.as || chau;
  const key = `${x.type}:${x.id || ''}`;
  const s = x.status || 'nhap';
  const tk = x.ticket && S.d.state.tickets.find((t) => t.id === x.ticket);
  let body;
  if (s === 'nhap' || s === 'tra_lai') {
    body = own ? h`<button class="${main}" data-flow="test:${key}" ${bad ? 'disabled' : ''}>Gửi thử</button>
      <div class="step-foot"><span class="small ${bad ? 'tag-bad' : 'muted'}">${bad ? `Còn ${bad} lỗi đỏ: sửa xong mới gửi thử được.` : 'Bước tiếp: tự thử rồi gửi Châu duyệt.'}</span>
      ${x.id ? h`<button class="quiet-act danger" data-flow="del:${key}">${x.live ? 'Bỏ bản sửa' : x.type === 'proposal' ? 'Xóa đơn' : x.type === 'note' ? 'Bỏ bản nháp' : 'Xóa nháp'}</button>` : ''}</div>`
      : h`<p class="small muted">${who(x.by)} đang viết.</p>`;
  } else if (s === 'dang_thu') {
    const n = testsOf(x.type, x.id).length;
    body = h`${inList
      ? h`<div class="lad-row"><a class="btn sm" href="#/agent?item=${key}">1 · Agent thấy gì</a><button class="btn sm" data-flow="ask:${key}">2 · Hỏi thử</button><button class="btn sm" data-flow="req:${key}">3 · Chạy thử</button></div>`
      : h`<div class="ladder" aria-label="Thử từ rẻ tới đắt">
        <div class="lad"><span class="lv">1</span><div><b>Agent thấy gì</b><span>Ghép prompt như harness · không tốn lượt</span></div><a class="btn sm" href="#/agent?item=${key}">Xem</a></div>
        <div class="lad"><span class="lv">2</span><div><b>Hỏi thử</b><span>Chép prompt sang AI, dán kết quả về</span></div><button class="btn sm" data-flow="ask:${key}">Mở</button></div>
        <div class="lad"><span class="lv">3</span><div><b>Chạy thử</b><span>1–2 bài dev · 40–60 phút mỗi bài</span></div><button class="btn sm" data-flow="req:${key}">Xin</button></div>
      </div>`}
      ${requestsHtml(x.type, x.id)}
      <div class="stack" style="gap:6px"><span class="small"><b>Bằng chứng thử · ${n}</b></span>${evidenceHtml(x.type, x.id)}</div>
      ${own ? h`<button class="${main}" data-flow="send:${key}" ${n ? '' : 'disabled'}>Gửi duyệt</button>
        <div class="step-foot">${n ? h`<span class="small muted">Sẵn sàng gửi Châu duyệt.</span>` : h`<span class="small tag-warn">Cần ít nhất 1 bằng chứng thử ở trên.</span>`}
        <button class="quiet-act" data-flow="back:${key}">Rút về nháp</button></div>` : ''}`;
  } else if (s === 'cho_duyet') {
    body = h`${requestsHtml(x.type, x.id)}<div class="stack" style="gap:6px"><span class="small"><b>Bằng chứng thử</b></span>${evidenceHtml(x.type, x.id)}</div>
      ${chau ? h`<button class="${main}" data-flow="review:${key}">Duyệt</button>` : h`<p class="small muted">Đang chờ Châu duyệt.</p>`}
      ${own && x.by === S.as ? h`<div class="step-foot"><span></span><button class="quiet-act" data-flow="back:${key}">Rút lại để sửa</button></div>` : ''}`;
  } else if (s === 'da_duyet') {
    body = h`<p class="small muted">Đã duyệt. Mục này vào harness ở lần xuất bản tới.</p>${chau ? h`<a class="btn block" href="#/don?tab=xuat-ban">Mở trang xuất bản</a>` : ''}`;
  } else if (s === 'da_gop') {
    body = h`<p class="small muted">Đã gộp vào <a href="#/skill/${x.mergeInto}">${x.mergeInto}.md</a> ở phiên bản kiến thức ${x.mergedIn}. Bài học này không còn chiếm chữ trong file bài học của ngành.</p>`;
  } else {
    body = h`<p class="small muted">Đang nằm trong harness (phiên bản kiến thức ${S.d.state.published.version}).${x.mergeInto ? h` Đang chờ gộp vào <a href="#/skill/${x.mergeInto}">${x.mergeInto}.md</a>: rời file bài học khi note đó được xuất bản.` : ' Sửa nội dung sẽ mở một bản sửa; harness vẫn dùng bản này tới khi bản sửa được duyệt và xuất bản.'}</p>`;
  }
  return h`<div class="stack" style="gap:10px">${lifecycle(s)}
    ${tk ? h`<a class="small" href="#/phieu?p=${tk.id}">Sửa cho phiếu ${tk.id}: ${tk.title} (${TSTATUS[tk.status]})</a>` : ''}
    ${s === 'tra_lai' && x.review?.comment ? h`<p class="note-bad">Châu trả lại: ${x.review.comment}</p>` : ''}
    ${x.live && !['trong_harness', 'da_gop'].includes(s) ? h`<p class="small note-info" style="margin:0">Đây là bản sửa. Harness vẫn dùng bản cũ tới khi bản sửa được duyệt và xuất bản.</p>` : ''}${body}</div>`;
}
// Items close to this text: shown under the checks so a writer sees duplicates and contradictions early.
export function similarHtml(list) {
  if (!list?.length) return h`<p class="small muted">Không thấy bài học hay note nào nói gần giống.</p>`;
  return h`<ul class="sim">${list.map((x) => h`<li><a href="${x.type === 'lesson' ? `#/bai-hoc/${x.id}` : `#/skill/${x.id}`}">${x.title}</a> <span class="chip">${x.score}% chữ chung</span>
    <span class="small muted clamp">${x.snippet}</span></li>`)}</ul>`;
}

// ---------- comments (#5): talk on the item itself; @Tên nhắc người, thông báo hiện trên Bàn của tôi ----------
// The work of a run opens in its task's dossier. task: given by the caller, else the one a remark, ticket or lesson on
// that work kept.
const taskOfWork = (id) => (S.d?.state.comments || []).find((c) => c.type === 'work' && c.item === id && c.task)?.task
  || (S.d?.state.tickets || []).find((t) => t.work === id && t.task)?.task || (S.d?.state.lessons || []).find((l) => l.source?.work === id && l.source.task)?.source.task || '';
export const hrefOfItem = (type, id, task = '') => (type === 'ticket' ? `#/phieu?p=${id}` : type === 'lesson' ? `#/bai-hoc/${id}` : type === 'file' ? `#/tai-lieu?f=${id}` : type === 'proposal' ? `#/don/${id}` : type === 'kanban' ? `#/kanban?k=${id}`
  : type === 'work' ? workHref(id, task || taskOfWork(id), 'nx') : type === 'tool' ? `#/harness?tab=tool&t=${id}` : `#/skill/${id}`);
// ref: the name a comment carries for a target the team's data does not hold (the task of a run's work, a tool's name).
export function labelOfItem(type, id, ref = '') {
  if (type === 'work') return `bài làm ${ref || id}`;
  if (type === 'tool') return `tool ${ref || id}`;
  if (type === 'ticket') { const t = S.d.state.tickets.find((x) => x.id === id); return `phiếu ${id}${t ? `: ${t.title}` : ''}`; }
  if (type === 'kanban') { const k = (S.d.state.kanban || []).find((x) => x.id === id); return `thẻ ${id}${k ? `: ${k.title}` : ''}`; }
  if (type === 'proposal') { const p = (S.d.state.proposals || []).find((x) => x.id === id); return `đơn sửa ${id}${p ? `: ${p.title}` : ''}`; }
  if (type === 'lesson') { const l = S.d.state.lessons.find((x) => x.id === id); return `bài học "${l ? lessonTitle(l) : id}"`; }
  if (type === 'file') return `tệp ${S.d.state.files.find((x) => x.id === id)?.name || id}`;
  return `note ${id}.md`;
}
export const commentsOf = (type, id) => S.d.state.comments.filter((c) => c.type === type && c.item === id);
export const unreadMentions = (u = S.as) => S.d.state.comments.filter((c) => c.mentions.includes(u) && !c.read?.[u]);
const reading = new Set();
function markRead(type, id) {
  const k = `${S.as}|${type}:${id}`;
  if (reading.has(k)) return;
  reading.add(k);
  const me = S.as;
  api('/api/comment-read', { type, id }).then(() => {
    for (const c of commentsOf(type, id)) if (c.mentions.includes(me)) c.read = { ...c.read, [me]: new Date().toISOString() };
    paintNav();
  }).catch(() => {}).finally(() => reading.delete(k));
}
const withMentions = (t) => esc(t).replace(/@([\p{L}]+)/gu, '<b class="at">@$1</b>');
// The words of the comment box by what it hangs on. open: the box is the point of its panel, so the form always
// shows (an empty thread elsewhere folds into one line).
const CMT_TEXT = {
  work: { title: 'Nhận xét kỹ sư', ph: 'Bài làm đúng, sai hay thiếu chỗ nào; cần sửa gì (gõ @Tên để nhắc người)…', none: 'Chưa ai nhận xét bài làm này. Viết điều bạn thấy khi đối chiếu với đề.', open: true },
  tool: { title: 'Hướng dẫn nhanh & trao đổi', ph: 'Cách chạy, lưu ý khi dùng, hay câu hỏi (gõ @Tên để nhắc người)…' },
};
export function commentsHtml(type, id) {
  if (!id) return h`<p class="small muted" data-cmts="">Lưu mục này trước để viết trao đổi.</p>`;
  const list = commentsOf(type, id);
  const tx = { title: 'Trao đổi', ph: 'Viết câu hỏi hay ý kiến (gõ @Tên để nhắc người)…', ...CMT_TEXT[type] };
  if (list.some((c) => c.mentions.includes(S.as) && !c.read?.[S.as])) setTimeout(() => markRead(type, id), 0);
  const target = `${type}:${id}`;
  const mentions = Object.entries(PEOPLE).filter(([k]) => k !== S.as)
    .map(([, p]) => h`<button type="button" class="at-link" data-act="cmt-at" data-name="${p.name}" data-target="${target}">@${p.name}</button>`)
    .reduce((a, b) => [...a, ' · ', b], []).slice(1);
  const form = h`<div class="stack" style="gap:8px">
    <textarea rows="2" data-cmt="${target}" placeholder="${tx.ph}" aria-label="Viết: ${tx.title}"></textarea>
    <div class="step-foot"><span class="small muted">Nhắc: ${mentions}</span><button type="button" class="btn sm" data-act="cmt-send" data-target="${target}">Gửi</button></div></div>`;
  if (!list.length && !tx.open) {
    return h`<details class="cmt-fold" data-cmts="${target}"><summary>${tx.title} (0) · Viết bình luận</summary>${form}</details>`;
  }
  if (!list.length) return h`<section class="cmts" data-cmts="${target}" aria-label="${tx.title}"><h3>${tx.title}</h3><p class="small muted">${tx.none}</p>${form}</section>`;
  return h`<section class="cmts" data-cmts="${target}" aria-label="${tx.title}"><h3>${tx.title} · ${list.length}</h3>
    <ul class="cmt-list">${list.map((c) => h`<li class="${c.mentions.includes(S.as) ? 'me' : ''}"><div class="row small"><b>${who(c.by)}</b><span class="muted">${ago(c.at)}</span></div><p>${raw(withMentions(c.text))}</p></li>`)}</ul>
    ${form}</section>`;
}
export async function sendComment(target, root = document) {
  const ta = root.querySelector(`[data-cmt="${target}"]`);
  const text = ta?.value.trim();
  if (!text) { toast('Viết nội dung trước', 'bad'); ta?.focus(); return false; }
  const [type, id] = target.split(/:(.*)/s);
  const r = await api('/api/comment', { type, id, text });
  // Only the comment box is repainted: a form being typed in next to it keeps its text and focus.
  S.d.state.comments.push(r.comment);
  const box = root.querySelector(`[data-cmts="${target}"]`);
  if (box) box.outerHTML = commentsHtml(type, id).s;
  toast(r.comment.mentions.length ? `Đã gửi, nhắc ${r.comment.mentions.map(who).join(', ')}` : 'Đã gửi trao đổi');
  return true;
}
export function insertMention(target, name, root = document) {
  const ta = root.querySelector(`[data-cmt="${target}"]`);
  if (!ta) return;
  ta.value += `${ta.value && !/\s$/.test(ta.value) ? ' ' : ''}@${name} `;
  ta.focus();
}
actions['cmt-send'] = (t) => sendComment(t.dataset.target);
actions['cmt-at'] = (t) => insertMention(t.dataset.target, t.dataset.name);

// Lessons file budget of one discipline, the same count as the server (statuses that are tried or in harness).
export const lessonLine = (l) => String(l.en || '').trim().replace(/^[-*]\s*/, '');
const lineWords = (l) => lessonLine(l).split(/\s+/).filter(Boolean).length;
export const lessonsUsed = (disc) => S.d.state.lessons.reduce((n, l) => {
  if (l.disc === disc && ['dang_thu', 'cho_duyet', 'da_duyet', 'trong_harness'].includes(l.status)) return n + lineWords(l);
  if (l.live && !['trong_harness', 'da_gop'].includes(l.status) && l.live.disc === disc) return n + lineWords(l.live);
  return n;
}, 0);
export const canMerge = (disc, u = S.as) => u === 'chau' || OWNER_OF[disc] === u;

// Knowledge workspace prototype (docs/WORKSPACE.md: 21 features on 5 pages). Talks to server.mjs only.
// Every item (lesson, note, resource) shows the same lifecycle and the next action where the member works on it.
const PEOPLE = {
  chau: { name: 'Châu', line: 'Trưởng nhóm, Điện, người duyệt', discs: ['E'] },
  phuong: { name: 'Phương', line: 'Note chung và harness', discs: ['G'] },
  hoc: { name: 'Học', line: 'Note chung, hạ tầng', discs: ['G'] },
  tuan: { name: 'Tuấn', line: 'Xây dựng và Kết cấu, phụ Cơ khí', discs: ['C', 'S'] },
  hung: { name: 'Hưng', line: 'Cơ khí và Phòng cháy', discs: ['M', 'F'] },
};
const DISC = { E: 'Điện', M: 'Cơ khí', F: 'Phòng cháy', C: 'Xây dựng', S: 'Kết cấu', G: 'Chung' };
const STATUS = { nhap: 'Nháp', dang_thu: 'Đang thử', cho_duyet: 'Chờ duyệt', da_duyet: 'Đã duyệt', trong_harness: 'Trong harness', tra_lai: 'Bị trả lại' };
const NEXT = { tra_lai: 'Sửa theo nhận xét', nhap: 'Hoàn thiện rồi gửi thử', dang_thu: 'Tự thử rồi gửi duyệt', cho_duyet: 'Chờ Châu duyệt', da_duyet: 'Chờ xuất bản' };
const KIND = { tieu_chuan: 'Tiêu chuẩn', sach: 'Sách', catalogue: 'Catalogue hãng', bang_tra: 'Bảng tra', script: 'Script tính', mau: 'Mẫu', vi_du: 'Ví dụ đã giải', ghi_chu: 'Ghi chú' };
const LICENSE = { tu_lam: 'Tự làm', cong_khai: 'Công khai miễn phí', ban_quyen: 'Có bản quyền (chỉ đội đọc)' };
const TARGET = { tham_khao: 'Chỉ tham khảo', harness: 'Vào harness' };
const TPL = {
  quy_trinh: ['Quy trình', 'Dấu hiệu trong đề hay tài liệu cho thấy cần làm việc này', 'Các bước, theo thứ tự', 'Bước nào kiểm lại, kiểm bằng gì'],
  cong_thuc: ['Công thức và đơn vị', 'Đại lượng cần tính, đề cho dữ kiện gì', 'Công thức, đơn vị từng đại lượng', 'Tính lại bằng đơn vị khác hay cách khác'],
  bay: ['Bẫy hay gặp', 'Dấu hiệu dễ làm sai', 'Cách tránh', 'Cách phát hiện nếu đã sai'],
  doc_tai_lieu: ['Cách đọc tài liệu hay bản vẽ', 'Loại tài liệu, bản vẽ gặp trong đề', 'Đọc chỗ nào, theo thứ tự nào', 'Đối chiếu với tài liệu nào'],
  mac_dinh: ['Giá trị mặc định có nguồn', 'Khi đề không cho giá trị này', 'Dùng giá trị nào, lấy từ đâu', 'Ghi rõ là giả định trong bài nộp'],
};
const CHECKS5 = ['Chung cho mọi bài cùng loại (không tên bài, không số riêng)', 'Không nội dung đề hay đáp án', 'Không mâu thuẫn với skill hiện có',
  'Agent làm được: dấu hiệu → hành động → kiểm', 'Đã tự thử (hỏi thử hay chạy thử)'];
const FLOW = [['nhap', 'Viết'], ['dang_thu', 'Tự thử'], ['cho_duyet', 'Chờ duyệt'], ['da_duyet', 'Đã duyệt'], ['trong_harness', 'Trong harness']];
const ICON = {
  ban: '<path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  'tai-lieu': '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  'bai-hoc': '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.4 1 2.5h6c0-1.1.4-1.9 1-2.5A6 6 0 0 0 12 3z"/>',
  skill: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7M8 11h7"/>',
  thu: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11"/>',
};
const icon = (k) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

const S = { as: localStorage.getItem('ws.as') || 'chau', d: null, lesson: null, note: null, noteText: '', noteCur: '', noteTab: 'edit', noteFilter: '', noteMine: false,
  staged: [], meta: { disc: 'G', topic: '', kind: 'ghi_chu', license: 'tu_lam', target: 'tham_khao' }, filter: { disc: '', target: '' }, issues: [], route: '' };
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class Raw { constructor(s) { this.s = s; } }
const raw = (s) => new Raw(s);
function h(strings, ...vals) {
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
function toast(t, kind = 'ok') {
  const el = $('#toast');
  el.innerHTML = h`<span class="dot ${kind === 'bad' ? 'bad' : 'ok'}"></span>${t}`.s;
  el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3800);
}
async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, by: S.as }) } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Lỗi ${r.status}`);
  return j;
}
async function refresh() { S.d = await api('/api/state'); render(); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); } catch { const t = Object.assign(document.createElement('textarea'), { value: text }); document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
  toast('Đã chép prompt. Dán vào AI của bạn.');
}
const st = (s) => h`<span class="st ${s}">${STATUS[s] || s}</span>`;
const issuesHtml = (list) => (list.length ? h`<ul class="issues">${list.map((i) => h`<li><span class="dot ${i.level === 'bad' ? 'bad' : 'warn'}"></span><span>${i.msg}</span></li>`)}</ul>`
  : h`<p class="ok-line">Qua hết các kiểm.</p>`);
function meter(used, limit) {
  const p = Math.min(100, Math.round((100 * used) / limit));
  return h`<div class="meter ${used > limit ? 'over' : used > 0.9 * limit ? 'near' : ''}" role="meter" aria-valuenow="${used}" aria-valuemin="0" aria-valuemax="${limit}"><span style="width:${p}%"></span></div>`;
}
const mine = (x) => x.by === S.as;
const lessonTitle = (l) => l.topic || (l.khi || '').slice(0, 60) || 'Bài học chưa đặt tên';
const hhmm = (iso) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const today = (iso) => new Date(iso).toDateString() === new Date().toDateString();
function openDialog(title, body, foot = '') {
  const dlg = $('#dlg');
  dlg.onclick = null;
  dlg.innerHTML = h`<div class="dh"><h2 id="dlg-title">${title}</h2><button class="btn sm" data-close aria-label="Đóng hộp thoại">Đóng</button></div><div class="db">${body}</div>${foot ? h`<div class="df">${foot}</div>` : ''}`.s;
  dlg.showModal();
  return dlg;
}
document.addEventListener('click', (e) => { if (e.target.closest('#dlg [data-close]')) $('#dlg').close(); });
const timers = {};
const later = (key, fn, ms = 350) => { clearTimeout(timers[key]); timers[key] = setTimeout(fn, ms); };

// Minimal Markdown preview (headings, lists, tables, code, bold); formulas stay as text.
function md(text) {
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
function diff(a, b) {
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

// ---------- zip, read in the browser without a library ----------
async function readZip(file) {
  const buf = await file.arrayBuffer();
  const v = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error(`Không đọc được ${file.name}`);
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out = []; let total = 0;
  const dec = new TextDecoder();
  for (let k = 0; k < count && k < 400; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true); const csize = v.getUint32(p + 20, true); const usize = v.getUint32(p + 24, true);
    const nlen = v.getUint16(p + 28, true); const elen = v.getUint16(p + 30, true); const clen = v.getUint16(p + 32, true);
    const off = v.getUint32(p + 42, true);
    // Windows PowerShell's Compress-Archive writes "\" in entry names: treat it as a folder separator
    const name = dec.decode(new Uint8Array(buf, p + 46, nlen)).replace(/\\/g, '/');
    p += 46 + nlen + elen + clen;
    if (name.endsWith('/')) continue;
    const base = name.split('/').pop();
    let reason = '';
    if (name.split('/').includes('..') || name.startsWith('/')) reason = 'đường dẫn không an toàn';
    else if (name.startsWith('__MACOSX/') || base.startsWith('.')) reason = 'tệp ẩn của hệ điều hành';
    else if (/\.zip$/i.test(base)) reason = 'zip lồng trong zip';
    else if (csize === 0xffffffff || usize === 0xffffffff) reason = 'zip64 chưa hỗ trợ';
    else if (![0, 8].includes(method)) reason = `kiểu nén ${method} chưa hỗ trợ`;
    else if (total + usize > 50 * 1048576) reason = 'vượt 50 MB sau giải nén';
    const entry = { name, size: usize, keep: !reason, reason, fromZip: file.name };
    if (!reason) {
      total += usize;
      const ln = v.getUint16(off + 26, true); const le = v.getUint16(off + 28, true);
      const data = new Uint8Array(buf, off + 30 + ln + le, csize);
      entry.get = async () => (method === 0 ? new Blob([data]) : new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob());
    }
    out.push(entry);
  }
  return out;
}
async function toB64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function stage(files) {
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      try { const e = await readZip(f); S.staged.push(...e); toast(`Đã mở ${f.name}: ${e.filter((x) => x.keep).length}/${e.length} tệp dùng được`); } catch (err) { toast(err.message, 'bad'); }
    } else S.staged.push({ name: f.name, size: f.size, keep: true, reason: '', get: async () => f });
  }
  for (const s of S.staged) if (s.keep && s.size > S.d.limits.upload) { s.keep = false; s.reason = 'quá 4,5 MB: dùng link ngoài'; }
  render();
}

// ---------- items and their lifecycle (shared by every page) ----------
function allItems() {
  const d = S.d;
  return [
    ...d.state.lessons.map((l) => ({ type: 'lesson', id: l.id, kind: 'Bài học', title: lessonTitle(l), disc: l.disc, by: l.by, status: l.status, review: l.review,
      text: l.en || [l.khi, l.lam, l.kiem].join(' · '), href: `#/bai-hoc/${l.id}`, seed: l.seed })),
    ...d.notes.filter((n) => n.draft).map((n) => ({ type: 'note', id: n.name, kind: 'Note', title: `${n.name}.md`, disc: n.disc, by: n.draft.by, status: n.draft.status, review: n.draft.review, href: `#/skill/${n.name}` })),
    ...d.state.files.filter((f) => f.target === 'harness').map((f) => ({ type: 'file', id: f.id, kind: 'Tài nguyên', title: f.name, disc: f.disc, by: f.by, status: f.status, review: f.review, text: f.use, href: `#/tai-lieu?f=${f.id}` })),
  ];
}
const itemOf = (type, id) => allItems().find((x) => x.type === type && x.id === id);
function lifecycle(status) {
  const idx = status === 'tra_lai' || !status ? 0 : FLOW.findIndex(([k]) => k === status);
  return h`<ol class="flow" aria-label="Vòng đời">${FLOW.map(([k, l], i) => h`<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}" ${i === idx ? raw('aria-current="step"') : ''}><span class="fd"></span><span class="fl">${l}</span></li>`)}</ol>`;
}
function runInfo(task) {
  return S.d.runs.filter((r) => r.task === task).sort((a, b) => String(b.started).localeCompare(String(a.started)))[0];
}
function requestsHtml(type, id) {
  const reqs = S.d.state.requests.filter((r) => r.type === type && r.item === id);
  if (!reqs.length) return '';
  return h`<div class="stack" style="gap:6px">${reqs.map((r) => h`<div class="card small"><div class="row" style="justify-content:space-between"><b>Chạy thử ${r.tasks.join(', ')}</b>
    <span class="st ${r.status === 'cho_bat' ? 'cho_duyet' : 'da_duyet'}">${r.status === 'cho_bat' ? 'Chờ Châu bật' : 'Đã có kết quả'}</span></div>
    ${r.status === 'xong_mau' ? r.tasks.map((t) => { const ri = runInfo(t); return h`<p style="margin-top:6px">${ri ? h`Bản mẫu chưa chạy thật; đây là lượt gần nhất có log của <b>${t}</b>: điểm ${typeof ri.score === 'number' ? ri.score.toFixed(3) : '—'}. Note đẩy sẵn: ${ri.pushed.join(', ')}. Agent tự mở thêm: ${ri.opened.join(', ') || 'không mở note nào'}.` : h`${t}: chưa có lượt nào có log.`}</p>`; }) : ''}</div>`)}</div>`;
}
// The next step of an item, where the member works on it. bad = number of red check issues.
function nextStep(x, bad = 0, inList = false) {
  const chau = S.as === 'chau';
  const main = inList ? 'btn block' : 'btn primary block'; // one primary button per view: cards in a list use the plain style
  const own = !x.by || x.by === S.as || chau;
  const key = `${x.type}:${x.id || ''}`;
  const s = x.status || 'nhap';
  let body;
  if (s === 'nhap' || s === 'tra_lai') {
    body = own ? h`<button class="${main}" data-flow="test:${key}" ${bad ? 'disabled' : ''}>Gửi thử</button>
      <p class="small ${bad ? 'tag-bad' : 'muted'}">${bad ? `Còn ${bad} lỗi đỏ ở phần Kiểm: sửa xong mới gửi thử được.` : 'Bước tiếp: tự thử, rồi gửi Châu duyệt.'}</p>`
      : h`<p class="small muted">${PEOPLE[x.by]?.name || x.by} đang viết.</p>`;
  } else if (s === 'dang_thu') {
    body = h`<div class="row"><button class="btn" data-flow="ask:${key}">Hỏi thử</button><button class="btn" data-flow="req:${key}">Xin chạy thử</button></div>
      ${requestsHtml(x.type, x.id)}
      ${own ? h`<button class="${main}" data-flow="send:${key}">Gửi duyệt</button>` : ''}
      <p class="small muted">Hỏi thử không tốn lượt chạy. Chạy thử dùng chung hạn mức Antigravity với hàng đợi chính.</p>`;
  } else if (s === 'cho_duyet') {
    body = h`${requestsHtml(x.type, x.id)}${chau ? h`<button class="${main}" data-flow="review:${key}">Duyệt</button>` : h`<p class="small muted">Đang chờ Châu duyệt. Bạn sẽ thấy kết quả ở Bàn của tôi.</p>`}`;
  } else if (s === 'da_duyet') {
    body = h`<p class="small muted">Đã duyệt. Mục này vào harness ở lần xuất bản tới.</p>${chau ? h`<a class="btn block" href="#/thu?tab=xuat-ban">Mở trang xuất bản</a>` : ''}`;
  } else {
    body = h`<p class="small muted">Đang nằm trong harness (phiên bản kiến thức ${S.d.state.published.version}). Sửa nội dung sẽ tạo một bản nháp mới.</p>`;
  }
  return h`<div class="stack" style="gap:10px">${lifecycle(s)}${s === 'tra_lai' && x.review?.comment ? h`<p class="note-bad">Châu trả lại: ${x.review.comment}</p>` : ''}${body}</div>`;
}

// ---------- page 1: my desk ----------
function viewDesk() {
  const me = PEOPLE[S.as]; const d = S.d;
  const items = allItems().filter((x) => mine(x) && x.status !== 'trong_harness' && !(x.type === 'lesson' && x.seed && x.by !== S.as));
  const order = { tra_lai: 0, dang_thu: 1, nhap: 2, cho_duyet: 3, da_duyet: 4 };
  items.sort((a, b) => order[a.status] - order[b.status]);
  const waiting = allItems().filter((x) => x.status === 'cho_duyet').length;
  const reqs = d.state.requests.filter((r) => r.status === 'cho_bat').length;
  const cov = d.coverage; const max = Math.max(...Object.values(cov).map((c) => c.perTask));
  const low = Object.entries(cov).sort((a, b) => a[1].perTask - b[1].perTask).slice(0, 2).map(([k]) => k);
  const writeFor = (k) => (k === 'M' ? 'M' : k);
  return h`<div class="ph"><div><h1 tabindex="-1">Chào ${me.name}</h1><p>${me.line}. ${items.length ? `${items.length} việc đang mở.` : 'Chưa có việc nào đang mở.'}</p></div>
    <div class="row"><a class="btn" href="#/tai-lieu">Tải tài liệu</a><a class="btn primary" href="#/bai-hoc/moi">Viết bài học</a></div></div>
  <section class="card how"><div class="how-i"><b>Kiến thức vào harness thế nào</b><span class="small muted">Mọi bài học, note và tài nguyên đi cùng một đường.</span></div>
    <ol class="how-s"><li><b>Viết</b><span>Bài học, note, hay tải tệp. Máy kiểm rò rỉ đề ngay khi gõ.</span></li><li><b>Tự thử</b><span>Hỏi thử với AI, hoặc xin chạy 1–2 bài dev.</span></li>
    <li><b>Duyệt</b><span>Châu kiểm 5 điều rồi nhận hay trả lại.</span></li><li><b>Vào harness</b><span>Xuất bản; agent dùng ở mọi bài cùng ngành.</span></li></ol></section>
  <div class="two" style="margin-top:16px">
    <section class="card stack"><h2>Việc của tôi</h2>
      ${S.as === 'chau' && (waiting || reqs) ? h`<a class="lrow attn" href="#/thu"><div><b>${waiting} mục chờ anh duyệt${reqs ? `, ${reqs} yêu cầu chạy thử` : ''}</b><div class="sub">Mở trang Thử và duyệt</div></div><span class="go" aria-hidden="true">→</span></a>` : ''}
      ${items.length ? h`<div class="list-rows">${items.map((x) => h`<a class="lrow" href="${x.href}"><div><div>${x.title}</div><div class="sub">${x.kind} · ${DISC[x.disc]} · <b>${NEXT[x.status]}</b>${x.status === 'tra_lai' && x.review?.comment ? ` · Châu: ${x.review.comment}` : ''}</div></div>${st(x.status)}</a>`)}</div>`
        : h`<div class="empty"><p>Bắt đầu bằng một bài học từ kinh nghiệm của bạn: một quy tắc nhỏ mà agent hay làm sai.</p><a class="btn" href="#/bai-hoc/moi" style="margin-top:8px">Viết bài học đầu tiên</a></div>`}
    </section>
    <section class="card stack"><h2>Độ phủ kiến thức</h2>
      <p class="small muted">Chữ kiến thức trên mỗi bài ẩn (note ngành, note tham khảo, bài học đã duyệt). Vàng: hai ngành mỏng nhất, viết thêm trước.</p>
      <div class="cov">${Object.entries(cov).map(([k, c]) => h`<a class="r" href="#/bai-hoc/moi?disc=${writeFor(k)}" title="Viết bài học cho ${DISC[k]}"><span>${DISC[k]}${k === 'M' ? ' + Phòng cháy' : ''}<br><span class="small muted">${c.hidden} bài ẩn · ${c.lessons} bài học · ${c.resources} tài nguyên</span></span>
        <div class="bar ${low.includes(k) ? 'low' : ''}"><span style="width:${Math.round((100 * c.perTask) / max)}%"></span></div><span class="n">${c.perTask.toLocaleString('vi-VN')}</span></a>`)}</div>
      <p class="small muted">Bấm một ngành để viết bài học cho ngành đó.</p>
    </section>
  </div>`;
}

// ---------- page 2: documents ----------
function opt(map, cur) { return Object.entries(map).map(([k, l]) => h`<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`); }
function viewFiles(query) {
  const d = S.d; const m = S.meta;
  const keep = S.staged.filter((s) => s.keep);
  const harness = d.state.files.filter((f) => f.target === 'harness' && f.status !== 'tra_lai');
  const rows = d.state.files.filter((f) => (!S.filter.disc || f.disc === S.filter.disc) && (!S.filter.target || f.target === S.filter.target));
  const open = new URLSearchParams(query).get('f');
  if (open && !$('#dlg').open) setTimeout(() => fileDialog(open), 0);
  const needUse = m.target === 'harness' && keep.some((s) => !String(s.use || '').trim());
  return h`<div class="ph"><div><h1 tabindex="-1">Tài liệu</h1><p>Nguồn để viết bài học, và tài nguyên (bảng tra, script, mẫu) đi vào harness. Kéo cả một tệp .zip vào cũng được.</p></div></div>
  <section class="card stack">
    <div class="drop" id="drop" tabindex="0" role="button" aria-label="Chọn hoặc kéo thả tệp">${raw(icon('tai-lieu'))}<p><b>Kéo thả tệp hoặc một tệp .zip vào đây</b></p>
      <p class="small">hoặc <label class="link">chọn từ máy<input type="file" id="pick" multiple hidden></label> · mỗi tệp tối đa 4,5 MB · .zip được giải nén ngay trên máy bạn, chưa gửi gì đi</p></div>
    ${S.staged.length ? h`<div class="stack">
      <div class="steps2"><span class="${S.staged.length ? 'done' : ''}">1 · Chọn tệp</span><span class="now">2 · Điền thông tin chung</span><span>3 · Tải lên</span></div>
      <div class="form" style="padding:0"><div class="row2">
        <label>Ngành<select data-meta="disc">${opt(DISC, m.disc)}</select></label>
        <label>Chủ đề<input data-meta="topic" value="${m.topic}" placeholder="Ví dụ: sàn mái thép"></label></div>
        <div class="row2"><label>Loại<select data-meta="kind">${opt(KIND, m.kind)}</select></label>
        <label>Bản quyền<select data-meta="license">${opt(LICENSE, m.license)}</select></label></div>
        <label>Đích<select data-meta="target">${opt(TARGET, m.target)}</select><span class="help">"Vào harness": tệp được chép vào container cho agent dùng. Chỉ tệp chữ (csv, json, md, txt, py), tự làm hoặc công khai, tối đa 1 MB, cần một dòng "Use when".</span></label></div>
      <div style="overflow-x:auto"><table class="tbl"><tr><th scope="col"><span class="sr">Chọn</span></th><th>Tệp</th><th class="num">Cỡ</th><th>${m.target === 'harness' ? 'Use when (agent đọc dòng này để biết khi nào mở tệp)' : ''}</th></tr>
        ${S.staged.map((s, i) => h`<tr class="${s.keep ? '' : 'off'}"><td><input type="checkbox" data-keep="${i}" ${s.keep ? 'checked' : ''} ${s.reason ? 'disabled' : ''} aria-label="Giữ ${s.name}"></td>
          <td class="mono">${s.name}${s.fromZip ? h`<div class="small muted">trong ${s.fromZip}</div>` : ''}</td><td class="num">${Math.max(1, Math.round(s.size / 1024))} KB</td>
          <td>${s.reason ? h`<span class="tag-bad small">Bỏ qua: ${s.reason}</span>` : m.target === 'harness' ? h`<input data-use="${i}" value="${s.use || ''}" placeholder="When a task needs …">` : ''}</td></tr>`)}</table></div>
      <div class="row"><button class="btn" data-act="clear-stage">Bỏ hết</button><button class="btn primary" data-act="upload" ${keep.length ? '' : 'disabled'}>Tải lên ${keep.length} tệp</button>
        <span id="up-msg" class="small ${needUse ? 'tag-warn' : 'muted'}">${needUse ? 'Tệp vào harness chưa có "Use when" sẽ bị chặn ở bước Kiểm.' : ''}</span></div>
    </div>` : ''}
  </section>
  <section class="card stack" style="margin-top:16px">
    <div class="row" style="justify-content:space-between"><h2>Kho tài liệu · ${rows.length}</h2>
      <div class="row"><select data-filter="disc" aria-label="Lọc theo ngành"><option value="">Mọi ngành</option>${opt(DISC, S.filter.disc)}</select>
      <select data-filter="target" aria-label="Lọc theo đích"><option value="">Mọi đích</option>${opt(TARGET, S.filter.target)}</select></div></div>
    <div class="row small muted"><span>Tài nguyên vào harness: ${harness.length}/${d.limits.resCount} tệp</span>${meter(harness.length, d.limits.resCount)}
      <span>${(harness.reduce((s, f) => s + f.size, 0) / 1048576).toFixed(2)}/${d.limits.resTotal / 1048576} MB</span></div>
    ${rows.length ? h`<div style="overflow-x:auto"><table class="tbl"><tr><th>Tệp</th><th>Ngành</th><th>Loại</th><th>Đích</th><th>Vòng đời</th><th>Người</th><th class="num">Cỡ</th></tr>
      ${rows.map((f) => h`<tr class="click" data-file="${f.id}" tabindex="0"><td class="mono">${f.name}</td><td>${DISC[f.disc]}</td><td>${KIND[f.kind]}</td><td>${TARGET[f.target]}</td><td>${f.target === 'harness' ? st(f.status) : h`<span class="small muted">nguồn tham khảo</span>`}</td><td>${PEOPLE[f.by]?.name || f.by}</td><td class="num">${Math.max(1, Math.round(f.size / 1024))} KB</td></tr>`)}</table></div>`
      : h`<p class="empty">Chưa có tài liệu. Kéo tệp hay .zip vào ô phía trên.</p>`}
  </section>`;
}
async function upload() {
  const list = S.staged.filter((s) => s.keep);
  const msg = $('#up-msg');
  let ok = 0;
  for (const [k, s] of list.entries()) {
    msg.textContent = `Đang tải ${k + 1}/${list.length}: ${s.name}`;
    try {
      const blob = await s.get();
      await api('/api/file', { name: s.name.split('/').pop(), data: await toB64(blob), meta: { ...S.meta, use: s.use || '', fromZip: s.fromZip || '' } });
      ok++;
    } catch (e) { toast(`${s.name}: ${e.message}`, 'bad'); }
  }
  S.staged = [];
  toast(`Đã tải lên ${ok}/${list.length} tệp`);
  await refresh();
}
async function fileDialog(id) {
  const f = S.d.state.files.find((x) => x.id === id);
  if (!f) return;
  const url = `/api/file/${f.id}`;
  let prev = h`<p class="muted">Không xem trước được tệp .${f.ext}. <a href="${url}" download="${f.name}">Tải về</a></p>`;
  if (f.ext === 'pdf') prev = h`<iframe src="${url}" title="${f.name}" class="pdf"></iframe>`;
  else if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(f.ext)) prev = h`<img src="${url}" alt="${f.name}" class="img">`;
  else if (['md', 'txt', 'csv', 'json', 'py'].includes(f.ext)) {
    const text = await (await fetch(url)).text();
    prev = f.ext === 'csv' ? h`<div style="overflow-x:auto;max-height:40vh"><table class="tbl">${text.split(/\r?\n/).slice(0, 40).filter(Boolean).map((r) => h`<tr>${r.split(',').map((c) => h`<td>${c}</td>`)}</tr>`)}</table></div>`
      : h`<pre class="log" style="max-height:40vh;overflow:auto">${text.slice(0, 20000)}</pre>`;
  }
  const chk = f.target === 'harness' ? await api('/api/check', { kind: 'file', id: f.id }) : { issues: [] };
  const bad = chk.issues.filter((i) => i.level === 'bad').length;
  const x = { type: 'file', id: f.id, by: f.by, status: f.status, review: f.review };
  const dlg = openDialog(f.name, h`<div class="fd-grid"><div class="stack">${prev}</div>
    <div class="stack">
      <div class="form" style="padding:0"><div class="row2"><label>Ngành<select data-fm="disc">${opt(DISC, f.disc)}</select></label><label>Loại<select data-fm="kind">${opt(KIND, f.kind)}</select></label></div>
        <div class="row2"><label>Bản quyền<select data-fm="license">${opt(LICENSE, f.license)}</select></label><label>Đích<select data-fm="target">${opt(TARGET, f.target)}</select></label></div>
        ${f.target === 'harness' ? h`<label>Use when<input data-fm="use" value="${f.use}" placeholder="When a task needs …"></label>` : ''}
        <button class="btn" data-fsave>Lưu thông tin</button></div>
      ${f.target === 'harness' ? h`<div class="card stack"><b>Kiểm tệp vào harness</b>${issuesHtml(chk.issues)}</div><div class="card">${nextStep(x, bad)}</div>`
        : h`<p class="small muted">Nguồn tham khảo: không vào harness. Dùng để viết bài học.</p><a class="btn primary" href="#/bai-hoc/moi?file=${f.id}">Viết bài học từ tệp này</a>`}
    </div></div>`);
  dlg.onclick = async (e) => {
    const b = e.target.closest('button, a');
    if (!b) return;
    if (b.matches('[data-fsave]')) {
      const meta = Object.fromEntries([...dlg.querySelectorAll('[data-fm]')].map((el) => [el.dataset.fm, el.value]));
      await api('/api/file-meta', { id: f.id, meta }); toast('Đã lưu thông tin tệp'); await refresh(); fileDialog(f.id);
    } else if (b.dataset.flow) { await flow(b.dataset.flow); if (!$('#dlg').open || b.dataset.flow.startsWith('send')) { await refresh(); fileDialog(f.id); } }
    else if (b.tagName === 'A') dlg.close();
  };
}

// ---------- page 3: lessons ----------
function lessonForm() {
  const l = S.lesson; const t = TPL[l.tpl] || TPL.quy_trinh;
  const files = S.d.state.files;
  const locked = ['cho_duyet', 'da_duyet'].includes(l.status);
  return h`<div class="pane-h"><h3>${l.id ? lessonTitle(l) : 'Bài học mới'}</h3><span class="small muted" id="save-state">${l.updatedAt ? `Đã lưu lúc ${hhmm(l.updatedAt)}` : 'Chưa lưu'}</span></div>
  ${locked ? h`<p class="note-info">Bài học đang ${STATUS[l.status].toLowerCase()}: tạm khóa sửa để Châu duyệt đúng bản đã gửi.</p>` : ''}
  <fieldset class="form" ${locked ? 'disabled' : ''}>
    <p class="sec">1 · Nội dung (tiếng Việt)</p>
    <div class="row2"><label>Mẫu<select data-l="tpl">${Object.entries(TPL).map(([k, v]) => h`<option value="${k}" ${k === l.tpl ? 'selected' : ''}>${v[0]}</option>`)}</select></label>
      <label>Ngành<select data-l="disc">${Object.entries(DISC).map(([k, v]) => h`<option value="${k}" ${k === l.disc ? 'selected' : ''}>${v}</option>`)}</select></label></div>
    <label>Chủ đề<input data-l="topic" value="${l.topic || ''}" placeholder="Một cụm ngắn, ví dụ: hiệu chỉnh khả năng mang dòng"></label>
    <label>Khi <span class="help">${t[1]}</span><textarea data-l="khi" rows="2">${l.khi || ''}</textarea></label>
    <label>Làm <span class="help">${t[2]}</span><textarea data-l="lam" rows="3">${l.lam || ''}</textarea></label>
    <label>Kiểm <span class="help">${t[3]}</span><textarea data-l="kiem" rows="2">${l.kiem || ''}</textarea></label>
    <label>Vì sao <span class="help">Hậu quả nếu làm sai, để agent biết mức quan trọng</span><textarea data-l="visao" rows="2">${l.visao || ''}</textarea></label>
    <p class="sec">2 · Nguồn</p>
    <div class="row2"><label>Nguồn<select data-l="src"><option value="own" ${l.source?.own ? 'selected' : ''}>Kinh nghiệm của tôi</option>${files.map((f) => h`<option value="${f.id}" ${l.source?.file === f.id ? 'selected' : ''}>${f.name}</option>`)}</select></label>
      <label>Ở đâu trong nguồn<input data-l="where" value="${l.source?.where || ''}" placeholder="trang, điều khoản, bảng"></label></div>
    <p class="sec">3 · Bản vào harness (tiếng Anh)</p>
    <label><span class="help">Một câu, bắt đầu bằng "When …". Bấm "Chép prompt dịch", dán vào AI của bạn, dán kết quả vào đây rồi đọc lại.</span><textarea data-l="en" rows="4" placeholder="When …">${l.en || ''}</textarea></label>
    <div class="row"><button class="btn" type="button" data-act="l-prompt">Chép prompt dịch</button></div>
  </fieldset>`;
}
function readLessonForm() {
  const l = S.lesson;
  if (!l) return;
  for (const el of document.querySelectorAll('[data-l]')) {
    const k = el.dataset.l;
    if (k === 'src') l.source = el.value === 'own' ? { own: true, where: l.source?.where || '' } : { file: el.value, where: l.source?.where || '' };
    else if (k === 'where') l.source = { ...(l.source || { own: true }), where: el.value };
    else l[k] = el.value;
  }
}
async function lessonChecks() {
  if (!S.lesson) return;
  readLessonForm();
  const c = await api('/api/check', { kind: 'lesson', lesson: S.lesson });
  S.issues = c.issues;
  const el = $('#checks');
  if (!el) return;
  const bad = c.issues.filter((i) => i.level === 'bad').length;
  el.innerHTML = h`<div class="pane-h"><h3>Vòng đời</h3></div><div class="detail">${nextStep({ type: 'lesson', id: S.lesson.id, by: S.lesson.by || S.as, status: S.lesson.status, review: S.lesson.review }, bad)}</div>
    <div class="pane-h"><h3>Kiểm</h3></div><div class="detail">${issuesHtml(c.issues)}
    <div class="stack" style="gap:4px"><span class="small"><b>${c.file}</b> · ${c.used + c.words}/${c.limit} chữ (bài này ${c.words})</span>${meter(c.used + c.words, c.limit)}</div>
    <div class="stack" style="gap:4px"><span class="small"><b>Dòng sẽ vào harness</b></span><div class="catline">- ${S.lesson.en || '(chưa có bản tiếng Anh)'}</div>
    <p class="small muted">Harness đẩy file bài học của một ngành vào prompt cùng note ngành đó, mỗi khi đề thuộc ngành đó.</p></div></div>`.s;
}
async function autosaveLesson() {
  readLessonForm();
  const l = S.lesson;
  if (!l || ['cho_duyet', 'da_duyet'].includes(l.status) || !String(l.khi || l.topic || '').trim()) return;
  const ss = $('#save-state'); if (ss) ss.textContent = 'Đang lưu…';
  const r = await api('/api/lesson', { lesson: l });
  const isNew = !l.id;
  Object.assign(S.lesson, { id: r.lesson.id, by: r.lesson.by, status: r.lesson.status, updatedAt: r.lesson.updatedAt });
  const list = S.d.state.lessons; const i = list.findIndex((x) => x.id === r.lesson.id);
  if (i >= 0) list[i] = r.lesson; else list.unshift(r.lesson);
  if (isNew) history.replaceState(null, '', `#/bai-hoc/${r.lesson.id}`);
  if ($('#save-state')) $('#save-state').textContent = `Đã lưu lúc ${hhmm(r.lesson.updatedAt)}`;
  const ul = $('#lesson-list'); if (ul) ul.innerHTML = lessonList().s;
}
function lessonList() {
  return h`${S.d.state.lessons.map((l) => h`<li><a class="lrow flat" href="#/bai-hoc/${l.id}" ${S.lesson?.id === l.id ? raw('aria-current="true"') : ''}>
    <div><div>${lessonTitle(l)}</div><div class="sub">${DISC[l.disc]} · ${PEOPLE[l.by]?.name || l.by}${l.seed ? ' · mẫu' : ''}</div></div>${st(l.status)}</a></li>`)}`;
}
function viewLessons(id, query) {
  const d = S.d; const q = new URLSearchParams(query);
  if (id === 'moi' && (!S.lesson || S.lesson.id || S.lessonKey !== location.hash)) {
    const f = q.get('file') && d.state.files.find((x) => x.id === q.get('file'));
    S.lesson = { tpl: 'quy_trinh', disc: q.get('disc') || f?.disc || PEOPLE[S.as].discs[0], source: f ? { file: f.id, where: '' } : { own: true, where: '' }, topic: f?.topic || '' };
    S.lessonKey = location.hash;
  } else if (id && id !== 'moi') {
    const fresh = d.state.lessons.find((x) => x.id === id) || null;
    if (S.lesson?.id !== id) S.lesson = structuredClone(fresh);
    else if (fresh) Object.assign(S.lesson, { status: fresh.status, review: fresh.review, updatedAt: fresh.updatedAt });
  } else if (!id) S.lesson = null;
  setTimeout(lessonChecks, 0);
  return h`<div class="ph"><div><h1 tabindex="-1">Bài học</h1><p>Một quy tắc nhỏ: khi gặp dấu hiệu gì, làm gì, kiểm thế nào. Viết tiếng Việt; bản tiếng Anh là bản vào harness. Tự lưu khi gõ.</p></div><a class="btn" href="#/bai-hoc/moi">Bài học mới</a></div>
  <div class="three">
    <aside class="pane sticky"><div class="pane-h"><h3>Bài học · ${d.state.lessons.length}</h3></div><ul class="nlist" id="lesson-list">${lessonList()}</ul></aside>
    <section class="pane">${S.lesson ? lessonForm() : h`<div class="empty" style="margin:16px"><p>Chọn một bài học ở cột trái, hoặc viết bài học mới.</p><a class="btn" href="#/bai-hoc/moi" style="margin-top:8px">Bài học mới</a></div>`}</section>
    <aside class="pane sticky" id="checks">${S.lesson ? h`<div class="pane-h"><h3>Vòng đời</h3></div><div class="detail">${lifecycle(S.lesson.status)}<p class="small muted">Đang kiểm…</p></div>` : h`<div class="pane-h"><h3>Vòng đời</h3></div><p class="detail small muted">Mở một bài học để xem bước tiếp theo.</p>`}</aside>
  </div>`;
}

// ---------- page 4: skill notes ----------
async function openNote(name) {
  const r = await api(`/api/note/${name}`);
  S.note = name; S.noteText = r.text; S.noteCur = r.current; S.noteTab = 'edit'; S.noteSaved = r.draft?.at || null;
  render();
}
function noteItem() {
  const n = S.d.notes.find((x) => x.name === S.note);
  return { type: 'note', id: S.note, by: n?.draft?.by || S.as, status: n?.draft?.status || 'nhap', review: n?.draft?.review };
}
async function noteChecks() {
  if (!S.note) return;
  const c = await api('/api/check', { kind: 'note', name: S.note, text: S.noteText });
  S.issues = c.issues;
  const tabDiff = $('[data-ntab="diff"]');
  if (tabDiff) tabDiff.textContent = `So sánh · ${diff(S.noteCur, S.noteText).changed}`;
  const bar = $('#ed-status');
  if (bar) bar.innerHTML = h`<span>${c.words}/${c.limit} chữ</span>${meter(c.words, c.limit)}<span class="${c.issues.some((i) => i.level === 'bad') ? 'tag-bad' : 'tag-ok'}">${c.issues.length ? `${c.issues.length} lỗi` : 'Qua kiểm'}</span>`.s;
  const el = $('#checks');
  if (!el) return;
  const bad = c.issues.filter((i) => i.level === 'bad').length;
  const n = S.d.notes.find((x) => x.name === S.note);
  el.innerHTML = h`<div class="pane-h"><h3>Vòng đời</h3></div><div class="detail">${n?.draft || S.noteText !== S.noteCur ? nextStep(noteItem(), bad) : h`<p class="small muted">Bản đang dùng trong harness. Sửa nội dung sẽ tạo bản nháp.</p>`}</div>
    <div class="pane-h"><h3>Kiểm</h3></div><div class="detail">${issuesHtml(c.issues)}
    <div class="stack" style="gap:4px"><span class="small"><b>Dòng danh mục agent thấy</b></span><div class="catline">${c.catalog}</div>
    <p class="small muted">Note tham khảo không được đẩy sẵn: agent chỉ mở khi dòng này khớp với bài. Viết "Use when" bằng từ ngữ đề hay dùng.</p></div></div>`.s;
}
async function autosaveNote() {
  if (!S.note || S.noteText === S.noteCur) return;
  const n = S.d.notes.find((x) => x.name === S.note);
  if (n?.draft && ['cho_duyet', 'da_duyet'].includes(n.draft.status)) return;
  const ss = $('#save-state'); if (ss) ss.textContent = 'Đang lưu…';
  await api('/api/draft', { name: S.note, text: S.noteText });
  S.noteSaved = new Date().toISOString();
  if (n) { n.draft = { ...(n.draft || { status: 'nhap' }), by: n.draft?.by || S.as, at: S.noteSaved }; n.words = S.noteText.split(/\s+/).filter(Boolean).length; }
  else S.d.notes.push({ name: S.note, disc: 'G', type: 'ref', limit: 1700, words: S.noteText.split(/\s+/).filter(Boolean).length, draft: { by: S.as, status: 'nhap', at: S.noteSaved } });
  if ($('#save-state')) $('#save-state').textContent = `Đã lưu nháp lúc ${hhmm(S.noteSaved)}`;
  const ul = $('#note-list'); if (ul) ul.innerHTML = noteList().s;
}
function noteList() {
  const q = S.noteFilter.toLowerCase();
  const owner = { E: 'chau', M: 'hung', F: 'hung', C: 'tuan', S: 'tuan', G: 'phuong' };
  const list = S.d.notes.filter((n) => (!q || n.name.includes(q) || (n.title || '').toLowerCase().includes(q)) && (!S.noteMine || owner[n.disc] === S.as || (S.as === 'hoc' && n.disc === 'G')));
  return h`${['E', 'M', 'F', 'C', 'S', 'G'].map((k) => [k, list.filter((n) => n.disc === k)]).filter(([, l]) => l.length).map(([k, l]) => h`<li class="fgroup">${DISC[k]} · ${l.length}</li>${l.map((x) => h`<li><button data-open-note="${x.name}" aria-current="${S.note === x.name}">
    <span class="nm"><span>${x.name}</span><span class="muted">${x.words}</span></span>${meter(x.words, x.limit)}${x.draft ? h`<span>${st(x.draft.status)}</span>` : ''}</button></li>`)}`)}`;
}
function viewSkill(name) {
  if (name && S.note !== name) { openNote(name); return h`<p class="muted">Đang mở ${name}…</p>`; }
  if (!name && S.note) S.note = null;
  const n = S.d.notes.find((x) => x.name === S.note);
  let center = h`<div class="empty" style="margin:16px"><p>Chọn một note ở cột trái để sửa, tạo note tham khảo mới, hoặc tải lên file .md viết sẵn.</p></div>`;
  if (S.note) {
    const df = diff(S.noteCur, S.noteText);
    const locked = n?.draft && ['cho_duyet', 'da_duyet'].includes(n.draft.status);
    const body = S.noteTab === 'preview' ? h`<div class="preview">${raw(md(S.noteText))}</div>`
      : S.noteTab === 'diff' ? (df.changed ? h`<p class="small muted" style="margin-bottom:8px">${df.changed} dòng đổi so với bản đang dùng.</p><pre class="diff">${raw(df.html)}</pre>` : h`<p class="muted">Chưa đổi gì so với bản đang dùng.</p>`)
      : h`<textarea class="code" data-note aria-label="Nội dung note" spellcheck="false" ${locked ? 'readonly' : ''}>${S.noteText}</textarea><div class="edbar" id="ed-status"></div>`;
    center = h`<div class="pane-h"><h3 class="mono">${S.note}.md</h3><span class="small muted" id="save-state">${S.noteSaved ? `Đã lưu nháp lúc ${hhmm(S.noteSaved)}` : n?.draft ? '' : 'Bản đang dùng'}</span></div>
      ${locked ? h`<p class="note-info">Note đang ${STATUS[n.draft.status].toLowerCase()}: tạm khóa sửa.</p>` : ''}
      <div class="tabs" role="tablist">${[['edit', 'Soạn'], ['preview', 'Xem trước'], ['diff', `So sánh · ${df.changed}`]].map(([k, l]) => h`<button role="tab" data-ntab="${k}" aria-selected="${S.noteTab === k}">${l}</button>`)}
        <label class="btn sm tab-act">Thay bằng file .md<input type="file" accept=".md,text/markdown" id="md-up" hidden></label></div>
      <div class="tabbody">${body}</div>`;
    setTimeout(noteChecks, 0);
  }
  return h`<div class="ph"><div><h1 tabindex="-1">Skill</h1><p>Note tiếng Anh harness dùng. Kiểm chạy ngay khi gõ, theo đúng luật của tools/check_skill_drafts.py; đề bài chỉ nằm trên máy chủ. Tự lưu nháp.</p></div>
    <div class="row"><label class="btn">Tải lên note .md<input type="file" accept=".md,text/markdown" id="md-new" hidden></label><button class="btn" data-act="n-new">Note tham khảo mới</button></div></div>
  <div class="three">
    <aside class="pane sticky"><div class="pane-h"><h3>Note · ${S.d.notes.length}</h3><label class="row small"><input type="checkbox" data-act="n-mine" ${S.noteMine ? 'checked' : ''}> Tôi giữ</label></div>
      <div style="padding:8px 8px 0"><input type="search" data-nfilter value="${S.noteFilter}" placeholder="Tìm note" aria-label="Tìm note"></div>
      <ul class="nlist" id="note-list">${noteList()}</ul></aside>
    <section class="pane">${center}</section>
    <aside class="pane sticky" id="checks"><div class="pane-h"><h3>Vòng đời</h3></div><p class="detail small muted">${S.note ? 'Đang kiểm…' : 'Mở một note để kiểm.'}</p></aside>
  </div>`;
}

// ---------- page 5: test and review ----------
function itemCard(x, extra = '') {
  return h`<article class="item"><div class="row" style="justify-content:space-between"><div class="row"><span class="chip">${x.kind}</span><span class="chip">${DISC[x.disc]}</span><span class="small muted">${PEOPLE[x.by]?.name || x.by}</span></div><a class="small" href="${x.href}">Mở</a></div>
    <div class="ttl">${x.title}</div>${x.text ? h`<p class="small muted clamp">${x.text}</p>` : ''}${extra}${nextStep(x, 0, true)}</article>`;
}
function viewTest(query) {
  const items = allItems(); const chau = S.as === 'chau';
  const tab = new URLSearchParams(query).get('tab') || (chau ? 'duyet' : 'thu');
  const testing = items.filter((x) => x.status === 'dang_thu' && (chau || x.by === S.as));
  const review = items.filter((x) => x.status === 'cho_duyet');
  const approved = items.filter((x) => x.status === 'da_duyet');
  const reqs = S.d.state.requests.filter((r) => r.status === 'cho_bat');
  const pub = S.d.state.published;
  const tabs = [['thu', `Đang thử · ${testing.length}`], ['duyet', `Chờ duyệt · ${review.length}`], ...(chau ? [['chay', `Yêu cầu chạy thử · ${reqs.length}`], ['xuat-ban', `Xuất bản · ${approved.length}`]] : [])];
  let body;
  if (tab === 'thu') body = testing.length ? h`<div class="cards">${testing.map((x) => itemCard(x))}</div>` : h`<div class="empty"><p>Không có mục nào đang thử. Mục chỉ vào đây sau khi bạn bấm "Gửi thử" ở trang Bài học, Skill hay Tài liệu.</p></div>`;
  else if (tab === 'duyet') body = review.length ? h`<div class="cards">${review.map((x) => itemCard(x))}</div>` : h`<div class="empty"><p>Không có mục nào chờ duyệt.</p></div>`;
  else if (tab === 'chay') body = reqs.length ? h`<div class="list-rows">${reqs.map((r) => { const x = itemOf(r.type, r.item); return h`<div class="lrow"><div>${x?.title || r.item}<div class="sub">${PEOPLE[r.by]?.name || r.by} xin chạy ${r.tasks.join(', ')} · ${hhmm(r.at)}</div></div><button class="btn sm" data-run="${r.id}">Bật chạy thử</button></div>`; })}</div>
      <p class="small muted">Bản thật: máy chạy bài kéo yêu cầu về, chạy sau bài hiện tại của hàng đợi chính, không chạy song song bài 8–12 GB.</p>` : h`<div class="empty"><p>Không có yêu cầu chạy thử nào.</p></div>`;
  else body = h`<div class="stack">${approved.length ? h`<div class="list-rows">${approved.map((x) => h`<a class="lrow" href="${x.href}"><div>${x.title}<div class="sub">${x.kind} · ${DISC[x.disc]} · ${PEOPLE[x.by]?.name || x.by}</div></div>${st(x.status)}</a>`)}</div>` : h`<div class="empty"><p>Chưa có mục nào đã duyệt chờ xuất bản.</p></div>`}
    <div class="row"><button class="btn primary" data-act="publish" ${approved.length ? '' : 'disabled'}>Xuất bản phiên bản ${pub.version + 1}</button><span class="small muted">${approved.length ? `${approved.length} mục sẽ vào harness.` : 'Cần ít nhất một mục đã duyệt.'}</span></div>
    ${pub.version ? h`<p class="small muted">Phiên bản kiến thức hiện tại: ${pub.version}, ${(pub.files || []).length} tệp, lúc ${hhmm(pub.at)}.</p>` : ''}</div>`;
  return h`<div class="ph"><div><h1 tabindex="-1">Thử và duyệt</h1><p>Mọi bài học, note, tài nguyên phải tự thử trước khi gửi duyệt. Hỏi thử không tốn lượt chạy; chạy thử dùng chung hạn mức Antigravity.</p></div></div>
  <div class="tabs page-tabs" role="tablist">${tabs.map(([k, l]) => h`<a role="tab" href="#/thu?tab=${k}" aria-selected="${tab === k}">${l}</a>`)}</div>
  <div style="margin-top:16px">${body}</div>`;
}
function askDialog(type, id) {
  const x = itemOf(type, id);
  const go = (text) => {
    const prompt = `Bạn là một AI agent làm bài kỹ thuật ngành ${DISC[x.disc]} (đề là tài liệu dự án thật, phải nộp file và tin nhắn kết luận).
Câu hỏi thử: «một câu hỏi kiểu bài của ngành mà kiến thức dưới đây giúp trả lời đúng hơn»

Trả lời câu hỏi 2 lần.
LẦN 1: chỉ dùng hiểu biết sẵn có.
LẦN 2: dùng thêm ghi chú sau (kiến thức đội đang định đưa vào harness):
"""
${text}
"""
Sau đó so sánh: ghi chú có làm câu trả lời đúng hơn, an toàn hơn hay đầy đủ hơn không; câu nào trong ghi chú mơ hồ hay dễ hiểu sai; ghi chú có câu nào không áp dụng được cho mọi bài cùng loại không.
Không dùng kết quả chấm điểm hay đáp án. Chỗ không chắc thì ghi "không chắc".
TRẢ LỜI: LẦN 1 · LẦN 2 · KHÁC BIỆT · CHỖ MƠ HỒ · KẾT LUẬN: có ích | không rõ | có hại`;
    const dlg = openDialog(`Hỏi thử · ${x.title}`, h`<ol class="small muted" style="margin:0;padding-left:18px"><li>Thay chỗ «…» bằng một câu hỏi kiểu bài của ngành.</li><li>Chép sang AI của bạn (Claude, Gemini…).</li><li>Đọc phần KẾT LUẬN: có hại hay không rõ thì sửa lại trước khi gửi duyệt.</li></ol>
      <textarea class="code" style="min-height:40vh" readonly aria-label="Prompt hỏi thử">${prompt}</textarea><p class="small muted">AI của bạn không phải Neon, nên đây chỉ là thử nhanh. Muốn chắc thì xin chạy thử.</p>`, h`<button class="btn primary" data-copy>Chép prompt</button>`);
    dlg.querySelector('[data-copy]').onclick = () => copy(prompt);
  };
  if (type === 'note') api(`/api/note/${id}`).then((r) => go(r.text)); else go(x.text || '');
}
function reqDialog(type, id) {
  const x = itemOf(type, id);
  const disc = x.disc === 'F' ? 'M' : x.disc;
  const tasks = S.d.tasks.filter((t) => disc === 'G' || t.disc === disc);
  const used = S.d.state.requests.filter((r) => r.by === S.as && today(r.at)).length;
  const dlg = openDialog(`Xin chạy thử · ${x.title}`, h`<p class="small muted">Chọn 1–2 bài dev gần với kiến thức này. Máy chạy bài chạy bài đó với bản kiến thức đang thử (khoảng 40–60 phút mỗi bài), rồi báo điểm và việc agent có mở kiến thức này không. Hôm nay bạn đã xin ${used}/2 lượt (mức đề xuất).</p>
    <div class="checks5">${tasks.map((t) => { const ri = runInfo(t.id); return h`<label><input type="checkbox" value="${t.id}"> <span class="mono">${t.id}</span> <span class="small muted">· ${t.grading}${ri && typeof ri.score === 'number' ? ` · lượt gần nhất ${ri.score.toFixed(3)}` : ''}</span></label>`; })}</div>`,
  h`<span class="small muted" data-msg></span><button class="btn primary" data-go>Gửi yêu cầu</button>`);
  dlg.querySelector('[data-go]').onclick = async () => {
    const picked = [...dlg.querySelectorAll('input:checked')].map((i) => i.value);
    if (!picked.length || picked.length > 2) { dlg.querySelector('[data-msg]').textContent = 'Chọn 1 hoặc 2 bài.'; return; }
    await api('/api/request', { type, id, tasks: picked }); dlg.close(); toast('Đã gửi yêu cầu chạy thử: chờ Châu bật'); await refresh();
  };
}
function reviewDialog(type, id) {
  const x = itemOf(type, id);
  const dlg = openDialog(`Duyệt · ${x.title}`, h`${x.text ? h`<div class="catline">${x.text}</div>` : h`<a href="${x.href}">Mở để đọc toàn văn</a>`}
    ${requestsHtml(type, id)}
    <fieldset class="checks5"><legend class="small"><b>Kiểm 5 điều</b> (đủ 5 mới nhận được)</legend>${CHECKS5.map((c, i) => h`<label><input type="checkbox" data-c="${i}"> ${c}</label>`)}</fieldset>
    <label class="f">Nhận xét<textarea rows="3" data-comment placeholder="Bắt buộc khi trả lại: nói rõ cần sửa gì"></textarea></label>`,
  h`<span class="small tag-bad" data-msg></span><button class="btn" data-ret>Trả lại</button><button class="btn primary" data-acc>Nhận</button>`);
  dlg.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || b.matches('[data-close]')) return;
    const comment = dlg.querySelector('[data-comment]').value.trim();
    const checks = [...dlg.querySelectorAll('[data-c]')].map((c) => c.checked);
    const msg = dlg.querySelector('[data-msg]');
    if (b.matches('[data-ret]')) { if (!comment) { msg.textContent = 'Ghi nhận xét khi trả lại.'; return; } await api('/api/status', { type, id, status: 'tra_lai', review: { comment, checks } }); toast('Đã trả lại kèm nhận xét'); }
    else if (b.matches('[data-acc]')) { if (checks.some((c) => !c)) { msg.textContent = 'Chưa đánh đủ 5 điều.'; return; } await api('/api/status', { type, id, status: 'da_duyet', review: { comment, checks } }); toast('Đã nhận: vào harness ở lần xuất bản tới'); }
    else return;
    dlg.close(); await refresh();
  };
}

// One handler for every lifecycle action: test, ask, req, send, review.
async function flow(spec) {
  const [action, type, id] = spec.split(':');
  if (action === 'test') {
    if (type === 'lesson') {
      await lessonChecks();
      if (S.issues.some((i) => i.level === 'bad')) return toast('Còn lỗi đỏ: sửa trước khi gửi thử', 'bad');
      readLessonForm();
      const r = await api('/api/lesson', { lesson: S.lesson });
      await api('/api/status', { type, id: r.lesson.id, status: 'dang_thu' });
      S.lesson = null; location.hash = `#/bai-hoc/${r.lesson.id}`;
    } else if (type === 'note') {
      await noteChecks();
      if (S.issues.some((i) => i.level === 'bad')) return toast('Còn lỗi đỏ: sửa trước khi gửi thử', 'bad');
      await api('/api/draft', { name: S.note, text: S.noteText });
      await api('/api/status', { type, id: S.note, status: 'dang_thu' });
    } else {
      const c = await api('/api/check', { kind: 'file', id });
      if (c.issues.some((i) => i.level === 'bad')) return toast('Còn lỗi đỏ: sửa trước khi gửi thử', 'bad');
      await api('/api/status', { type, id, status: 'dang_thu' });
    }
    toast('Đã chuyển sang Tự thử: hỏi thử hay xin chạy thử ngay tại đây');
    return refresh();
  }
  if (action === 'ask') return askDialog(type, id);
  if (action === 'req') return reqDialog(type, id);
  if (action === 'send') { await api('/api/status', { type, id, status: 'cho_duyet' }); toast('Đã gửi Châu duyệt'); return refresh(); }
  if (action === 'review') return reviewDialog(type, id);
}

// ---------- shell ----------
const NAV = [['ban', 'Bàn của tôi'], ['tai-lieu', 'Tài liệu'], ['bai-hoc', 'Bài học'], ['skill', 'Skill'], ['thu', 'Thử và duyệt']];
function render() {
  if (!S.d) return;
  const hash = location.hash || '#/ban';
  const [path, query] = hash.split('?');
  const parts = path.split('/');
  const page = parts[1] || 'ban';
  const chau = S.as === 'chau';
  const badge = { thu: allItems().filter((x) => (chau ? x.status === 'cho_duyet' : x.status === 'dang_thu' && x.by === S.as)).length };
  $('#nav').innerHTML = NAV.map(([k, label]) => h`<a href="#/${k}" ${page === k ? raw('aria-current="page"') : ''}><span class="row" style="gap:10px">${raw(icon(k))}${label}</span>${badge[k] ? h`<span class="badge-n">${badge[k]}</span>` : ''}</a>`.s).join('');
  const view = { ban: () => viewDesk(), 'tai-lieu': () => viewFiles(query), 'bai-hoc': () => viewLessons(parts[2], query), skill: () => viewSkill(parts[2]), thu: () => viewTest(query) }[page] || viewDesk;
  const changed = S.route !== hash.split('?')[0].split('/').slice(0, 2).join('/');
  const paint = () => {
    $('#main').innerHTML = view().s;
    S.route = hash.split('?')[0].split('/').slice(0, 2).join('/');
    const drop = $('#drop');
    if (drop) {
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); stage([...e.dataTransfer.files]); };
      drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#pick').click(); } };
      $('#pick').onchange = (e) => stage([...e.target.files]);
    }
    if (changed) $('#main h1')?.focus({ preventScroll: true });
  };
  const animate = changed && S.route && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  paint();
  // A short fade on page change only (Web Animations: never blocks the content, unlike a skipped view transition).
  if (animate) $('#main').animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, [data-file]');
  if (!t || t.closest('dialog')) return;
  try {
    const a = t.dataset.act;
    if (t.dataset.flow) return flow(t.dataset.flow);
    if (t.dataset.file) return fileDialog(t.dataset.file);
    if (a === 'clear-stage') { S.staged = []; return render(); }
    if (a === 'upload') return upload();
    if (a === 'l-prompt') {
      readLessonForm(); const l = S.lesson;
      return copy(`Chuyển bài học kỹ thuật ngành ${DISC[l.disc]} sau thành MỘT câu tiếng Anh cho ghi chú hướng dẫn của AI agent làm bài kỹ thuật.
Khi: ${l.khi || ''}
Làm: ${l.lam || ''}
Kiểm: ${l.kiem || ''}
Vì sao: ${l.visao || ''}
Yêu cầu: bắt đầu bằng "When …"; văn phong mệnh lệnh, ngắn (tối đa 60 chữ); giữ nguyên công thức, đơn vị và số hiệu điều khoản; không thêm kiến thức mới; không nhắc tên dự án hay tên bài. Chỉ trả lời đúng câu đó.`);
    }
    if (t.dataset.ntab) { S.noteTab = t.dataset.ntab; return render(); }
    if (t.dataset.openNote) { location.hash = `#/skill/${t.dataset.openNote}`; return; }
    if (a === 'n-new') {
      const dlg = openDialog('Note tham khảo mới', h`<div class="form" style="padding:0"><label>Ngành<select data-p>${[['ee', 'Điện'], ['me', 'Cơ khí'], ['fire', 'Phòng cháy'], ['ce', 'Xây dựng'], ['st', 'Kết cấu']].map(([k, l]) => h`<option value="${k}">${l}</option>`)}</select></label>
        <label>Chủ đề (tiếng Anh)<input data-slug placeholder="ví dụ: generator sizing"><span class="help">Tên file sẽ là ref-&lt;ngành&gt;-&lt;chủ-đề&gt;.md</span></label></div>`, h`<span class="small tag-bad" data-msg></span><button class="btn primary" data-mk>Tạo note</button>`);
      dlg.querySelector('[data-mk]').onclick = () => {
        const slug = dlg.querySelector('[data-slug]').value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (!slug) { dlg.querySelector('[data-msg]').textContent = 'Nhập chủ đề.'; return; }
        const name = `ref-${dlg.querySelector('[data-p]').value}-${slug}`;
        S.note = name; S.noteCur = ''; S.noteSaved = null; S.noteTab = 'edit';
        S.noteText = `# ${slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())}\nUse when: Task involves …\n\nApply the adopted code edition named in the project documents.\n\n## 1. …\n`;
        dlg.close(); location.hash = `#/skill/${name}`;
      };
      return;
    }
    if (t.dataset.run) { await api('/api/request-run', { id: t.dataset.run }); toast('Bản mẫu: đã đánh dấu bật; kết quả lấy lượt gần nhất có log'); return refresh(); }
    if (a === 'publish') {
      const r = await api('/api/publish', {});
      const p = r.published;
      const lessonsFile = p.files.find((f) => f.preview && f.path.startsWith('skills/lessons-'));
      openDialog(`Đã xuất bản phiên bản ${p.version}`, h`<p>Ghi ${p.files.length} tệp vào <span class="mono">${p.dir}</span>. Bản thật: máy chạy bài kéo về skills/ và resources/, chạy bộ kiểm rồi sync harness.</p>
        <table class="tbl"><tr><th>Tệp</th><th class="num">Chữ hay cỡ</th></tr>${p.files.map((f) => h`<tr><td class="mono">${f.path}</td><td class="num">${f.words ? `${f.words} chữ` : `${Math.max(1, Math.round((f.bytes || 0) / 1024))} KB`}</td></tr>`)}</table>
        ${lessonsFile ? h`<h3>${lessonsFile.path}</h3><pre class="log">${lessonsFile.preview}</pre>` : ''}`);
      return refresh();
    }
  } catch (err) { toast(err.message, 'bad'); }
});
document.addEventListener('keydown', (e) => {
  const row = e.target.closest?.('tr[data-file]');
  if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fileDialog(row.dataset.file); }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.matches('[data-l]')) { later('check', lessonChecks); later('save', autosaveLesson, 1200); return; }
  if (el.matches('[data-note]')) { S.noteText = el.value; later('check', noteChecks); later('save', autosaveNote, 1200); return; }
  if (el.matches('[data-use]')) { S.staged[Number(el.dataset.use)].use = el.value; return; }
  if (el.matches('[data-meta="topic"]')) { S.meta.topic = el.value; return; }
  if (el.matches('[data-nfilter]')) { S.noteFilter = el.value; const ul = $('#note-list'); if (ul) ul.innerHTML = noteList().s; }
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.closest('dialog')) return;
  if (el.matches('[data-keep]')) { S.staged[Number(el.dataset.keep)].keep = el.checked; return render(); }
  if (el.matches('[data-meta]')) { S.meta[el.dataset.meta] = el.value; return render(); }
  if (el.matches('[data-filter]')) { S.filter[el.dataset.filter] = el.value; return render(); }
  if (el.matches('[data-act="n-mine"]')) { S.noteMine = el.checked; const ul = $('#note-list'); if (ul) ul.innerHTML = noteList().s; return; }
  if (el.matches('[data-l="tpl"], [data-l="disc"]')) { readLessonForm(); render(); return; }
  if (el.id === 'md-up' || el.id === 'md-new') {
    const f = el.files[0]; if (!f) return;
    const text = await f.text();
    if (el.id === 'md-new') {
      const name = f.name.replace(/\.md$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      S.note = name; S.noteCur = (await api(`/api/note/${name}`).catch(() => ({ current: '' }))).current; S.noteSaved = null;
      location.hash = `#/skill/${name}`;
    }
    S.noteText = text; S.noteTab = 'diff'; toast(`Đã nạp ${f.name}: xem tab So sánh rồi gửi thử`); render(); autosaveNote();
  }
});
$('#as').value = S.as;
$('#as').addEventListener('change', (e) => { S.as = e.target.value; localStorage.setItem('ws.as', S.as); S.lesson = null; S.route = ''; render(); });
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
refresh().catch((e) => { $('#main').innerHTML = h`<p class="empty">Không tải được: ${e.message}</p>`.s; });

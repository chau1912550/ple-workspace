// Knowledge workspace prototype (docs/WORKSPACE.md: 21 features on 5 pages). Talks to server.mjs only.
// Every item (lesson, note, resource) shows the same lifecycle and the next action where the member works on it.
import { S, $, h, raw, esc, toast, api, refresh, render as paintNow, setRender, copy, st, issuesHtml, meter, who, lessonTitle, hhmm, ago, today, openDialog, later, flushLater, md, diff,
  PEOPLE, DISC, STATUS, KIND, LICENSE, TARGET, TPL, CHECKS5, TEST_KIND, VERDICT, icon, allItems, itemOf, lifecycle, runInfo, nextStep, evidenceHtml, testsOf, similarHtml,
  actions, changes, taskOf, scoreHtml, when, commentsHtml, unreadMentions, lessonLine, lessonsUsed, canMerge, OWNER_OF, setNavPainter, setFlowRunner, hunksHtml, fieldDiffHtml,
  setAuthHook, setHostPainter, pullCmd } from "./core.js";
import { viewDesk } from "./desks.js";
import { viewRuns, viewTickets, newTicketDialog } from "./runs.js";
import { viewAgent } from "./agent.js";
import { viewProposals, newProposalDialog } from "./proposals.js";
import { viewKanban, newKanbanDialog } from "./kanban.js";
import { viewScoreboard, scoreboardFacts } from "./scoreboard.js";
import { viewHarness, harnessFacts } from "./harness.js";
import { enhancePage, openHelp, helpEntries } from "./reader.js";
import { viewDossier, workTarget } from "./dossier.js";
import { legacyTarget, taskHref, workHref, worksHref, COMPARE_HREF, SUBNAV, SUB_ALWAYS, subHref, subOf } from "./routes.js";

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
// Names only a harness or an agent plugin has (the same list as lib/docrules.mjs on the server). A zip holding one is a
// harness folder: it goes to the Harness page, not into Tài liệu as one document per file.
const HARNESS_MARKER = /(^|\/)(SKILL\.md|plugin\.ya?ml|submission\.ya?ml|__init__\.py|pyproject\.toml|requirements\.txt)$/i;
async function stage(files) {
  S.harnessZip = '';
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      try {
        const e = await readZip(f);
        if (e.some((x) => HARNESS_MARKER.test(x.name))) { S.harnessZip = f.name; continue; }
        S.staged.push(...e); toast(`Đã mở ${f.name}: ${e.filter((x) => x.keep).length}/${e.length} tệp dùng được`);
      } catch (err) { toast(err.message, 'bad'); }
    } else if (HARNESS_MARKER.test(f.name)) S.harnessZip = f.name;
    else S.staged.push({ name: f.name, size: f.size, keep: true, reason: '', get: async () => f });
  }
  for (const s of S.staged) if (s.keep && s.size > S.d.limits.upload) { s.keep = false; s.reason = 'quá 3 MB: dùng link ngoài'; }
  render();
}

// ---------- page 2: documents ----------
function opt(map, cur) { return Object.entries(map).map(([k, l]) => h`<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`); }
// The discipline shown comes from the address (#/tai-lieu?nganh=<key>, the sidebar's sub-items): the page's own filter
// shows the same value and changing it changes the address, so the two never disagree.
function viewFiles(query) {
  const d = S.d; const m = S.meta;
  const ng = new URLSearchParams(query).get('nganh') || '';
  S.filter.disc = DISC[ng] ? ng : '';
  const keep = S.staged.filter((s) => s.keep);
  const harness = d.state.files.filter((f) => f.target === 'harness' && f.status !== 'tra_lai');
  const rows = fileRows();
  const open = new URLSearchParams(query).get('f');
  if (open && S.fileHash !== location.hash) { S.fileHash = location.hash; setTimeout(() => fileDialog(open), 0); }
  if (!open) S.fileHash = null;
  const needUse = m.target === 'harness' && keep.some((s) => !String(s.use || '').trim());
  return h`<div class="ph"><div><h1 tabindex="-1">Tài liệu</h1><p>Nguồn tham khảo theo ngành, và tài nguyên (bảng tra, script, mẫu) đi vào harness. Kéo cả một tệp .zip vào cũng được.</p></div></div>
  <section class="card stack">
    <div class="drop" id="drop" tabindex="0" role="button" aria-label="Chọn hoặc kéo thả tệp">${raw(icon('tai-lieu'))}<p><b>Kéo thả tệp hoặc một tệp .zip vào đây</b></p>
      <p class="small">hoặc <label class="link">chọn từ máy<input type="file" id="pick" multiple hidden></label> · mỗi tệp tối đa 3 MB · .zip được giải nén ngay trên máy bạn, chưa gửi gì đi</p></div>
    ${S.harnessZip ? h`<div class="note-warn" role="alert"><p><b>${S.harnessZip} là thư mục harness, không phải tài liệu.</b> Trang này chỉ nhận tài liệu ngành (tiêu chuẩn, bảng tra, ghi chú). Harness gửi ở trang Harness: web so harness của bạn với bản của Châu và chỉ ra tệp khác.</p>
      <div class="row"><a class="btn primary" href="#/harness">Mở trang Harness</a><button class="btn" data-act="harness-zip-ok">Đã hiểu</button></div></div>` : ''}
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
    <div class="row" style="justify-content:space-between"><h2>Kho tài liệu · <span id="file-count">${rows.length}</span>/${d.state.files.length}</h2></div>
    <div class="filters"><input type="search" data-ffilter value="${S.filter.q || ''}" placeholder="Tìm theo tên tệp hay chủ đề" aria-label="Tìm tài liệu">
      <select data-filter="disc" aria-label="Lọc theo ngành"><option value="">Mọi ngành</option>${opt(DISC, S.filter.disc)}</select>
      <select data-filter="kind" aria-label="Lọc theo loại"><option value="">Mọi loại</option>${opt(KIND, S.filter.kind)}</select>
      <select data-filter="target" aria-label="Lọc theo đích"><option value="">Mọi đích</option>${opt(TARGET, S.filter.target)}</select>
      <select data-filter="by" aria-label="Lọc theo người tải"><option value="">Mọi người</option>${opt(Object.fromEntries(Object.entries(PEOPLE).map(([k, p]) => [k, p.name])), S.filter.by)}</select></div>
    <div class="row small muted"><span>Tài nguyên vào harness: ${harness.length}/${d.limits.resCount} tệp</span>${meter(harness.length, d.limits.resCount)}
      <span>${(harness.reduce((s, f) => s + f.size, 0) / 1048576).toFixed(2)}/${d.limits.resTotal / 1048576} MB</span></div>
    <div id="file-table">${fileTable(rows)}</div>
  </section>`;
}
function fileRows() {
  const f0 = S.filter; const q = String(f0.q || '').toLowerCase().trim();
  return S.d.state.files.filter((f) => (!f0.disc || f.disc === f0.disc) && (!f0.target || f.target === f0.target) && (!f0.kind || f.kind === f0.kind)
    && (!f0.by || f.by === f0.by) && (!q || `${f.name} ${f.topic || ''}`.toLowerCase().includes(q)));
}
function fileTable(rows) {
  if (!S.d.state.files.length) return h`<p class="empty">Chưa có tài liệu. Kéo tệp hay .zip vào ô phía trên.</p>`;
  if (!rows.length) return h`<p class="empty">Không có tệp nào khớp bộ lọc.</p>`;
  return h`<div style="overflow-x:auto"><table class="tbl"><tr><th>Tệp</th><th>Ngành</th><th>Loại</th><th>Đích</th><th>Vòng đời</th><th>Người</th><th class="num">Cỡ</th></tr>
      ${rows.map((f) => h`<tr class="click" data-file="${f.id}" tabindex="0"><td class="mono">${f.name}${f.topic ? h`<div class="small muted">${f.topic}</div>` : ''}</td><td>${DISC[f.disc]}</td><td>${KIND[f.kind]}</td><td>${TARGET[f.target]}</td><td>${f.target === 'harness' ? st(f.status) : h`<span class="small muted">nguồn tham khảo</span>`}</td><td>${PEOPLE[f.by]?.name || f.by}</td><td class="num">${Math.max(1, Math.round(f.size / 1024))} KB</td></tr>`)}</table></div>`;
}
async function upload() {
  const list = S.staged.filter((s) => s.keep);
  const msg = $('#up-msg');
  let ok = 0;
  const failed = [];
  for (const [k, s] of list.entries()) {
    msg.textContent = `Đang tải ${k + 1}/${list.length}: ${s.name}`;
    try {
      const blob = await s.get();
      await api('/api/file', { name: s.name.split('/').pop(), data: await toB64(blob), meta: { ...S.meta, use: s.use || '', fromZip: s.fromZip || '' } });
      ok++;
    } catch (e) { failed.push(s); toast(`${s.name}: ${e.message}`, 'bad'); }
  }
  S.staged = failed;
  toast(failed.length ? `Đã tải ${ok}/${list.length} tệp · còn ${failed.length} tệp lỗi được giữ lại để thử lại` : `Đã tải lên ${ok}/${list.length} tệp`, failed.length ? 'bad' : 'ok');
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
        : h`<p class="small muted">Nguồn tham khảo: không vào harness.</p>
          ${f.by === S.as || S.as === 'chau' ? h`<div class="row"><button class="btn sm" data-flow="del:file:${f.id}">Xóa tệp</button></div>` : ''}`}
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
  const notMine = !!l.id && !!l.by && l.by !== S.as && S.as !== 'chau';
  const locked = notMine || ['cho_duyet', 'da_duyet', 'da_gop'].includes(l.status) || (l.status === 'trong_harness' && !!l.mergeInto);
  return h`<div class="pane-h"><h3>${l.id ? lessonTitle(l) : 'Bài học mới'}</h3><span class="small muted" id="save-state">${l.updatedAt ? `Đã lưu lúc ${hhmm(l.updatedAt)}` : l.id ? (STATUS[l.status] || 'Đã lưu') : 'Chưa lưu'}</span></div>
  ${l.status === 'trong_harness' && !l.mergeInto ? h`<div class="note-info row" style="justify-content:space-between"><span>${notMine
      ? h`Bài học của <b>${PEOPLE[l.by]?.name || l.by}</b> đang trong harness: chỉ đọc. Muốn đổi, tạo <b>Đơn sửa</b> (Châu thấy rõ Trước ↔ Sau khi duyệt).`
      : h`Bài học đang trong harness. Sửa ở đây là mở một bản sửa của chính bạn; muốn đề xuất riêng để người khác cùng sửa không đè nhau, tạo <b>Đơn sửa</b>.`}</span><button class="btn sm" type="button" data-act="prop-new" data-type="lesson" data-target="${l.id}">Tạo đơn sửa</button></div>` : ''}
  ${notMine && l.status !== 'trong_harness' ? h`<p class="note-info">Bản nháp của <b>${PEOPLE[l.by]?.name || l.by}</b>: chỉ đọc. Góp ý ở khung Trao đổi bên dưới.</p>` : ''}
  ${l.live && !['trong_harness', 'da_gop'].includes(l.status) ? h`<div class="note-info stack" style="gap:4px"><b>Bản đang trong harness</b><span class="catline">- ${lessonLine(l.live)}</span><span class="small">Bỏ bản sửa ở cột Vòng đời để quay về bản này.</span></div>` : ''}
  ${locked && ['cho_duyet', 'da_duyet'].includes(l.status) ? h`<p class="note-info">Bài học đang ${STATUS[l.status].toLowerCase()}: tạm khóa sửa để Châu duyệt đúng bản đã gửi.</p>` : ''}
  ${ticketBanner(l)}${workBanner(l)}
  ${l.mergeInto ? h`<div class="note-info row" style="justify-content:space-between">${l.status === 'da_gop'
    ? h`<span>Đã gộp vào <a href="#/skill/${l.mergeInto}">${l.mergeInto}.md</a> ở phiên bản ${l.mergedIn}. Bài học giữ lại để tra cứu, không còn chiếm chữ trong file bài học.</span>`
    : h`<span>Đang chờ gộp vào <a href="#/skill/${l.mergeInto}">${l.mergeInto}.md</a>. Bài học rời file bài học khi bản sửa của note đó được duyệt và xuất bản.</span>${canMerge(l.disc) ? h`<button class="btn sm" type="button" data-act="merge-cancel" data-id="${l.id}">Bỏ gộp</button>` : ''}`}</div>` : ''}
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
    <div class="row" style="justify-content:space-between;align-items:baseline"><p class="sec">3 · Bản vào harness (tiếng Anh)</p>${locked ? '' : h`<button class="quiet-act" type="button" data-act="l-prompt">Chép prompt dịch</button>`}</div>
    <label><span class="help">Một câu, bắt đầu bằng "When …". Bấm "Chép prompt dịch", dán vào AI của bạn, dán kết quả vào đây rồi đọc lại.</span><textarea data-l="en" rows="4" placeholder="When …">${l.en || ''}</textarea></label>
  </fieldset>
  <div class="detail">${commentsHtml('lesson', l.id)}</div>`;
}
// A lesson written from a ticket or from a run's work shows where it came from, as context only: the lesson itself
// must stay general.
const KEEP_GENERAL = 'Đây là chuyện xảy ra ở một bài cụ thể. Viết thành quy tắc chung cho mọi bài cùng loại: không tên bài, không số hay tên riêng trong đề. Bộ kiểm rò rỉ vẫn chạy.';
function ticketBanner(l) {
  const tk = l.ticket && S.d.state.tickets.find((t) => t.id === l.ticket);
  if (!tk) return '';
  return h`<div class="note-info stack" style="gap:6px"><b>Viết từ phiếu ${tk.id}: ${tk.title}</b>
    ${tk.excerpt ? h`<pre class="log">${tk.excerpt}</pre>` : ''}
    <span class="small">${KEEP_GENERAL}</span>
    ${tk.trace ? h`<a class="small" href="#/luot/${tk.trace}?f=${tk.key || ''}">Mở lượt chạy và cờ gốc</a>` : ''}
    ${tk.work ? h`<a class="small" href="${workHref(tk.work, tk.task)}">Mở bài làm của lượt đó</a>` : ''}</div>`;
}
function workBanner(l) {
  if (!l.source?.work || l.ticket) return '';
  return h`<div class="note-info stack" style="gap:6px"><b>Viết từ bài làm${l.source.task ? ` của ${l.source.task}` : ' của một lượt chạy'}</b>
    <span class="small">${KEEP_GENERAL}</span>
    <a class="small" href="${workHref(l.source.work, l.source.task)}">Mở lại bài làm đó</a></div>`;
}
function readLessonForm() {
  const l = S.lesson;
  if (!l) return;
  for (const el of document.querySelectorAll('[data-l]')) {
    const k = el.dataset.l;
    if (k === 'src') {
      const from = l.source?.work ? { work: l.source.work, task: l.source.task || '' } : {}; // the run the lesson came from stays with it
      l.source = el.value === 'own' ? { own: true, where: l.source?.where || '', ...from } : { file: el.value, where: l.source?.where || '', ...from };
    } else if (k === 'where') l.source = { ...(l.source || { own: true }), where: el.value };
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
  const l = S.lesson;
  const sim = await api('/api/similar', { text: [l.en, l.khi, l.lam, l.kiem].join('\n'), self: l.id ? { type: 'lesson', id: l.id } : null }).catch(() => ({ similar: [] }));
  if (S.lesson !== l) return;
  el.innerHTML = h`<div class="pane-h"><h3>Vòng đời</h3></div><div class="detail">${nextStep({ type: 'lesson', id: l.id, by: l.by || S.as, status: l.status, review: l.review, ticket: l.ticket, mergeInto: l.mergeInto, mergedIn: l.mergedIn, live: l.live }, bad)}</div>
    <div class="pane-h"><h3>Kiểm</h3></div><div class="detail">${issuesHtml(c.issues)}
    <div class="stack" style="gap:4px"><span class="small"><b>${c.file}</b> · ${c.used + c.words}/${c.limit} chữ (bài này ${c.words})</span>${meter(c.used + c.words, c.limit)}
      ${c.used + c.words >= MERGE_AT * c.limit ? h`<p class="small tag-warn">File bài học sắp đầy. Gộp các bài học đã chạy ổn vào note của ngành để có chỗ viết tiếp.</p>
        ${canMerge(l.disc) ? h`<button class="btn" data-act="merge-open" data-disc="${l.disc}">Gộp bài học vào note</button>` : h`<p class="small muted">Báo ${who(OWNER_OF[l.disc])} (người giữ ngành) gộp.</p>`}` : ''}</div>
    <div class="stack" style="gap:4px"><span class="small"><b>Dòng sẽ vào harness</b></span><div class="catline">- ${l.en || '(chưa có bản tiếng Anh)'}</div>
    <p class="small muted">Harness đẩy file bài học của một ngành vào prompt cùng note ngành đó, mỗi khi đề thuộc ngành đó (sau sửa đổi số 1 của Phương).</p></div>
    <div class="stack" style="gap:4px"><span class="small"><b>Mục gần giống</b> · tránh viết trùng hay mâu thuẫn</span>${similarHtml(sim.similar)}</div></div>`.s;
}
async function autosaveLesson() {
  readLessonForm();
  const l = S.lesson;
  if (!l || ['cho_duyet', 'da_duyet', 'da_gop'].includes(l.status) || (l.status === 'trong_harness' && l.mergeInto) || !String(l.khi || l.topic || '').trim()) return;
  if (l.id && l.by && l.by !== S.as && S.as !== 'chau') return; // read-only for others (the server refuses too)
  const before = l.status;
  const ss = $('#save-state'); if (ss) ss.textContent = 'Đang lưu…';
  const r = await api('/api/lesson', { lesson: l });
  const isNew = !l.id;
  Object.assign(S.lesson, { id: r.lesson.id, by: r.lesson.by, status: r.lesson.status, updatedAt: r.lesson.updatedAt, live: r.lesson.live });
  if (before !== r.lesson.status) { later('check', lessonChecks, 50); toast('Đã mở bản sửa: harness vẫn dùng bản cũ tới khi bản sửa được xuất bản'); }
  const list = S.d.state.lessons; const i = list.findIndex((x) => x.id === r.lesson.id);
  if (i >= 0) list[i] = r.lesson; else list.unshift(r.lesson);
  if (isNew) history.replaceState(null, '', `#/bai-hoc/${r.lesson.id}`);
  // The server linked the ticket and moved it to "đang sửa": mirror that here without repainting the form being typed in.
  const tk = isNew && r.lesson.ticket && S.d.state.tickets.find((t) => t.id === r.lesson.ticket);
  if (tk) { tk.links = [...(tk.links || []), { type: 'lesson', id: r.lesson.id }]; if (tk.status === 'mo') tk.status = 'dang_sua'; later('check', lessonChecks, 50); }
  if ($('#save-state')) $('#save-state').textContent = `Đã lưu lúc ${hhmm(r.lesson.updatedAt)}`;
  const ul = $('#lesson-list'); if (ul) ul.innerHTML = lessonList().s;
}
function lessonRows() {
  const f = S.lessonFilter; const q = f.q.toLowerCase().trim();
  return S.d.state.lessons.filter((l) => (!f.disc || l.disc === f.disc) && (!f.status || l.status === f.status) && (!f.mine || l.by === S.as)
    && (!q || [l.topic, l.khi, l.lam, l.kiem, l.en].join(' ').toLowerCase().includes(q)));
}
function lessonList() {
  const list = lessonRows();
  const c = $('#lesson-count'); if (c) c.textContent = `${list.length}/${S.d.state.lessons.length}`;
  if (!list.length) return h`<li class="small muted" style="padding:8px">Không có bài học nào khớp bộ lọc.</li>`;
  return h`${list.map((l) => h`<li><a class="lrow flat" href="#/bai-hoc/${l.id}" ${S.lesson?.id === l.id ? raw('aria-current="true"') : ''}>
    <div><div>${lessonTitle(l)}</div><div class="sub">${DISC[l.disc]} · ${PEOPLE[l.by]?.name || l.by}${l.seed ? ' · mẫu' : ''}${l.mergeInto && l.status !== 'da_gop' ? ` · chờ gộp vào ${l.mergeInto}` : ''}</div></div>${st(l.status)}</a></li>`)}`;
}
function viewLessons(id, query) {
  const d = S.d; const q = new URLSearchParams(query);
  if (id === 'moi' && (!S.lesson || S.lesson.id || S.lessonKey !== location.hash)) {
    const f = q.get('file') && d.state.files.find((x) => x.id === q.get('file'));
    const tk = q.get('ticket') && d.state.tickets.find((x) => x.id === q.get('ticket'));
    // ?work=<lượt>: "Viết bài học từ lượt này" in the work panel. The lesson remembers the run it came from.
    const wk = /^[\w-]{3,80}$/.test(q.get('work') || '') ? q.get('work') : '';
    const wkTask = wk && d.tasks.some((x) => x.id === q.get('bai')) ? q.get('bai') : '';
    S.lesson = { tpl: tk ? 'bay' : 'quy_trinh', disc: (DISC[q.get('disc')] && q.get('disc')) || tk?.disc || f?.disc || PEOPLE[S.as].discs[0],
      source: f ? { file: f.id, where: '' } : wk ? { own: true, where: `Soát bài làm${wkTask ? ` ${wkTask}` : ' của một lượt chạy'}`, work: wk, task: wkTask } : { own: true, where: '' },
      topic: f?.topic || '', ticket: tk?.id };
    S.lessonKey = location.hash;
  } else if (id && id !== 'moi') {
    const fresh = d.state.lessons.find((x) => x.id === id) || null;
    if (S.lesson?.id !== id) S.lesson = structuredClone(fresh);
    else if (fresh) Object.assign(S.lesson, { status: fresh.status, review: fresh.review, updatedAt: fresh.updatedAt, mergeInto: fresh.mergeInto, mergedIn: fresh.mergedIn, live: fresh.live, ticket: fresh.ticket });
  } else if (!id) S.lesson = null;
  setTimeout(lessonChecks, 0);
  const mergeable = Object.keys(DISC).some((k) => canMerge(k));
  return h`<div class="ph"><div><h1 tabindex="-1">Bài học</h1><p>Một quy tắc nhỏ: khi gặp dấu hiệu gì, làm gì, kiểm thế nào. Viết tiếng Việt; bản tiếng Anh là bản vào harness. Tự lưu khi gõ.</p></div>
    <div class="row">${mergeable ? h`<button class="btn" data-act="merge-open" data-disc="${S.lesson?.disc || ''}">Gộp vào note</button>` : ''}<a class="btn primary" href="#/bai-hoc/moi">Bài học mới</a></div></div>
  <div class="three">
    <aside class="pane sticky"><div class="pane-h"><h3>Bài học · <span id="lesson-count">${lessonRows().length}/${d.state.lessons.length}</span></h3></div>
      <div class="filters col"><input type="search" data-lfilter="q" value="${S.lessonFilter.q}" placeholder="Tìm trong bài học" aria-label="Tìm bài học">
        <div class="row"><select data-lfilter="disc" aria-label="Lọc theo ngành"><option value="">Mọi ngành</option>${opt(DISC, S.lessonFilter.disc)}</select>
        <select data-lfilter="status" aria-label="Lọc theo trạng thái"><option value="">Mọi trạng thái</option>${opt(STATUS, S.lessonFilter.status)}</select></div>
        <label class="row small"><input type="checkbox" data-lfilter="mine" ${S.lessonFilter.mine ? 'checked' : ''}> Của tôi</label></div>
      <ul class="nlist" id="lesson-list">${lessonList()}</ul></aside>
    <section class="pane">${S.lesson ? lessonForm() : h`<div class="empty" style="margin:16px"><p>Chọn một bài học ở cột trái, hoặc viết bài học mới.</p><a class="btn" href="#/bai-hoc/moi" style="margin-top:8px">Bài học mới</a></div>`}</section>
    <aside class="pane sticky" id="checks">${S.lesson ? h`<div class="pane-h"><h3>Vòng đời</h3></div><div class="detail">${lifecycle(S.lesson.status)}<p class="small muted">Đang kiểm…</p></div>` : h`<div class="pane-h"><h3>Vòng đời</h3></div><p class="detail small muted">Mở một bài học để xem bước tiếp theo.</p>`}</aside>
  </div>`;
}

// ---------- page 4: skill notes (read-only library; all edits go through conflict-free Đơn sửa) ----------
async function openNote(name) {
  const r = await api(`/api/note/${name}`);
  S.note = name; S.noteText = r.text; S.noteCur = r.current; S.noteTab = S.noteOpenTab || 'preview'; S.noteOpenTab = null; S.noteSaved = r.draft?.at || null;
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
  const el = $('#checks');
  if (!el) return;
  const bad = c.issues.filter((i) => i.level === 'bad').length;
  const n = S.d.notes.find((x) => x.name === S.note);
  const name = S.note;
  if (S.note !== name) return;
  const used = S.d.runs.filter((r) => r.pushed.includes(name)).length;
  const opened = S.d.runs.filter((r) => r.opened.includes(name)).length;
  el.innerHTML = h`${n?.draft ? h`<div class="pane-h"><h3>Bản nháp cũ</h3></div><div class="detail">${nextStep(noteItem(), bad)}</div>` : ''}
    <div class="pane-h"><h3>Tình trạng &amp; sử dụng</h3></div><div class="detail">
      <div class="stack" style="gap:4px"><span class="small"><b>Ngân sách chữ</b> · ${c.words}/${c.limit}</span>${meter(c.words, c.limit)}</div>
      <div class="stack" style="gap:4px"><span class="small"><b>Agent đã dùng note này</b></span>
        <p class="small">${S.d.runs.length} lượt có log: đẩy sẵn ở ${used} lượt, agent tự mở ở ${opened} lượt. <a href="#/agent?tab=danh-muc">Xem danh mục</a></p></div>
      <div class="stack" style="gap:4px"><span class="small"><b>Dòng danh mục agent thấy</b></span><div class="catline">${c.catalog}</div></div>
      <div class="stack" style="gap:4px"><span class="small"><b>Kiểm của máy</b></span>${issuesHtml(c.issues)}</div></div>`.s;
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
  let center = h`<div class="empty" style="margin:16px"><p>Chọn một note ở cột trái để đọc và xem mức sử dụng. Mọi đề xuất sửa hoặc thêm note mới đều đi qua <b>Đơn sửa</b> để không đè bài nhau.</p></div>`;
  if (S.note) {
    const df = diff(S.noteCur, S.noteText);
    const hasLegacyDraft = !!n?.draft && S.noteText !== S.noteCur;
    const activeTab = S.noteTab === 'diff' && hasLegacyDraft ? 'diff' : S.noteTab === 'raw' ? 'raw' : 'preview';
    const tabs = [['preview', 'Xem trước'], ['raw', 'Mã nguồn'], ...(hasLegacyDraft ? [['diff', `So sánh nháp cũ · ${df.changed}`]] : [])];
    const body = activeTab === 'raw' ? h`<pre class="log" style="white-space:pre-wrap;word-break:break-word">${S.noteText}</pre>`
      : activeTab === 'diff' ? h`<pre class="diff">${raw(df.html)}</pre>`
      : h`<div class="preview">${raw(md(S.noteText))}</div>`;
    const openProps = (S.d.state.proposals || []).filter((p) => p.targetType === 'note' && p.targetId === S.note && ['nhap', 'dang_thu', 'cho_duyet', 'tra_lai'].includes(p.status));
    center = h`<div class="pane-h"><div class="row"><h3 class="mono">${S.note}.md</h3><span class="small muted">${n ? `${n.words}/${n.limit} chữ` : ''}</span></div>
        <button class="btn sm primary" data-act="prop-new" data-type="note" data-target="${S.note}">Tạo đơn sửa</button></div>
      ${openProps.length ? h`<div class="note-info">Đang có <b>${openProps.length} đơn sửa mở</b> cho note này: ${openProps.map((p) => h`<a href="#/don/${p.id}">${p.id} · ${who(p.by)} (${STATUS[p.status]})</a>`).reduce((a, b) => [...a, ' · ', b], []).slice(1)}.</div>` : ''}
      ${hasLegacyDraft ? h`<div class="note-info">Đang hiển thị bản nháp cũ (${STATUS[n.draft.status].toLowerCase()}) — bạn có thể xem diff hoặc tạo Đơn sửa mới.</div>` : ''}
      <div class="tabs" role="tablist">${tabs.map(([k, l]) => h`<button role="tab" data-ntab="${k}" aria-selected="${activeTab === k}">${l}</button>`)}</div>
      <div class="tabbody">${body}</div>
      <div class="detail">${commentsHtml('note', S.note)}</div>`;
    setTimeout(noteChecks, 0);
  }
  return h`<div class="ph"><div><h1 tabindex="-1">Skill</h1><p>Thư viện note tiếng Anh harness dùng. Chọn note để đọc; bấm <b>Tạo đơn sửa</b> để đề xuất thay đổi riêng mà không đè bài nhau.</p></div>
    <button class="btn" data-act="prop-new" data-type="new_note">+ Note mới</button></div>
  <div class="three">
    <aside class="pane sticky"><div class="pane-h"><h3>Note · ${S.d.notes.length}</h3><label class="row small"><input type="checkbox" data-act="n-mine" ${S.noteMine ? 'checked' : ''}> Tôi giữ</label></div>
      <div style="padding:8px 8px 0"><input type="search" data-nfilter value="${S.noteFilter}" placeholder="Tìm note" aria-label="Tìm note"></div>
      <ul class="nlist" id="note-list">${noteList()}</ul></aside>
    <section class="pane">${center}</section>
    <aside class="pane sticky" id="checks"><div class="pane-h"><h3>Tình trạng &amp; sử dụng</h3></div><p class="detail small muted">${S.note ? 'Đang kiểm…' : 'Mở một note để xem ngân sách và mức sử dụng.'}</p></aside>
  </div>`;
}
// Hỏi thử stays copy-paste (Châu, 2026-12-07): the web builds the prompt, the member pastes the AI's answer back,
// and the KẾT LUẬN line becomes test evidence on the item.
const parseVerdict = (t) => { const m = String(t).match(/KẾT LUẬN\s*[:：]?\s*\**\s*(có ích|không rõ|có hại)/i); return m ? { 'có ích': 'co_ich', 'không rõ': 'khong_ro', 'có hại': 'co_hai' }[m[1].toLowerCase()] : ''; };
function askDialog(type, id) {
  const x = itemOf(type, id);
  const go = (text) => {
    const build = (q) => `Bạn là một AI agent làm bài kỹ thuật ngành ${DISC[x.disc]} (đề là tài liệu dự án thật, phải nộp file và tin nhắn kết luận).
Câu hỏi thử: ${q.trim() || '«một câu hỏi kiểu bài của ngành mà kiến thức dưới đây giúp trả lời đúng hơn»'}

Trả lời câu hỏi 2 lần.
LẦN 1: chỉ dùng hiểu biết sẵn có.
LẦN 2: dùng thêm ghi chú sau (kiến thức đội đang định đưa vào harness):
"""
${text}
"""
Sau đó so sánh: ghi chú có làm câu trả lời đúng hơn, an toàn hơn hay đầy đủ hơn không; câu nào trong ghi chú mơ hồ hay dễ hiểu sai; ghi chú có câu nào không áp dụng được cho mọi bài cùng loại không.
Không dùng kết quả chấm điểm hay đáp án. Chỗ không chắc thì ghi "không chắc".
TRẢ LỜI: LẦN 1 · LẦN 2 · KHÁC BIỆT · CHỖ MƠ HỒ · KẾT LUẬN: có ích | không rõ | có hại`;
    const dlg = openDialog(`Hỏi thử · ${x.title}`, h`<ol class="small muted" style="margin:0;padding-left:18px"><li>Viết một câu hỏi kiểu bài của ngành mà kiến thức này giúp trả lời đúng hơn (không chép đề).</li><li>Chép prompt sang AI của bạn (Claude, Gemini…).</li><li>Dán câu trả lời vào ô cuối rồi bấm Lưu kết quả. Web đọc dòng KẾT LUẬN.</li></ol>
      <label class="f">1 · Câu hỏi thử<input data-q placeholder="Ví dụ: bảng khả năng mang dòng lập ở 30 °C, môi trường 45 °C thì chọn dây thế nào?"></label>
      <label class="f">2 · Prompt sẽ chép<textarea class="code" style="min-height:24vh" readonly data-p aria-label="Prompt hỏi thử">${build('')}</textarea></label>
      <label class="f">3 · Câu trả lời của AI<textarea rows="6" data-a placeholder="Dán toàn bộ câu trả lời vào đây"></textarea><span class="help" data-v>Chưa thấy dòng KẾT LUẬN.</span></label>
      <label class="f">Kết luận<select data-vsel><option value="">Chọn khi web không đọc được</option><option value="co_ich">Có ích</option><option value="khong_ro">Không rõ</option><option value="co_hai">Có hại</option></select></label>
      <p class="small muted">AI của bạn không phải Neon, nên đây chỉ là thử nhanh. Kết luận "có hại" hay "không rõ": sửa lại trước khi gửi duyệt. Muốn chắc thì xin chạy thử.</p>`,
    h`<span class="small tag-bad" data-msg></span><button class="btn" data-copy>Chép prompt</button><button class="btn primary" data-save>Lưu kết quả</button>`);
    const q = dlg.querySelector('[data-q]'); const p = dlg.querySelector('[data-p]'); const a = dlg.querySelector('[data-a]'); const vsel = dlg.querySelector('[data-vsel]');
    q.oninput = () => { p.value = build(q.value); };
    a.oninput = () => { const v = parseVerdict(a.value); if (v) vsel.value = v; dlg.querySelector('[data-v]').textContent = v ? `Đọc được KẾT LUẬN: ${VERDICT[v]}.` : 'Chưa thấy dòng KẾT LUẬN.'; };
    dlg.querySelector('[data-copy]').onclick = () => copy(build(q.value));
    dlg.querySelector('[data-save]').onclick = async () => {
      const msg = dlg.querySelector('[data-msg]');
      if (!a.value.trim()) { msg.textContent = 'Dán câu trả lời của AI trước.'; a.focus(); return; }
      if (!vsel.value) { msg.textContent = 'Chọn kết luận.'; vsel.focus(); return; }
      try {
        await api('/api/test', { type, id, kind: 'hoi_thu', verdict: vsel.value, question: q.value, answer: a.value, summary: q.value ? `Hỏi: ${q.value.slice(0, 160)}` : '' });
        dlg.close(); toast(`Đã lưu bằng chứng hỏi thử: ${VERDICT[vsel.value]}`); await refresh();
      } catch (err) { msg.textContent = err.message; }
    };
  };
  if (type === 'note') api(`/api/note/${id}`).then((r) => go(r.text));
  else if (type === 'proposal') api(`/api/proposal/${id}`).then((r) => {
    const p = r.proposal;
    const ev = r.eval;
    if (p.targetType === 'note') go(ev.merge.status === 'conflict' ? p.afterText : ev.merge.merged);
    else { const f = ev.merge.status === 'conflict' ? p.afterFields : ev.merge.merged; go(f?.en || [f?.khi, f?.lam, f?.kiem].filter(Boolean).join(' · ')); }
  });
  else go(x.text || '');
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
async function reviewDialog(type, id) {
  const x = itemOf(type, id);
  const tk = x.ticket && S.d.state.tickets.find((t) => t.id === x.ticket);
  const tried = testsOf(type, id).length;
  let content; let chk; let blockedMsg = '';
  if (type === 'proposal') {
    const res = await api(`/api/proposal/${id}`);
    const p = res.proposal; const ev = res.eval;
    chk = ev.check;
    const hasConflict = ev.merge.status === 'conflict';
    const isNoop = ev.merge.status === 'noop';
    if (hasConflict) blockedMsg = `Có ${ev.merge.conflicts.length} đoạn xung đột với bản vừa duyệt: mở màn hình xử lý xung đột hoặc trả lại người viết.`;
    else if (isNoop) blockedMsg = 'Đơn không còn thay đổi nào so với bản hiện tại.';
    const targetLabel = p.targetType === 'note' ? `${p.targetId}.md` : `Bài học ${p.targetId}`;
    content = h`<dl class="kv"><dt>File sửa</dt><dd class="mono">${targetLabel} · <a href="#/don/${p.id}" data-close>Mở đơn ${p.id}</a></dd>
        <dt>Người gửi</dt><dd>${who(p.by)} · ${ago(p.at)}</dd>
        <dt>Lý do</dt><dd>${p.reason || '—'}</dd></dl>
      ${ev.otherOpen.length ? h`<p class="prop-bar">Cùng sửa ${targetLabel} với ${ev.otherOpen.length} đơn khác (${ev.otherOpen.map((o) => `${o.id} · ${who(o.by)}`).join(', ')}).</p>` : ''}
      ${hasConflict ? h`<div class="prop-bar bad"><span><b>Xung đột (${ev.merge.conflicts.length} chỗ):</b> không thể nhận trực tiếp.</span><a class="btn sm" href="#/don/${p.id}?tab=xung-dot" data-close>Xử lý xung đột</a></div>`
        : ev.drifted && ev.merge.autoMerged ? h`<div class="prop-bar ok"><span><b>Đã tự ghép sạch 3 chiều:</b> bản gốc vừa đổi bởi đơn khác nhưng không đụng dòng. Diff dưới đây là thay đổi thực tế sẽ áp dụng.</span></div>` : ''}
      <span class="small"><b>So sánh Trước ↔ Sau</b>${p.targetType === 'note' ? ` · ${chk.words}/${chk.limit} chữ` : ''}</span>
      <div class="review-diff">${p.targetType === 'note' ? hunksHtml(hasConflict ? ev.origDiff : ev.effectiveDiff) : fieldDiffHtml(hasConflict ? ev.changedFields : ev.effectiveChanges)}</div>`;
  } else if (type === 'lesson') {
    const l = S.d.state.lessons.find((y) => y.id === id);
    const src = l.source?.file ? (S.d.state.files.find((f) => f.id === l.source.file)?.name || l.source.file) : 'Kinh nghiệm của người viết';
    chk = await api('/api/check', { kind: 'lesson', lesson: l });
    content = h`<dl class="kv"><dt>Ngành · mẫu</dt><dd>${DISC[l.disc]} · ${TPL[l.tpl]?.[0] || ''}</dd><dt>Khi</dt><dd>${l.khi}</dd><dt>Làm</dt><dd>${l.lam}</dd>
        <dt>Kiểm</dt><dd>${l.kiem}</dd><dt>Vì sao</dt><dd>${l.visao || '—'}</dd><dt>Nguồn</dt><dd>${src}${l.source?.where ? ` · ${l.source.where}` : ''}</dd></dl>
      <span class="small"><b>Bản vào harness (${chk.file}, ${chk.used + chk.words}/${chk.limit} chữ)</b></span><div class="catline">- ${l.en}</div>
      ${l.live ? h`<span class="small"><b>So với bản đang trong harness</b></span><pre class="diff">${raw(diff(`- ${lessonLine(l.live)}`, `- ${lessonLine(l)}`).html)}</pre>` : ''}`;
  } else if (type === 'note') {
    const r = await api(`/api/note/${id}`);
    const df = diff(r.current, r.text);
    chk = await api('/api/check', { kind: 'note', name: id, text: r.text });
    content = h`<p class="small"><b>${id}.md</b> · ${chk.words}/${chk.limit} chữ · ${r.current ? `${df.changed} dòng đổi so với bản đang dùng` : 'note mới'} · <a href="#/skill/${id}" data-close>Mở note</a></p>
      <pre class="diff review-diff">${raw(r.current ? (df.html || '(không có dòng đổi)') : esc(r.text))}</pre>`;
  } else {
    const f = S.d.state.files.find((y) => y.id === id);
    chk = await api('/api/check', { kind: 'file', id });
    content = h`<dl class="kv"><dt>Tệp</dt><dd class="mono">${f.name} · ${Math.max(1, Math.round(f.size / 1024))} KB</dd><dt>Ngành · loại</dt><dd>${DISC[f.disc]} · ${KIND[f.kind]}</dd>
      <dt>Bản quyền</dt><dd>${LICENSE[f.license]}</dd><dt>Use when</dt><dd>${f.use || '—'}</dd></dl><a href="/api/file/${f.id}" target="_blank" rel="noopener">Mở tệp</a>`;
  }
  const bad = chk.issues.filter((i) => i.level === 'bad');
  const cannotAccept = bad.length > 0 || !!blockedMsg;
  const dlg = openDialog(`Duyệt · ${x.title}`, h`${content}
    <div class="stack" style="gap:6px"><span class="small"><b>Kiểm của máy</b></span>${issuesHtml(chk.issues)}</div>
    ${tk ? h`<p class="small">Sửa cho phiếu <a href="#/phieu?p=${tk.id}" data-close>${tk.id}: ${tk.title}</a>${tk.task ? ` · bài ${tk.task}` : ''}</p>` : ''}
    <div class="stack" style="gap:6px"><span class="small"><b>Bằng chứng thử · ${tried}</b></span>${evidenceHtml(type, id, true)}</div>
    <fieldset class="checks5"><legend class="small"><b>Kiểm 5 điều</b> (đủ 5 mới nhận được)</legend>${CHECKS5.map((c, i) => h`<label><input type="checkbox" data-c="${i}" ${i === 4 && tried ? 'checked' : ''}> ${c}</label>`)}</fieldset>
    <label class="f">Nhận xét<textarea rows="3" data-comment placeholder="Bắt buộc khi trả lại: nói rõ cần sửa gì"></textarea></label>`,
  h`<span class="small tag-bad" data-msg>${blockedMsg || (bad.length ? `Còn ${bad.length} lỗi đỏ: chỉ trả lại được.` : '')}</span><button class="btn" data-ret>Trả lại</button><button class="btn primary" data-acc ${cannotAccept ? 'disabled' : ''}>${type === 'proposal' ? 'Nhận & áp dụng' : 'Nhận'}</button>`);
  dlg.onclick = async (e) => {
    const b = e.target.closest('button, a'); if (!b) return;
    if (b.tagName === 'A') { if (b.matches('[data-close]')) dlg.close(); return; }
    if (b.matches('[data-close]')) return;
    const comment = dlg.querySelector('[data-comment]').value.trim();
    const checks = [...dlg.querySelectorAll('[data-c]')].map((c) => c.checked);
    const msg = dlg.querySelector('[data-msg]');
    try {
      if (b.matches('[data-ret]')) { if (!comment) { msg.textContent = 'Ghi nhận xét khi trả lại.'; dlg.querySelector('[data-comment]').focus(); return; } await api('/api/status', { type, id, status: 'tra_lai', review: { comment, checks } }); toast('Đã trả lại kèm nhận xét'); }
      else if (b.matches('[data-acc]')) { if (checks.some((c) => !c)) { msg.textContent = 'Chưa đánh đủ 5 điều.'; return; } await api('/api/status', { type, id, status: 'da_duyet', review: { comment, checks } }); toast('Đã nhận: vào harness ở lần xuất bản tới'); }
      else return;
    } catch (err) { msg.textContent = err.message; return; }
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
    } else if (type === 'proposal') {
      flushLater(['prop-save']);
      const res = await api(`/api/proposal/${id}`);
      if (res.eval.merge.status === 'conflict') return toast('Đơn đang có xung đột: xử lý xung đột trước khi gửi thử', 'bad');
      if (res.eval.check.issues.some((i) => i.level === 'bad')) return toast('Còn lỗi đỏ: sửa trước khi gửi thử', 'bad');
      await api('/api/status', { type, id, status: 'dang_thu' });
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
  if (action === 'back') {
    await api('/api/status', { type, id, status: 'nhap' });
    toast('Đã rút về nháp: sửa xong thì gửi thử lại');
    return refresh();
  }
  if (action === 'del') return deleteDialog(type, id);
}
// Delete a draft (or drop an edit of a lesson in harness): always confirmed, says what happens and that it cannot be undone.
function deleteDialog(type, id) {
  const x = type === 'file' ? { title: S.d.state.files.find((f) => f.id === id)?.name } : itemOf(type, id) || { title: id };
  const live = type === 'lesson' && S.d.state.lessons.find((l) => l.id === id)?.live;
  const what = live ? 'Bỏ bản sửa này và quay về bản đang trong harness. Phần đã sửa mất hẳn.'
    : type === 'proposal' ? 'Xóa đơn sửa này (bản gốc của file giữ nguyên; bài học chờ gộp gắn với đơn này sẽ tự bỏ cờ gộp). Không lấy lại được.'
      : type === 'note' ? 'Xóa bản nháp này. Note đang dùng trong harness (nếu có) giữ nguyên. Không lấy lại được bản nháp.'
        : type === 'file' ? 'Xóa tệp khỏi kho tài liệu. Không lấy lại được.' : 'Xóa bài học này cùng bằng chứng thử của nó. Không lấy lại được.';
  const dlg = openDialog(live ? 'Bỏ bản sửa?' : 'Xóa?', h`<p><b>${x.title}</b></p><p>${what}</p>`,
    h`<span class="small tag-bad" data-msg></span><button class="btn primary" data-yes>${live ? 'Bỏ bản sửa' : 'Xóa hẳn'}</button>`);
  dlg.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || !b.matches('[data-yes]')) return;
    try {
      const r = await api('/api/delete', { type, id });
      dlg.close();
      toast(r.reverted ? 'Đã bỏ bản sửa: bài học quay về bản trong harness' : 'Đã xóa');
      if (!r.reverted && type === 'lesson') { S.lesson = null; location.hash = '#/bai-hoc'; }
      if (type === 'proposal') { S.propView.id = ''; location.hash = '#/don'; }
      if (type === 'note') S.note = null;
      if (r.reverted && S.lesson?.id === id) S.lesson = null;
      await refresh();
    } catch (err) { dlg.querySelector('[data-msg]').textContent = err.message; }
  };
}

// ---------- shell ----------
// Four stages (Châu, 2026-12-17): 01 the overview (my desk, the team board, the documents by discipline); 02 the 29
// dev tasks (run, read, score, compare); 03 make things better (a ticket, then a proposal Châu approves); 04 the harness
// (one group per member, compared with Châu's) and Run Insights.
// Each page has an area colour (skill frontend-vip-chuyen-nghiep): nav tile, current item and hero share it.
const NAV = [['01', 'Tổng quan', [['ban', 'Bàn của tôi'], ['kanban', 'Bảng việc'], ['tai-lieu', 'Tài liệu']]],
  ['02', '29 bài dev', [['luot', '29 bài dev'], ['bang-diem', 'Bảng điểm & So sánh']]],
  ['03', 'Cải tiến', [['phieu', 'Phiếu lỗi'], ['don', 'Đơn & Duyệt']]],
  ['04', 'Harness', [['harness', 'GitHub & PRs'], ['run-insights', 'Run Insights']]]];
// Pages with no menu entry and no palette entry since 2026-12-16. Their addresses still open (old links, old data), in
// the stage they used to sit in; nothing on the menu points to them.
const OFF_MENU = [['03', 'Cải tiến', [['bai-hoc', 'Bài học'], ['skill', 'Skill']]], ['04', 'Harness', [['agent', 'Agent thấy gì']]]];
const AREA = { ban: 'yellow', kanban: 'mint', harness: 'steel', luot: 'blue', 'bang-diem': 'lilac', phieu: 'coral', agent: 'cyan', 'tai-lieu': 'orange', 'bai-hoc': 'acid', skill: 'tan', don: 'rose' };
const PAGES = [...NAV, ...OFF_MENU].flatMap(([no, grp, list]) => list.map(([k, label]) => ({ k, label, grp, no })));
const inMenu = (k) => NAV.some(([, , list]) => list.some(([x]) => x === k));
// Short names of the four stages for the bottom tab bar of a phone (the full name is the tab's aria-label).
const TAB_LABEL = ['Tổng quan', '29 bài', 'Cải tiến', 'Harness'];
const MORE_ICON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
// "02 · 29 bài dev": the stage a page sits in, said once (a page named like its stage does not repeat the name).
const stageOf = (pg) => (pg.label === pg.grp ? `${pg.no} · ${pg.grp}` : `${pg.no} · ${pg.grp} · ${pg.label}`);
// A task dossier (#/bai/<task>) belongs to 29 bài dev; old pages (#/do, #/thu) to where they moved.
const ACTIVE_OF = { bai: 'luot', do: 'bang-diem', thu: 'don', 'run-insights': 'harness' };
const routeOf = () => {
  const [path, query] = (location.hash || '#/ban').split('?');
  const parts = path.split('/');
  const page = parts[1] || 'ban';
  if (page === 'run-insights') return { page: 'harness', sub: '', query: 'tab=run-insights', active: 'harness', part: 'run-insights' };
  const active = ACTIVE_OF[page] || (AREA[page] ? page : 'ban');
  // part: the sub-page shown (routes.js, SUBNAV), null when the page has none or a detail view is open.
  return { page, sub: parts[2] || '', query: query || '', active, part: page === active ? subOf(page, parts[2] || '', query || '') : null };
};
setRender(render);
setNavPainter(() => paintNav());
setFlowRunner((spec) => flow(spec));
// Live numbers for the nav, the hero facts and the status bar.
function counts() {
  const st = S.d.state;
  const props = st.proposals || [];
  const pm = S.d.proposalMeta || {};
  const items = allItems();
  const chau = S.as === 'chau';
  const kb = st.kanban || [];
  const openTickets = st.tickets.filter((t) => t.status !== 'dong');
  return {
    waiting: items.filter((x) => x.status === 'cho_duyet').length,
    badge: {
      don: chau
        ? items.filter((x) => x.status === 'cho_duyet').length + props.filter((p) => p.status !== 'cho_duyet' && pm[p.id]?.mergeStatus === 'conflict').length
        : items.filter((x) => x.by === S.as && ['dang_thu', 'tra_lai'].includes(x.status)).length
          + props.filter((p) => p.by === S.as && !['dang_thu', 'tra_lai'].includes(p.status) && pm[p.id]?.mergeStatus === 'conflict').length,
      kanban: kb.filter((k) => k.owner === S.as && k.col !== 'done').length,
      phieu: st.tickets.filter((t) => t.owner === S.as && ['mo', 'dang_sua'].includes(t.status)).length,
      ban: unreadMentions().length,
    },
    total: { kanban: kb.filter((k) => k.col !== 'done').length, luot: (S.d.tasks || []).length, phieu: openTickets.length, agent: (S.d.tasks || []).length,
      'tai-lieu': (st.files || []).length, 'bai-hoc': (st.lessons || []).length, skill: (S.d.notes || []).length,
      don: props.filter((p) => !['trong_harness', 'da_gop'].includes(p.status)).length, 'run-insights': (S.d.runs || []).length },
    runs: (S.d.runs || []).length,
    kbDoing: kb.filter((k) => k.col === 'doing').length,
    checkLater: openTickets.filter((t) => t.status === 'cho_do').length,
    inHarness: (st.lessons || []).filter((l) => l.status === 'trong_harness').length,
    mine: items.filter((x) => x.by === S.as && !['trong_harness', 'da_gop'].includes(x.status)).length,
  };
}
// The nav alone, so a badge (mentions, reviews, tickets, kanban) can change without repainting the page.
// A badge (my work waiting) wins over the plain total on the same row.
function paintNav() {
  if (!S.d) return;
  const { active, sub, part } = routeOf();
  const c = counts();
  // An engineer's first sub-page of "29 bài dev" lists their own tasks.
  const partLabel = (k, key, label) => (k === 'luot' && key === '' && PEOPLE[S.as]?.role === 'eng' ? 'Bài của tôi' : k === 'harness' && key === '' ? 'GitHub & PRs' : label);
  const navHref = (k) => (k === 'run-insights' ? subHref('harness', 'run-insights') : `#/${k}`);
  const navIcon = (k) => icon(k === 'run-insights' ? 'do' : k);
  const isNavActive = (k) => (k === 'run-insights' ? active === 'harness' && part === 'run-insights' : k === 'harness' ? active === 'harness' && part !== 'run-insights' : active === k);
  // The sub-pages of the page that is open, right under it: seen at once, no tab strip to find, no menu to open. "Tài
  // liệu" lists its disciplines while it is open (SUB_ALWAYS is empty since it moved into 01 Tổng quan).
  // Harness shows both GitHub & PRs and Run Insights directly in 04 · Harness, so no duplicate nested subNav under it.
  const subNav = (k, label) => (k !== 'harness' && (active === k || SUB_ALWAYS.includes(k)) && SUBNAV[k] ? h`<div class="nav-sub" role="group" aria-label="Các phần của ${label}">${SUBNAV[k].map(([key, l]) => h`<a class="nav-sub-item" href="${subHref(k, key)}" ${active === k && part === key ? raw('aria-current="page"') : ''}>${partLabel(k, key, l)}</a>`)}</div>` : '');
  document.body.style.setProperty('--area', `var(--${AREA[active]})`);
  // A page with no menu entry (OFF_MENU) has nowhere in the sidebar to list its parts: its own tab strip shows them on
  // every screen (ws.css, body[data-off-menu]).
  document.body.toggleAttribute('data-off-menu', !inMenu(active));
  $('#nav').innerHTML = NAV.map(([no, grp, list]) => h`<p class="grp"><span class="no">${no}</span> · ${grp}</p>${list.map(([k, label]) => {
    const b = c.badge[k]; const n = c.total[k];
    const areaKey = AREA[k] ? k : 'harness';
    // With a sub-page marked as the page, its parent is the current section, not a second current page.
    const cur = !isNavActive(k) ? '' : (k !== 'harness' && part !== null && SUBNAV[k]) ? raw('aria-current="true"') : raw('aria-current="page"');
    return h`<a class="nav-item" href="${navHref(k)}" style="--area: var(--${AREA[areaKey]})" ${cur}><span class="tile">${raw(navIcon(k))}</span><span class="lbl">${label}</span>${b ? h`<span class="badge-n" title="${b} việc của bạn đang chờ" aria-label="${b} việc của bạn">${b}</span>` : n ? h`<span class="count" aria-label="${n} mục">${n}</span>` : ''}</a>${subNav(k, label)}`;
  })}`.s).join('');
  // Phone and narrow tablet: the four stages at the bottom (each opens the stage's first page), then "Thêm", which opens
  // the sidebar as a sheet with every page. The current stage is marked by ink, weight and a tinted pill, not by colour
  // alone; a stage carries the sum of its pages' badges, so work waiting is seen without opening the sheet.
  $('#tabbar').innerHTML = NAV.map(([no, grp, list], i) => {
    const k0 = list[0][0];
    const here = list.some(([k]) => k === active || (k === 'run-insights' && active === 'harness'));
    const b = list.reduce((s, [k]) => s + (c.badge[k] || 0), 0);
    return h`<a class="tab" href="#/${k0}" style="--area: var(--${AREA[k0]})" ${here ? raw('aria-current="true"') : ''} aria-label="${grp}${b ? `, ${b} việc của bạn` : ''}"><span class="tab-ico">${raw(icon(k0))}</span><span class="tab-l">${TAB_LABEL[i]}</span>${b ? h`<span class="badge-n" aria-hidden="true">${b}</span>` : ''}</a>`.s;
  }).join('') + h`<button class="tab" type="button" popovertarget="side" aria-label="Thêm: mọi trang và công cụ"><span class="tab-ico">${raw(MORE_ICON)}</span><span class="tab-l">Thêm</span></button>`.s;
  const pg = (active === 'harness' && part === 'run-insights' ? PAGES.find((p) => p.k === 'run-insights') : null) || PAGES.find((p) => p.k === active);
  const showPart = active !== 'harness' && part !== null && SUBNAV[active];
  $('#crumb').innerHTML = h`${active !== 'ban' ? h`<a href="#/ban">← Bàn của tôi</a><span class="sep" aria-hidden="true"></span>` : ''}<span class="pos">${pg.no} ·${pg.label !== pg.grp ? ` ${pg.grp} ·` : ''}</span><b>${pg.label}</b>${showPart ? h`<span aria-hidden="true">/</span><b>${partLabel(active, part, SUBNAV[active].find(([k]) => k === part)[1])}</b>` : ''}${sub ? h`<span aria-hidden="true">/</span><b class="mono">${(() => { try { return decodeURIComponent(sub); } catch { return sub; } })()}</b>` : ''}`.s;
  // The knowledge version, and whether a harness pack carries it yet (the newest pack that does).
  const ver = S.d.state.published?.version;
  const pack = ver ? (S.d.builds || []).find((b) => (Number(b.knowledge_version) || 0) >= ver) : null;
  const kn = ver ? h`Bản kiến thức <b>v${ver}</b> ${pack ? h`đã đóng vào gói harness <a href="#/harness"><b>${pack.commit || 'mới nhất'}</b></a>` : h`<a href="#/harness">chưa vào gói harness</a>`} · ` : '';
  $('#statusbar').innerHTML = S.d.host?.hosted
    ? h`<span class="live">Trực tuyến · dữ liệu ở kho của web · không ghi skills/ thật</span><span>${kn}<a href="#/don">${c.waiting} chờ duyệt</a> · Đăng nhập: <b>${who(S.as)}</b></span>`.s
    : h`<span class="live">Máy chủ local${location.port ? ` :${location.port}` : ''} · chỉ ghi vào .data/ · không ghi skills/ thật</span><span>${kn}<a href="#/don">${c.waiting} chờ duyệt</a> · Xem như <b>${who(S.as)}</b></span>`.s;
}
// Page head: a hero on a page's main view, a compact head with the area tile on a detail view (an item open).
const HERO_FACTS = {
  ban: (c) => [[`${c.mine}`, 'mục của bạn đang mở', ''], [`${c.badge.ban}`, 'lần được nhắc tên', '#/ban']],
  kanban: (c) => [[`${c.total.kanban}`, 'thẻ đang mở', ''], [`${c.kbDoing}`, 'đang làm', '']],
  luot: (c) => [[`${c.total.luot}`, 'bài dev', ''], [`${c.runs}`, 'lượt có log', '#/luot?tab=luot']],
  harness: () => harnessFacts(),
  'bang-diem': () => scoreboardFacts(),
  phieu: (c) => [[`${c.total.phieu}`, 'phiếu chưa đóng', ''], [`${c.checkLater}`, 'chờ đo lại', '']],
  agent: (c) => [[`${c.total.agent}`, 'bài dev', ''], [`${c.total.skill}`, 'note', '#/skill']],
  'tai-lieu': (c) => [[`${c.total['tai-lieu']}`, 'tệp', '']],
  'bai-hoc': (c) => [[`${c.total['bai-hoc']}`, 'bài học', ''], [`${c.inHarness}`, 'trong harness', '']],
  skill: (c) => [[`${c.total.skill}`, 'note', ''], [S.d.state.published?.version ? `v${S.d.state.published.version}` : '—', 'đã xuất bản', '#/don?tab=xuat-ban']],
  don: (c) => [[`${c.total.don}`, 'đơn đang mở', ''], [`${c.waiting}`, 'chờ duyệt', '#/don?tab=cho_duyet']],
};
function decorateHead() {
  const ph = $('#main .ph'); if (!ph) return;
  const { active, sub, part } = routeOf();
  const pg = PAGES.find((p) => p.k === active);
  const text = ph.firstElementChild; if (!text || text.tagName !== 'DIV') return;
  if (sub) {
    ph.classList.add('compact');
    text.insertAdjacentHTML('afterbegin', h`<span class="tile lg" aria-hidden="true">${raw(icon(active))}</span><p class="kicker">${stageOf(pg)}</p>`.s);
    return;
  }
  ph.classList.add('hero');
  // On a wide screen the sub-pages are in the sidebar and the tab strip is not shown, so the title names the one open.
  if (part !== null && SUBNAV[active]) {
    const rawLabel = SUBNAV[active].find(([k]) => k === part)?.[1] || '';
    const label = active === 'harness' && part === '' ? 'GitHub & PRs' : rawLabel;
    text.querySelector('h1')?.insertAdjacentHTML('beforeend', h`<span class="h-part"><span aria-hidden="true"> / </span><span class="sr">, phần </span>${active === 'luot' && part === '' && PEOPLE[S.as]?.role === 'eng' ? 'Bài của tôi' : label}</span>`.s);
  }
  const c = counts();
  const facts = (HERO_FACTS[active]?.(c) || []).map(([n, l, href]) => (href ? h`<a class="fact" href="${href}"><b>${n}</b> ${l}</a>` : h`<span class="fact"><b>${n}</b> ${l}</span>`));
  // One line above the title: where the page sits, then this page's numbers. Where data is written is said once, in the
  // status bar.
  text.insertAdjacentHTML('afterbegin', h`<p class="eyebrow"><span class="no">${pg.no}</span>${pg.grp}${facts.length ? h`<span class="facts">${facts}</span>` : ''}</p>`.s);
  ph.insertAdjacentHTML('beforeend', h`<div class="hero-art" aria-hidden="true">${raw(icon(active))}</div>`.s);
}
function mapLegacyThu(query) {
  const q = new URLSearchParams(query);
  const map = { thu: 'mo', duyet: 'cho_duyet', chay: 'chay', 'xuat-ban': 'xuat-ban' };
  const t = map[q.get('tab')] || (S.as === 'chau' ? 'cho_duyet' : 'mo');
  return `tab=${t}`;
}
// Old addresses move to where their page is now (routes.js). location.replace leaves no extra step in the history; the
// hashchange it fires paints the new page. A run's work needs the pack index to know its task: wait for it.
function moveOld(hash) {
  const to = legacyTarget(hash);
  if (!to) return false;
  const href = typeof to === 'string' ? to : workTarget(to.work, to.o);
  if (href === null) { $('#main').innerHTML = h`<p class="empty" role="status">Đang tìm bài làm của lượt này…</p>`.s; return true; }
  location.replace(href);
  return true;
}
function render() {
  if (!S.d) return;
  const hash = location.hash || '#/ban';
  const [path, query] = hash.split('?');
  const parts = path.split('/');
  const page = parts[1] || 'ban';
  if (moveOld(hash)) return;
  paintNav();
  const view = { ban: () => viewDesk(), kanban: () => viewKanban(query), luot: () => viewRuns(parts[2], query), bai: () => viewDossier(parts[2], query), 'bang-diem': () => viewScoreboard(query), harness: () => viewHarness(query), 'run-insights': () => viewHarness('tab=run-insights'), phieu: () => viewTickets(query), agent: () => viewAgent(query),
    'tai-lieu': () => viewFiles(query), 'bai-hoc': () => viewLessons(parts[2], query), skill: () => viewSkill(parts[2]), don: () => viewProposals(parts[2], query), thu: () => viewProposals(null, mapLegacyThu(query)) }[page] || viewDesk;
  // The page a hash names: its first two parts, and for a task dossier the task too (each task is a page of its own,
  // with its own heading; a tab of the dossier is not).
  const route = parts.slice(0, page === 'bai' ? 3 : 2).join('/');
  const changed = S.route !== route;
  const paint = () => {
    // A page that paints again when its data arrives (the dossier, once the pack index is in) replaces the heading the
    // router had focused. Focus goes back to the new heading, so a keyboard reader does not fall to the top of the page.
    const onHead = document.activeElement?.matches?.('#main h1') || false;
    $('#main').innerHTML = view().s;
    decorateHead();
    enhancePage(); // reader support, the same on every page: term hints and "Trên trang này"
    S.route = route;
    const drop = $('#drop');
    if (drop) {
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); stage([...e.dataTransfer.files]); };
      drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#pick').click(); } };
      $('#pick').onchange = (e) => stage([...e.target.files]);
    }
    if (changed || onHead) $('#main h1')?.focus({ preventScroll: true });
  };
  const animate = changed && S.route && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  paint();
  // A short fade on page change only (Web Animations: never blocks the content, unlike a skipped view transition).
  if (animate) $('#main').animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
document.addEventListener('click', async (e) => {
  // Close any open overflow menu when clicking outside or choosing a command inside it.
  for (const d of document.querySelectorAll('details.more-menu[open]')) {
    if (!d.contains(e.target) || e.target.closest('.more-pop button')) d.removeAttribute('open');
  }
  const t = e.target.closest('button, [data-file], [data-act]');
  if (!t || t.closest('dialog')) return;
  try {
    const a = t.dataset.act;
    if (a && actions[a]) return await actions[a](t, e);
    if (t.dataset.flow) return await flow(t.dataset.flow);
    if (t.dataset.file) return fileDialog(t.dataset.file);
    if (a === 'clear-stage') { S.staged = []; return render(); }
    if (a === 'harness-zip-ok') { S.harnessZip = ''; return render(); }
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
    if (t.dataset.refuse) {
      const dlg = openDialog('Từ chối yêu cầu chạy thử', h`<label class="f">Lý do (người xin sẽ thấy)<textarea rows="3" data-reason placeholder="Ví dụ: hôm nay hết lượt; hỏi thử trước đã"></textarea></label>`,
        h`<span class="small tag-bad" data-msg></span><button class="btn primary" data-go>Từ chối</button>`);
      dlg.querySelector('[data-go]').onclick = async () => {
        const reason = dlg.querySelector('[data-reason]').value.trim();
        if (!reason) { dlg.querySelector('[data-msg]').textContent = 'Ghi lý do.'; return; }
        try { await api('/api/request-run', { id: t.dataset.refuse, decision: 'tu_choi', reason }); dlg.close(); toast('Đã từ chối, người xin thấy lý do'); await refresh(); } catch (err) { dlg.querySelector('[data-msg]').textContent = err.message; }
      };
      return;
    }
    if (t.dataset.run) { await api('/api/request-run', { id: t.dataset.run }); toast('Bản mẫu: đã đánh dấu bật; kết quả lấy lượt gần nhất có log'); return refresh(); }
    if (a === 'publish') {
      const r = await api('/api/publish', {});
      const p = r.published;
      const lessonsFile = p.files.find((f) => f.preview && f.path.startsWith('skills/lessons-'));
      openDialog(`Đã xuất bản phiên bản ${p.version}`, h`<p>Ghi ${p.files.length} tệp vào <span class="mono">${p.dir}</span>. Bước tiếp để agent dùng được: ở dự án hackathon chạy <span class="mono">${pullCmd()}</span> (kéo về skills/ và resources/, chạy bộ kiểm), rồi sync và đóng gói harness.</p>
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
  if (el.dataset?.inp && changes[el.dataset.inp] && !el.closest('dialog')) return changes[el.dataset.inp](el, e);
  if (el.matches('[data-l]')) { later('check', lessonChecks); later('save', autosaveLesson, 1200); return; }
  if (el.matches('[data-use]')) { S.staged[Number(el.dataset.use)].use = el.value; return; }
  if (el.matches('[data-meta="topic"]')) { S.meta.topic = el.value; return; }
  if (el.matches('[data-nfilter]')) { S.noteFilter = el.value; const ul = $('#note-list'); if (ul) ul.innerHTML = noteList().s; }
  if (el.matches('[data-lfilter]')) { S.lessonFilter[el.dataset.lfilter] = el.type === 'checkbox' ? el.checked : el.value; const ul = $('#lesson-list'); if (ul) ul.innerHTML = lessonList().s; return; }
  if (el.matches('[data-ffilter]')) { S.filter.q = el.value; const rows = fileRows(); $('#file-table').innerHTML = fileTable(rows).s; $('#file-count').textContent = rows.length; }
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.closest('dialog')) return;
  if (el.dataset.chg && changes[el.dataset.chg]) { try { return await changes[el.dataset.chg](el, e); } catch (err) { return toast(err.message, 'bad'); } }
  if (el.matches('[data-keep]')) { S.staged[Number(el.dataset.keep)].keep = el.checked; return render(); }
  if (el.matches('[data-meta]')) { S.meta[el.dataset.meta] = el.value; return render(); }
  // The discipline of Tài liệu lives in the address (sidebar sub-items): the filter moves the address, the page follows.
  if (el.matches('[data-filter="disc"]')) { location.hash = subHref('tai-lieu', DISC[el.value] ? el.value : ''); return; }
  if (el.matches('[data-filter]')) { S.filter[el.dataset.filter] = el.value; return render(); }
  if (el.matches('[data-act="n-mine"]')) { S.noteMine = el.checked; const ul = $('#note-list'); if (ul) ul.innerHTML = noteList().s; return; }
  if (el.matches('[data-l="tpl"], [data-l="disc"]')) { readLessonForm(); render(); return; }
});
$('#as').value = S.as;
// Theme: <meta name="color-scheme"> drives color-scheme (base.css). Two states: follow the system, or the opposite of what
// is shown. A choice equal to the system preference is not stored, so the page follows the system again.
const metaScheme = document.querySelector('meta[name="color-scheme"]');
const sysDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
const shownDark = () => metaScheme.content === 'dark' || (metaScheme.content !== 'light' && sysDark());
const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>';
const MOON = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
function paintThemeBtn() {
  const btn = $('#theme-btn'); if (!btn) return;
  const dark = shownDark();
  const label = dark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối';
  btn.title = label; btn.setAttribute('aria-label', label);
  btn.innerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${dark ? SUN : MOON}</svg>`;
}
paintThemeBtn();
function cycleTheme() {
  const target = shownDark() ? 'light' : 'dark';
  try {
    if ((target === 'dark') === sysDark()) localStorage.removeItem('ws.theme'); else localStorage.setItem('ws.theme', target);
  } catch { /* storage blocked: still switch for this page */ }
  metaScheme.content = (target === 'dark') === sysDark() ? 'light dark' : target;
  paintThemeBtn();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintThemeBtn);
window.addEventListener('storage', (e) => { if (e.key === 'ws.theme') { metaScheme.content = e.newValue || 'light dark'; paintThemeBtn(); } });
$('#theme-btn')?.addEventListener('click', cycleTheme);

// ---------- Global Command Palette (Ctrl+K or /) ----------
function cmdEntries() {
  const d = S.d;
  const out = [
    { grp: 'Thao tác nhanh', title: '+ Thêm thẻ việc Kanban', sub: 'Tạo việc giao cho thành viên trên bảng', run: () => newKanbanDialog() },
    { grp: 'Thao tác nhanh', title: '+ Tạo đơn sửa mới', sub: 'Đề xuất sửa kiến thức của harness, không đè bài nhau', run: () => newProposalDialog() },
    { grp: 'Thao tác nhanh', title: '+ Mở phiếu lỗi mới', sub: 'Ghi lỗi và giao đúng người phụ trách', run: () => newTicketDialog({ owner: S.as }) },
    { grp: 'Thao tác nhanh', title: 'Đổi nền sáng / tối', sub: 'Bấm lần nữa để trở về theo máy', run: () => cycleTheme() },
    { grp: 'Thao tác nhanh', title: 'Trợ giúp: bắt đầu từ đâu', sub: 'Việc đầu tiên của bạn, từ điển, phím tắt (phím ?)', run: () => openHelp() },
    { grp: 'Trang', title: 'Bàn của tôi', sub: 'Tổng quan KPI và việc mở', href: '#/ban' },
    { grp: 'Trang', title: 'Bảng việc (Kanban)', sub: 'Kéo thả theo dõi việc 5 thành viên', href: '#/kanban' },
    { grp: 'Trang', title: '29 bài dev', sub: 'Hồ sơ từng bài, lượt có log, bài làm đã chạy', href: '#/luot' },
    { grp: 'Trang', title: 'Lượt có log', sub: 'Log tóm tắt, cờ lỗi, đối chiếu kỹ sư', href: '#/luot?tab=luot' },
    { grp: 'Trang', title: 'Bài làm đã chạy', sub: 'Lời đáp cuối và tệp nộp của các lượt dùng được', href: worksHref() },
    { grp: 'Trang', title: 'Bảng điểm & So sánh', sub: 'Cách chấm, bảng công khai ple-bench, chi phí từng lượt của đội', href: '#/bang-diem' },
    { grp: 'Trang', title: 'So sánh phiên bản', sub: 'Đối chiếu điểm giữa 2 mốc harness', href: COMPARE_HREF },
    { grp: 'Trang', title: 'Harness · GitHub & PRs', sub: 'Nhánh thành viên, Pull Requests & điểm test ple-runs', href: '#/harness' },
    { grp: 'Trang', title: 'Run Insights', sub: 'Phân tích lượt chạy, so sánh 2 lượt & diff code GitHub', href: subHref('harness', 'run-insights') },
    { grp: 'Trang', title: 'Phiếu lỗi', sub: 'Danh sách lỗi và trạng thái đo lại', href: '#/phieu' },
    { grp: 'Trang', title: 'Tài liệu', sub: 'Kho PDF, bảng tra, script & file .zip', href: '#/tai-lieu' },
    ...SUBNAV['tai-lieu'].filter(([k]) => k).map(([k, l]) => ({ grp: 'Trang', title: `Tài liệu · ${l}`, sub: `Tài liệu ngành ${l}`, href: subHref('tai-lieu', k) })),
    { grp: 'Trang', title: 'Đơn & Duyệt', sub: 'Đơn sửa, chờ duyệt, chạy thử, xuất bản', href: '#/don' },
  ];
  if (!d) return out;
  for (const k of (d.state.kanban || [])) out.push({ grp: 'Bảng việc', title: `${k.id} · ${k.title}`, sub: `${who(k.owner)} · ${DISC[k.disc] || 'Chung'}`, href: `#/kanban?k=${k.id}` });
  for (const p of (d.state.proposals || [])) out.push({ grp: 'Đơn sửa', title: `${p.id} · ${p.title}`, sub: `${p.targetId} · ${who(p.by)} · ${STATUS[p.status] || p.status}`, href: `#/don/${p.id}` });
  for (const t of (d.state.tickets || [])) out.push({ grp: 'Phiếu lỗi', title: `${t.id} · ${t.title}`, sub: `${who(t.owner)} · ${t.task || 'chung'}`, href: `#/phieu?p=${t.id}` });
  for (const tk of (d.tasks || [])) out.push({ grp: 'Bài dev', title: tk.id, sub: `Hồ sơ bài · ${DISC[tk.disc] || tk.disc} · ${tk.grading}`, href: taskHref(tk.id) });
  out.push(...helpEntries());
  // Pages off the menu (Bài học, Skill, Agent thấy gì) are not offered here either, whoever built the entry.
  return out.filter((e) => !OFF_MENU_HREF.test(e.href || ''));
}
const OFF_MENU_HREF = /^#\/(bai-hoc|skill|agent)(\/|\?|$)/;
// Search ignores Vietnamese marks and case: "bai hoc" finds "Bài học", "dong" finds "đóng".
const fold = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
function openCmdPalette() {
  const dlg = $('#cmd-dlg'); if (!dlg) return;
  const all = cmdEntries();
  let sel = 0; let shown = [];
  dlg.innerHTML = h`<div class="cmd-head">
      <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input class="cmd-in" id="cmd-in" type="search" placeholder="Tìm nhanh trang, thẻ Kanban, phiếu lỗi, đơn sửa, bài dev…" autocomplete="off" aria-label="Tìm nhanh">
      <button type="button" class="btn sm" data-cmd-close>Esc</button>
    </div>
    <div class="cmd-list" id="cmd-list" role="listbox"></div>
    <div class="cmd-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> chọn · <kbd>Enter</kbd> mở</span><span>${all.length} mục</span></div>`.s;
  const inp = dlg.querySelector('#cmd-in');
  const listEl = dlg.querySelector('#cmd-list');
  const exec = (item) => {
    dlg.close();
    if (!item) return;
    if (item.run) item.run();
    else if (item.href) location.hash = item.href;
  };
  const paint = () => {
    const q = fold(inp.value.trim());
    shown = (q ? all.filter((x) => (x.key ??= fold(`${x.grp} ${x.title} ${x.sub}`)).includes(q)) : all.slice(0, 18)).slice(0, 24);
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    if (!shown.length) { listEl.innerHTML = '<p class="small muted" style="padding:18px;text-align:center">Không thấy mục nào khớp.</p>'; return; }
    let lastGrp = '';
    const parts = [];
    shown.forEach((x, i) => {
      if (x.grp !== lastGrp) { parts.push(h`<div class="cmd-grp">${x.grp}</div>`); lastGrp = x.grp; }
      parts.push(h`<button type="button" class="cmd-item" role="option" data-ci="${i}" aria-selected="${i === sel}"><span>${x.title}</span><span class="sub">${x.sub}</span></button>`);
    });
    listEl.innerHTML = parts.map((p) => p.s).join('');
  };
  paint();
  inp.oninput = () => { sel = 0; paint(); };
  inp.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, shown.length); paint(); listEl.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + Math.max(1, shown.length)) % Math.max(1, shown.length); paint(); listEl.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); exec(shown[sel]); }
  };
  dlg.onclick = (e) => {
    if (e.target.closest('[data-cmd-close]')) { dlg.close(); return; }
    const b = e.target.closest('[data-ci]');
    if (b) exec(shown[Number(b.dataset.ci)]);
  };
  if (!dlg.open) dlg.showModal();
  setTimeout(() => inp.focus(), 0);
}
$('#cmd-btn')?.addEventListener('click', openCmdPalette);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdPalette(); }
  else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) && !$('#dlg')?.open && !$('#cmd-dlg')?.open) {
    e.preventDefault(); openCmdPalette();
  }
});
$('#as').addEventListener('change', (e) => { S.as = e.target.value; localStorage.setItem('ws.as', S.as); S.lesson = null; S.route = ''; render(); });
window.addEventListener('hashchange', () => { flushLater(); render(); window.scrollTo(0, 0); });
window.addEventListener('beforeunload', () => { flushLater(); });
// ---------- phone and narrow tablet (up to 860 px): bottom tab bar, "Thêm" sheet, one-line top bar ----------
// The same pages and tools as the wide screen, placed for a thumb (skill giao-dien-dien-thoai): the sidebar becomes a
// popover sheet ("Thêm" in the tab bar opens it), the top bar's tools move into that sheet, and the top bar keeps the
// page title, the search and the bell. Nothing is dropped, only moved; going wide puts every tool back in its place.
const NARROW = window.matchMedia('(max-width: 860px)');
const TOP_TOOLS = ['.top .pill-status', '#help-btn', '#view-btn', '#theme-btn', '.top label.as, #side-tools label.as'];
function narrowMode(on) {
  const side = $('#side'); const tools = $('#side-tools'); const top = $('.top');
  if (!side || !tools || !top) return;
  if (on) {
    side.setAttribute('popover', 'auto');
    for (const sel of TOP_TOOLS) { const el = $(sel); if (el && el.parentElement !== tools) tools.append(el); }
  } else {
    if (side.matches(':popover-open')) side.hidePopover();
    side.removeAttribute('popover');
    // Back in the top bar in their old order: status, help, display, theme, "Xem như", account.
    const lang = $('#lang-btn'); const acct = $('#acct');
    const status = tools.querySelector('.pill-status'); if (status) top.insertBefore(status, lang || acct);
    for (const sel of ['#help-btn', '#view-btn', '#theme-btn', 'label.as']) { const el = tools.querySelector(sel); if (el) top.insertBefore(el, acct); }
  }
}
narrowMode(NARROW.matches);
NARROW.addEventListener('change', (e) => narrowMode(e.matches));
// Choosing a page in the sheet closes it; so does a new page from anywhere else.
window.addEventListener('hashchange', () => { const side = $('#side'); if (side?.matches('[popover]:popover-open')) side.hidePopover(); });
$('#top-search')?.addEventListener('click', openCmdPalette);
// While a field has the keyboard, the tab bar steps aside so it never covers what is being typed.
const TYPING = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"]), textarea, select, [contenteditable="true"]';
document.addEventListener('focusin', (e) => { if (NARROW.matches) document.body.classList.toggle('typing', !!e.target.closest?.(TYPING)); });
document.addEventListener('focusout', () => { setTimeout(() => { if (!document.activeElement?.closest?.(TYPING)) document.body.classList.remove('typing'); }, 0); });
// ---------- the web on Vercel: login, first password change, account menu ----------
const LETTER = { chau: 'C', phuong: 'P', hoc: 'H', tuan: 'T', hung: 'Hư' };
const avatarOf = (id) => h`<span class="av av-${id}" data-l="${LETTER[id] || '?'}" aria-hidden="true"></span>`;
function markHosted() {
  document.body.classList.add('hosted');
  const pill = $('.pill-status');
  pill.textContent = 'Trực tuyến'; pill.title = 'Web chạy trên Vercel; dữ liệu ở kho của web; mỗi người đăng nhập';
  $('.proto-note').textContent = 'Trực tuyến · mỗi người đăng nhập';
}
function paintHost() {
  if (!S.d?.host?.hosted) return;
  markHosted();
  const btn = $('#acct');
  btn.hidden = false;
  btn.innerHTML = h`${avatarOf(S.as)}<span class="acct-n">${who(S.as)}</span>`.s;
  $('.proto-note').textContent = `Đăng nhập: ${who(S.as)}`;
}
// carried: the temporary password just typed to log in, so the change step does not ask for it again.
function authScreen(kind, msg = '', carried = '', info = {}) {
  markHosted();
  $('#acct').hidden = true;
  const card = (title, lead, form) => h`<section class="card stack auth-card"><h1 tabindex="-1">${title}</h1><p class="muted">${lead}</p>${form}</section>`.s;
  if (kind === 'setup') {
    // Which step is missing: no store on this deployment (steps 1-2), or a store with no data and accounts (step 3).
    const noStore = info.stage === 'store';
    const names = info.envNames || [];
    const steps = [
      ['Nối kho dữ liệu', h`Vercel → dự án <b>ple-workspace</b> → tab <b>Storage</b> → <b>Create Database</b> → <b>Upstash for Redis</b> (gói miễn phí) → nối vào dự án, cho Production.`],
      ['Deploy lại', h`Tab <b>Deployments</b> → bản trên cùng → nút <b>⋯</b> → <b>Redeploy</b>. Bắt buộc: bản đang chạy chỉ thấy biến môi trường có trước lúc nó được deploy.`],
      ['Đẩy dữ liệu, tạo tài khoản', h`Trên máy có thư mục hackathon, ở thư mục ple-workspace: <span class="mono">node tools/sync-vercel.mjs --import-state</span> (cách lấy URL và token: <a href="https://github.com/chau1912550/ple-workspace/blob/main/docs/DEPLOY.md" target="_blank" rel="noopener">docs/DEPLOY.md</a>). Gửi mật khẩu tạm cho từng người.`],
    ];
    $('#main').innerHTML = card('Web chưa sẵn sàng', msg || 'Kho dữ liệu hay tài khoản chưa được tạo.', h`
      <ol class="setup-steps">${steps.map(([t, d], i) => h`<li class="${noStore ? (i < 2 ? 'todo' : '') : i < 2 ? 'done' : 'todo'}"><b>${t}</b><span class="small">${d}</span></li>`)}</ol>
      ${noStore ? h`<p class="small muted">Bản đang chạy ${names.length ? h`thấy các biến: <span class="mono">${names.join(', ')}</span>, nhưng chưa đủ cặp REST URL và TOKEN của Upstash.` : 'chưa thấy biến nào của kho dữ liệu: chưa nối Upstash, hay đã nối mà chưa Redeploy.'}</p>` : ''}
      <div class="row"><button class="btn primary" type="button" onclick="location.reload()">Tải lại trang</button></div>`);
    return;
  }
  const people = Object.entries(PEOPLE);
  const form = kind === 'change'
    ? h`<form id="auth-form" class="stack" data-kind="change">
        ${carried ? h`<input type="hidden" name="current" value="${carried}">` : h`<label class="f">Mật khẩu tạm (Châu gửi)<input type="password" name="current" autocomplete="current-password" required></label>`}
        <label class="f">Mật khẩu mới, ít nhất 10 ký tự<input type="password" name="next" autocomplete="new-password" minlength="10" required></label>
        <label class="f">Gõ lại mật khẩu mới<input type="password" name="again" autocomplete="new-password" minlength="10" required></label>
        <p class="small tag-bad" data-msg role="alert">${msg}</p>
        <div class="row"><button class="btn primary" type="submit">Đổi mật khẩu và vào web</button><button class="btn" type="button" data-logout>Đăng xuất</button></div></form>`
    : h`<form id="auth-form" class="stack" data-kind="login">
        <label class="f">Bạn là<select name="user" autocomplete="username">${people.map(([id, p]) => h`<option value="${id}" ${id === S.as ? raw('selected') : ''}>${p.name} · ${p.line}</option>`)}</select></label>
        <label class="f">Mật khẩu<input type="password" name="password" autocomplete="current-password" required></label>
        <p class="small tag-bad" data-msg role="alert">${msg}</p>
        <div class="row"><button class="btn primary" type="submit">Đăng nhập</button></div></form>`;
  $('#main').innerHTML = kind === 'change'
    ? card('Đổi mật khẩu tạm', 'Lần đầu vào web: đặt mật khẩu của riêng bạn. Mật khẩu tạm hết hiệu lực ngay sau đó.', form)
    : card('Đăng nhập', 'Workspace kiến thức ngành của đội PLE. Lần đầu dùng mật khẩu tạm Châu gửi riêng cho bạn.', form);
  const f = $('#auth-form');
  f.querySelector('input:not([type=hidden])')?.focus();
  f.querySelector('[data-logout]')?.addEventListener('click', async () => { await api('/api/auth', { action: 'logout' }).catch(() => {}); location.reload(); });
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    const say = (t) => { f.querySelector('[data-msg]').textContent = t; };
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      if (f.dataset.kind === 'change') {
        if (v.next !== v.again) { say('Hai lần gõ mật khẩu mới không giống nhau'); return; }
        await api('/api/auth', { action: 'password', current: v.current, next: v.next });
        location.reload();
      } else {
        const r = await api('/api/auth', { action: 'login', user: v.user, password: v.password });
        localStorage.setItem('ws.as', v.user);
        if (r.mustChange) authScreen('change', '', v.password); else location.reload();
      }
    } catch (e) { say(e.message); } finally { btn.disabled = false; }
  });
}
setAuthHook((e) => authScreen(e.info?.mustChange ? 'change' : e.info?.setup || e.info?.setupNeeded ? 'setup' : 'login', e.info?.login ? '' : e.message, '', e.info || {}));
setHostPainter(paintHost);
function accountDialog() {
  const chau = S.as === 'chau';
  const members = Object.entries(PEOPLE).filter(([id]) => id !== 'chau');
  const dlg = openDialog(`Tài khoản: ${who(S.as)}`, h`
    <form class="stack" data-acct="password">
      <h3>Đổi mật khẩu</h3>
      <label class="f">Mật khẩu hiện tại<input type="password" name="current" autocomplete="current-password" required></label>
      <label class="f">Mật khẩu mới, ít nhất 10 ký tự<input type="password" name="next" autocomplete="new-password" minlength="10" required></label>
      <div class="row"><button class="btn" type="submit">Đổi mật khẩu</button></div>
    </form>
    ${chau ? h`<form class="stack" data-acct="reset">
      <h3>Cấp mật khẩu tạm cho thành viên</h3>
      <p class="small muted">Dùng khi một người quên mật khẩu hay bị khóa. Mật khẩu cũ của họ hết hiệu lực ngay; lần sau đăng nhập họ phải đổi.</p>
      <label class="f">Thành viên<select name="id">${members.map(([id, p]) => h`<option value="${id}">${p.name}</option>`)}</select></label>
      <div class="row"><button class="btn" type="submit">Cấp mật khẩu tạm</button></div>
      <div data-temp></div>
    </form>` : ''}
    <p class="small tag-bad" data-msg role="alert"></p>`,
  h`<button class="btn" type="button" data-logout>Đăng xuất</button>`);
  const say = (t) => { dlg.querySelector('[data-msg]').textContent = t; };
  dlg.onclick = async (e) => { if (e.target.closest('[data-logout]')) { await api('/api/auth', { action: 'logout' }).catch(() => {}); location.reload(); } };
  for (const f of dlg.querySelectorAll('form[data-acct]')) {
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault(); say('');
      const v = Object.fromEntries(new FormData(f));
      try {
        if (f.dataset.acct === 'password') { await api('/api/auth', { action: 'password', current: v.current, next: v.next }); f.reset(); toast('Đã đổi mật khẩu'); }
        else {
          const r = await api('/api/users', { action: 'reset', id: v.id });
          f.querySelector('[data-temp]').innerHTML = h`<p>Mật khẩu tạm của <b>${who(r.id)}</b> (chỉ hiện lần này, gửi riêng cho họ):</p><p class="mono temp-pw">${r.tempPassword}</p>`.s;
        }
      } catch (err) { say(err.message); }
    });
  }
}
$('#acct').addEventListener('click', accountDialog);
refresh().catch((e) => {
  // The login, password and setup screens are already shown by the auth hook.
  if (e.info?.login || e.info?.mustChange || e.info?.setup || e.info?.setupNeeded) return;
  // A static host (the public repo deployed on Vercel) serves the page but has no server.mjs behind /api: say so.
  const noServer = /404|Failed to fetch|NetworkError|Unexpected token/.test(e.message);
  $('#main').innerHTML = noServer
    ? h`<section class="card stack" style="max-width:720px"><h1 tabindex="-1">Trang này cần máy chủ của web</h1>
      <p>Bản đang mở chỉ có phần giao diện (ví dụ bản đưa lên Vercel). Máy chủ <span class="mono">server.mjs</span> chưa chạy ở đây nên chưa có dữ liệu, và trang báo lỗi 404.</p>
      <p>Hiện web chạy ở máy: mở thư mục ple-workspace, chạy <span class="mono">node server.mjs</span>, rồi vào <span class="mono">http://localhost:5182</span>. Đưa lên mạng thật cần thêm máy chủ trên Vercel, nơi lưu dữ liệu và đăng nhập.</p></section>`.s
    : h`<p class="empty">Không tải được: ${e.message}</p>`.s;
});

// ---------- #6 Gộp bài học vào note: when lessons-<ngành>.md nears 1.000 words, move proven lessons into a note ----------
// The lessons go into a draft of the chosen note (normal lifecycle: thử, duyệt, xuất bản). When that note is published,
// the lessons become "Đã gộp vào note" and leave the lessons file (server.mjs publish).
const MERGE_AT = 0.85;
const MERGED_HEAD = '## Team lessons (merged';
// The prompt that asks an AI to fold lessons into a note within its budget. Works before or after the draft exists.
function mergePrompt(note, disc, rules, noteText, limit) {
  const inside = noteText.includes(MERGED_HEAD);
  return `Gộp các quy tắc sau vào note kỹ năng "${note}.md" của một AI agent làm bài kỹ thuật ngành ${DISC[disc] || ''}.
Yêu cầu:
- Giữ nguyên dòng 1 (# tiêu đề) và dòng 2 (Use when: …); dòng Use when tối đa 30 chữ.
- Viết tiếng Anh, câu mệnh lệnh ngắn. Đưa mỗi quy tắc vào đúng mục có sẵn của note; không lặp ý đã có; hai quy tắc trùng thì hợp nhất.${inside ? `
- Note bên dưới đã có mục "${MERGED_HEAD} …)" ở cuối: đưa từng quy tắc của mục đó vào đúng chỗ trong note, rồi bỏ hẳn mục đó.` : ''}
- Quy tắc nào mâu thuẫn với nội dung có sẵn thì KHÔNG tự chọn: liệt kê ở cuối câu trả lời, ngoài note.
- Toàn bộ note tối đa ${limit || 1700} chữ. Không tên dự án, tên bài hay số riêng của một đề; không tên công cụ.
- Trả lại toàn bộ note đã sửa, rồi danh sách mâu thuẫn (nếu có).

Quy tắc cần gộp:
${rules}

Note hiện tại:
"""
${noteText}
"""`;
}
function mergeDialog(disc0) {
  const discs = Object.keys(DISC).filter((k) => canMerge(k));
  let disc = discs.includes(disc0) ? disc0 : discs[0];
  const dlg = openDialog('Gộp bài học vào note', h`<div data-mbody></div>`,
    h`<span class="small tag-bad" data-msg></span><button class="btn" data-mprompt>Chép prompt gộp gọn</button><button class="btn primary" data-mgo>Tạo đơn sửa gộp</button>`);
  const body = dlg.querySelector('[data-mbody]');
  const lessonsOf = () => S.d.state.lessons.filter((l) => l.disc === disc && l.status === 'trong_harness');
  const notesOf = () => S.d.notes.filter((n) => n.disc === disc && n.type !== 'lessons');
  const picked = () => [...dlg.querySelectorAll('[data-ml]:checked')].map((x) => x.value);
  const pendingPicked = () => S.d.state.lessons.filter((l) => picked().includes(l.id) && l.mergeInto);
  const words = (t) => String(t).split(/\s+/).filter(Boolean).length;
  const section = (ids) => S.d.state.lessons.filter((l) => ids.includes(l.id)).map((l) => `- ${lessonLine(l)}`).join('\n');
  // The target note: the one chosen, or the one the picked pending lessons already go to.
  const target = () => pendingPicked()[0]?.mergeInto || dlg.querySelector('[data-mn]')?.value;
  const update = () => {
    const note = target(); const n = notesOf().find((x) => x.name === note);
    const ids = picked(); const pend = pendingPicked(); const sec = section(ids);
    const after = (n?.words || 0) + (pend.length ? 0 : words(sec) + (sec ? 5 : 0));
    dlg.querySelector('[data-mp]').textContent = sec ? `${MERGED_HEAD} ${new Date().toISOString().slice(0, 10)})\n${sec}` : 'Chọn bài học ở trên.';
    dlg.querySelector('[data-mw]').innerHTML = !n ? '' : pend.length
      ? h`Bài đang chờ gộp đã nằm trong bản nháp ${note}.md (${n.words}/${n.limit} chữ). Chỉ chép prompt được: dán kết quả của AI vào note đó.`.s
      : h`${note}.md sẽ có khoảng <b>${after}</b>/${n.limit} chữ ${after > n.limit ? h`<span class="tag-bad">: vượt ngân sách. Chép prompt gộp gọn (trước hay sau khi tạo bản nháp đều được), dán kết quả của AI vào note.</span>` : ''}`.s;
    const mixed = pend.length && (pend.length !== ids.length || new Set(pend.map((l) => l.mergeInto)).size > 1);
    const go = dlg.querySelector('[data-mgo]');
    go.disabled = !ids.length || !note || pend.length > 0;
    dlg.querySelector('[data-msg]').textContent = mixed ? 'Chọn hoặc toàn bài chưa gộp, hoặc toàn bài đang chờ gộp vào cùng một note.' : '';
  };
  const draw = () => {
    const used = lessonsUsed(disc); const list = lessonsOf(); const ready = list.filter((l) => !l.mergeInto); const pending = list.filter((l) => l.mergeInto);
    const notes = notesOf();
    const row = (l) => h`<label><input type="checkbox" data-ml value="${l.id}"> ${lessonTitle(l)} <span class="small muted">· ${words(lessonLine(l))} chữ · ${who(l.by)}${l.mergeInto ? ` · đang chờ gộp vào ${l.mergeInto}.md` : ''}</span></label>`;
    body.innerHTML = h`<div class="ctl2"><label class="f">Ngành<select data-md>${discs.map((k) => h`<option value="${k}" ${k === disc ? 'selected' : ''}>${DISC[k]}</option>`)}</select></label>
        <label class="f">Note đích<select data-mn>${notes.map((n) => h`<option value="${n.name}" ${n.name === (DISC_NOTE[disc] || '') ? 'selected' : ''}>${n.name}.md · ${n.words}/${n.limit}${n.draft ? ` · ${STATUS[n.draft.status].toLowerCase()}` : ''}</option>`)}</select></label></div>
      <div class="stack" style="gap:4px"><span class="small"><b>lessons-${FILE_OF[disc]}.md</b> · ${used}/1000 chữ</span>${meter(used, 1000)}
        <span class="small muted">${used >= MERGE_AT * 1000 ? 'Sắp đầy: nên gộp ngay.' : `Còn ${1000 - used} chữ. Gộp sớm cũng được nếu các bài học đã chạy ổn.`}</span></div>
      <fieldset class="checks5"><legend class="small"><b>Bài học đang trong harness · ${ready.length}</b> (chọn những bài đã chạy ổn, cùng chủ đề càng tốt)</legend>
        ${ready.length ? ready.map(row) : h`<p class="small muted">Chưa có bài học nào của ngành này đang trong harness. Bài học phải được duyệt và xuất bản trước khi gộp.</p>`}</fieldset>
      ${pending.length ? h`<fieldset class="checks5"><legend class="small"><b>Đang chờ gộp · ${pending.length}</b> (đã nằm trong bản nháp note; chọn để chép lại prompt gộp gọn)</legend>${pending.map(row)}</fieldset>` : ''}
      <span class="small"><b>Phần sẽ thêm vào cuối note</b></span><pre class="log" data-mp></pre><p class="small" data-mw></p>`.s;
    update();
  };
  draw();
  dlg.onchange = (e) => { if (e.target.matches('[data-md]')) { disc = e.target.value; draw(); } else update(); };
  dlg.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || b.matches('[data-close]')) return;
    const msg = dlg.querySelector('[data-msg]'); const note = target(); const ids = picked();
    try {
      if (b.matches('[data-mprompt]')) {
        if (!ids.length || !note) { msg.textContent = 'Chọn bài học và note đích trước.'; return; }
        const cur = await api(`/api/note/${note}`); const n = notesOf().find((x) => x.name === note);
        return copy(mergePrompt(note, disc, section(ids), cur.text, n?.limit), 'Đã chép prompt gộp. Dán kết quả của AI vào note đích, xem tab So sánh rồi gửi thử.');
      }
      if (b.matches('[data-mgo]')) {
        const r = await api('/api/merge', { disc, note, lessons: ids });
        dlg.close();
        toast(`Đã tạo đơn sửa ${r.proposal.id} gộp ${r.lessons.length} bài học vào ${note}.md (${r.words} chữ). Xem Trước ↔ Sau; vượt ngân sách thì bấm "Chép prompt gộp gọn".`);
        await refresh();
        S.propView.id = ''; location.hash = `#/don/${r.proposal.id}?tab=diff`;
      }
    } catch (err) { msg.textContent = err.message; }
  };
}
const FILE_OF = { E: 'electrical', M: 'mechanical', F: 'fire', C: 'civil', S: 'structural', G: 'general' };
const DISC_NOTE = { E: 'electrical', M: 'mechanical', F: 'fire', C: 'civil', S: 'structural', G: 'general' };
actions['merge-open'] = (t) => mergeDialog(t.dataset.disc);
actions['merge-cancel'] = async (t) => {
  await api('/api/merge', { cancel: true, lessons: [t.dataset.id] });
  toast('Đã bỏ gộp: bài học vẫn ở file bài học. Phần đã thêm vào bản nháp note phải xóa tay.');
  await refresh();
};

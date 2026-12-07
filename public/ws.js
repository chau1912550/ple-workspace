// Knowledge workspace prototype (docs/WORKSPACE.md: 21 features on 5 pages). Talks to server.mjs only.
// Every item (lesson, note, resource) shows the same lifecycle and the next action where the member works on it.
import { S, $, h, raw, esc, toast, api, refresh, render as paintNow, setRender, copy, st, issuesHtml, meter, who, lessonTitle, hhmm, ago, today, openDialog, later, md, diff,
  PEOPLE, DISC, STATUS, KIND, LICENSE, TARGET, TPL, CHECKS5, TEST_KIND, VERDICT, icon, allItems, itemOf, lifecycle, runInfo, nextStep, evidenceHtml, testsOf, similarHtml,
  actions, changes, taskOf, scoreHtml, when, commentsHtml, unreadMentions, lessonLine, lessonsUsed, canMerge, OWNER_OF } from "./core.js";
import { viewCompare } from "./compare.js";
import { viewDesk } from "./desks.js";
import { viewRuns, viewTickets } from "./runs.js";
import { viewAgent } from "./agent.js";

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
  const locked = ['cho_duyet', 'da_duyet', 'da_gop'].includes(l.status);
  return h`<div class="pane-h"><h3>${l.id ? lessonTitle(l) : 'Bài học mới'}</h3><span class="small muted" id="save-state">${l.updatedAt ? `Đã lưu lúc ${hhmm(l.updatedAt)}` : 'Chưa lưu'}</span></div>
  ${locked && l.status !== 'da_gop' ? h`<p class="note-info">Bài học đang ${STATUS[l.status].toLowerCase()}: tạm khóa sửa để Châu duyệt đúng bản đã gửi.</p>` : ''}
  ${ticketBanner(l)}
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
    <p class="sec">3 · Bản vào harness (tiếng Anh)</p>
    <label><span class="help">Một câu, bắt đầu bằng "When …". Bấm "Chép prompt dịch", dán vào AI của bạn, dán kết quả vào đây rồi đọc lại.</span><textarea data-l="en" rows="4" placeholder="When …">${l.en || ''}</textarea></label>
    <div class="row"><button class="btn" type="button" data-act="l-prompt">Chép prompt dịch</button></div>
  </fieldset>
  <div class="detail">${commentsHtml('lesson', l.id)}</div>`;
}
// A lesson written from a ticket shows what the agent did there, as context only: the lesson itself must stay general.
function ticketBanner(l) {
  const tk = l.ticket && S.d.state.tickets.find((t) => t.id === l.ticket);
  if (!tk) return '';
  return h`<div class="note-info stack" style="gap:6px"><b>Viết từ phiếu ${tk.id}: ${tk.title}</b>
    ${tk.excerpt ? h`<pre class="log">${tk.excerpt}</pre>` : ''}
    <span class="small">Đây là chuyện xảy ra ở một bài cụ thể. Viết thành quy tắc chung cho mọi bài cùng loại: không tên bài, không số hay tên riêng trong đề. Bộ kiểm rò rỉ vẫn chạy.</span>
    ${tk.trace ? h`<a class="small" href="#/luot/${tk.trace}?f=${tk.key || ''}">Mở lượt chạy và cờ gốc</a>` : ''}</div>`;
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
  const l = S.lesson;
  const sim = await api('/api/similar', { text: [l.en, l.khi, l.lam, l.kiem].join('\n'), self: l.id ? { type: 'lesson', id: l.id } : null }).catch(() => ({ similar: [] }));
  if (S.lesson !== l) return;
  el.innerHTML = h`<div class="pane-h"><h3>Vòng đời</h3></div><div class="detail">${nextStep({ type: 'lesson', id: l.id, by: l.by || S.as, status: l.status, review: l.review, ticket: l.ticket }, bad)}</div>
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
  if (!l || ['cho_duyet', 'da_duyet', 'da_gop'].includes(l.status) || !String(l.khi || l.topic || '').trim()) return;
  const ss = $('#save-state'); if (ss) ss.textContent = 'Đang lưu…';
  const r = await api('/api/lesson', { lesson: l });
  const isNew = !l.id;
  Object.assign(S.lesson, { id: r.lesson.id, by: r.lesson.by, status: r.lesson.status, updatedAt: r.lesson.updatedAt });
  const list = S.d.state.lessons; const i = list.findIndex((x) => x.id === r.lesson.id);
  if (i >= 0) list[i] = r.lesson; else list.unshift(r.lesson);
  if (isNew) history.replaceState(null, '', `#/bai-hoc/${r.lesson.id}`);
  // The server linked the ticket and moved it to "đang sửa": mirror that here without repainting the form being typed in.
  const tk = isNew && r.lesson.ticket && S.d.state.tickets.find((t) => t.id === r.lesson.ticket);
  if (tk) { tk.links = [...(tk.links || []), { type: 'lesson', id: r.lesson.id }]; if (tk.status === 'mo') tk.status = 'dang_sua'; later('check', lessonChecks, 50); }
  if ($('#save-state')) $('#save-state').textContent = `Đã lưu lúc ${hhmm(r.lesson.updatedAt)}`;
  const ul = $('#lesson-list'); if (ul) ul.innerHTML = lessonList().s;
}
function lessonList() {
  return h`${S.d.state.lessons.map((l) => h`<li><a class="lrow flat" href="#/bai-hoc/${l.id}" ${S.lesson?.id === l.id ? raw('aria-current="true"') : ''}>
    <div><div>${lessonTitle(l)}</div><div class="sub">${DISC[l.disc]} · ${PEOPLE[l.by]?.name || l.by}${l.seed ? ' · mẫu' : ''}${l.mergeInto && l.status !== 'da_gop' ? ` · chờ gộp vào ${l.mergeInto}` : ''}</div></div>${st(l.status)}</a></li>`)}`;
}
function viewLessons(id, query) {
  const d = S.d; const q = new URLSearchParams(query);
  if (id === 'moi' && (!S.lesson || S.lesson.id || S.lessonKey !== location.hash)) {
    const f = q.get('file') && d.state.files.find((x) => x.id === q.get('file'));
    const tk = q.get('ticket') && d.state.tickets.find((x) => x.id === q.get('ticket'));
    S.lesson = { tpl: tk ? 'bay' : 'quy_trinh', disc: q.get('disc') || tk?.disc || f?.disc || PEOPLE[S.as].discs[0], source: f ? { file: f.id, where: '' } : { own: true, where: '' },
      topic: f?.topic || '', ticket: tk?.id };
    S.lessonKey = location.hash;
  } else if (id && id !== 'moi') {
    const fresh = d.state.lessons.find((x) => x.id === id) || null;
    if (S.lesson?.id !== id) S.lesson = structuredClone(fresh);
    else if (fresh) Object.assign(S.lesson, { status: fresh.status, review: fresh.review, updatedAt: fresh.updatedAt });
  } else if (!id) S.lesson = null;
  setTimeout(lessonChecks, 0);
  const mergeable = Object.keys(DISC).some((k) => canMerge(k));
  return h`<div class="ph"><div><h1 tabindex="-1">Bài học</h1><p>Một quy tắc nhỏ: khi gặp dấu hiệu gì, làm gì, kiểm thế nào. Viết tiếng Việt; bản tiếng Anh là bản vào harness. Tự lưu khi gõ.</p></div>
    <div class="row">${mergeable ? h`<button class="btn" data-act="merge-open" data-disc="${S.lesson?.disc || ''}">Gộp vào note</button>` : ''}<a class="btn" href="#/bai-hoc/moi">Bài học mới</a></div></div>
  <div class="three">
    <aside class="pane sticky"><div class="pane-h"><h3>Bài học · ${d.state.lessons.length}</h3></div><ul class="nlist" id="lesson-list">${lessonList()}</ul></aside>
    <section class="pane">${S.lesson ? lessonForm() : h`<div class="empty" style="margin:16px"><p>Chọn một bài học ở cột trái, hoặc viết bài học mới.</p><a class="btn" href="#/bai-hoc/moi" style="margin-top:8px">Bài học mới</a></div>`}</section>
    <aside class="pane sticky" id="checks">${S.lesson ? h`<div class="pane-h"><h3>Vòng đời</h3></div><div class="detail">${lifecycle(S.lesson.status)}<p class="small muted">Đang kiểm…</p></div>` : h`<div class="pane-h"><h3>Vòng đời</h3></div><p class="detail small muted">Mở một bài học để xem bước tiếp theo.</p>`}</aside>
  </div>`;
}

// ---------- page 4: skill notes ----------
async function openNote(name) {
  const r = await api(`/api/note/${name}`);
  S.note = name; S.noteText = r.text; S.noteCur = r.current; S.noteTab = S.noteOpenTab || 'edit'; S.noteOpenTab = null; S.noteSaved = r.draft?.at || null;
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
  const name = S.note;
  // Only the lines this draft adds are compared, so a long note does not match itself everywhere.
  const cur = new Set(S.noteCur.split(/\r?\n/));
  const added = S.noteText.split(/\r?\n/).filter((x) => x.trim() && !cur.has(x)).join('\n');
  const sim = added.length > 40 ? await api('/api/similar', { text: added, self: { type: 'note', id: name } }).catch(() => ({ similar: [] })) : { similar: [] };
  if (S.note !== name) return;
  const used = S.d.runs.filter((r) => r.pushed.includes(name)).length; const opened = S.d.runs.filter((r) => r.opened.includes(name)).length;
  el.innerHTML = h`<div class="pane-h"><h3>Vòng đời</h3></div><div class="detail">${n?.draft || S.noteText !== S.noteCur ? nextStep(noteItem(), bad) : h`<p class="small muted">Bản đang dùng trong harness. Sửa nội dung sẽ tạo bản nháp.</p>`}</div>
    <div class="pane-h"><h3>Kiểm</h3></div><div class="detail">${issuesHtml(c.issues)}
    <div class="stack" style="gap:4px"><span class="small"><b>Dòng danh mục agent thấy</b></span><div class="catline">${c.catalog}</div>
    <p class="small muted">Note tham khảo không được đẩy sẵn: agent chỉ mở khi dòng này khớp với bài. Viết "Use when" bằng từ ngữ đề hay dùng.</p></div>
    <div class="stack" style="gap:4px"><span class="small"><b>Agent đã dùng note này</b></span>
      <p class="small">${S.d.runs.length} lượt có log: đẩy sẵn ở ${used} lượt, agent tự mở ở ${opened} lượt. <a href="#/agent?tab=danh-muc">Xem cả danh mục</a></p></div>
    ${added ? h`<div class="stack" style="gap:4px"><span class="small"><b>Phần mới giống mục khác</b></span>${similarHtml(sim.similar)}</div>` : ''}</div>`.s;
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
      <div class="tabbody">${body}</div>
      <div class="detail">${commentsHtml('note', S.note)}</div>`;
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
    <div class="row"><button class="btn primary" data-act="publish" ${approved.length ? '' : 'disabled'}>Xuất bản phiên bản ${pub.version + 1}</button><span class="small muted">${approved.length ? `${approved.length} mục sẽ vào harness. Phiếu lỗi gắn với các mục này chuyển sang "Chờ đo lại".` : 'Cần ít nhất một mục đã duyệt.'}</span></div>
    <section class="card stack"><h2>Lịch sử phiên bản kiến thức</h2>
      ${S.d.state.versions.length ? h`<table class="tbl"><tr><th>Phiên bản</th><th>Lúc</th><th>Người</th><th class="num">Tệp</th><th>Mục mới</th></tr>
        ${S.d.state.versions.map((v) => h`<tr><td>v${v.version}</td><td>${when(v.at)}</td><td>${who(v.by)}</td><td class="num">${v.files}</td><td class="small">${v.items.map((i) => i.title).join(', ') || '—'}</td></tr>`)}</table>`
        : h`<p class="small muted">${pub.version ? `Phiên bản hiện tại ${pub.version} (${(pub.files || []).length} tệp, ${when(pub.at)}); các phiên bản trước bản sửa này không có lịch sử.` : 'Chưa xuất bản lần nào.'}</p>`}
    </section></div>`;
  return h`<div class="ph"><div><h1 tabindex="-1">Thử và duyệt</h1><p>Mọi bài học, note, tài nguyên phải tự thử trước khi gửi duyệt. Hỏi thử không tốn lượt chạy; chạy thử dùng chung hạn mức Antigravity.</p></div></div>
  <div class="tabs page-tabs" role="tablist">${tabs.map(([k, l]) => h`<a role="tab" href="#/thu?tab=${k}" aria-selected="${tab === k}">${l}</a>`)}</div>
  <div style="margin-top:16px">${body}</div>`;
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
  const tk = x.ticket && S.d.state.tickets.find((t) => t.id === x.ticket);
  const tried = testsOf(type, id).length;
  const dlg = openDialog(`Duyệt · ${x.title}`, h`${x.text ? h`<div class="catline">${x.text}</div>` : h`<a href="${x.href}">Mở để đọc toàn văn</a>`}
    ${tk ? h`<p class="small">Sửa cho phiếu <a href="#/phieu?p=${tk.id}">${tk.id}: ${tk.title}</a>${tk.task ? ` · bài ${tk.task}` : ''}</p>` : ''}
    <div class="stack" style="gap:6px"><span class="small"><b>Bằng chứng thử · ${tried}</b></span>${evidenceHtml(type, id, true)}</div>
    <fieldset class="checks5"><legend class="small"><b>Kiểm 5 điều</b> (đủ 5 mới nhận được)</legend>${CHECKS5.map((c, i) => h`<label><input type="checkbox" data-c="${i}" ${i === 4 && tried ? 'checked' : ''}> ${c}</label>`)}</fieldset>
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
// Two groups: see what the agent does and what went wrong; write and ship knowledge.
const NAV = [['Agent và lỗi', [['ban', 'Bàn của tôi'], ['luot', 'Lượt chạy'], ['do', 'So sánh phiên bản'], ['phieu', 'Phiếu lỗi'], ['agent', 'Agent thấy gì']]],
  ['Kiến thức', [['tai-lieu', 'Tài liệu'], ['bai-hoc', 'Bài học'], ['skill', 'Skill'], ['thu', 'Thử và duyệt']]]];
setRender(render);
function render() {
  if (!S.d) return;
  const hash = location.hash || '#/ban';
  const [path, query] = hash.split('?');
  const parts = path.split('/');
  const page = parts[1] || 'ban';
  const chau = S.as === 'chau';
  const badge = { thu: allItems().filter((x) => (chau ? x.status === 'cho_duyet' : x.status === 'dang_thu' && x.by === S.as)).length,
    phieu: S.d.state.tickets.filter((t) => t.owner === S.as && ['mo', 'dang_sua'].includes(t.status)).length, ban: unreadMentions().length };
  $('#nav').innerHTML = NAV.map(([grp, list]) => h`<p class="grp">${grp}</p>${list.map(([k, label]) => h`<a href="#/${k}" ${page === k ? raw('aria-current="page"') : ''}><span class="row" style="gap:10px">${raw(icon(k))}${label}</span>${badge[k] ? h`<span class="badge-n" aria-label="${badge[k]} việc">${badge[k]}</span>` : ''}</a>`)}`.s).join('');
  const view = { ban: () => viewDesk(), luot: () => viewRuns(parts[2], query), do: () => viewCompare(), phieu: () => viewTickets(query), agent: () => viewAgent(query),
    'tai-lieu': () => viewFiles(query), 'bai-hoc': () => viewLessons(parts[2], query), skill: () => viewSkill(parts[2]), thu: () => viewTest(query) }[page] || viewDesk;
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
  const t = e.target.closest('button, [data-file], [data-act]');
  if (!t || t.closest('dialog')) return;
  try {
    const a = t.dataset.act;
    if (a && actions[a]) return await actions[a](t, e);
    if (t.dataset.flow) return await flow(t.dataset.flow);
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
  if (el.dataset?.inp && changes[el.dataset.inp] && !el.closest('dialog')) return changes[el.dataset.inp](el, e);
  if (el.matches('[data-l]')) { later('check', lessonChecks); later('save', autosaveLesson, 1200); return; }
  if (el.matches('[data-note]')) { S.noteText = el.value; later('check', noteChecks); later('save', autosaveNote, 1200); return; }
  if (el.matches('[data-use]')) { S.staged[Number(el.dataset.use)].use = el.value; return; }
  if (el.matches('[data-meta="topic"]')) { S.meta.topic = el.value; return; }
  if (el.matches('[data-nfilter]')) { S.noteFilter = el.value; const ul = $('#note-list'); if (ul) ul.innerHTML = noteList().s; }
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.closest('dialog')) return;
  if (el.dataset.chg && changes[el.dataset.chg]) { try { return await changes[el.dataset.chg](el, e); } catch (err) { return toast(err.message, 'bad'); } }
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

// ---------- #6 Gộp bài học vào note: when lessons-<ngành>.md nears 1.000 words, move proven lessons into a note ----------
// The lessons go into a draft of the chosen note (normal lifecycle: thử, duyệt, xuất bản). When that note is published,
// the lessons become "Đã gộp vào note" and leave the lessons file (server.mjs publish).
const MERGE_AT = 0.85;
function mergeDialog(disc0) {
  const discs = Object.keys(DISC).filter((k) => canMerge(k));
  let disc = discs.includes(disc0) ? disc0 : discs[0];
  const dlg = openDialog('Gộp bài học vào note', h`<div data-mbody></div>`,
    h`<span class="small tag-bad" data-msg></span><button class="btn" data-mprompt>Chép prompt gộp gọn</button><button class="btn primary" data-mgo>Tạo bản nháp note</button>`);
  const body = dlg.querySelector('[data-mbody]');
  const picked = () => [...dlg.querySelectorAll('[data-ml]:checked')].map((x) => x.value);
  const lessonsOf = () => S.d.state.lessons.filter((l) => l.disc === disc && l.status === 'trong_harness');
  const notesOf = () => S.d.notes.filter((n) => n.disc === disc && n.type !== 'lessons');
  const words = (t) => String(t).split(/\s+/).filter(Boolean).length;
  const section = (ids) => S.d.state.lessons.filter((l) => ids.includes(l.id)).map((l) => `- ${lessonLine(l)}`).join('\n');
  const update = () => {
    const note = dlg.querySelector('[data-mn]')?.value; const n = notesOf().find((x) => x.name === note);
    const sec = section(picked());
    const after = (n?.words || 0) + words(sec) + (sec ? 5 : 0);
    dlg.querySelector('[data-mp]').textContent = sec ? `## Team lessons (merged ${new Date().toISOString().slice(0, 10)})\n${sec}` : 'Chọn bài học ở trên.';
    dlg.querySelector('[data-mw]').innerHTML = n ? h`${note}.md sẽ có khoảng <b>${after}</b>/${n.limit} chữ ${after > n.limit ? h`<span class="tag-bad">: vượt ngân sách. Tạo bản nháp xong, dùng "Chép prompt gộp gọn" để AI viết lại gọn hơn, rồi dán vào note.</span>` : ''}`.s : '';
    dlg.querySelector('[data-mgo]').disabled = !picked().length || !note;
  };
  const draw = () => {
    const used = lessonsUsed(disc); const list = lessonsOf(); const ready = list.filter((l) => !l.mergeInto); const pending = list.filter((l) => l.mergeInto);
    const notes = notesOf();
    body.innerHTML = h`<div class="ctl3"><label class="f">Ngành<select data-md>${discs.map((k) => h`<option value="${k}" ${k === disc ? 'selected' : ''}>${DISC[k]}</option>`)}</select></label>
        <label class="f">Note đích<select data-mn>${notes.map((n) => h`<option value="${n.name}" ${n.name === (DISC_NOTE[disc] || '') ? 'selected' : ''}>${n.name}.md · ${n.words}/${n.limit}${n.draft ? ` · ${STATUS[n.draft.status].toLowerCase()}` : ''}</option>`)}</select></label></div>
      <div class="stack" style="gap:4px"><span class="small"><b>lessons-${FILE_OF[disc]}.md</b> · ${used}/1000 chữ</span>${meter(used, 1000)}
        <span class="small muted">${used >= MERGE_AT * 1000 ? 'Sắp đầy: nên gộp ngay.' : `Còn ${1000 - used} chữ. Gộp sớm cũng được nếu các bài học đã chạy ổn.`}</span></div>
      <fieldset class="checks5"><legend class="small"><b>Bài học đang trong harness · ${ready.length}</b> (chọn những bài đã chạy ổn, cùng chủ đề càng tốt)</legend>
        ${ready.length ? ready.map((l) => h`<label><input type="checkbox" data-ml value="${l.id}"> ${lessonTitle(l)} <span class="small muted">· ${words(lessonLine(l))} chữ · ${who(l.by)}</span></label>`)
          : h`<p class="small muted">Chưa có bài học nào của ngành này đang trong harness. Bài học phải được duyệt và xuất bản trước khi gộp.</p>`}</fieldset>
      ${pending.length ? h`<p class="small muted">Đang chờ gộp: ${pending.map((l) => `${lessonTitle(l)} → ${l.mergeInto}`).join('; ')}.</p>` : ''}
      <span class="small"><b>Phần sẽ thêm vào cuối note</b></span><pre class="log" data-mp></pre><p class="small" data-mw></p>`.s;
    update();
  };
  draw();
  dlg.onchange = (e) => { if (e.target.matches('[data-md]')) { disc = e.target.value; draw(); } else update(); };
  dlg.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || b.matches('[data-close]')) return;
    const msg = dlg.querySelector('[data-msg]'); const note = dlg.querySelector('[data-mn]')?.value; const ids = picked();
    try {
      if (b.matches('[data-mprompt]')) {
        if (!ids.length || !note) { msg.textContent = 'Chọn bài học và note đích trước.'; return; }
        const cur = await api(`/api/note/${note}`); const n = notesOf().find((x) => x.name === note);
        return copy(`Gộp các quy tắc sau vào note kỹ năng "${note}.md" của một AI agent làm bài kỹ thuật ngành ${DISC[disc]}.
Yêu cầu:
- Giữ nguyên dòng 1 (# tiêu đề) và dòng 2 (Use when: …); dòng Use when tối đa 30 chữ.
- Viết tiếng Anh, câu mệnh lệnh ngắn. Đưa mỗi quy tắc vào đúng mục có sẵn của note; không lặp ý đã có; hai quy tắc trùng thì hợp nhất.
- Quy tắc nào mâu thuẫn với nội dung có sẵn thì KHÔNG tự chọn: liệt kê ở cuối câu trả lời, ngoài note.
- Toàn bộ note tối đa ${n?.limit || 1700} chữ. Không tên dự án, tên bài hay số riêng của một đề; không tên công cụ.
- Trả lại toàn bộ note đã sửa, rồi danh sách mâu thuẫn (nếu có).

Quy tắc cần gộp:
${section(ids)}

Note hiện tại:
"""
${cur.text}
"""`, 'Đã chép prompt gộp. Dán kết quả của AI vào note đích, xem tab So sánh rồi gửi thử.');
      }
      if (b.matches('[data-mgo]')) {
        const r = await api('/api/merge', { disc, note, lessons: ids });
        dlg.close();
        toast(`Đã đưa ${r.lessons.length} bài học vào bản nháp ${note}.md (${r.words} chữ). Xem tab So sánh, rút gọn nếu cần, rồi gửi thử.`);
        await refresh();
        S.note = null; S.noteOpenTab = 'diff'; location.hash = `#/skill/${note}`;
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

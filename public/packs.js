// Project packs (the box "Gửi dự án của bạn cho đội" on the desk): one way for every member to hand their project to the
// team. The member copies PACK_PROMPT into the AI that works in their project; the AI lays the project out in one
// fixed shape ("ple-pack/1": manifest.json, TOM-TAT.md, tools/, skills/, tai-lieu/, ket-qua/) and zips it; the member
// drops the zip here. The server checks it (POST /api/pack: key files, text that looks like a key, the shape) and the
// whole team can read the summary and download the zip (GET /api/pack-doc/<id>, /api/pack-file/<id>).
// Every text that comes from a pack goes through h`` (escaped); the summary page goes through md(), which escapes too.
import { S, h, raw, api, toast, refresh, render, copy, openDialog, md, who, when, ago, avatar, actions, icon } from './core.js';

export const PACK_PROMPT = `Bạn là kỹ sư phần mềm làm việc ngay trong thư mục dự án của tôi. Tôi là thành viên đội PLE (cuộc thi Kaggle về agent làm bài kỹ thuật). Trưởng nhóm cần nắm dự án của tôi qua một gói theo cấu trúc chung của đội. Hãy tạo gói đó. Chỉ đọc và chép: không sửa, không xóa, không chạy lại gì trong dự án.

1. TẠO THƯ MỤC GÓI
Tạo thư mục ple-pack/ ở gốc dự án (đã có thì làm lại nội dung của riêng thư mục này), đúng cấu trúc sau:
  ple-pack/
    manifest.json   mục lục để web đọc (mẫu ở mục 3)
    TOM-TAT.md      một trang cho người đọc (mục 4)
    tools/          script, tool, đoạn mã tôi viết hay sửa để chạy bài hoặc để đo (chép nguyên tệp, giữ tên)
    skills/         note kiến thức, prompt, hướng dẫn cho agent (.md, .txt)
    tai-lieu/       bảng tra, công thức, ghi chú kỹ thuật tôi tự soạn (ưu tiên .md, .csv, .json)
    ket-qua/        điểm và tóm tắt các lượt tôi đã chạy (bảng .md hay .csv; không chép log thô)
Thư mục nào không có gì để chép thì không cần tạo. Tệp nào không thuộc bốn thư mục trên thì không đưa vào gói.

2. KHÔNG ĐƯỢC CHO VÀO GÓI
- Khóa, token, mật khẩu, tệp .env, tệp credential, .pem, .key. Gặp khóa ghi thẳng trong mã thì trong bản chép thay bằng chữ KHOA_DA_BO và ghi tên tệp đó vào TOM-TAT.md.
- Thư mục grader/, artifacts/, tests/ của bộ dữ liệu; đáp án; kết quả chi tiết của bộ chấm.
- Đề bài và hồ sơ của bài (PDF, bản vẽ, bảng tính của bộ dữ liệu); sách và tiêu chuẩn có bản quyền.
- node_modules, .git, môi trường ảo, tệp nhị phân, ảnh, video, log thô, tệp lớn hơn 300 KB.
Cả gói sau khi nén phải dưới 3 MB. Vượt thì bỏ tệp lớn nhất trước, và ghi tên các tệp đã bỏ vào TOM-TAT.md.

3. manifest.json (UTF-8, đúng các khóa này)
{
  "format": "ple-pack/1",
  "project": "tên ngắn của dự án",
  "owner": "tên tôi",
  "made": "YYYY-MM-DD",
  "summary": "Hai ba câu: dự án này làm gì cho đội.",
  "status": "Một câu: đang làm tới đâu.",
  "next": ["việc còn dở thứ nhất", "việc còn dở thứ hai"],
  "items": [
    { "path": "tools/ten_tep.py", "kind": "tool", "what": "Một câu: tệp này làm gì.", "run": "python tools/ten_tep.py <tham số>" }
  ]
}
- Mỗi tệp trong tools/, skills/, tai-lieu/, ket-qua/ có đúng một dòng trong "items". "path" tính từ gốc gói và dùng dấu /.
- "kind" là một trong: tool, skill, tai-lieu, ket-qua, khac. "run" chỉ cần cho tool.
- Viết "what" sau khi đọc tệp, không đoán theo tên tệp.

4. TOM-TAT.md (tiếng Việt, khoảng một trang)
Các mục, theo thứ tự: Dự án này là gì. Trong gói có gì (bảng: tệp, loại, làm gì). Cách chạy (lệnh, cần cài gì). Đã đo được gì (điểm, thời gian, chi phí; ghi rõ số nào là số đo, số nào là ước lượng). Việc còn dở. Điều cần trưởng nhóm quyết.
Không viết điều chưa kiểm; chỗ không chắc thì ghi "chưa kiểm".

5. NÉN THÀNH MỘT TỆP .ZIP (bắt buộc: web chỉ nhận .zip)
Nén nội dung của ple-pack/ thành ple-pack-<tên tôi không dấu>-<YYYYMMDD>.zip, đặt ở gốc dự án:
- Windows PowerShell: Compress-Archive -Path ple-pack\\* -DestinationPath ple-pack-<tên>-<ngày>.zip -Force
- macOS hoặc Linux: (cd ple-pack && zip -r ../ple-pack-<tên>-<ngày>.zip .)
Mở lại tệp zip để kiểm: có manifest.json và TOM-TAT.md, mọi "path" trong manifest.json đều có trong zip, dung lượng dưới 3 MB.

6. BÁO LẠI CHO TÔI
Đường dẫn tệp zip và dung lượng; số tệp theo từng loại; những gì đã để ngoài gói và vì sao; những chỗ bạn không chắc. Tôi sẽ tự kéo tệp zip vào ô "Thả gói .zip vào đây" trên web của đội.`;

const KIND = { tool: 'tool', skill: 'skill', 'tai-lieu': 'tài liệu', 'ket-qua': 'kết quả', khac: 'tệp khác' };
const size = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round((n || 0) / 1024)).toLocaleString('vi-VN')} KB`);
const packsOf = () => S.d.state.packs || [];
const canDrop = (p) => S.as === 'chau' || p.by === S.as;
// "3 tool · 2 skill · 1 kết quả": what a pack holds, said as words.
const holds = (p) => Object.keys(KIND).filter((k) => p.counts?.[k]).map((k) => h`<b>${p.counts[k]}</b> ${KIND[k]}`);

// What the last drop came to: kept in S so it stays on the page after the list is loaded again.
function message() {
  const m = S.pkMsg;
  if (!m) return h`<p class="small muted" id="pk-msg" role="status"></p>`;
  if (m.busy) return h`<p class="small muted" id="pk-msg" role="status">Đang tải lên và kiểm gói…</p>`;
  if (m.ok) return h`<div class="pk-msg" id="pk-msg" role="status"><p class="small"><b class="tag-ok">Đã nhận.</b> ${m.ok}</p>
    ${m.warnings?.length ? h`<p class="small muted">Gói vẫn dùng được, nhưng nên sửa ở lần gửi sau:</p><ul class="small">${m.warnings.map((w) => h`<li>${w}</li>`)}</ul>` : ''}</div>`;
  return h`<div class="pk-msg" id="pk-msg" role="alert"><p class="small"><b class="tag-bad">Chưa nhận gói.</b> Sửa các điểm sau (dán nguyên danh sách này cho AI của bạn), nén lại rồi thả lần nữa:</p>
    <ul class="small">${m.problems.map((w) => h`<li>${w}</li>`)}</ul></div>`;
}
function packRow(p) {
  const what = holds(p);
  return h`<li class="pk-row">${avatar(p.by, 'lg')}
    <div class="stack" style="gap:4px"><p class="pk-name"><b>${p.project}</b><span class="small muted"> · bản ${p.v} · ${who(p.by)} gửi ${ago(p.at)}</span></p>
      <p class="small">${p.summary}</p>
      <p class="small muted">${what.length ? what.map((x, i) => h`${i ? ' · ' : ''}${x}`) : 'chưa kể tệp nào'} · ${p.files} tệp · ${size(p.size)}${p.status ? h` · ${p.status}` : ''}</p></div>
    <div class="row pk-acts"><button class="btn sm" data-act="pk-open" data-id="${p.id}">Xem tóm tắt</button><a class="btn sm" href="/api/pack-file/${p.id}" download>Tải về</a>
      ${canDrop(p) ? h`<button class="quiet-act danger" data-act="pk-del" data-id="${p.id}">Xóa</button>` : ''}</div></li>`;
}
export function packBox() {
  const list = packsOf();
  const all = S.pkAll || list.length <= 4;
  // Section 1 of the desk (Châu, 2026-12-17): three steps side by side, one action each, then one wide drop zone.
  return h`<section class="card pk spot" aria-labelledby="pk-h">
    <div class="spot-h"><h2 id="pk-h">Gửi dự án của bạn cho đội</h2>
      <p>Ba bước, vài phút. AI của bạn xếp tool, skill, tài liệu và kết quả theo cùng một cấu trúc; cả đội xem và tải được.</p></div>
    <ol class="pk-steps3">
      <li><span class="pk-n" aria-hidden="true">1</span><b>Chép prompt</b><span class="small muted">Prompt chung của đội, chỉ đọc và chép, không sửa gì trong dự án.</span>
        <span class="row pk-copy"><button class="btn" data-act="pk-copy">Chép prompt đóng gói</button><button class="quiet-act" data-act="pk-read">Xem prompt</button></span></li>
      <li><span class="pk-n" aria-hidden="true">2</span><b>Dán vào AI của bạn</b><span class="small muted">Mở AI ngay trong thư mục dự án (Claude Code, Antigravity…) rồi dán. AI tạo <span class="mono">ple-pack/</span> và một tệp <span class="mono">.zip</span> dưới 3 MB, không có khóa hay đề bài.</span></li>
      <li><span class="pk-n" aria-hidden="true">3</span><b>Thả tệp .zip vào ô dưới</b><span class="small muted">Gửi lại cùng dự án thì thành bản mới của gói đó; bản cũ vẫn tải được.</span></li>
    </ol>
    <div class="drop pk-drop" id="pk-drop" tabindex="0" role="button" aria-label="Chọn hoặc kéo thả gói .zip của dự án">
      ${raw(icon('tai-lieu'))}<p><b>Thả gói .zip vào đây</b></p><p class="small">hoặc bấm để chọn tệp · tối đa 3 MB</p>
      <input type="file" id="pk-pick" accept=".zip,application/zip" hidden></div>
    ${message()}
    <div class="stack" style="gap:8px"><h3>Gói của đội · ${list.length}</h3>
      ${list.length ? h`<ul class="pk-list">${(all ? list : list.slice(0, 4)).map(packRow)}</ul>
        ${all ? '' : h`<div><button class="quiet-act" data-act="pk-all">Xem cả ${list.length} gói</button></div>`}`
    : h`<p class="empty">Chưa ai gửi gói nào. Gói đầu tiên sẽ hiện ở đây cho cả đội.</p>`}</div>
  </section>`;
}

async function uploadPack(file) {
  if (!file) return;
  const fail = (line) => { S.pkMsg = { problems: [line] }; render(); };
  if (!/\.zip$/i.test(file.name)) return fail('Web chỉ nhận tệp .zip: bảo AI nén thư mục ple-pack thành zip (bước 5 của prompt).');
  if (file.size > S.d.limits.upload) return fail(`Gói nặng ${size(file.size)}, quá 3 MB: bảo AI bỏ dữ liệu nặng, ảnh và log thô rồi nén lại.`);
  S.pkMsg = { busy: true }; render();
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  try {
    const r = await api('/api/pack', { fileName: file.name, data: btoa(bin) });
    const p = r.pack;
    S.pkMsg = { ok: `Gói "${p.project}", bản ${p.v}: ${p.files} tệp, ${size(p.size)}. Cả đội đã thấy ở danh sách bên dưới.`, warnings: p.warnings || [] };
    toast(p.v > 1 ? `Đã nhận bản ${p.v} của gói ${p.project}` : `Đã nhận gói ${p.project}`);
    await refresh();
  } catch (err) {
    S.pkMsg = { problems: err.info?.problems?.length ? err.info.problems : [err.message] };
    render();
  }
}
actions['pk-copy'] = () => copy(PACK_PROMPT, 'Đã chép prompt. Dán vào AI đang mở trong thư mục dự án của bạn.');
actions['pk-read'] = () => openDialog('Prompt đóng gói dự án', h`<p class="small muted">${PACK_PROMPT.length.toLocaleString('vi-VN')} ký tự · chỉ đọc và chép · không đưa khóa, đề bài hay phần chấm vào gói · kết quả là một tệp .zip</p>
  <textarea class="mo-text pk-prompt" readonly rows="18" aria-label="Nội dung prompt đóng gói dự án">${PACK_PROMPT}</textarea>`, h`<button class="btn primary" data-act="pk-copy">Chép prompt đóng gói</button>`);
actions['pk-all'] = () => { S.pkAll = true; render(); };
actions['pk-open'] = async (el) => {
  const p = packsOf().find((x) => x.id === el.dataset.id); if (!p) return;
  let text = '';
  try { text = (await api(`/api/pack-doc/${p.id}`)).text || ''; } catch (e) { text = ''; toast(e.message, 'bad'); }
  const older = (p.history || []);
  openDialog(`${p.project} · bản ${p.v}`, h`<p class="small muted">${who(p.by)} gửi ${when(p.at)}${p.owner ? ` · người làm: ${p.owner}` : ''}${p.made ? ` · đóng gói ${p.made}` : ''} · ${p.files} tệp · ${size(p.size)}</p>
    ${p.status ? h`<p><b>Đang ở đâu:</b> ${p.status}</p>` : ''}
    ${p.next?.length ? h`<div><b>Việc còn dở</b><ul>${p.next.map((x) => h`<li>${x}</li>`)}</ul></div>` : ''}
    ${p.warnings?.length ? h`<div class="small muted"><b>Web nhắc về gói này</b><ul>${p.warnings.map((x) => h`<li>${x}</li>`)}</ul></div>` : ''}
    ${p.items?.length ? h`<h3>Trong gói · ${p.items.length} tệp</h3><div style="overflow-x:auto"><table class="tbl pk-tbl"><tr><th>Tệp</th><th>Loại</th><th>Làm gì</th></tr>
      ${p.items.map((x) => h`<tr><td class="mono small">${x.path}</td><td class="small">${KIND[x.kind] || x.kind}</td><td class="small">${x.what || '—'}${x.run ? h`<br><span class="mono">${x.run}</span>` : ''}</td></tr>`)}</table></div>` : ''}
    <h3>Trang tóm tắt (TOM-TAT.md)</h3>
    ${text ? h`<div class="doc">${raw(md(text))}</div>` : h`<p class="empty">Không đọc được trang tóm tắt của gói này.</p>`}
    ${older.length ? h`<h3>Các bản trước · ${older.length}</h3><ul class="small pk-old">${older.map((x) => h`<li>Bản ${x.v} · ${when(x.at)} · ${x.files ?? '—'} tệp · ${size(x.size)}
      ${x.file ? h` · <a href="/api/pack-file/${p.id}?v=${x.v}" download aria-label="Tải bản ${x.v} của gói ${p.project}">Tải bản ${x.v}</a>` : h` · <span class="muted">không còn giữ tệp</span>`}</li>`)}</ul>` : ''}`,
  h`<a class="btn primary" href="/api/pack-file/${p.id}" download>Tải gói này (.zip)</a>`);
};
actions['pk-del'] = (el) => {
  const p = packsOf().find((x) => x.id === el.dataset.id); if (!p) return;
  const dlg = openDialog(`Xóa gói ${p.project}?`, h`<p>Gói và ${p.history?.length ? `${p.history.length} bản trước của nó` : 'tệp zip của nó'} sẽ bị xóa khỏi web. Việc này không hoàn lại được; bản trên máy người gửi không bị ảnh hưởng.</p>`,
    h`<span class="small tag-bad" data-msg role="alert"></span><button class="btn primary" data-yes>Xóa gói</button>`);
  dlg.querySelector('[data-yes]').onclick = async () => {
    try { await api('/api/pack-delete', { id: p.id }); dlg.close(); S.pkMsg = null; toast('Đã xóa gói'); await refresh(); } catch (e) { dlg.querySelector('[data-msg]').textContent = e.message; }
  };
};
document.addEventListener('click', (e) => { if (e.target.closest('#pk-drop') && !e.target.closest('#pk-pick')) document.getElementById('pk-pick')?.click(); });
document.addEventListener('keydown', (e) => { if (e.target.closest?.('#pk-drop') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); document.getElementById('pk-pick')?.click(); } });
document.addEventListener('change', (e) => { if (e.target.id === 'pk-pick') uploadPack(e.target.files[0]); });
document.addEventListener('dragover', (e) => { const z = e.target.closest?.('#pk-drop'); if (z && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const z = e.target.closest?.('#pk-drop'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
document.addEventListener('drop', (e) => { const z = e.target.closest?.('#pk-drop'); if (z && e.dataTransfer?.files?.length) { e.preventDefault(); z.classList.remove('over'); uploadPack(e.dataTransfer.files[0]); } });

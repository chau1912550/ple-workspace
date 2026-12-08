// Lượt chạy (run room: what the agent did, which notes it used, its flags) and Phiếu lỗi (each flag gets one fixer).
// Data: run_digest.py digests and results summaries through server.mjs. Never grader output.
import { S, $, h, raw, api, toast, refresh, render, openDialog, copy, DISC, PEOPLE, OWNER_OF, TSTATUS, JUDGE, who, when, ago, scoreHtml, taskOf, myTaskDiscs,
  flagMeta, clsName, clsChip, verdictOf, ticketOfFlag, actions, changes, md, itemOf, st, later, commentsHtml, sendComment, insertMention, allItems } from './core.js';
import { viewCompare } from './compare.js';

const CLS_ORDER = ['ky_su', 'ha_tang', 'cong_cu', 'nhip', 'ket_thuc', 'code_agent'];
const CLASS_OWNER = { ha_tang: 'hoc', cong_cu: 'phuong', nhip: 'phuong', ket_thuc: 'phuong', code_agent: 'phuong' };
export const ownerFor = (cls, task) => CLASS_OWNER[cls] || OWNER_OF[taskOf(task)?.disc] || 'chau';
const STATUS_LABEL = { nhap: 'nháp', dang_thu: 'đang thử', cho_duyet: 'chờ duyệt', da_duyet: 'đã duyệt', trong_harness: 'trong harness', tra_lai: 'bị trả lại' };
const ENDED = { answered: 'Có câu trả lời', quota: 'Hết hạn mức', no_answer: 'Không có câu trả lời', stalled: 'Bị kẹt' };
// Round first, then split, so 59.6 s reads 1:00 (not 0:60).
const clock = (t) => { const s = Math.round(t); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtN = (n) => (typeof n === 'number' ? n.toLocaleString('vi-VN') : '—');
const digestOf = (task, date) => S.d.runs.find((r) => r.task === task && Math.abs(Date.parse(String(r.started).replace(' ', 'T')) - Date.parse(String(date).replace(' ', 'T'))) < 6 * 60e3);
const loading = (t) => h`<div class="ph"><div><h1 tabindex="-1">Lượt chạy</h1><p>${t}</p></div></div>`;

// ---------- list ----------
// Who sees which tasks here: engineers their own disciplines; Châu, Phương and Học every task (server: SEES_ALL).
const seesAll = () => ['chau', 'phuong', 'hoc'].includes(S.as);
const mineTask = (taskId) => seesAll() || myTaskDiscs().includes(taskOf(taskId)?.disc);
const myTasks = () => {
  const order = [...myTaskDiscs(), 'E', 'M', 'C', 'S'];
  return S.d.tasks.filter((t) => mineTask(t.id)).sort((a, b) => order.indexOf(a.disc) - order.indexOf(b.disc) || a.id.localeCompare(b.id));
};
export function viewRuns(trace, query) {
  if (trace) return runDetail(trace, query);
  const kit = new URLSearchParams(query).get('bai');
  if (kit) return runKit(kit);
  const tab = new URLSearchParams(query).get('tab') || 'bai';
  const tasks = myTasks();
  const tabs = h`<div class="tabs page-tabs" role="tablist" style="margin-bottom:16px">
    <a role="tab" href="#/luot" aria-selected="${tab === 'bai'}">${seesAll() ? 'Các bài' : 'Bài của tôi'} · ${tasks.length}</a>
    <a role="tab" href="#/luot?tab=luot" aria-selected="${tab === 'luot'}">Lượt đã có · ${S.d.runs.filter((r) => mineTask(r.task)).length}</a>
    <a role="tab" href="#/luot?tab=so-sanh" aria-selected="${tab === 'so-sanh'}">So sánh phiên bản</a>
  </div>`;
  if (tab === 'bai') {
    return h`<div class="ph"><div><h1 tabindex="-1">Lượt chạy</h1><p>${seesAll() ? 'Mọi bài dev.' : `Các bài ngành ${myTaskDiscs().map((d) => DISC[d]).join(', ')} của bạn.`} Mở một bài để lấy Bộ chạy bài: chạy bài trên máy của bạn, đọc log, rồi tải gói lượt chạy lên đây.</p></div></div>
    ${tabs}${tasks.length ? h`<div class="kit-grid">${tasks.map(taskCard)}</div>` : h`<p class="empty">Bạn chưa phụ trách ngành nào. Hỏi Châu để được giao bài.</p>`}`;
  }
  if (tab === 'so-sanh') {
    return h`<div class="ph"><div><h1 tabindex="-1">Lượt chạy</h1><p>Đối chiếu điểm giữa hai mốc trên cả ${S.d.tasks.length} bài dev để biết bản sửa giúp tăng hay tụt điểm.</p></div>
      <button class="btn primary" data-act="cmp-copy">Chép bảng so sánh</button></div>${tabs}${viewCompare(true)}`;
  }
  const f = S.runsFilter; const myD = myTaskDiscs();
  const keep = (task) => { const t = taskOf(task); return mineTask(task) && (!f.disc || t?.disc === f.disc) && (!f.mine || myD.includes(t?.disc)); };
  const runs = S.d.runs.filter((r) => keep(r.task));
  const scores = S.d.scores.filter((r) => keep(r.task));
  return h`<div class="ph"><div><h1 tabindex="-1">Lượt chạy</h1><p>Agent đã làm gì trong từng lượt: bước nào, mở note nào, sai ở đâu. Bấm một cờ lỗi để mở phiếu cho đúng người sửa.</p></div></div>
  ${tabs}
  ${seesAll() ? h`<div class="row" style="margin-bottom:16px"><select data-chg="runs-disc" aria-label="Lọc theo ngành"><option value="">Mọi ngành</option>${['E', 'M', 'C', 'S'].map((k) => h`<option value="${k}" ${f.disc === k ? 'selected' : ''}>${DISC[k]}</option>`)}</select>
    ${myD.length ? h`<label class="row small"><input type="checkbox" data-chg="runs-mine" ${f.mine ? 'checked' : ''}> Bài ngành của tôi</label>` : ''}</div>` : ''}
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
      ${ec?.rows.length ? h`<span class="chip">Đối chiếu kỹ sư ${ec.rows.length} hạng mục${ec.rows.some((x) => x.ok === 'sai') ? `, ${ec.rows.filter((x) => x.ok === 'sai').length} sai` : ''}</span>` : ''}
      ${r.uploaded ? h`<span class="chip">Tải lên bởi ${who(r.uploaded.by)} · ${ago(r.uploaded.at)}</span>` : ''}</div></a>`;
}

// ---------- Bộ chạy bài: one task, run on the member's machine, read, view, pack, upload ----------
const GRADING = {
  checks: { short: 'script kiểm', text: 'script chấm tự động kiểm từng mục cụ thể trong bài nộp (số liệu, tệp, ràng buộc); điểm là phần mục đạt, không có model giám khảo' },
  'checks-judge': { short: 'script kiểm và giám khảo', text: 'script kiểm các mục cụ thể, và một model giám khảo chấm những mục cần đọc hiểu' },
  rubric: { short: 'giám khảo theo tiêu chí', text: 'một model giám khảo chấm bài nộp theo bảng tiêu chí của đề' },
};
const gradingOf = (t) => GRADING[t?.grading] || { short: t?.grading || '?', text: `kiểu chấm "${t?.grading || '?'}"` };
function taskCard(t) {
  const runs = S.d.runs.filter((r) => r.task === t.id);
  const last = runs[0];
  return h`<a class="kit-card" href="#/luot?bai=${t.id}">
    <div class="row" style="justify-content:space-between;gap:8px"><span class="mono kit-id">${t.id}</span>${last ? scoreHtml(last.score, last.valid !== false) : ''}</div>
    <span class="small muted">${DISC[t.disc] || t.disc} · chấm ${gradingOf(t).short}${t.hasApps ? ' · có app' : ''}</span>
    <span class="small">${runs.length ? `${runs.length} lượt · gần nhất ${when(last.started)}` : 'Chưa có lượt nào'}</span>
    <span class="kit-go">Mở bộ chạy bài →</span></a>`;
}
// What to expect, from runs that exist: this task first, else the discipline, else the whole team (medians).
function expectFor(t) {
  const med = (a) => { const v = a.filter((x) => typeof x === 'number').sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
  const pick = (list, label) => (list.length ? { label, n: list.length, tokens: med(list.map((r) => r.tokens)), steps: med(list.map((r) => r.steps)),
    rounds: med(list.map((r) => r.rounds)), minutes: med(list.map((r) => r.minutes)) } : null);
  return pick(S.d.runs.filter((r) => r.task === t.id), 'của bài này')
    || pick(S.d.runs.filter((r) => taskOf(r.task)?.disc === t.disc), `ngành ${DISC[t.disc]} của đội`)
    || pick(S.d.runs, 'của cả đội') || { label: '', n: 0 };
}
const minText = (m) => String(m ?? '?').replace('.', ',');
const expectFrom = (e) => (e.n === 1 ? `theo 1 lượt ${e.label}` : `trung vị ${e.n} lượt ${e.label}`);
const expectLine = (e) => (e.n ? `token khoảng ${fmtN(e.tokens)}, bước khoảng ${fmtN(e.steps)}, vòng khoảng ${e.rounds}, phút khoảng ${minText(e.minutes)} (${expectFrom(e)})` : 'chưa có lượt nào của đội để so');
// Public reference (docs/harness-compare-hermes.md, ple-bench.com leaderboard checked 2026-12-07).
const BENCH = 'Bảng ple-bench công khai (kiểm 07/12/2026): Neon trên harness agy mẫu trung bình 44 phút và 8,84 USD mỗi bài dev, điểm 0,591; trên hermes 61 phút, 13,01 USD, điểm 0,599.';
function kitRunPrompt(t) {
  return `Bạn là AI agent chạy trên máy Windows của tôi, chạy được lệnh trong WSL (Ubuntu), ví dụ Hermes Agent. Hãy giúp tôi chạy bài dev "${t.id}" (ngành ${DISC[t.disc]}, chấm ${gradingOf(t).short}) của cuộc thi PLE bằng Antigravity CLI (agy) với model gemini-4-neon-xhigh, rồi tạo bản tóm tắt log.

Cách làm:
- Làm từng bước. Trước mỗi bước nói ngắn bằng tiếng Việt sẽ làm gì; sau mỗi bước báo kết quả.
- Trước khi chạy một script, đọc phần chú thích đầu tệp để chắc cách dùng; đường dẫn trên máy tôi có thể khác ví dụ.
- Dừng lại hỏi tôi khi: cần đăng nhập, cần khóa hay token (tôi tự dán; không in khóa ra màn hình), một lệnh lỗi, hay sắp xóa hoặc ghi đè thứ gì.
- Không đọc thư mục grader/ hay artifacts/. Không đưa đề hay dữ liệu cuộc thi lên mạng hay vào repo công khai.

Bước 1. Mã và đề
- Repo của đội: thư mục hackathon (hỏi Châu quyền truy cập nếu chưa có). Trong WSL, ổ D: là /mnt/d.
- Bộ kit chính thức google-research/ple nằm ở /root/ple trong WSL; docs/rules-verified.md của repo đội ghi bản đang dùng. Đề 29 bài dev tải theo bộ kit (dataset trên Hugging Face, cần HF_TOKEN của tôi).
- Kiểm bài ${t.id} có trong danh sách bài dev của kit.

Bước 2. Cài Antigravity CLI trong WSL
- Chạy tools/get_agy.sh của repo đội với quyền root: tải agy bản chính thức, kiểm sha512, giải nén vào /opt/agy-cli/<phiên bản>/agy.
- Đăng nhập một lần: chạy agy không tham số và để tôi tự đăng nhập. Các script chạy bài tìm agy ở /opt/agy-host/agy; nếu agy nằm chỗ khác thì đặt biến AGY_BIN trỏ tới nó.

Bước 3. Chép harness và chạy bài
- Mặc định dùng agy-harness của đội: chạy tools/sync_agy.sh "ghi chú" check để chép vào /root/agy-harness. Nếu tôi dùng harness riêng (ví dụ bản viết lại từ mẫu sample_submissions/hermes-opus của kit) thì hỏi tôi đường dẫn và cách chạy của nó.
- Chạy: bash tools/run_agy_local.sh ${t.id} gemini-4-neon-xhigh (một bài một lúc; giới hạn 359 phút). Xem tiến độ bằng tools/progress_agy.sh.
- Khi xong: báo điểm (summary.json của lượt) và thư mục log của lượt (/root/ple/traces/<giờ>-task/).

Bước 4. Tạo bản tóm tắt log
- python3 tools/run_digest.py /root/ple/traces/<giờ>-task --out <giờ>-task.json --md <giờ>-task.md
- run_digest.py đọc log của agy-harness; harness khác cần cách xuất log riêng (hỏi tôi).

Kết thúc: tóm tắt cho tôi thời gian chạy, số vòng, số bước, token, điểm, và ba cờ lỗi đáng chú ý nhất. Kỳ vọng để so: ${expectLine(expectFor(t))}.`;
}
function kitLogPrompt(t) {
  const g = gradingOf(t);
  return `Tôi gửi kèm bản tóm tắt log (<giờ>-task.md, do tools/run_digest.py tạo) của một lượt chạy bài dev "${t.id}" (ngành ${DISC[t.disc]}) bằng model gemini-4-neon-xhigh trên Antigravity. Hãy giải thích cho người không chuyên lập trình, bằng tiếng Việt, câu ngắn, theo đúng 5 mục:
1. Neon đã làm gì: kể theo giai đoạn (học note, đọc đề và dữ liệu, viết và chạy script), có mốc thời gian phút:giây.
2. API làm việc thế nào: mỗi bước là một lần model gọi một công cụ (chạy lệnh, đọc tệp, ghi tệp, sửa tệp); harness chạy công cụ trong container rồi gửi kết quả lại; lặp tới khi model trả lời xong hay hết giờ. Giải thích các con số token đọc vào, viết ra, suy nghĩ, đọc lại từ cache.
3. So với kỳ vọng: ${expectLine(expectFor(t))}. ${BENCH} Lượt này nhiều hay ít hơn, vì sao.
4. Điểm được chấm thế nào: bài này chấm kiểu ${t.grading}: ${g.text}. Theo luật đã kiểm của cuộc thi: script chấm phần định lượng, CAD/IFC và ràng buộc; Claude Opus 5.5 làm giám khảo phần mở; bài thiết kế tính s = 0,4·p + 0,6·G·O' (p: tỉ lệ ràng buộc đạt; G = 0 nếu vi phạm ràng buộc cứng; O' so với phương án thường). Chỉ giải thích cách chấm, không đoán đáp án.
5. Cờ lỗi đáng chú ý, và ba việc đội nên sửa (note kỹ năng, bài học hay harness) để lượt sau tốt hơn.
Chỉ dùng số có trong tệp; điều gì không có thì nói là không có.`;
}
function kitViewerPrompt(t) {
  return `Tôi gửi kèm ảnh chụp "trang lượt chạy" của web đội (ảnh mẫu). Hãy dựng một web xem log chạy ở máy tôi, không đưa lên mạng: một thư mục gồm index.html, app.js, style.css; mở bằng python -m http.server. Web đọc các bản tóm tắt log *.json (do tools/run_digest.py tạo) trong thư mục runs/ bên cạnh, hay chọn tệp bằng nút "Mở bản tóm tắt".

Giao diện giống ảnh:
- Đầu trang: tên bài (ví dụ ${t.id}), ngành, lúc bắt đầu, model, phút đã dùng / giới hạn, số vòng, số bước, token, kết thúc, điểm (nếu có summary.json cạnh tệp).
- Ba cột. Trái: Cờ lỗi theo nhóm, mỗi nhóm một màu (Cần kỹ sư xem đỏ cam, Hạ tầng xanh dương, Công cụ và cách làm vàng, Thời gian và nhịp xanh ngọc, Code agent tự viết hồng, Kết thúc đỏ). Giữa: các tab Diễn giải · Thời gian · Sổ tay · Tin cuối · Vòng. Phải: Kiến thức agent dùng (note đẩy sẵn, note agent tự mở).
- Tab Diễn giải: đoạn "API làm việc thế nào" (token đọc vào, viết ra, suy nghĩ, đọc lại từ cache; số lần gọi theo công cụ), rồi các giai đoạn gộp theo 3 loại việc: Học note (đọc /tmp/skills/), Đọc đề và dữ liệu (đọc tệp, lệnh xem như sed/cat/ls), Viết và chạy script (ghi, sửa, chạy python).
- Tab Thời gian: mỗi bước một dòng (phút:giây, loại, đích, số giây); bước có cờ tô nền nhạt; bấm để xem output nếu có.
- Nền tối ấm, chữ tiếng Việt, không dùng màu tím, không kẻ viền màu một bên. Không gọi mạng ngoài.

Định dạng bản tóm tắt (v1): trace, task, started, model, effort, minutes_limit, minutes_used, ended, notes_pushed[], rounds[] (n, why, status, secs, tools{tên công cụ: số lần}, usage), usage (input_tokens, output_tokens, thinking_tokens, cache_read_tokens, total_tokens), tool_calls, flags[] (id, class, sev, title, round, step, excerpt), timeline[] (i, round, t tính bằng giây, kind lệnh|đọc|ghi|sửa, what, secs, state, flags[], exit, out nếu có), notebook{tên tệp: nội dung}, final_message.
Trả về đủ mã từng tệp.`;
}
function kitPackPrompt(t) {
  return `Hãy gói lượt chạy bài ${t.id} để tôi tải lên web của đội:
1. Tạo thư mục tạm <giờ>-task-goi/ gồm:
   - <giờ>-task.json và <giờ>-task.md (bản tóm tắt do tools/run_digest.py tạo);
   - summary.json của lượt (điểm);
   - thư mục log của lượt (/root/ple/traces/<giờ>-task/). Nếu cả gói vượt 4,5 MB thì bỏ ảnh và tệp lớn trong thư mục log, giữ bản tóm tắt và summary.json.
2. KHÔNG đưa vào: thư mục grader/, artifacts/, tệp khóa (local.env, *.env) hay tệp nào có token. Web sẽ từ chối gói có grader/ hay artifacts/.
3. Nén trong WSL: cd vào thư mục tạm rồi chạy zip -r ../<giờ>-task.zip . (hay dùng Python zipfile). Không dùng Compress-Archive của PowerShell vì nó ghi đường dẫn bằng dấu \.
4. Kiểm tệp .zip không quá 4,5 MB, rồi báo tôi đường dẫn tệp.
Sau đó tôi mở web, vào Lượt chạy → ${t.id} → bước 5, và kéo tệp .zip vào.`;
}
const KIT_PROMPTS = {
  run: ['Prompt chạy bài', 'Dán vào Hermes Agent hay AI agent chạy được lệnh trên máy bạn. Agent làm từng bước và dừng lại khi cần bạn đăng nhập hay dán khóa.', kitRunPrompt],
  log: ['Prompt đọc log', 'Dán vào AI của bạn, kèm tệp <giờ>-task.md (bản tóm tắt log). AI giải thích Neon đã làm gì, token, vòng, bước và cách bài được chấm điểm.', kitLogPrompt],
  view: ['Prompt dựng web xem log', 'Dán vào AI agent viết code của bạn, kèm ảnh mẫu tải ở nút "Tải ảnh mẫu". Agent dựng một web chạy ở máy bạn để đọc các bản tóm tắt log.', kitViewerPrompt],
  pack: ['Prompt đóng gói', 'Dán vào AI agent trên máy bạn sau khi chạy xong. Agent gói bản tóm tắt, điểm và log thành một tệp .zip để tải lên bước 5.', kitPackPrompt],
};
function runKit(taskId) {
  const t = taskOf(taskId);
  if (!t) return h`<div class="ph"><div><h1 tabindex="-1">Không có bài ${taskId}</h1><p>Bài này không nằm trong ${S.d.tasks.length} bài dev.</p></div><a class="btn" href="#/luot">Về danh sách bài</a></div>`;
  if (!mineTask(t.id)) return h`<div class="ph"><div><h1 tabindex="-1">${t.id}</h1><p>Bài ngành ${DISC[t.disc]} không thuộc ngành của bạn.</p></div><a class="btn" href="#/luot">Về bài của tôi</a></div>`;
  const runs = S.d.runs.filter((r) => r.task === t.id);
  const e = expectFor(t);
  const step = (n, title, text, acts) => h`<li class="kit-step"><span class="kit-no">${n}</span><div class="stack" style="gap:6px"><h3>${title}</h3><p class="small muted">${text}</p><div class="row">${acts}</div></div></li>`;
  return h`<div class="ph"><div><h1 tabindex="-1" class="mono">${t.id}</h1><p>Bộ chạy bài: chạy bài này trên máy của bạn theo 5 bước, rồi tải gói lượt chạy lên đây để đội cùng xem.</p></div><a class="btn" href="#/luot">← Bài của tôi</a></div>
  <div class="kit">
    <section class="card kit-facts">
      <dl class="kv"><dt>Ngành</dt><dd>${DISC[t.disc]}</dd>
        <dt>Cách chấm</dt><dd><b>${t.grading}</b>: ${gradingOf(t).text}.</dd>
        <dt>Kỳ vọng</dt><dd>${e.n ? h`${fmtN(e.tokens)} token · ${fmtN(e.steps)} bước · ${e.rounds} vòng · ${minText(e.minutes)} phút <span class="small muted">(${expectFrom(e)})</span>` : 'Đội chưa có lượt nào để so.'}</dd>
        <dt>Bảng công khai</dt><dd class="small">${BENCH}</dd></dl>
    </section>
    <ol class="kit-steps">
      ${step(1, 'Lấy đề, cài Antigravity, chạy bài', 'Dán prompt vào Hermes Agent hay AI agent chạy được lệnh trên máy bạn. Agent lấy đề theo bộ kit, cài agy, chạy bài bằng gemini-4-neon-xhigh rồi tạo bản tóm tắt log.',
        h`<button class="btn primary" data-act="kit-prompt" data-k="run" data-task="${t.id}">Chép prompt chạy bài</button>`)}
      ${step(2, 'Đọc log', 'Dán prompt cùng tệp bản tóm tắt (.md) vào AI của bạn: AI kể lại Neon đã làm gì, token, vòng, bước, và bài được chấm điểm thế nào.',
        h`<button class="btn" data-act="kit-prompt" data-k="log" data-task="${t.id}">Chép prompt đọc log</button>`)}
      ${step(3, 'Dựng web xem log ở máy', 'Web này nặng nên chỉ chạy ở máy. Tải ảnh mẫu trang lượt chạy, rồi dán prompt cùng ảnh vào AI agent viết code của bạn để dựng một bản xem log riêng.',
        h`<a class="btn" href="/kit/run-room.png" download="mau-trang-luot-chay.png">Tải ảnh mẫu</a><button class="btn" data-act="kit-prompt" data-k="view" data-task="${t.id}">Chép prompt dựng web</button>`)}
      ${step(4, 'Đóng gói', 'Gói bản tóm tắt, điểm (summary.json) và log thành một tệp .zip, tối đa 4,5 MB, không có grader/ hay artifacts/.',
        h`<button class="btn" data-act="kit-prompt" data-k="pack" data-task="${t.id}">Chép prompt đóng gói</button>`)}
      <li class="kit-step"><span class="kit-no">5</span><div class="stack" style="gap:6px"><h3>Tải gói lên</h3>
        <div class="drop" id="kit-drop" tabindex="0" role="button" aria-label="Chọn hoặc kéo thả gói .zip của lượt chạy">
          <p><b>Kéo thả gói .zip của lượt chạy vào đây</b></p><p class="small">hoặc bấm để chọn tệp · tối đa 4,5 MB</p>
          <input type="file" id="kit-pick" accept=".zip,application/zip" hidden></div>
        <p class="small" id="kit-msg" role="status"></p></div></li>
    </ol>
    <section class="stack"><h2>Lượt đã có của bài này · ${runs.length}</h2>
      ${runs.length ? h`<div class="runs">${runs.map((r) => h`<div class="kit-run">${runCard(r)}${r.uploaded ? h`<div class="row small muted" style="padding:4px 4px 0">Tải lên bởi ${who(r.uploaded.by)} · ${when(r.uploaded.at)} · <a href="/api/run-zip/${r.trace}" download>Tải gói (.zip)</a>${r.uploaded.by === S.as || S.as === 'chau' ? h` · <button class="quiet-act danger" data-act="run-up-del" data-trace="${r.trace}">Xóa lượt tải lên</button>` : ''}</div>` : ''}</div>`)}</div>`
        : h`<p class="empty">Chưa có lượt nào. Làm theo 5 bước trên rồi tải gói lên ở bước 5.</p>`}
    </section>
  </div>`;
}
actions['kit-prompt'] = (t) => {
  const task = taskOf(t.dataset.task); const k = KIT_PROMPTS[t.dataset.k]; if (!task || !k) return;
  showPrompt(`${k[0]} · ${task.id}`, k[1], k[2](task));
};
actions['run-up-del'] = async (t) => {
  const tr = t.dataset.trace;
  const dlg = openDialog('Xóa lượt tải lên?', h`<p>Xóa lượt <b class="mono">${tr}</b> cùng gói .zip đã tải lên. Không lấy lại được; muốn có lại thì tải gói lên lần nữa.</p>`,
    h`<span class="small tag-bad" data-msg></span><button class="btn primary" data-yes>Xóa hẳn</button>`);
  dlg.querySelector('[data-yes]').onclick = async () => {
    try { await api('/api/run-upload-delete', { trace: tr }); dlg.close(); delete S.runCache[tr]; toast('Đã xóa lượt tải lên'); await refresh(); } catch (err) { dlg.querySelector('[data-msg]').textContent = err.message; }
  };
};
// Upload a run package: the browser sends the .zip as it is; the server opens it, checks it and keeps it under .data/runs.
async function uploadRun(file) {
  const say = (m, bad = false) => { const el = document.getElementById('kit-msg'); if (el) { el.textContent = m; el.className = `small ${bad ? 'tag-bad' : 'muted'}`; } };
  if (!file) return;
  if (!/\.zip$/i.test(file.name)) return say('Chỉ nhận tệp .zip (xem bước 4).', true);
  if (file.size > S.d.limits.upload) return say('Gói quá 4,5 MB: bỏ ảnh hay tệp lớn trong thư mục log rồi nén lại.', true);
  say('Đang tải lên và kiểm gói…');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  try {
    const r = await api('/api/run-upload', { name: file.name, data: btoa(bin) });
    toast(`Đã tải lên lượt ${r.trace}: ${r.steps} bước, ${r.flags} cờ lỗi${typeof r.score === 'number' ? `, điểm ${r.score.toFixed(3)}` : ''}`);
    await refresh();
    location.hash = `#/luot/${r.trace}`;
  } catch (err) { say(err.message, true); }
}
document.addEventListener('click', (e) => { if (e.target.closest('#kit-drop') && !e.target.closest('#kit-pick')) document.getElementById('kit-pick')?.click(); });
document.addEventListener('keydown', (e) => { if (e.target.closest?.('#kit-drop') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); document.getElementById('kit-pick')?.click(); } });
document.addEventListener('change', (e) => { if (e.target.id === 'kit-pick') uploadRun(e.target.files[0]); });
document.addEventListener('dragover', (e) => { const z = e.target.closest?.('#kit-drop'); if (z && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const z = e.target.closest?.('#kit-drop'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
document.addEventListener('drop', (e) => { const z = e.target.closest?.('#kit-drop'); if (z && e.dataTransfer?.files?.length) { e.preventDefault(); z.classList.remove('over'); uploadRun(e.dataTransfer.files[0]); } });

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
    if (v.trace !== trace) Object.assign(v, { tab: 'dg', round: '', kind: '', flagged: false, open: null, flag: '', wide: null });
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
      <span>Điểm ${scoreHtml(c.score?.score, c.score?.valid !== false)}</span>
      ${r.upload ? h`<span>Tải lên bởi <b>${who(r.upload.by)}</b> · ${when(r.upload.at)} · <a href="/api/run-zip/${r.trace}" download>Tải gói (.zip)</a></span>` : ''}</div></div>
    <a class="btn" href="#/agent?task=${r.task}">Agent thấy gì ở bài này</a></div>
  <div class="panes ${wide ? 'wide-mid' : ''}">
    <aside class="pane sticky"><div class="pane-h"><h3>Cờ lỗi · ${r.flags.length}</h3></div>
      ${r.flags.length ? h`<ul class="flist">${CLS_ORDER.filter((cl) => r.flags.some((x) => x.class === cl)).map((cl) => h`<li class="fgroup"><span class="cls ${cl}"></span>${clsName(cl)} → ${who(ownerFor(cl, r.task))}</li>
        ${r.flags.filter((x) => x.class === cl).map((x) => { const done = verdictOf(trace, x.key) || ticketOfFlag(trace, x.key); return h`<li><button class="fitem ${done ? 'rated' : ''}" data-act="run-flag" data-key="${x.key}" aria-current="${v.flag === x.key}">
          <span class="dot ${x.sev}"></span><span class="ft">${x.title}</span><span class="fm">${x.step != null ? `Bước #${x.step} · vòng ${x.round}` : 'Trong tin nhắn cuối'}${x.recovered ? ' · agent tự sửa' : ''}</span></button></li>`; })}`)}</ul>`
        : h`<p class="detail small muted">Lượt này không có cờ lỗi.</p>`}
      <p class="detail small muted">✓ = đã chấm hoặc đã có phiếu.</p></aside>
    <section class="pane">${flag ? flagPanel(r, flag) : ''}
      <div class="tabs" role="tablist">${[['dg', 'Diễn giải', ''], ['tl', `Thời gian · ${r.timeline.length}`, `Dòng thời gian · ${r.timeline.length} bước`], ['nb', `Sổ tay · ${Object.keys(r.notebook || {}).length}`, 'Sổ tay agent'], ['fm', 'Tin cuối', 'Tin nhắn cuối của agent'], ['dc', `Kỹ sư · ${S.d.state.engChecks[trace]?.rows.length || 0}`, 'Đối chiếu kỹ sư'], ['rd', `Vòng · ${r.rounds.length}`, '']]
        .map(([k, l, full]) => h`<button role="tab" data-act="run-tab" data-tab="${k}" aria-selected="${v.tab === k}" ${full ? raw(`title="${full}"`) : ''}>${l}</button>`)}</div>
      <div class="tabbody">${wide ? h`<div class="row" style="justify-content:flex-end;margin-bottom:8px"><button class="quiet-act" data-act="run-wide">Hiện 2 cột bên (cờ lỗi & note)</button></div>`
        : v.tab === 'dc' ? h`<div class="row" style="justify-content:flex-end;margin-bottom:8px"><button class="quiet-act" data-act="run-wide">Mở rộng bảng</button></div>` : ''}
        ${v.tab === 'nb' ? notebook(r) : v.tab === 'dc' ? engCheck(r) : v.tab === 'fm' ? h`<div class="doc">${raw(md(r.final_message || 'Không có tin nhắn cuối.'))}</div>` : v.tab === 'rd' ? rounds(r) : v.tab === 'dg' ? story(r) : timeline(r, flag)}</div></section>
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
// ---------- Diễn giải: the run told in sentences (no AI), how the API worked, and prompts for the reader's own AI ----------
// Phases group consecutive steps of the same sort. In the page, names are shown as they are; in the prompts that leave
// for an outside AI, the task's own documents are numbered ("tài liệu đề #2"), and no output or task text is included.
// A step's target without the size or line-count note the digest adds (" (3,381 byte)", " (+6 dòng)").
const baseName = (p) => { const w = String(p).replace(/\s+\([^)]*\)\s*$/, ''); return w.split(/[\\/]/).filter(Boolean).pop() || w; };
const cut = (s, n = 46) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));
const isTaskDoc = (p) => /\/filesystem\/|\/tmp\/work\/txt\//.test(String(p));
function stepCat(x) {
  const w = String(x.what || '');
  if (x.kind === 'đọc' && w.includes('/skills/')) return 'note';
  if (x.kind === 'đọc') return 'doc';
  if (x.kind === 'ghi') return 'write';
  if (x.kind === 'sửa') return 'edit';
  return 'cmd';
}

function cmdName(w) {
  const t = String(w).trim().split(/\s+/);
  if (/^python/.test(t[0]) && t[1] && /\.py$/.test(t[1])) return `python ${baseName(t[1])}`;
  if (/^python/.test(t[0]) && t[1] === '-c') return 'python -c (đoạn mã ngắn)';
  return baseName(t[0] || 'lệnh');
}
const stepFailed = (x) => x.state === 'ERROR' || (x.exit != null && x.exit !== 0);
// Coarse work types, so a run reads as a handful of phases rather than one line per read/command alternation.
const WORK = { learn: 'Học note', study: 'Đọc đề và dữ liệu', build: 'Viết và chạy script' };
function workOf(x) {
  const c = stepCat(x);
  if (c === 'note') return 'learn';
  if (c === 'doc') return 'study';
  if (c === 'write' || c === 'edit') return 'build';
  return /^(python|node|bash|sh)\b/.test(cmdName(x.what)) ? 'build' : 'study';
}
const defaultName = (x) => (stepCat(x) === 'note' ? baseName(x.what).replace(/\.md$/, '') : stepCat(x) === 'cmd' ? cmdName(x.what) : baseName(x.what));
function runPhases(r, nameOf = defaultName) {
  let groups = [];
  for (const x of r.timeline) {
    const w = workOf(x); const last = groups[groups.length - 1];
    if (last && last.work === w && last.round === x.round) last.steps.push(x); else groups.push({ work: w, round: x.round, steps: [x] });
  }
  // Smooth: a short detour (1–2 steps) between two phases of the same type joins them; a lone step joins the one before.
  for (let changed = true; changed;) {
    changed = false;
    for (let k = 1; k < groups.length; k++) {
      const g = groups[k]; const prev = groups[k - 1]; const next = groups[k + 1];
      if (g.steps.length <= 2 && next && prev.work === next.work && prev.round === g.round && next.round === g.round && prev.steps.length + g.steps.length + next.steps.length <= 24) {
        prev.steps.push(...g.steps, ...next.steps); groups.splice(k, 2); changed = true; break;
      }
      if (g.steps.length === 1 && prev.round === g.round && prev.steps.length < 24) { prev.steps.push(...g.steps); groups.splice(k, 1); changed = true; break; }
    }
  }
  return groups.map((p) => {
    const s = p.steps; const end = s[s.length - 1];
    const by = {};
    for (const x of s) { const c = stepCat(x); (by[c] ||= []).push(nameOf(x)); }
    const tally = (a) => { const n = {}; for (const v of a) n[v] = (n[v] || 0) + 1; return Object.entries(n).map(([v, k]) => (k > 1 ? `${v} ×${k}` : v)); };
    return { ...p, cat: p.work, n: s.length, first: s[0].i, t0: s[0].t, t1: end.t + (end.secs || 0), secs: s.reduce((a, x) => a + (x.secs || 0), 0),
      flags: s.flatMap((x) => x.flags), failed: s.filter(stepFailed).length,
      parts: Object.fromEntries(Object.entries(by).map(([c, a]) => [c, { n: a.length, names: tally(a) }])) };
  });
}
function phaseSentence(p) {
  const list = (a, n = 3) => (a.length > n ? `${a.slice(0, n).map((x) => cut(x, 36)).join(', ')} và ${a.length - n} mục khác` : a.map((x) => cut(x, 36)).join(', '));
  const q = p.parts; const out = [];
  if (q.note) out.push(`đọc ${q.note.n} note (${list(q.note.names, 4)})`);
  if (q.doc) out.push(`đọc tài liệu ${q.doc.n} lần (${list(q.doc.names)})`);
  if (q.write) out.push(`ghi ${q.write.n} lần (${list(q.write.names)})`);
  if (q.edit) out.push(`sửa ${q.edit.n} lần (${list(q.edit.names)})`);
  if (q.cmd) out.push(`chạy ${q.cmd.n} lệnh (${list(q.cmd.names, 4)})`);
  const t = out.join('; ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const TOOL_LABEL = { mcp_task_shell: 'chạy lệnh (shell)', mcp_task_read_file: 'đọc tệp', mcp_task_write_file: 'ghi tệp', mcp_task_edit_file: 'sửa tệp' };
const secsText = (s) => (s >= 90 ? `${(s / 60).toFixed(1).replace('.', ',')} phút` : `${Math.round(s * 10) / 10} giây`.replace('.', ','));
function apiPanel(r) {
  const u = r.usage || {};
  const tools = {};
  for (const rd of r.rounds) for (const [k, n] of Object.entries(rd.tools || {})) tools[k] = (tools[k] || 0) + n;
  const maxTool = Math.max(1, ...Object.values(tools));
  const cacheX = u.input_tokens ? Math.round((u.cache_read_tokens || 0) / u.input_tokens) : 0;
  return h`<section class="api-card">
    <h3>API làm việc thế nào</h3>
    <p>Harness gửi đề và <b>${r.notes_pushed?.length || 0} note</b> vào model <b>${r.model}</b> (mức nghĩ ${r.effort}). Mỗi lần model trả lời bằng <b>một lệnh gọi công cụ</b>; harness chạy công cụ đó trong container rồi gửi kết quả lại cho model, cứ thế tới khi model trả lời xong hoặc hết giờ. Lượt này có <b>${fmtN(r.tool_calls)}</b> lần gọi trong <b>${r.rounds.length}</b> vòng, dùng <b>${String(r.minutes_used).replace('.', ',')}</b>/${r.minutes_limit} phút, kết thúc: <b>${ENDED[r.ended] || r.ended}</b>.</p>
    <div class="api-stats">
      <div class="stat"><span class="l">Token đọc vào</span><span class="n">${fmtN(u.input_tokens)}</span><span class="small muted">đề, note và kết quả công cụ gửi cho model</span></div>
      <div class="stat"><span class="l">Token viết ra</span><span class="n">${fmtN(u.output_tokens)}</span><span class="small muted">các lệnh gọi công cụ và câu trả lời</span></div>
      <div class="stat"><span class="l">Token suy nghĩ</span><span class="n">${fmtN(u.thinking_tokens)}</span><span class="small muted">model nghĩ trước khi gọi công cụ</span></div>
      <div class="stat"><span class="l">Đọc lại từ cache</span><span class="n">${fmtN(u.cache_read_tokens)}</span><span class="small muted">${cacheX ? `gấp ${cacheX} lần phần đọc vào: ` : ''}phần hội thoại cũ gửi lại ở mỗi lần gọi</span></div>
    </div>
    <div class="tool-bars">${Object.entries(tools).sort((a, b) => b[1] - a[1]).map(([k, n]) => h`<div class="tool-bar"><span>${TOOL_LABEL[k] || k}</span><span class="bar"><span style="width:${Math.round((n / maxTool) * 100)}%"></span></span><b>${n}</b></div>`)}</div>
    ${r.rounds.length > 1 ? h`<ul class="small muted" style="margin:0;padding-left:18px">${r.rounds.map((rd) => h`<li>Vòng ${rd.n}${rd.why ? ` (${rd.why})` : ''}: ${rd.status === 'SUCCESS' ? 'xong' : rd.status === 'ERROR' ? 'dừng vì lỗi hay hết giờ' : rd.status}, ${secsText(rd.secs || 0)}, ${Object.values(rd.tools || {}).reduce((a, n) => a + n, 0)} lần gọi</li>`)}</ul>` : ''}
  </section>`;
}
function story(r) {
  const ps = runPhases(r);
  const failed = r.timeline.filter(stepFailed).length;
  return h`<div class="story">
    <div class="story-acts">
      <p class="small muted">Đọc nhanh lượt chạy: ${ps.length} giai đoạn thay cho ${r.timeline.length} bước${failed ? `, ${failed} bước lỗi` : ''}. Bấm một giai đoạn để xem bước đó trong Dòng thời gian.</p>
      <div class="row"><button class="btn sm" data-act="run-prompt" data-kind="story">Chép prompt diễn giải</button><button class="btn sm" data-act="run-prompt" data-kind="3d">Chép prompt mô phỏng 3D (artifact)</button></div>
    </div>
    ${apiPanel(r)}
    <h3 style="margin-top:4px">Agent đã làm gì</h3>
    <ol class="phases">${ps.map((p, k) => h`${k === 0 || ps[k - 1].round !== p.round ? h`<li class="ph-round">Vòng ${p.round}${r.rounds.find((x) => x.n === p.round)?.why ? ` · ${r.rounds.find((x) => x.n === p.round).why}` : ' · lượt đầu'}</li>` : ''}
      <li><button class="ph-row" data-act="run-goto" data-i="${p.first}">
        <span class="ph-t">${clock(p.t0)}–${clock(p.t1)}</span>
        <span class="ph-k">${WORK[p.work]}</span>
        <span class="ph-s">${phaseSentence(p)}${p.failed ? h` <span class="tag-bad">· ${p.failed} lỗi</span>` : ''}${p.flags.length ? h` <span class="ph-flags">${[...new Set(p.flags)].map((f) => h`<span class="dot ${flagMeta(f).sev}"></span>${flagMeta(f).title}`)}</span>` : ''}</span>
        <span class="ph-d">${secsText(p.secs)}</span>
      </button></li>`)}</ol>
  </div>`;
}
// The data the prompts carry: structure only. Task documents become "tài liệu đề #n"; commands keep their program name.
function promptData(r, score) {
  const docNo = new Map();
  const nameOf = (x) => {
    const c = stepCat(x);
    if (c === 'note') return baseName(x.what).replace(/\.md$/, '');
    if (c === 'cmd') return cmdName(x.what);
    if (isTaskDoc(x.what)) { const b = baseName(x.what); if (!docNo.has(b)) docNo.set(b, docNo.size + 1); return `tài liệu đề #${docNo.get(b)}`; }
    return cut(baseName(x.what), 40);
  };
  const DESC = { note: 'Đọc note kỹ năng', doc: 'Đọc', write: 'Ghi tệp', edit: 'Sửa tệp', cmd: 'Chạy lệnh' };
  const steps = r.timeline.map((x) => ({ i: x.i, t: x.t, r: x.round, k: stepCat(x), x: nameOf(x), s: Math.round((x.secs || 0) * 10) / 10,
    d: `${DESC[stepCat(x)]} ${nameOf(x)}${stepFailed(x) ? ' (lỗi)' : ''}`,
    ...(stepFailed(x) ? { err: true } : {}), ...(x.flags.length ? { f: x.flags } : {}) }));
  const phases = runPhases(r, nameOf);
  return {
    phases,
    json: { task: r.task, discipline: DISC[taskOf(r.task)?.disc] || '', model: r.model, effort: r.effort, minutes_limit: r.minutes_limit, minutes_used: r.minutes_used,
      ended: ENDED[r.ended] || r.ended, score: score ?? null, notes_pushed: r.notes_pushed || [], notes_opened: r.opened || [],
      usage: r.usage || {}, rounds: r.rounds.map((x) => ({ n: x.n, why: x.why, status: x.status, secs: Math.round(x.secs || 0), tools: x.tools })),
      flags: r.flags.filter((f) => f.step != null).map((f) => ({ code: f.id, title: f.title, sev: f.sev, step: f.step, round: f.round })),
      steps },
  };
}
function storyPrompt(r, score) {
  const { phases, json } = promptData(r, score);
  const u = json.usage;
  return `Bạn giải thích log của một AI agent làm bài kỹ thuật cho đội kỹ sư không chuyên lập trình. Dữ liệu dưới đây là tóm tắt có cấu trúc của MỘT lượt chạy: không có nội dung đề, không có output; tài liệu của đề được đánh số.

Viết bằng tiếng Việt, câu ngắn, theo đúng 4 mục:
1. Agent đã làm gì: kể theo các giai đoạn, mỗi giai đoạn 1–2 câu, có mốc thời gian (phút:giây).
2. API làm việc thế nào: mỗi bước là một lần model gọi một công cụ (chạy lệnh, đọc tệp, ghi tệp, sửa tệp), harness chạy công cụ rồi gửi kết quả lại. Giải thích các con số token (đọc vào, viết ra, suy nghĩ, đọc lại từ cache) bằng lời dễ hiểu.
3. Chỗ agent mất thời gian hay đi vòng: việc lặp lại, đọc lại tài liệu nhiều lần, lệnh lỗi, cờ lỗi.
4. Ba việc đội có thể sửa (note kỹ năng, bài học, hay harness) để lượt sau tốt hơn.
Chỉ dùng số có trong dữ liệu; điều gì không có thì nói là không có.

Lượt chạy: ${json.task} (${json.discipline}) · model ${json.model}, mức nghĩ ${json.effort} · ${json.minutes_used}/${json.minutes_limit} phút · ${r.tool_calls} lần gọi công cụ · kết thúc: ${json.ended}${json.score != null ? ` · điểm ${json.score}` : ''}
Note đẩy sẵn vào prompt: ${json.notes_pushed.join(', ') || 'không có'}
Note agent tự mở thêm: ${json.notes_opened.join(', ') || 'không có'}
Token: đọc vào ${u.input_tokens ?? '?'}, viết ra ${u.output_tokens ?? '?'}, suy nghĩ ${u.thinking_tokens ?? '?'}, đọc lại từ cache ${u.cache_read_tokens ?? '?'}, tổng ${u.total_tokens ?? '?'}
Vòng: ${json.rounds.map((x) => `vòng ${x.n}${x.why ? ` (${x.why})` : ''}: ${x.status}, ${x.secs} giây, công cụ ${Object.entries(x.tools || {}).map(([k, n]) => `${TOOL_LABEL[k] || k} ${n}`).join(', ')}`).join('; ')}
Cờ lỗi: ${json.flags.map((f) => `[${f.code}] ${f.title} (bước ${f.step}, vòng ${f.round}, mức ${f.sev})`).join('; ') || 'không có'}

Các giai đoạn (gộp các bước liền nhau cùng loại):
${phases.map((p) => `${clock(p.t0)}–${clock(p.t1)} · vòng ${p.round} · ${WORK[p.work]}: ${phaseSentence(p)} · ${secsText(p.secs)}${p.failed ? ` · ${p.failed} bước lỗi` : ''}${p.flags.length ? ` · cờ ${[...new Set(p.flags)].join(', ')}` : ''}`).join('\n')}`;
}
function sim3dPrompt(r, score) {
  const { phases, json } = promptData(r, score);
  json.phases = phases.map((p) => ({ from: p.t0, to: Math.round(p.t1), round: p.round, name: WORK[p.work], what: phaseSentence(p) }));
  return `Tạo MỘT artifact là một trang HTML duy nhất, chạy ngay khi mở (không cần máy chủ). Nạp three.js bằng import map từ https://unpkg.com/three@0.160.0/build/three.module.js, và OrbitControls từ https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js.

Trang này cho đội kỹ sư xem model ${json.model} (mức nghĩ ${json.effort}) giải một bài kỹ thuật qua API như thế nào. Cách API chạy: mỗi bước, model gọi MỘT công cụ; harness chạy công cụ trong container rồi gửi kết quả lại cho model; lặp lại tới khi model trả lời xong hay hết giờ. Loại bước "k" ứng với công cụ: cmd = mcp_task_shell (chạy lệnh), note và doc = mcp_task_read_file (đọc tệp), write = mcp_task_write_file (ghi tệp), edit = mcp_task_edit_file (sửa tệp).

Bố cục 4 vùng:
1. ĐỀ (cột trái, trên): hiện phần ĐỀ BÀI ở cuối prompt. Nếu chỗ đó còn trống thì ghi "Chưa dán đề".
2. MÔ PHỎNG 3D (giữa, lớn nhất):
   - Một chấm sáng đại diện cho model, di chuyển dọc "đường giải bài". Mỗi bước trong "steps" là một trạm trên đường, xếp theo thời điểm t (giây); các giai đoạn trong "phases" là các đoạn đường có nhãn; mỗi vòng trong "rounds" là một đoạn tách riêng.
   - Hình trạm theo "k": note = giá sách xanh dương, doc = chồng tài liệu xanh ngọc, write = trang giấy vàng, edit = cây bút cam, cmd = màn hình máy tính xám. Trạm có "err" thì ánh đỏ. Trạm có cờ "f" có một cột nhỏ nhô lên kèm mã cờ: đỏ nếu sev là "bad", vàng nếu "warn" (tra trong "flags").
   - Các note trong "notes_pushed" (đẩy sẵn vào prompt) và "notes_opened" (agent tự mở) đứng thành dãy giá sách bên cạnh đường, hai nhóm khác màu. Khi chấm tới trạm note thì vẽ tia sáng tới giá sách cùng tên "x".
   - Bong bóng "Model đang nghĩ…" trên chấm: một câu ngắn bạn SUY ĐOÁN model đang nghĩ gì, dựa vào bước này và bước kế tiếp. Log không ghi lại suy nghĩ thật của model, nên bong bóng luôn có nhãn "suy đoán".
   - Bong bóng hành động khi chấm tới trạm: "Gọi công cụ: <tên công cụ> → <x>", và thời gian chạy "s" giây.
   - Camera bám theo chấm, xoay và phóng to được bằng chuột.
3. LOG (cột phải): danh sách bước như màn hình terminal (phút:giây, loại, đích "x"); bước đang chạy được tô sáng và tự cuộn tới.
4. BIÊN DỊCH (dải dưới cùng): câu tiếng Việt dễ hiểu của bước đang chạy (trường "d"), tên giai đoạn hiện tại, và bộ đếm: thời gian, số bước đã chạy, số bước lỗi, token ƯỚC TÍNH (tăng đều theo thời gian tới usage.total_tokens; ghi rõ chữ "ước tính").

Điều khiển: Phát / Dừng, Bước trước / Bước sau, thanh kéo thời gian, tốc độ 1×, 10×, 60×; phím ← → đi từng bước, phím cách để phát hay dừng.
Chữ trên giao diện bằng tiếng Việt, nền tối dịu, không dùng màu tím. Không gọi mạng nào khác ngoài three.js.
Trả về toàn bộ mã trong một khối \`\`\`html. Sau đó viết 5 dòng hướng dẫn cách xem, và 3 điều đáng chú ý trong lượt chạy này (chỉ dựa trên dữ liệu).

ĐỀ BÀI (không bắt buộc): mở đề của bài ${json.task} và dán vào giữa hai dòng dưới. Để trống nếu không muốn đưa đề cho AI.
<<<ĐỀ

ĐỀ>>>

Dữ liệu lượt chạy (không có output; tài liệu của đề được đánh số):
\`\`\`json
${JSON.stringify(json)}
\`\`\``;
}
function promptDialog(kind, r, score) {
  const text = kind === '3d' ? sim3dPrompt(r, score) : storyPrompt(r, score);
  const title = kind === '3d' ? 'Prompt mô phỏng 3D (artifact)' : 'Prompt diễn giải log';
  const how = kind === '3d'
    ? 'Dán vào Claude (hay AI nào tạo được trang HTML). AI dựng một trang có 4 vùng: Đề, Mô phỏng 3D (chấm sáng là model đi theo đường giải bài, bong bóng đang nghĩ và gọi công cụ), Log, Biên dịch. Muốn có đề trong trang thì mở đề và dán vào giữa <<<ĐỀ và ĐỀ>>> trước khi gửi.'
    : 'Dán vào AI của bạn. AI kể lại lượt chạy bằng lời, giải thích các con số token và gợi ý ba việc nên sửa.';
  showPrompt(title, how, text, 'Prompt chỉ có cấu trúc lượt chạy (bước, thời gian, note, cờ, token). Không có nội dung đề, không có output, và tên tài liệu của đề được thay bằng số.');
}
function showPrompt(title, how, text, note = '') {
  const dlg = openDialog(title, h`<p>${how}</p>
    <p class="small muted">${note ? `${note} ` : ''}${text.length.toLocaleString('vi-VN')} ký tự.</p>
    <textarea class="p" readonly rows="14" aria-label="Nội dung prompt">${text}</textarea>`,
  h`<button class="btn primary" data-copy-prompt>Chép prompt</button>`);
  dlg.querySelector('[data-copy-prompt]').onclick = () => copy(text);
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
// A phase of Diễn giải opens its first step in the timeline.
actions['run-goto'] = (t) => {
  Object.assign(S.runView, { tab: 'tl', round: '', kind: '', flagged: false, open: Number(t.dataset.i), wide: null });
  render();
  setTimeout(() => document.querySelector(`.tl button[data-i="${t.dataset.i}"]`)?.scrollIntoView({ block: 'center' }), 0);
};
actions['run-prompt'] = (t) => {
  const c = S.runCache[S.runView.trace]; if (!c?.run) return;
  promptDialog(t.dataset.kind, c.run, c.score?.score);
};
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

// "Harness của cả đội có giống nhau không": a section of the Tải harness page (#/harness). Five cards, one per member.
// Each member drops (or picks) the .zip of their harness folder on their own card (Châu on anyone's); the page reads
// the zip's table of contents here, refuses it at once when it holds a key file (rules in hcrules.mjs, the same the
// server runs again), and sends it (POST /api/harness-zip). The server hashes every file and compares everyone with
// the base, Châu's harness unless another member is picked (GET /api/harness-check, lib/harnesscheck.mjs). Each file
// that differs opens a line diff (GET /api/harness-file, rundiff.js). Paths and contents from a zip are data: every
// value goes through h`` (escaped).
// Mount: put harnessCheckSection() into the page; it loads its own data once and repaints only while #/harness (the
// Tải harness tab) is shown.
import { S, h, raw, api, toast, render, copy, openDialog, when, ago, actions, changes } from './core.js';
import { HC_ZIP_MAX, sortEntries, refusal } from './hcrules.mjs';
import { diffLines, foldSame, changedSpan } from './rundiff.js';

const KNOWN_TABS = ['run-insights'];
const DIFF_LINES = 3000; // lines per side the line diff reads

// null → { loading } → { data } or { error }; one load per base. MSG: per member, the last send ({ busy } | { ok } |
// { error }). OPEN: members whose list of differing files is shown.
let HC = null;
let BASE = 'chau';
const MSG = {};
const OPEN = new Set();
let refocus = '';

// What a member pastes into the AI agent on their machine. General: no task, no path of anyone's machine.
export const HC_PROMPT = `Bạn là AI agent trên máy tôi. Việc: đóng gói thư mục harness của tôi thành một tệp .zip để gửi lên trang Harness của web đội. Web so harness của từng người với bản gốc và chỉ ra tệp nào khác.

1. Tìm các thư mục harness trong dự án đang mở: thư mục có tên chứa "harness", hay thư mục có prompt, skills/, plugins/ hoặc tệp cấu hình agent (ví dụ submission.yaml). Liệt kê cho tôi từng thư mục (đường dẫn, số tệp, dung lượng), rồi hỏi tôi muốn gửi thư mục nào. Chờ tôi trả lời, không tự chọn.
2. Nén đúng thư mục tôi chọn thành harness-<tên thư mục>.zip, đặt cạnh thư mục đó. Đường dẫn trong zip là đường dẫn tương đối, dùng dấu /. Trên Windows dùng Python (module zipfile) thay cho Compress-Archive.
   Bỏ ra, không nén: .git/, __pycache__/, *.pyc, runs/, artifacts/, node_modules/, tệp và thư mục ẩn (tên bắt đầu bằng dấu chấm), và mọi tệp khóa hay bí mật: .env, *.env (như local.env, vertex.env), config.json, *.pem, *.key, tệp có tên chứa secret, token hay credential. Web từ chối cả gói nếu còn một tệp như vậy.
3. Kiểm trước khi báo xong: liệt kê nội dung zip; không còn tệp nào thuộc danh sách bỏ ở bước 2; zip dưới 3 MB. Quá 3 MB thì cho tôi biết thư mục con nào nặng nhất, đừng tự xóa tệp của tôi. Không mở và không in nội dung tệp khóa.
4. Báo tôi đường dẫn tệp zip, số tệp và dung lượng, rồi nhắc tôi: mở trang Harness của web đội, kéo tệp zip vào thẻ mang tên tôi (hoặc bấm vào ô thả để chọn tệp).

Không sửa, không xóa tệp nào trong thư mục harness. Không gửi tệp zip đi đâu.`;

const here = () => {
  const [path, query = ''] = (location.hash || '').split('?');
  if (path !== '#/harness') return false;
  const tab = new URLSearchParams(query).get('tab');
  return !tab || !KNOWN_TABS.includes(tab);
};
function repaint() {
  if (!here()) return;
  const back = refocus; refocus = '';
  render();
  if (back) document.querySelector(back)?.focus({ preventScroll: true });
}
function load() {
  if (!HC) {
    HC = { loading: true };
    api(`/api/harness-check?base=${encodeURIComponent(BASE)}`)
      .then((d) => { HC = { data: d }; })
      .catch((e) => { HC = { error: e.message }; })
      .then(repaint);
  }
  return HC;
}
const nameOf = (d, u) => d?.names?.[u] || u;
const me = () => S.as;
const canSend = (u) => me() === 'chau' || me() === u;
const mb = (n) => `${(n / 1048576).toFixed(1).replace('.', ',')} MB`;
const kb = (n) => (n < 1024 ? `${n} byte` : n < 1048576 ? `${Math.round(n / 1024)} KB` : mb(n));

// ---------- the zip's table of contents, read in the browser (the logic of readZip in ws.js, names and sizes only) ----------
function zipNames(buf) {
  const v = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('không phải tệp zip');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out = [];
  for (let k = 0; k < count; k++) {
    if (p + 46 > buf.byteLength || v.getUint32(p, true) !== 0x02014b50) throw new Error('mục lục zip hỏng');
    const csize = v.getUint32(p + 20, true); const size = v.getUint32(p + 24, true);
    const nlen = v.getUint16(p + 28, true); const elen = v.getUint16(p + 30, true); const clen = v.getUint16(p + 32, true);
    // Windows PowerShell's Compress-Archive writes "\" in entry names: a folder separator.
    const name = dec.decode(new Uint8Array(buf, p + 46, nlen)).replace(/\\/g, '/');
    out.push({ name, size, csize });
    p += 46 + nlen + elen + clen;
  }
  return out;
}
function toB64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------- one card per member ----------
function statusLine(d, r) {
  const who = nameOf(d, d.base.member);
  if (r.status === 'missing') return h`<span class="dot info"></span>Chưa gửi`;
  if (r.status === 'base') return h`<span class="dot ok"></span>Bản gốc`;
  if (r.status === 'nobase') return h`<span class="dot info"></span>Chưa so được: ${who} chưa gửi`;
  if (r.status === 'same') return h`<span class="dot ok"></span>Trùng với bản của ${who}`;
  return h`<span class="dot bad"></span>Lệch ${r.diff.total} tệp so với bản của ${who}`;
}
const KIND = { changed: 'khác nội dung', only_member: 'chỉ có ở', only_base: 'chỉ có ở' };
function fileList(d, r) {
  if (r.status !== 'differs') return '';
  const x = r.diff; const open = OPEN.has(r.member);
  const parts = [x.changed ? `${x.changed} khác nội dung` : '', x.only_member ? `${x.only_member} chỉ ${nameOf(d, r.member)} có` : '', x.only_base ? `${x.only_base} chỉ bản gốc có` : ''].filter(Boolean).join(', ');
  return h`<div class="hc-diffs">
    <button type="button" class="hc-toggle" data-act="hc-open" data-u="${r.member}" aria-expanded="${String(open)}" aria-controls="hc-f-${r.member}">${open ? 'Gấp danh sách' : 'Xem tệp khác'}<span class="small muted"> · ${parts}</span></button>
    ${open ? h`<ul class="hc-files" id="hc-f-${r.member}">${x.items.map((f) => {
      const where = f.kind === 'only_member' ? nameOf(d, r.member) : f.kind === 'only_base' ? `${nameOf(d, d.base.member)} (bản gốc)` : '';
      return h`<li><button type="button" class="hc-file mono" data-act="hc-diff" data-u="${r.member}" data-p="${f.path}" data-k="${f.kind}" aria-label="So tệp ${f.path}">${f.path}</button>
        <span class="small muted">${KIND[f.kind]}${where ? ` ${where}` : ''}${f.kind === 'changed' && !f.diffable ? ' · chỉ so được mã băm' : ''}</span></li>`;
    })}</ul>${x.truncated ? h`<p class="small muted">Liệt kê ${x.items.length} tệp đầu trong ${x.total} tệp khác.</p>` : ''}` : ''}
  </div>`;
}
function message(u) {
  const m = MSG[u];
  if (!m) return h`<p class="small hc-msg" role="status"></p>`;
  if (m.busy) return h`<p class="small muted hc-msg" role="status">${m.busy}</p>`;
  if (m.ok) return h`<p class="small hc-msg" role="status"><b class="tag-ok">Đã nhận.</b> ${m.ok}</p>`;
  return h`<p class="small hc-msg" role="alert"><b class="tag-bad">Chưa nhận.</b> ${m.error}</p>`;
}
// The name and description a member (or Châu) wrote on the card: plain text, escaped by h``, line breaks kept by CSS.
// A long description shows its first lines and opens in full on demand.
const NOTE_SHORT = 420;
function aboutBlock(d, r) {
  if (r.status === 'missing') return '';
  const u = r.member;
  const edit = canSend(u) ? h`<button type="button" class="quiet-act" data-act="hc-about" data-u="${u}">${r.note || r.label ? 'Sửa mô tả' : 'Ghi tên và mô tả'}</button>` : '';
  if (!r.note) return edit ? h`<div class="hc-about">${edit}</div>` : '';
  const long = r.note.length > NOTE_SHORT; const open = ABOUT_OPEN.has(u);
  return h`<div class="hc-about"><p class="hc-note">${long && !open ? `${r.note.slice(0, NOTE_SHORT).replace(/\s+\S*$/, '')}…` : r.note}</p>
    <div class="row">${long ? h`<button type="button" class="quiet-act" data-act="hc-note" data-u="${u}" aria-expanded="${String(open)}">${open ? 'Thu gọn' : 'Đọc hết mô tả'}</button>` : ''}${edit}
    ${r.about_by ? h`<span class="small muted">${nameOf(d, r.about_by)} ghi ${ago(r.about_at)}</span>` : ''}</div></div>`;
}
const ABOUT_OPEN = new Set();
function card(d, r) {
  const u = r.member; const name = nameOf(d, u); const gone = r.status === 'missing';
  const isBase = d.base.member === u;
  const meta = gone ? '' : h`<p class="small muted hc-meta"><span title="${when(r.at)}">Gửi ${ago(r.at)}</span> · ${r.files_count} tệp${r.skipped ? ` · bỏ qua ${r.skipped}` : ''}${r.by && r.by !== u ? ` · ${nameOf(d, r.by)} gửi thay` : ''}</p>`;
  const drop = canSend(u)
    ? h`<div class="drop hc-drop" tabindex="0" role="button" data-u="${u}" aria-label="${gone ? 'Gửi' : 'Thay'} harness của ${name}: chọn hoặc kéo thả tệp .zip">
        <span><b>${gone ? 'Thả tệp .zip harness vào đây' : 'Thả tệp .zip mới để thay'}</b> <span class="small">hoặc bấm để chọn</span></span>
        <input type="file" class="hc-pick" data-u="${u}" accept=".zip,application/zip" hidden></div>`
    : h`<p class="small muted">Chỉ ${name} hoặc Châu gửi được harness của ${name}.</p>`;
  return h`<article class="card hc-card${isBase ? ' is-base' : ''}" aria-labelledby="hc-n-${u}">
    <div class="hc-card-head"><h3 id="hc-n-${u}">${name}</h3>${isBase ? h`<span class="hc-tag">bản gốc</span>` : ''}
      ${!gone && canSend(u) ? h`<button type="button" class="quiet-act" data-act="hc-del" data-u="${u}" aria-label="Gỡ harness của ${name}">Gỡ</button>` : ''}</div>
    ${!gone && r.label ? h`<p class="hc-label">${r.label}</p>` : ''}
    <p class="hc-status">${statusLine(d, r)}</p>
    ${meta}
    ${aboutBlock(d, r)}
    ${fileList(d, r)}
    ${drop}
    ${message(u)}
  </article>`;
}

export function harnessCheckSection() {
  const st = load();
  const head = h`<h2 class="hc-h" id="hc-h">Harness của cả đội có giống nhau không</h2>`;
  if (st.loading) return h`<section class="card hc" aria-labelledby="hc-h">${head}<p class="muted" role="status">Đang tải…</p></section>`;
  if (st.error) return h`<section class="card hc stack" aria-labelledby="hc-h">${head}<p class="note-bad">Không tải được bảng so harness: ${st.error}</p><div><button type="button" class="btn sm" data-act="hc-retry">Thử lại</button></div></section>`;
  const d = st.data;
  const tone = d.verdict.all_same ? 'ok' : !d.verdict.filed || !d.base.filed ? 'info' : d.verdict.differs ? 'bad' : 'info';
  const choices = d.members.filter((u) => u === d.base.member || d.rows.find((r) => r.member === u)?.status !== 'missing');
  return h`<section class="hc" aria-labelledby="hc-h">
    <div class="hc-top">${head}
      <div class="hc-tools">
        <label class="small hc-base">So với <select data-chg="hc-base">${choices.map((u) => h`<option value="${u}" ${u === d.base.member ? raw('selected') : ''}>${nameOf(d, u)}${u === 'chau' ? ' (mặc định)' : ''}</option>`)}</select></label>
        <button type="button" class="btn sm" data-act="hc-prompt">Chép prompt</button>
      </div>
    </div>
    <p class="hc-verdict"><span class="dot ${tone}"></span>${d.verdict.text}</p>
    <p class="small muted">Mỗi người gửi tệp .zip thư mục harness của mình vào thẻ của mình: bấm "Chép prompt" và dán cho AI agent trên máy (Claude Code, Antigravity…) để nó nén giúp. Web bỏ qua .git, __pycache__, runs, artifacts, tệp ẩn; từ chối cả gói nếu có tệp khóa (.env, config.json, *.pem, *.key…). Tối đa ${HC_ZIP_MAX / 1048576} MB.</p>
    <div class="hc-cards">${d.rows.map((r) => card(d, r))}</div>
  </section>`;
}

// ---------- sending a zip ----------
async function send(u, file) {
  if (!file) return;
  const fail = (error) => { MSG[u] = { error }; render(); };
  if (!/\.zip$/i.test(file.name)) return fail(`${file.name} không phải tệp .zip. Nén thư mục harness thành tệp .zip rồi thả vào.`);
  if (file.size > HC_ZIP_MAX) return fail(`Tệp nặng ${mb(file.size)}, quá ${HC_ZIP_MAX / 1048576} MB. Bỏ .git, runs, artifacts và tệp lớn rồi nén lại.`);
  let buf; let sorted;
  try {
    buf = await file.arrayBuffer();
    sorted = sortEntries(zipNames(buf));
  } catch (e) { return fail(`Không đọc được ${file.name}: ${e.message}.`); }
  const why = refusal(sorted);
  if (why) return fail(why);
  MSG[u] = { busy: `Đang gửi ${sorted.keep.length} tệp (bỏ qua ${sorted.skipped.length})…` }; render();
  try {
    const r = await api('/api/harness-zip', { name: file.name, data: toB64(buf), ...(u !== me() ? { for: u } : {}) });
    MSG[u] = { ok: `${r.files_count} tệp${r.skipped ? `, bỏ qua ${r.skipped} tệp (.git, cache, tệp ẩn…)` : ''}.` };
    toast(`Đã nhận harness của ${nameOf(HC?.data, u)}`);
    // Châu's card feeds "Bản mới nhất" on the same page (harness.js, newerUpload): ask it to read the pack list again.
    if (u === 'chau') window.dispatchEvent(new Event('ple:harness-uploaded'));
    HC = null; render();
  } catch (e) { fail(e.message); }
}

// ---------- the line diff of one file ----------
const VIEW = { onlyDiff: true, data: null };
const side = (u, p) => api(`/api/harness-file?member=${encodeURIComponent(u)}&path=${encodeURIComponent(p)}`);
const lines = (f) => String(f.text ?? '').replace(/\n$/, '').split('\n');
function diffBody() {
  const { d, u, path, kind, a, b, error } = VIEW.data;
  const baseName = `${nameOf(d, d.base.member)} (bản gốc)`; const name = nameOf(d, u);
  if (error) return h`<p class="note-bad">Không mở được tệp: ${error}</p>`;
  const one = kind === 'only_member' ? b : kind === 'only_base' ? a : null;
  if (one) {
    const where = kind === 'only_member' ? name : baseName;
    if (one.text === null) return h`<p>Tệp chỉ có ở ${where}. ${one.why}, ${kb(one.size)}, mã băm <span class="mono">${one.sha256.slice(0, 12)}</span>.</p>`;
    const ls = lines(one);
    return h`<p class="small">Tệp chỉ có ở <b>${where}</b> · ${ls.length} dòng.</p>
      <div class="so-tw hc-so"><table class="so-t so-one">${ls.slice(0, DIFF_LINES).map((l, i) => h`<tr><td class="so-n">${i + 1}</td><td>${l}</td></tr>`)}</table></div>
      ${ls.length > DIFF_LINES ? h`<p class="small muted">Chỉ hiện ${DIFF_LINES} dòng đầu.</p>` : ''}`;
  }
  if (a.text === null || b.text === null) {
    const why = a.text === null ? a.why : b.why;
    return h`<p>Hai bản khác mã băm. Đây là ${why} nên web không so từng dòng.</p>
      <div class="hc-scroll"><table class="tbl hc-hash"><thead><tr><th scope="col">Bản</th><th scope="col" class="num">Dung lượng</th><th scope="col">sha256</th></tr></thead>
        <tbody><tr><th scope="row">${baseName}</th><td class="num">${kb(a.size)}</td><td class="mono">${a.sha256}</td></tr>
        <tr><th scope="row">${name}</th><td class="num">${kb(b.size)}</td><td class="mono">${b.sha256}</td></tr></tbody></table></div>`;
  }
  const dl = diffLines(lines(a), lines(b), { maxLines: DIFF_LINES });
  const rows = VIEW.onlyDiff ? foldSame(dl.rows) : dl.rows;
  const cell = (r, s) => {
    if (r.op === 'mod') {
      const x = changedSpan(r.a, r.b);
      if (x.pre.length + x.post.length < 0.3 * Math.max(r.a.length, r.b.length)) return s === 'a' ? r.a : r.b;
      return s === 'a' ? h`${x.pre}<span class="so-x">${x.a}</span>${x.post}` : h`${x.pre}<span class="so-y">${x.b}</span>${x.post}`;
    }
    return s === 'a' ? r.a ?? '' : r.b ?? '';
  };
  const signA = (r) => (r.op === 'del' ? '−' : r.op === 'mod' ? '~' : ''); const signB = (r) => (r.op === 'add' ? '+' : r.op === 'mod' ? '~' : '');
  const st = dl.stats;
  return h`<div class="row hc-diff-head"><p class="small muted">${st.changed ? `${st.mod} dòng sửa, ${st.add} dòng thêm, ${st.del} dòng xóa` : 'Hai bản giống nhau từng dòng (chỉ khác khoảng trắng cuối hay mã hóa)'} · A ${st.aLines} dòng, B ${st.bLines} dòng${dl.truncated ? ` · chỉ so ${DIFF_LINES} dòng đầu mỗi bên` : ''}.</p>
      <label class="wv-check"><input type="checkbox" data-hc-only ${VIEW.onlyDiff ? raw('checked') : ''}> Chỉ hiện chỗ khác</label></div>
    <p class="small">A là <b>${baseName}</b>, B là <b>${name}</b>. Dấu − là dòng chỉ A có, + là dòng chỉ B có, ~ là dòng bị sửa.</p>
    <div class="so-tw hc-so"><table class="so-t"><thead><tr><th class="so-n">#</th><th>A · ${baseName}</th><th class="so-n">#</th><th>B · ${name}</th></tr></thead><tbody>
      ${rows.map((r) => (r.op === 'skip' ? h`<tr class="so-skip"><td colspan="4">… ${r.n} dòng giống nhau …</td></tr>`
        : h`<tr class="so-${r.op}"><td class="so-n">${r.ia ?? ''}${signA(r) ? h`<span class="so-sign">${signA(r)}</span>` : ''}</td><td class="so-a">${r.ia ? cell(r, 'a') : ''}</td>
          <td class="so-n">${r.ib ?? ''}${signB(r) ? h`<span class="so-sign">${signB(r)}</span>` : ''}</td><td class="so-b">${r.ib ? cell(r, 'b') : ''}</td></tr>`))}</tbody></table></div>`;
}
async function openDiff(u, path, kind) {
  const d = HC?.data; if (!d) return;
  const dlg = openDialog(path, h`<div class="hc-diff"><p class="muted" role="status">Đang mở hai bản…</p></div>`);
  const box = () => (dlg.open ? dlg.querySelector('.hc-diff') : null);
  const base = d.base.member;
  try {
    const [a, b] = await Promise.all([kind === 'only_member' ? null : side(base, path), kind === 'only_base' ? null : side(u, path)]);
    VIEW.data = { d, u, path, kind, a, b };
  } catch (e) { VIEW.data = { d, u, path, kind, error: e.message }; }
  const el = box(); if (!el || dlg.querySelector('#dlg-title')?.textContent !== path) return;
  el.innerHTML = diffBody().s;
  dlg.onchange = (e) => { if (e.target.matches('[data-hc-only]')) { VIEW.onlyDiff = e.target.checked; const x = box(); if (x) x.innerHTML = diffBody().s; x?.querySelector('[data-hc-only]')?.focus(); } };
}

actions['hc-retry'] = () => { HC = null; render(); };
actions['hc-note'] = (t) => { const u = t.dataset.u; if (ABOUT_OPEN.has(u)) ABOUT_OPEN.delete(u); else ABOUT_OPEN.add(u); refocus = `[data-act="hc-note"][data-u="${CSS.escape(u)}"]`; repaint(); };
actions['hc-about'] = (t) => {
  const u = t.dataset.u; const r = HC?.data?.rows.find((x) => x.member === u); if (!r) return;
  const dlg = openDialog(`Tên và mô tả harness của ${nameOf(HC.data, u)}`, h`<label class="f">Tên harness<input data-hc-label maxlength="80" value="${r.label || ''}" placeholder="Ví dụ: hermes-harness bản thêm engtools"></label>
    <label class="f">Mô tả: harness này có gì, khác bản gốc ở đâu, chạy thế nào<textarea data-hc-note rows="12" maxlength="4000">${r.note || ''}</textarea></label>
    <p class="small muted">Chữ thường, xuống dòng giữ nguyên. Tối đa 4000 ký tự. Cả đội đọc được.</p>`,
  h`<span class="small tag-bad" data-msg role="alert"></span><button class="btn primary" data-yes>Lưu</button>`);
  dlg.querySelector('[data-yes]').onclick = async () => {
    try {
      await api('/api/harness-zip', { about: true, for: u, label: dlg.querySelector('[data-hc-label]').value, note: dlg.querySelector('[data-hc-note]').value });
      dlg.close(); toast('Đã lưu mô tả'); HC = null; render();
    } catch (e) { dlg.querySelector('[data-msg]').textContent = e.message; }
  };
  dlg.querySelector('[data-hc-label]').focus();
};
actions['hc-prompt'] = () => copy(HC_PROMPT, 'Đã chép prompt. Dán cho AI agent trên máy bạn, rồi kéo tệp zip nó tạo vào thẻ của bạn.');
actions['hc-open'] = (t) => {
  const u = t.dataset.u; if (OPEN.has(u)) OPEN.delete(u); else OPEN.add(u);
  refocus = `[data-act="hc-open"][data-u="${CSS.escape(u)}"]`; repaint();
};
actions['hc-diff'] = (t) => openDiff(t.dataset.u, t.dataset.p, t.dataset.k);
actions['hc-del'] = (t) => {
  const u = t.dataset.u; const name = nameOf(HC?.data, u);
  const dlg = openDialog(`Gỡ harness của ${name}?`, h`<p>Thẻ của ${name} sẽ về "Chưa gửi" và web xóa bản zip đã lưu. Thư mục trên máy không bị ảnh hưởng; gửi lại lúc nào cũng được.</p>`,
    h`<span class="small tag-bad" data-msg role="alert"></span><button class="btn primary" data-yes>Gỡ harness</button>`);
  dlg.querySelector('[data-yes]').onclick = async () => {
    try { await api('/api/harness-zip', { remove: true, for: u }); dlg.close(); delete MSG[u]; OPEN.delete(u); toast('Đã gỡ harness'); HC = null; render(); } catch (e) { dlg.querySelector('[data-msg]').textContent = e.message; }
  };
};
changes['hc-base'] = (el) => { BASE = el.value || 'chau'; HC = null; OPEN.clear(); refocus = '[data-chg="hc-base"]'; render(); };

const zoneOf = (e) => e.target.closest?.('.hc-drop');
const pickOf = (z) => z?.querySelector('.hc-pick');
document.addEventListener('click', (e) => { const z = zoneOf(e); if (z && !e.target.closest('.hc-pick')) pickOf(z)?.click(); });
document.addEventListener('keydown', (e) => { const z = zoneOf(e); if (z && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickOf(z)?.click(); } });
document.addEventListener('change', (e) => { if (e.target.classList?.contains('hc-pick')) { send(e.target.dataset.u, e.target.files[0]); e.target.value = ''; } });
document.addEventListener('dragover', (e) => { const z = zoneOf(e); if (z && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const z = zoneOf(e); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
document.addEventListener('drop', (e) => { const z = zoneOf(e); if (z && e.dataTransfer?.files?.length) { e.preventDefault(); z.classList.remove('over'); send(z.dataset.u, e.dataTransfer.files[0]); } });

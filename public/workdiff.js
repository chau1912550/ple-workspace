// "So sánh 2 lượt" in a task dossier (#/bai/<task>?tab=bai-lam&so=<A>,<B>, from dossier.js): two runs of one task side
// by side. The comparing is rundiff.js (no DOM); here is the page: the two pickers and a swap, four summary cards, the
// files compared line by line (and cell by cell for a workbook), and the two run logs compared. The work comes from the
// work panel's cache (harness.js workData), the run of a work from logOfWork. Every value goes in through h`` (escaped).
import { S, h, api, when, scoreHtml, actions, changes } from './core.js';
import { workData, logOfWork, scoreHidden, ROUTE } from './harness.js';
import { pairItems, diffLines, flattenWorkItem, foldSame, changedSpan, diffSheets, diffRunLogs, parsePair } from './rundiff.js';
import { runPairHref, workHref, taskHref } from './routes.js';
import { mountMultiFileDiff, mountSnapshotExplorer } from './codediff.js';

const TEAM_BRANCHES = ['main', 'chau', 'phuong', 'hoc', 'tuan', 'hung'];
const logRefOf = (w) => (w?._isLogRun ? { trace: w.trace } : logOfWork(w));

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const dec = (x, d = 3) => (isNum(x) ? x.toFixed(d).replace('.', ',') : '—');
const int = (x) => (isNum(x) ? Math.round(x).toLocaleString('vi-VN') : '—');
const signed = (x, f = int) => (!isNum(x) ? '' : x > 0 ? `+${f(x)}` : x < 0 ? `−${f(-x)}` : '±0');
const TEXTY = ['doc', 'md', 'text', 'sheets'];
// Where the reader is in the comparison, kept while the same two runs stay open (a repaint keeps the file and the
// switch "Chỉ hiện chỗ khác").
const VIEW = { key: '', file: '', onlyDiff: true };
const LOGS = new Map();
const DELIV = new Map();
const runLog = (trace) => {
  if (S.runCache?.[trace]?.run) return Promise.resolve(S.runCache[trace].run);
  if (!LOGS.has(trace)) { const p = api(`/api/run/${trace}`).then((r) => r.run); p.catch(() => LOGS.delete(trace)); LOGS.set(trace, p); }
  return LOGS.get(trace);
};
const runDeliverables = (task, folder) => {
  const key = `${task}/${folder}`;
  if (!DELIV.has(key)) {
    const p = api(`/api/ple-run-deliverables?task=${encodeURIComponent(task)}&folder=${encodeURIComponent(folder)}`)
      .then((r) => (Array.isArray(r?.files) ? r.files : []))
      .catch(() => []);
    DELIV.set(key, p);
  }
  return DELIV.get(key);
};

const optText = (w) => `${when(w.date)} · ${w.harness} · ${scoreHidden(w) ? 'điểm ẩn' : isNum(w.score) ? `điểm ${dec(w.score)}` : 'chưa có điểm'}`;
const card = (k, body, id = '') => h`<div class="card dz-so-card" ${id ? h`id="${id}"` : ''}><span class="dz-so-k">${k}</span>${body}</div>`;
function scoreCard(A, B) {
  if (scoreHidden(A) || scoreHidden(B)) return h`<p class="small muted">Điểm đang ẩn (soát mù): đánh giá bài làm của từng lượt để mở.</p>`;
  const d = isNum(A.score) && isNum(B.score) ? B.score - A.score : null;
  return h`<p class="dz-so-v">${scoreHtml(A.score, A.measured)} <span aria-hidden="true">→</span><span class="sr">thành</span> ${scoreHtml(B.score, B.measured)}</p>
    ${d != null ? h`<p class="small ${d > 0 ? 'tag-ok' : d < 0 ? 'tag-bad' : 'muted'}">${d > 0 ? 'Tăng' : d < 0 ? 'Giảm' : 'Không đổi'} ${signed(d, (x) => dec(x))}</p>` : ''}`;
}
function costCard(A, B) {
  const m = (w) => (isNum(w.minutes) ? `${dec(w.minutes, 1)} phút` : '—');
  const u = (w) => (isNum(w.usd) ? `$${dec(w.usd, 2)}${w.usd_is_estimate ? ' (ước)' : ''}` : '—');
  return h`<p class="dz-so-v">${m(A)} → ${m(B)}</p><p class="small muted">${u(A)} → ${u(B)}</p>`;
}
function stepCard(A, B) {
  const la = logRefOf(A); const lb = logRefOf(B);
  const runMeta = (ref) => (ref ? (S.d.runs || []).find((r) => r.trace === ref.trace) || ref : null);
  const ra = runMeta(la); const rb = runMeta(lb);
  if (!ra && !rb) return h`<p class="small muted">Hai lượt đều không có nhật ký từng bước trên web.</p>`;
  const v = (l, k) => (l ? int(k === 'flags' ? (l.flags || []).length : l[k]) : '—');
  return h`<p class="dz-so-v">${v(ra, 'steps')} → ${v(rb, 'steps')} <span class="small muted">bước</span></p><p class="small muted">Cờ lỗi ${v(ra, 'flags')} → ${v(rb, 'flags')}${!ra || !rb ? ` · lượt ${!ra ? 'A' : 'B'} không có nhật ký` : ''}</p>`;
}

export function compareView(t, works, so, branch = '', mode = 'run') {
  const pair = works.length >= 2 ? parsePair(so, works) : { a: works[0].id, b: works[0].id };
  const A = works.find((w) => w.id === pair.a) || works[0];
  const B = works.find((w) => w.id === pair.b) || works[0];
  const viewMode = mode === 'harness' || branch ? 'harness' : 'run';
  const targetBranch = viewMode === 'harness' && TEAM_BRANCHES.includes(branch) ? branch : '';
  const key = `${A.id},${B.id},${targetBranch},${viewMode}`;
  if (VIEW.key !== key) Object.assign(VIEW, { key, file: '' });
  setTimeout(() => mountCompare(A, B, targetBranch, viewMode, t.disc), 0);
  const pick = (side, cur, other) => h`<label class="dz-so-pick"><span>Lượt ${side}</span><select data-chg="dz-so" data-side="${side}" data-task="${t.id}" data-other="${other.id}" data-br="${targetBranch}" data-mode="${viewMode}">
    ${works.map((w) => h`<option value="${w.id}" ${w.id === cur.id ? 'selected' : ''}>${optText(w)}</option>`)}</select></label>`;
  const tabRunHref = `${runPairHref(t.id, A.id, B.id)}&mode=run`;
  const tabHarnessHref = `${runPairHref(t.id, A.id, B.id)}&mode=harness${targetBranch ? `&br=${encodeURIComponent(targetBranch)}` : ''}`;
  return h`<div class="dz-so" id="dz-so" data-key="${key}">
    <div class="tabs page-tabs" role="tablist" aria-label="Chế độ so sánh" style="margin-bottom:12px">
      <a role="tab" href="${tabRunHref}" aria-selected="${viewMode === 'run'}">1 · So sánh bài làm &amp; nhật ký</a>
      <a role="tab" href="${tabHarnessHref}" aria-selected="${viewMode === 'harness'}">2 · So sánh harness &amp; prompt (GitHub)</a>
    </div>
    <div class="row dz-so-head" style="flex-wrap:wrap;gap:8px">
      ${pick('A', A, B)}
      ${!targetBranch && works.length >= 2 ? h`<button class="btn sm" data-act="dz-so-swap" data-task="${t.id}" data-a="${A.id}" data-b="${B.id}" data-mode="${viewMode}" aria-label="Đổi chỗ lượt A và lượt B">⇄ Đổi chỗ</button>${pick('B', B, A)}` : ''}
      ${viewMode === 'harness' ? h`<label class="dz-so-pick"><span>So với nhánh GitHub</span>
        <select data-chg="dz-so-br" data-task="${t.id}" data-a="${A.id}" data-b="${B.id}">
          <option value="" ${!targetBranch ? 'selected' : ''}>— So với lượt B (${B.harness_commit ? B.harness_commit.slice(0, 7) : 'commit B'}) —</option>
          ${TEAM_BRANCHES.map((br) => h`<option value="${br}" ${br === targetBranch ? 'selected' : ''}>origin/${br} (mới nhất trên GitHub)</option>`)}
        </select></label>` : ''}
      <a class="btn sm" href="${workHref(A.id, t.id)}">Quay lại xem 1 lượt</a>
      <a class="btn sm" href="#/harness?tab=run-insights" title="Mở bảng phân tích tổng hợp và so sánh toàn đội trong Run Insights">Mở trong Run Insights</a>
    </div>
    ${viewMode === 'run' ? h`
      <p class="small muted">So sánh tệp bài làm, điểm số, thời gian và nhật ký từng bước giữa lượt A và lượt B. Muốn xem thay đổi code/prompt giữa hai lượt, chuyển sang tab <b>2 · So sánh harness &amp; prompt</b>.</p>
      <div class="dz-so-cards">${card('Điểm', scoreCard(A, B))}${card('Thời gian · chi phí', costCard(A, B))}
        ${card('Nội dung', h`<p class="small muted" role="status">Đang so hai bài làm…</p>`, 'dz-so-c3')}${card('Bước làm', stepCard(A, B))}</div>
      <section class="card stack dz-so-sec"><div class="row dz-so-sec-head"><h2>Nội dung bài làm (tệp đối tệp)</h2>
          <label class="wv-check"><input type="checkbox" data-so-only ${VIEW.onlyDiff ? h`checked` : ''}> Chỉ hiện chỗ khác</label></div>
        <div class="row dz-so-files" id="dz-so-files" role="group" aria-label="Chọn tệp để so"></div>
        <div id="dz-so-diff"><p class="muted" role="status">Đang mở hai bài làm…</p></div></section>
      <section class="card stack dz-so-sec"><h2>Cách agent làm (nhật ký từng bước)</h2><div id="dz-so-log"><p class="muted" role="status">Đang đọc nhật ký của hai lượt…</p></div></section>
    ` : h`
      <p class="small muted">${targetBranch
        ? h`Đang so mã nguồn &amp; prompt của lượt A với nhánh mới nhất <span class="mono">origin/${targetBranch}</span> trên <span class="mono">kaggle-harness/hermes-bundle</span>.`
        : h`Đang so mã nguồn, prompt, skill và plugin của <span class="mono">kaggle-harness/hermes-bundle</span> giữa commit lượt A và commit lượt B.`}</p>
      <section class="card stack dz-so-sec">
        <h2>${targetBranch ? h`Thay đổi harness: Lượt A → <span class="mono">origin/${targetBranch}</span>` : 'Thay đổi harness &amp; prompt giữa 2 lượt (GitHub visual diff)'}</h2>
        <div id="dz-so-harness-diff"><p class="muted" role="status">Đang tải diff từ GitHub…</p></div>
      </section>
      <section class="card stack dz-so-sec">
        <div class="row dz-so-sec-head" style="flex-wrap:wrap;gap:8px">
          <h2>Snapshot tệp tại thời điểm chạy</h2>
          <div class="row" style="gap:6px">
            <button type="button" class="btn sm" data-so-snap="A" aria-pressed="true">Xem tệp lượt A</button>
            ${!targetBranch && B.id !== A.id ? h`<button type="button" class="btn sm" data-so-snap="B" aria-pressed="false">Xem tệp lượt B</button>` : ''}
            ${targetBranch ? h`<button type="button" class="btn sm" data-so-snap="BR" aria-pressed="false">Xem tệp nhánh ${targetBranch}</button>` : ''}
          </div>
        </div>
        <div id="dz-so-snap"><p class="muted" role="status">Đang tải snapshot…</p></div>
      </section>
    `}
  </div>`;
}
changes['dz-so'] = (el) => {
  const v = el.value; const other = el.dataset.other; const br = el.dataset.br || ''; const mode = el.dataset.mode || 'run';
  const rest = v === other ? el.querySelector('option[selected]')?.value || other : other;
  const baseHref = `${el.dataset.side === 'A' ? runPairHref(el.dataset.task, v, rest) : runPairHref(el.dataset.task, rest, v)}&mode=${encodeURIComponent(mode)}`;
  location.hash = br ? `${baseHref}&br=${encodeURIComponent(br)}` : baseHref;
};
changes['dz-so-br'] = (el) => {
  const baseHref = `${runPairHref(el.dataset.task, el.dataset.a, el.dataset.b)}&mode=harness`;
  location.hash = el.value ? `${baseHref}&br=${encodeURIComponent(el.value)}` : baseHref;
};
actions['dz-so-swap'] = (el) => { location.hash = `${runPairHref(el.dataset.task, el.dataset.b, el.dataset.a)}&mode=${encodeURIComponent(el.dataset.mode || 'run')}`; };

const STATUS = { same: 'giống', changed: 'khác', onlyA: 'chỉ A', onlyB: 'chỉ B' };
async function mountCompare(A, B, targetBranch = '', viewMode = 'run', taskDisc = '') {
  const root = document.getElementById('dz-so');
  if (!root || root.dataset.key !== `${A.id},${B.id},${targetBranch},${viewMode}`) return;
  const box = root.querySelector('#dz-so-diff'); const files = root.querySelector('#dz-so-files'); const c3 = root.querySelector('#dz-so-c3');
  const logBox = root.querySelector('#dz-so-log');
  const la = logRefOf(A); const lb = logRefOf(B);
  const [da, db] = await Promise.all([la ? runLog(la.trace).catch(() => null) : null, lb ? runLog(lb.trace).catch(() => null) : null]);
  if (!root.isConnected) return;

  // Mode 1: Run Output & Log Diff (cleanly isolated from harness repo diffs)
  if (viewMode === 'run') {
    if (box && files && c3) {
      const loadSide = async (w, d) => {
        if (!w._isLogRun) return workData(w.id);
        const files = w.pleRun?.task && w.pleRun?.folder
          ? await runDeliverables(w.pleRun.task, w.pleRun.folder)
          : [];
        const items = files.map((f) => ({
          name: f.name,
          path: f.name,
          bytes: Number(f.size) || 0,
          is_preview: !!f.is_preview,
          view: { kind: f.is_preview || f.kind === 'md' || /\.md$/i.test(f.name) ? 'md' : 'text', text: String(f.text || '') },
        }));
        const final = String(d?.final_message || '');
        return { final, items, final_message: final, files };
      };
      try {
        const [ra, rb] = await Promise.all([loadSide(A, da), loadSide(B, db)]);
        if (!root.isConnected) return;
        const pairs = pairItems(ra, rb);
        const sum = pairs.reduce((s, p) => { if (p.stats) { s.add += p.stats.add; s.del += p.stats.del; s.mod += p.stats.mod; } return s; }, { add: 0, del: 0, mod: 0 });
        const diff = pairs.filter((p) => p.status !== 'same').length;
        c3.innerHTML = h`<span class="dz-so-k">Nội dung</span><p class="dz-so-v">${diff ? `${diff}/${pairs.length} tệp khác` : 'Giống nhau'}</p>
          <p class="small muted">${sum.mod} dòng đổi · ${sum.add} thêm · ${sum.del} bớt${pairs.some((p) => p.status === 'onlyA' || p.status === 'onlyB') ? ' · có tệp chỉ một lượt có' : ''}</p>`.s;
        const first = pairs.find((p) => p.status === 'changed' && TEXTY.includes(p.kind)) || pairs.find((p) => p.status !== 'same') || pairs[0];
        const paint = () => {
          const p = pairs.find((x) => x.key === VIEW.file) || first;
          files.innerHTML = h`${pairs.map((x) => h`<button class="wv-tab dz-so-file" data-so-file="${x.key}" aria-pressed="${x === p}"><span class="wv-tab-n">${x.name}</span><span class="small">${STATUS[x.status]}${x.stats?.changed ? ` · ${x.stats.changed} dòng` : ''}</span></button>`)}`.s;
          box.innerHTML = h`${p ? pairHtml(p, A, B) : h`<p class="empty">Hai lượt đều không có tệp nộp hay lời đáp cuối.</p>`}`.s;
        };
        paint();
        root.addEventListener('click', (e) => {
          const f = e.target.closest('[data-so-file]');
          if (f) { VIEW.file = f.dataset.soFile; paint(); root.querySelector(`[data-so-file="${CSS.escape(VIEW.file)}"]`)?.focus(); }
        });
        root.addEventListener('change', (e) => { if (e.target.matches('[data-so-only]')) { VIEW.onlyDiff = e.target.checked; paint(); } });
      } catch (e) {
        if (box.isConnected) box.innerHTML = h`<p class="empty">Không mở được bài làm: ${e.message}</p>`.s;
      }
    }
    if (logBox?.isConnected) logBox.innerHTML = h`${logHtml(diffRunLogs(da, db), la, lb)}`.s;
    return;
  }

  // Mode 2: Harness & Prompt Diff + Point-in-time Snapshot Explorer (cleanly isolated from run logs)
  const pickSha = (w, d) => String(w?.harness_commit || w?.commit || d?.harness_commit || d?.harness_version?.commit || '').trim();
  const shaA = pickSha(A, da); const shaB = targetBranch || pickSha(B, db);
  const hdBox = root.querySelector('#dz-so-harness-diff');
  if (hdBox?.isConnected) {
    if (!shaA || !shaB) {
      hdBox.innerHTML = h`<p class="small muted">Một hoặc cả hai lượt chưa gắn mã commit harness (<span class="mono">.harness-version.json</span>). Các lượt chạy mới với <span class="mono">run_task.sh</span> sẽ tự động hiện diff trực quan ở đây.</p>`.s;
    } else if (shaA === shaB) {
      hdBox.innerHTML = h`<p class="small muted">Hai bên dùng cùng một commit harness: <span class="mono">${shaA.slice(0, 7)}</span>.</p>`.s;
    } else {
      try {
        const cmp = await api(`/api/github-compare?base=${encodeURIComponent(shaA)}&head=${encodeURIComponent(shaB)}`);
        const usedNotes = new Set([
          ...(da?.notes_pushed || []), ...(da?.opened || []),
          ...(db?.notes_pushed || []), ...(db?.opened || []),
        ]);
        const usedTools = new Set([
          ...Object.keys(da?.tool_calls && typeof da.tool_calls === 'object' ? da.tool_calls : {}),
          ...Object.keys(db?.tool_calls && typeof db.tool_calls === 'object' ? db.tool_calls : {}),
        ]);
        const tracedFiles = new Set([
          ...(da?.harness_trace?.referenced_files || []),
          ...(db?.harness_trace?.referenced_files || []),
        ]);
        mountMultiFileDiff(hdBox, cmp, { taskDisc, usedNotes, usedTools, tracedFiles });
      } catch (e) {
        if (hdBox.isConnected) hdBox.innerHTML = h`<p class="small muted">Không tải được diff từ GitHub: ${e.message}</p>`.s;
      }
    }
  }

  // 4. Point-in-time Snapshot Explorer switcher (Run A / Run B / Remote Branch)
  const snapBox = root.querySelector('#dz-so-snap');
  const openSnap = (which) => {
    for (const btn of root.querySelectorAll('[data-so-snap]')) btn.setAttribute('aria-pressed', String(btn.dataset.soSnap === which));
    if (which === 'A') mountSnapshotExplorer(snapBox, { ref: shaA, label: `Lượt A (${when(A.date)})`, pleRun: A.pleRun || null });
    else if (which === 'B') mountSnapshotExplorer(snapBox, { ref: pickSha(B, db), label: `Lượt B (${when(B.date)})`, pleRun: B.pleRun || null });
    else if (which === 'BR' && targetBranch) mountSnapshotExplorer(snapBox, { ref: targetBranch, label: `Nhánh origin/${targetBranch}`, pleRun: null });
  };
  if (snapBox?.isConnected) {
    openSnap('A');
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-so-snap]');
      if (b) openSnap(b.dataset.soSnap);
    });
  }
}

// ---------- the files ----------
const linesTable = (lines) => h`<div class="so-tw"><table class="so-t so-one">${lines.slice(0, 80).map((l, i) => h`<tr><td class="so-n">${i + 1}</td><td>${l}</td></tr>`)}</table></div>
  ${lines.length > 80 ? h`<p class="small muted">Còn ${lines.length - 80} dòng.</p>` : ''}`;
function pairHtml(p, A, B) {
  if (!p.a || !p.b) {
    const side = p.a ? 'A' : 'B';
    return h`<p class="small"><b>${p.name}</b> chỉ có ở lượt ${side} (${when((p.a ? A : B).date)}).</p>${linesTable(flattenWorkItem((p.a || p.b).it))}`;
  }
  if (!TEXTY.includes(p.kind)) {
    const size = (x) => (isNum(x.it.bytes) ? `${int(x.it.bytes)} byte` : '—');
    return h`<p class="small">Tệp loại này không so được nội dung trên web. Dung lượng: A ${size(p.a)}, B ${size(p.b)}${p.status === 'same' ? ' (bằng nhau)' : ''}. Tải hai bài làm về để so.</p>`;
  }
  const d = diffLines(flattenWorkItem(p.a.it), flattenWorkItem(p.b.it));
  const rows = VIEW.onlyDiff ? foldSame(d.rows) : d.rows;
  const cell = (r, side) => {
    if (r.op === 'mod') {
      const s = changedSpan(r.a, r.b);
      // A line changed almost all through reads better whole: the row's colour and sign say it changed.
      const kept = s.pre.length + s.post.length;
      if (kept < 0.3 * Math.max(r.a.length, r.b.length)) return side === 'a' ? r.a : r.b;
      return side === 'a' ? h`${s.pre}<span class="so-x">${s.a}</span>${s.post}` : h`${s.pre}<span class="so-y">${s.b}</span>${s.post}`;
    }
    return side === 'a' ? r.a ?? '' : r.b ?? '';
  };
  // The line numbers carry a sign as well as the colour: − removed (A), + added (B), ~ changed (both).
  const signA = (r) => (r.op === 'del' ? '−' : r.op === 'mod' ? '~' : ''); const signB = (r) => (r.op === 'add' ? '+' : r.op === 'mod' ? '~' : '');
  return h`<p class="small muted">${d.stats.changed ? `${d.stats.mod} dòng đổi, ${d.stats.add} dòng thêm, ${d.stats.del} dòng bớt` : 'Hai tệp giống nhau từng dòng'} · A ${d.stats.aLines} dòng, B ${d.stats.bLines} dòng${d.truncated ? ' · chỉ so 600 dòng đầu mỗi bên' : ''}.</p>
    ${d.stats.changed || !VIEW.onlyDiff ? h`<div class="so-tw"><table class="so-t"><thead><tr><th class="so-n">#</th><th>Lượt A · ${when(A.date)}</th><th class="so-n">#</th><th>Lượt B · ${when(B.date)}</th></tr></thead><tbody>
      ${rows.map((r) => (r.op === 'skip' ? h`<tr class="so-skip"><td colspan="4">… ${r.n} dòng giống nhau …</td></tr>`
        : h`<tr class="so-${r.op}"><td class="so-n">${r.ia ?? ''}${signA(r) ? h`<span class="so-sign">${signA(r)}</span>` : ''}</td><td class="so-a">${r.ia ? cell(r, 'a') : ''}</td>
          <td class="so-n">${r.ib ?? ''}${signB(r) ? h`<span class="so-sign">${signB(r)}</span>` : ''}</td><td class="so-b">${r.ib ? cell(r, 'b') : ''}</td></tr>`))}</tbody></table></div>` : ''}
    ${p.kind === 'sheets' ? sheetDiffHtml(p) : ''}`;
}
function sheetDiffHtml(p) {
  const s = diffSheets(p.a.it.view, p.b.it.view);
  const dims = (x) => (x ? `${x[0]}×${x[1]}` : '—');
  return h`<h3 class="wv-h2">Ô khác nhau · ${int(s.changed)}</h3>
    <p class="small muted">${s.sheets.map((x) => `${x.name}: ${x.status === 'onlyA' ? 'chỉ A có' : x.status === 'onlyB' ? 'chỉ B có' : x.status === 'same' ? 'giống' : `${x.changed} ô khác`} (A ${dims(x.dimsA)}, B ${dims(x.dimsB)})${x.cut ? ', sheet lớn chỉ so phần đầu' : ''}`).join(' · ')}.</p>
    ${s.cells.length ? h`<div class="so-tw"><table class="tbl wv-t so-cells"><thead><tr><th>Sheet</th><th>Ô</th><th>Lượt A</th><th>Lượt B</th></tr></thead><tbody>
      ${s.cells.map((c) => h`<tr><td>${c.sheet}</td><td class="mono">${c.ref}</td><td class="so-a">${c.a || h`<span class="muted">(trống)</span>`}</td><td class="so-b">${c.b || h`<span class="muted">(trống)</span>`}</td></tr>`)}</tbody></table></div>
      ${s.truncated ? h`<p class="small muted">Chỉ liệt kê 400 ô đầu.</p>` : ''}` : ''}`;
}

// ---------- the run logs ----------
const noteChips = (list) => (list.length ? list.map((n) => h`<a class="chip mono" href="#/skill/${n}">${n}</a>`) : h`<span class="small muted">không có</span>`);
function logHtml(L, la, lb) {
  if (!L.has.a && !L.has.b) return h`<p class="empty">Hai lượt đều không có nhật ký từng bước trên web, nên không so được cách làm.</p>`;
  const T = [['steps', 'Bước (lệnh gọi tool)'], ['rounds', 'Vòng'], ['minutes', 'Phút'], ['tokens', 'Token'], ['errors', 'Bước báo lỗi'], ['flags', 'Cờ lỗi']];
  const v = (side, k) => L.totals[side]?.[k];
  const fmt = (k, x) => (k === 'minutes' ? (isNum(x) ? dec(x, 1) : '—') : int(x));
  const missing = !L.has.a ? 'A' : !L.has.b ? 'B' : '';
  const top = L.tools.slice(0, 12);
  return h`${missing ? h`<p class="small tag-bad">Lượt ${missing} không có nhật ký trên web: cột ${missing} để trống.</p>` : ''}
    <p class="small">${la ? h`<a href="#/luot/${la.trace}">Nhật ký lượt A</a>` : ''}${la && lb ? ' · ' : ''}${lb ? h`<a href="#/luot/${lb.trace}">Nhật ký lượt B</a>` : ''}</p>
    <div class="so-tw"><table class="tbl so-num"><thead><tr><th></th><th class="num">A</th><th class="num">B</th><th class="num">B − A</th></tr></thead><tbody>
      ${T.map(([k, label]) => h`<tr><th scope="row">${label}</th><td class="num">${fmt(k, v('a', k))}</td><td class="num">${fmt(k, v('b', k))}</td><td class="num">${isNum(v('a', k)) && isNum(v('b', k)) ? signed(v('b', k) - v('a', k), (x) => fmt(k, x)) : ''}</td></tr>`)}</tbody></table></div>
    ${top.length ? h`<h3 class="wv-h2">Tool gọi nhiều hơn hay ít hơn</h3><div class="so-tw"><table class="tbl so-num"><thead><tr><th>Tool</th><th class="num">A</th><th class="num">B</th><th class="num">B − A</th></tr></thead><tbody>
      ${top.map((x) => h`<tr><td class="mono">${x.name}</td><td class="num">${int(x.a)}</td><td class="num">${int(x.b)}</td><td class="num">${signed(x.delta)}</td></tr>`)}</tbody></table></div>
      ${L.tools.length > top.length ? h`<p class="small muted">Còn ${L.tools.length - top.length} tool đổi ít hơn.</p>` : ''}` : ''}
    ${L.kinds.length ? h`<p class="small"><b>Loại bước:</b> ${L.kinds.map((x) => `${x.name} ${x.a} → ${x.b}`).join(' · ')}</p>` : ''}
    <h3 class="wv-h2">Note trong prompt</h3>
    <dl class="so-notes"><dt>Cả hai</dt><dd>${noteChips(L.notes.pushed.common)}</dd><dt>Chỉ A</dt><dd>${noteChips(L.notes.pushed.onlyA)}</dd><dt>Chỉ B</dt><dd>${noteChips(L.notes.pushed.onlyB)}</dd></dl>
    <h3 class="wv-h2">Note agent tự mở</h3>
    <dl class="so-notes"><dt>Cả hai</dt><dd>${noteChips(L.notes.opened.common)}</dd><dt>Chỉ A</dt><dd>${noteChips(L.notes.opened.onlyA)}</dd><dt>Chỉ B</dt><dd>${noteChips(L.notes.opened.onlyB)}</dd></dl>
    <h3 class="wv-h2">Cờ lỗi</h3>
    ${[['onlyB', 'Mới ở B'], ['onlyA', 'Chỉ ở A (B không còn)'], ['both', 'Ở cả hai']].map(([k, label]) => h`<p class="small"><b>${label}:</b> ${L.flags[k].length
      ? L.flags[k].map((f, i) => h`${i ? ' · ' : ''}<span class="mono">${f.id}</span>${f.title ? ` ${f.title}` : ''} (${f.a} → ${f.b})`) : 'không có'}</p>`)}`;
}

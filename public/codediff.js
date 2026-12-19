// GitHub-style visual multi-file diff & point-in-time Snapshot Explorer (@sha / @branch).
// Pure DOM + h`` escaping (zero external libraries). Reads /api/github-compare, /api/github-tree, /api/github-file, /api/ple-run-file.
import { h, api, copy } from './core.js';

const CAT_LABELS = [
  ['all', 'Tất cả'],
  ['prompts', 'Prompts'],
  ['skills', 'Skills'],
  ['plugins', 'Plugins & Tools'],
  ['core', 'Core'],
  ['other', 'Khác'],
];

function parsePatch(patch = '') {
  const rows = [];
  let oldLine = 0;
  let newLine = 0;
  for (const line of String(patch || '').split('\n')) {
    const hm = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)/.exec(line);
    if (hm) {
      oldLine = Number(hm[1]);
      newLine = Number(hm[2]);
      rows.push({ type: 'hunk', oldLine: null, newLine: null, text: line });
      continue;
    }
    if (line.startsWith('+') && !line.startsWith('+++')) rows.push({ type: 'add', oldLine: null, newLine: newLine++, text: line.slice(1) });
    else if (line.startsWith('-') && !line.startsWith('---')) rows.push({ type: 'del', oldLine: oldLine++, newLine: null, text: line.slice(1) });
    else if (line.startsWith(' ')) rows.push({ type: 'ctx', oldLine: oldLine++, newLine: newLine++, text: line.slice(1) });
    else if (line) rows.push({ type: 'meta', oldLine: null, newLine: null, text: line });
  }
  return rows;
}

function pairSideBySide(rows = []) {
  const out = [];
  let i = 0;
  while (i < rows.length) {
    const r = rows[i];
    if (r.type === 'hunk' || r.type === 'meta') { out.push({ hunk: r.text }); i += 1; continue; }
    if (r.type === 'ctx') { out.push({ left: r, right: r }); i += 1; continue; }
    const dels = []; const adds = [];
    while (i < rows.length && rows[i].type === 'del') dels.push(rows[i++]);
    while (i < rows.length && rows[i].type === 'add') adds.push(rows[i++]);
    const n = Math.max(dels.length, adds.length);
    for (let k = 0; k < n; k++) out.push({ left: dels[k] || null, right: adds[k] || null });
  }
  return out;
}

function inlineDiffPair(a = '', b = '') {
  const s1 = String(a); const s2 = String(b);
  if (s1 === s2) return { left: h`${s1}`, right: h`${s2}` };
  let pre = 0;
  const maxPre = Math.min(s1.length, s2.length);
  while (pre < maxPre && s1[pre] === s2[pre]) pre++;
  let suf = 0;
  while (suf < maxPre - pre && s1[s1.length - 1 - suf] === s2[s2.length - 1 - suf]) suf++;
  const aMid = s1.slice(pre, s1.length - suf);
  const bMid = s2.slice(pre, s2.length - suf);
  return {
    left: h`${s1.slice(0, pre)}${aMid ? h`<mark class="ghd-wdel">${aMid}</mark>` : ''}${suf ? s1.slice(s1.length - suf) : ''}`,
    right: h`${s2.slice(0, pre)}${bMid ? h`<mark class="ghd-wadd">${bMid}</mark>` : ''}${suf ? s2.slice(s2.length - suf) : ''}`,
  };
}

function patchTableHtml(file, splitMode, baseLabel = 'Bản cũ (A)', headLabel = 'Bản mới (B)') {
  if (!file) return h`<p class="small muted">Chọn một tệp để xem diff.</p>`;
  if (!file.patch) return h`<p class="small muted">Tệp nhị phân hoặc diff quá lớn không có bản xem trực tiếp.</p>`;
  const rows = parsePatch(file.patch);
  if (!splitMode) {
    return h`<div class="ghd-wrap"><table class="ghd-tbl"><thead><tr class="ghd-colh"><th class="ghd-ln">A</th><th class="ghd-ln">B</th><th class="ghd-sg"></th><th>Nối dòng (+ thêm / − xóa)</th></tr></thead><tbody>
      ${rows.map((r) => (r.type === 'hunk' || r.type === 'meta'
        ? h`<tr class="ghd-hunk"><td colspan="4">${r.text}</td></tr>`
        : h`<tr class="ghd-${r.type}"><td class="ghd-ln">${r.oldLine ?? ''}</td><td class="ghd-ln">${r.newLine ?? ''}</td><td class="ghd-sg">${r.type === 'add' ? '+' : r.type === 'del' ? '−' : ' '}</td><td class="ghd-code">${r.text}</td></tr>`))}
    </tbody></table></div>`;
  }
  const pairs = pairSideBySide(rows);
  return h`<div class="ghd-wrap"><table class="ghd-tbl ghd-split">
    <thead><tr class="ghd-colh"><th class="ghd-ln">A</th><th class="ghd-sg"></th><th>${baseLabel}</th><th class="ghd-ln ghd-mid">B</th><th class="ghd-sg"></th><th>${headLabel}</th></tr></thead>
    <tbody>
    ${pairs.map((p) => {
      if (p.hunk) return h`<tr class="ghd-hunk"><td colspan="6">${p.hunk}</td></tr>`;
      const mod = p.left?.type === 'del' && p.right?.type === 'add';
      const inl = mod ? inlineDiffPair(p.left.text, p.right.text) : null;
      return h`<tr>
          <td class="ghd-ln ${p.left ? `ghd-${p.left.type}` : 'ghd-empty'}">${p.left?.oldLine ?? ''}</td>
          <td class="ghd-sg ${p.left ? `ghd-${p.left.type}` : 'ghd-empty'}">${p.left?.type === 'del' ? '−' : ' '}</td>
          <td class="ghd-code ${p.left ? `ghd-${p.left.type}` : 'ghd-empty'}">${inl ? inl.left : (p.left?.text ?? '')}</td>
          <td class="ghd-ln ghd-mid ${p.right ? `ghd-${p.right.type}` : 'ghd-empty'}">${p.right?.newLine ?? ''}</td>
          <td class="ghd-sg ${p.right ? `ghd-${p.right.type}` : 'ghd-empty'}">${p.right?.type === 'add' ? '+' : ' '}</td>
          <td class="ghd-code ${p.right ? `ghd-${p.right.type}` : 'ghd-empty'}">${inl ? inl.right : (p.right?.text ?? '')}</td>
        </tr>`;
    })}
  </tbody></table></div>`;
}

const DISC_GROUPS = {
  E: ['electrical', 'ref-ee-'],
  M: ['mechanical', 'ref-me-', 'fire', 'ref-fire-'],
  F: ['fire', 'ref-fire-'],
  C: ['civil', 'ref-ce-'],
  S: ['structural', 'ref-st-'],
  G: [],
};
const ALL_DISC_PREFIXES = ['electrical', 'mechanical', 'fire', 'civil', 'structural', 'ref-ee-', 'ref-me-', 'ref-fire-', 'ref-ce-', 'ref-st-'];

/**
 * Determine whether a changed file in hermes-bundle affects a given task/run.
 * - Priority 1 (Exact Ground-Truth Trace): If `tracedFiles` (Set of exact repo paths from `harness_trace.referenced_files`
 *   in Run A / Run B) is non-empty, match strictly against those exact traced files (zero guessing).
 * - Priority 2 (Legacy fallback for older runs without `harness_trace`): keep core runtime, prompts, process skills,
 *   plugins/toolkit, skills pushed/opened, and skills/engtools matching `taskDisc`.
 */
export function isRelevantToTask(filename = '', { taskDisc = '', usedNotes = new Set(), usedTools = new Set(), tracedFiles = null } = {}) {
  const f = String(filename || '').replace(/^\/+/, '');
  if (tracedFiles && tracedFiles.size > 0) {
    return tracedFiles.has(f);
  }
  // Exclude non-runtime repo docs, team scripts, and tests
  if (/^(AGENTS|CLAUDE|HOW-TO-TEAM|README|LICENSE)\.md$/i.test(f) || /^(tools|tests|docs)\//i.test(f)) return false;
  // Core runtime & prompts always affect every task
  if (/(^|\/)(serve\.py|harness\.py|routing\.py|submission\.yaml|gemini_patch\.py|thinking_patch\.py|engtools_kit\.py|prompt[^/]*\.md)$/i.test(f)) return true;
  if (/^prompts\//i.test(f)) return true;
  // Plugins & toolkit: keep all unless a specific unrelated plugin? Keep core plugins & toolkit (they load into every container)
  if (/(^|\/)(plugins|toolkit)\//i.test(f)) return true;
  // Skills: keep if explicitly pushed/opened in either run, or process/shared skill, or matches task discipline
  if (/(^|\/)skills\//i.test(f)) {
    const m = /skills\/(?:[^/]+\/)?([^/]+?)(?:\/SKILL\.md|\.md)$/i.exec(f);
    const skillName = m ? m[1] : '';
    if (skillName && usedNotes.has(skillName)) return true;
    if (/skills\/process\//i.test(f) || /^(general|reading-documents|office-outputs|family-|tool-playbook|skill-trigger-map|modeling-sensitivity|working-principles)/i.test(skillName)) return true;
    if (!taskDisc || !DISC_GROUPS[taskDisc]) return true;
    const allow = DISC_GROUPS[taskDisc];
    if (allow.some((p) => f.includes(`/skills/${p}/`) || skillName.startsWith(p) || skillName === p)) return true;
    if (ALL_DISC_PREFIXES.some((p) => f.includes(`/skills/${p}/`) || skillName.startsWith(p) || skillName === p)) return false;
    return true;
  }
  // engtools: keep shared/common modules + modules matching task discipline (or if engtools was called)
  if (/(^|\/)engtools\//i.test(f)) {
    if (usedTools.has('engtools') || usedTools.has('tool_call')) return true;
    if (!taskDisc) return true;
    if (taskDisc === 'C' || taskDisc === 'S') return /(^|\/)engtools\/(__init__|common|core|sections|structures|geotech|hydrology|hydraulics|civil|dynamics|materials)/i.test(f);
    if (taskDisc === 'E') return /(^|\/)engtools\/(__init__|common|core|electrical|power)/i.test(f);
    if (taskDisc === 'M' || taskDisc === 'F') return /(^|\/)engtools\/(__init__|common|core|mechanical|thermal|fluids|fire|hvac)/i.test(f);
    return true;
  }
  return false;
}

/**
 * Mount interactive GitHub-style multi-file visual diff into `container`.
 */
export function mountMultiFileDiff(container, cmp, scope = null) {
  if (!container?.isConnected) return;
  const allFiles = Array.isArray(cmp?.files) ? cmp.files : [];
  if (!allFiles.length) {
    container.innerHTML = h`<p class="small muted">Không có thay đổi tệp nào giữa <span class="mono">${cmp.base}</span> và <span class="mono">${cmp.head}</span>.</p>`.s;
    return;
  }
  const hasExactTrace = !!(scope?.tracedFiles && scope.tracedFiles.size > 0);
  const hasScope = !!(scope && (hasExactTrace || scope.taskDisc || scope.usedNotes?.size));
  const relevantFiles = hasScope ? allFiles.filter((f) => isRelevantToTask(f.filename, scope)) : allFiles;
  const filterLabel = hasExactTrace
    ? `Lọc chính xác theo log chạy (Ground-Truth Trace · ẩn ${allFiles.length - relevantFiles.length} tệp không dùng)`
    : `Chỉ tệp ảnh hưởng bài này (lọc theo ngành · ẩn ${allFiles.length - relevantFiles.length} tệp ngành khác / docs)`;
  const st = { onlyRelevant: hasScope && relevantFiles.length > 0, cat: 'all', file: (relevantFiles[0] || allFiles[0]).filename, split: true };
  const commits = Array.isArray(cmp?.commits) ? cmp.commits : [];
  const baseShort = String(cmp.base || '').slice(0, 12);
  const headShort = String(cmp.head || '').slice(0, 12);
  const paint = () => {
    const files = st.onlyRelevant ? relevantFiles : allFiles;
    const hiddenCount = allFiles.length - relevantFiles.length;
    const counts = { all: files.length };
    for (const f of files) counts[f.category || 'other'] = (counts[f.category || 'other'] || 0) + 1;
    if (st.cat !== 'all' && !counts[st.cat]) st.cat = 'all';
    const shown = st.cat === 'all' ? files : files.filter((f) => (f.category || 'other') === st.cat);
    const active = shown.find((f) => f.filename === st.file) || shown[0] || null;
    if (active) st.file = active.filename;
    const totalAdd = files.reduce((n, f) => n + (f.additions || 0), 0);
    const totalDel = files.reduce((n, f) => n + (f.deletions || 0), 0);

    container.innerHTML = h`<div class="ghd stack">
      <div class="row ghd-bar" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
        <div class="small">
          <span class="mono"><b>${baseShort}</b> → <b>${headShort}</b></span>
          · <b>${cmp.totalCommits}</b> commit · <b>${files.length}</b>${st.onlyRelevant && hiddenCount > 0 ? `/${allFiles.length}` : ''} tệp
          (<span class="ghd-add-t">+${totalAdd}</span> / <span class="ghd-del-t">−${totalDel}</span>)
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          ${cmp.htmlUrl ? h`<a class="btn sm primary" href="${cmp.htmlUrl}" target="_blank" rel="noopener noreferrer">Mở so sánh trên GitHub ↗</a>` : ''}
          <button type="button" class="btn sm" data-ghd-split="1" aria-pressed="${st.split}">2 cột (Side-by-Side)</button>
          <button type="button" class="btn sm" data-ghd-split="0" aria-pressed="${!st.split}">Nối dòng (+ / −)</button>
        </div>
      </div>
      ${hasScope && hiddenCount > 0 ? h`<div class="row"><label class="wv-check small"><input type="checkbox" data-ghd-rel ${st.onlyRelevant ? h`checked` : ''}> ${filterLabel}</label></div>` : ''}
      ${commits.length ? h`<details class="hz-diff"><summary class="small"><b>Lịch sử commit &amp; ghi chú (${commits.length})</b> — bấm để xem lý do thay đổi</summary>
        <ul class="small">${commits.map((c) => h`<li><span class="mono">${c.sha}</span> · <b>${c.message}</b> <span class="muted">(${c.author})</span></li>`)}</ul></details>` : ''}
      <div class="row ghd-cats" role="group" aria-label="Lọc theo nhóm tệp">
        ${CAT_LABELS.filter(([k]) => k === 'all' || counts[k]).map(([k, label]) =>
          h`<button type="button" class="kb-pill all" data-ghd-cat="${k}" aria-pressed="${st.cat === k}">${label} <span class="cnt">${counts[k] || 0}</span></button>`)}
      </div>
      <div class="ghd-grid">
        <div class="ghd-list" role="listbox" aria-label="Danh sách tệp thay đổi">
          ${shown.map((f) => h`<button type="button" class="ghd-item" data-ghd-file="${f.filename}" aria-selected="${active && f.filename === active.filename}">
            <span class="ghd-fn mono">${f.filename}</span>
            <span class="ghd-stat"><span class="ghd-add-t">+${f.additions}</span> <span class="ghd-del-t">−${f.deletions}</span></span>
          </button>`)}
        </div>
        <div class="ghd-pane">
          ${active ? h`<div class="row ghd-pane-h"><span class="mono small"><b>${active.filename}</b></span><div class="row" style="gap:6px"><span class="chip">${active.status}</span><span class="small"><span class="ghd-add-t">+${active.additions}</span> <span class="ghd-del-t">−${active.deletions}</span></span></div></div>` : ''}
          ${patchTableHtml(active, st.split, `Bản gốc (${baseShort})`, `Bản mới (${headShort})`)}
        </div>
      </div>
    </div>`.s;
  };
  paint();
  container.onclick = (e) => {
    const cat = e.target.closest('[data-ghd-cat]');
    if (cat) { st.cat = cat.dataset.ghdCat; paint(); return; }
    const fl = e.target.closest('[data-ghd-file]');
    if (fl) { st.file = fl.dataset.ghdFile; paint(); return; }
    const sp = e.target.closest('[data-ghd-split]');
    if (sp) { st.split = sp.dataset.ghdSplit === '1'; paint(); }
  };
  container.onchange = (e) => {
    if (e.target.matches('[data-ghd-rel]')) { st.onlyRelevant = e.target.checked; paint(); }
  };
}

/**
 * Mount Point-in-Time Snapshot Explorer at a run's exact commit SHA (or branch).
 */
export async function mountSnapshotExplorer(container, { ref, label = '', pleRun = null }) {
  if (!container?.isConnected) return;
  if (!ref) {
    container.innerHTML = h`<p class="small muted">Lượt này chưa gắn mã commit harness (<span class="mono">.harness-version.json</span>).</p>`.s;
    return;
  }
  container.innerHTML = h`<p class="small muted" role="status">Đang tải danh sách tệp tại <span class="mono">${ref.slice(0, 7)}</span>…</p>`.s;
  let tree;
  try {
    tree = await api(`/api/github-tree?ref=${encodeURIComponent(ref)}`);
  } catch (e) {
    if (container.isConnected) container.innerHTML = h`<p class="small muted">Không tải được snapshot tại <span class="mono">${ref}</span>: ${e.message}</p>`.s;
    return;
  }
  if (!container.isConnected) return;

  const st = { q: '', selected: '', kind: 'repo', content: null, loading: false, error: '' };
  const fileCache = new Map();

  const loadFile = async (path, kind = 'repo') => {
    st.selected = path; st.kind = kind; st.error = '';
    const cacheKey = `${kind}:${path}`;
    if (fileCache.has(cacheKey)) { st.content = fileCache.get(cacheKey); st.loading = false; paint(); return; }
    st.loading = true; st.content = null; paint();
    try {
      const data = kind === 'ple-run' && pleRun
        ? await api(`/api/ple-run-file?task=${encodeURIComponent(pleRun.task)}&folder=${encodeURIComponent(pleRun.folder)}&file=${encodeURIComponent(path)}`)
        : await api(`/api/github-file?ref=${encodeURIComponent(ref)}&path=${encodeURIComponent(path)}`);
      fileCache.set(cacheKey, data);
      if (st.selected === path) { st.content = data; st.loading = false; paint(); }
    } catch (e) {
      if (st.selected === path) { st.error = e.message; st.loading = false; paint(); }
    }
  };

  const paint = () => {
    const q = st.q.trim().toLowerCase();
    const matches = (q ? tree.files.filter((f) => f.path.toLowerCase().includes(q)) : tree.files).slice(0, 80);
    const lines = st.content?.content ? String(st.content.content).split('\n') : [];
    container.innerHTML = h`<div class="ghd stack">
      <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
        <span class="small">Snapshot ${label ? h`<b>${label}</b> · ` : ''}tại <span class="mono">${ref.slice(0, 7)}</span> (${tree.total} tệp) · <a href="${tree.url}" target="_blank" rel="noopener noreferrer">Mở cây trên GitHub</a></span>
      </div>
      <div class="row ghd-cats" role="group" aria-label="Tệp quan trọng tại commit này">
        ${pleRun ? h`<button type="button" class="kb-pill all" data-snap-pr="api-request-audit.log" aria-pressed="${st.kind === 'ple-run' && st.selected === 'api-request-audit.log'}">api-request-audit.log (Prompt thật gửi API)</button>` : ''}
        ${tree.keyFiles.map((f) => h`<button type="button" class="kb-pill all" data-snap-file="${f.path}" aria-pressed="${st.kind === 'repo' && st.selected === f.path}">${f.path.replace(/^hermes-harness\//, '')}</button>`)}
      </div>
      <div class="ghd-grid">
        <div class="ghd-list">
          <input type="search" class="ghd-search" data-snap-q value="${st.q}" placeholder="Tìm tệp (vd: skills/, serve.py, plugins/)…" aria-label="Tìm tệp trong snapshot">
          ${matches.map((f) => h`<button type="button" class="ghd-item" data-snap-file="${f.path}" aria-selected="${st.kind === 'repo' && st.selected === f.path}">
            <span class="ghd-fn mono">${f.path}</span>
          </button>`)}
        </div>
        <div class="ghd-pane">
          ${st.loading ? h`<p class="small muted" style="padding:12px" role="status">Đang đọc ${st.selected}…</p>`
            : st.error ? h`<p class="small tag-bad" style="padding:12px">${st.error}</p>`
            : st.content ? h`<div class="row ghd-pane-h">
                <span class="mono small"><b>${st.selected}</b> (${lines.length} dòng)</span>
                <div class="row" style="gap:6px">
                  <button type="button" class="quiet-act" data-snap-copy>Chép nội dung</button>
                  ${st.content.htmlUrl ? h`<a class="small" href="${st.content.htmlUrl}" target="_blank" rel="noopener noreferrer">GitHub</a>` : ''}
                </div>
              </div>
              <div class="ghd-wrap"><table class="ghd-tbl"><tbody>
                ${lines.slice(0, 500).map((l, idx) => h`<tr><td class="ghd-ln">${idx + 1}</td><td class="ghd-code">${l}</td></tr>`)}
              </tbody></table></div>
              ${lines.length > 500 ? h`<p class="small muted" style="padding:6px 10px">Hiển thị 500/${lines.length} dòng đầu.</p>` : ''}`
            : h`<p class="small muted" style="padding:12px">Chọn một tệp ở trên hoặc bên trái để xem nguyên văn nội dung tại thời điểm chạy.</p>`}
        </div>
      </div>
    </div>`.s;
  };

  container.onclick = (e) => {
    const pr = e.target.closest('[data-snap-pr]');
    if (pr) { loadFile(pr.dataset.snapPr, 'ple-run'); return; }
    const fl = e.target.closest('[data-snap-file]');
    if (fl) { loadFile(fl.dataset.snapFile, 'repo'); return; }
    if (e.target.closest('[data-snap-copy]') && st.content?.content) {
      copy(st.content.content, `Đã chép ${st.selected}`);
    }
  };
  container.oninput = (e) => {
    if (e.target.matches('[data-snap-q]')) {
      st.q = e.target.value;
      paint();
      const inp = container.querySelector('[data-snap-q]');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
  };

  // Auto-open the highest-value file first (api-request-audit.log if available, else prompt-v2.md or prompt.md)
  const firstKey = tree.keyFiles.find((f) => /prompt-v2\.md$/i.test(f.path)) || tree.keyFiles[0];
  if (pleRun) loadFile('api-request-audit.log', 'ple-run');
  else if (firstKey) loadFile(firstKey.path, 'repo');
  else paint();
}

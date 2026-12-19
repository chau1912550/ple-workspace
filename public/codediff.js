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

function patchTableHtml(file, splitMode) {
  if (!file) return h`<p class="small muted">Chọn một tệp để xem diff.</p>`;
  if (!file.patch) return h`<p class="small muted">Tệp nhị phân hoặc diff quá lớn không có bản xem trực tiếp.</p>`;
  const rows = parsePatch(file.patch);
  if (!splitMode) {
    return h`<div class="ghd-wrap"><table class="ghd-tbl"><tbody>
      ${rows.map((r) => (r.type === 'hunk' || r.type === 'meta'
        ? h`<tr class="ghd-hunk"><td colspan="4">${r.text}</td></tr>`
        : h`<tr class="ghd-${r.type}"><td class="ghd-ln">${r.oldLine ?? ''}</td><td class="ghd-ln">${r.newLine ?? ''}</td><td class="ghd-sg">${r.type === 'add' ? '+' : r.type === 'del' ? '−' : ' '}</td><td class="ghd-code">${r.text}</td></tr>`))}
    </tbody></table></div>`;
  }
  const pairs = pairSideBySide(rows);
  return h`<div class="ghd-wrap"><table class="ghd-tbl ghd-split"><tbody>
    ${pairs.map((p) => (p.hunk
      ? h`<tr class="ghd-hunk"><td colspan="4">${p.hunk}</td></tr>`
      : h`<tr>
          <td class="ghd-ln ${p.left ? `ghd-${p.left.type}` : 'ghd-empty'}">${p.left?.oldLine ?? ''}</td>
          <td class="ghd-code ${p.left ? `ghd-${p.left.type}` : 'ghd-empty'}">${p.left?.text ?? ''}</td>
          <td class="ghd-ln ${p.right ? `ghd-${p.right.type}` : 'ghd-empty'}">${p.right?.newLine ?? ''}</td>
          <td class="ghd-code ${p.right ? `ghd-${p.right.type}` : 'ghd-empty'}">${p.right?.text ?? ''}</td>
        </tr>`))}
  </tbody></table></div>`;
}

/**
 * Mount interactive GitHub-style multi-file visual diff into `container`.
 */
export function mountMultiFileDiff(container, cmp) {
  if (!container?.isConnected) return;
  const files = Array.isArray(cmp?.files) ? cmp.files : [];
  if (!files.length) {
    container.innerHTML = h`<p class="small muted">Không có thay đổi tệp nào giữa <span class="mono">${cmp.base}</span> và <span class="mono">${cmp.head}</span>.</p>`.s;
    return;
  }
  const st = { cat: 'all', file: files[0].filename, split: false };
  const paint = () => {
    const counts = { all: files.length };
    for (const f of files) counts[f.category || 'other'] = (counts[f.category || 'other'] || 0) + 1;
    const shown = st.cat === 'all' ? files : files.filter((f) => (f.category || 'other') === st.cat);
    const active = shown.find((f) => f.filename === st.file) || shown[0] || null;
    if (active) st.file = active.filename;
    const totalAdd = files.reduce((n, f) => n + (f.additions || 0), 0);
    const totalDel = files.reduce((n, f) => n + (f.deletions || 0), 0);

    container.innerHTML = h`<div class="ghd stack">
      <div class="row ghd-bar" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
        <div class="small">
          <span class="mono">${cmp.base.slice(0, 12)} → ${cmp.head.slice(0, 12)}</span>
          · <b>${cmp.totalCommits}</b> commit · <b>${files.length}</b> tệp
          (<span class="ghd-add-t">+${totalAdd}</span> / <span class="ghd-del-t">−${totalDel}</span>)
          ${cmp.htmlUrl ? h` · <a href="${cmp.htmlUrl}" target="_blank" rel="noopener noreferrer">Mở trên GitHub</a>` : ''}
        </div>
        <div class="row" style="gap:6px">
          <button type="button" class="btn sm" data-ghd-split="0" aria-pressed="${!st.split}">Nối dòng</button>
          <button type="button" class="btn sm" data-ghd-split="1" aria-pressed="${st.split}">2 cột (Side-by-Side)</button>
        </div>
      </div>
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
          ${active ? h`<div class="row ghd-pane-h"><span class="mono small"><b>${active.filename}</b></span><span class="chip">${active.status}</span></div>` : ''}
          ${patchTableHtml(active, st.split)}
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

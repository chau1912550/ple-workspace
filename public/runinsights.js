// Live Run Insights & Global 2-Run + Code Comparator (#/harness?tab=run-insights).
// Merged directly into ple-workspace (eliminates the separate chau1912550/runinsights repo).
// Reads runs from S.d.runs (which includes private kaggle-harness/ple-runs), fetches full run digests
// via GET /api/run/<trace>, and reuses codediff.js + rundiff.js for visual diffs & Snapshot Explorer.
import { S, h, api, who, when, scoreHtml, actions, changes, taskHref, taskOf, DISC } from './core.js';
import { lang } from './i18n.js';
import { diffRunLogs } from './rundiff.js';
import { mountMultiFileDiff, mountSnapshotExplorer } from './codediff.js';

const TEAM_BRANCHES = ['main', 'chau', 'phuong', 'hoc', 'tuan', 'hung'];
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const dec = (x, d = 3) => (isNum(x) ? x.toFixed(d).replace('.', ',') : '—');
const int = (x) => (isNum(x) ? Math.round(x).toLocaleString('vi-VN') : '—');
const signed = (x, f = int) => (!isNum(x) ? '' : x > 0 ? `+${f(x)}` : x < 0 ? `−${f(-x)}` : '±0');

export const riLang = () => lang();

const RUN_CACHE = new Map();
function fetchRun(trace) {
  if (!trace) return Promise.resolve(null);
  if (S.runCache?.[trace]?.run) return Promise.resolve(S.runCache[trace].run);
  if (!RUN_CACHE.has(trace)) {
    const p = api(`/api/run/${encodeURIComponent(trace)}`).then((r) => r.run);
    p.catch(() => RUN_CACHE.delete(trace));
    RUN_CACHE.set(trace, p);
  }
  return RUN_CACHE.get(trace);
}

const ST = {
  task: '',    // default: latest run's task; '__all__' allows cross-task comparison
  runA: '',
  runB: '',
  mode: 'log', // 'log' | 'code'
  branch: '',  // '' | 'main' | 'chau' | ...
  activeRun: '',
  snapSide: 'A',
};

const runLabel = (r, showTask = false) => `${showTask ? `${r.task} · ` : ''}${when(r.started)} · ${who(r.uploaded?.by || 'hoc')}${r.harness_commit ? ` @ ${r.harness_commit.slice(0, 7)}` : ''} · ${isNum(r.score) ? dec(r.score) : '—'}`;
const here = () => /^#\/harness\b/.test(location.hash || '') && new URLSearchParams((location.hash || '').split('?')[1] || '').get('tab') === 'run-insights';

function kpiStrip(runs) {
  const scored = runs.filter((r) => isNum(r.score));
  const avgScore = scored.length ? scored.reduce((s, r) => s + r.score, 0) / scored.length : null;
  const totalUsd = runs.reduce((s, r) => s + (isNum(r.uploaded?.cost_usd) ? r.uploaded.cost_usd : 0), 0);
  const withCache = runs.filter((r) => isNum(r.input_tokens) && r.input_tokens > 0 && isNum(r.cache_tokens));
  const cachePct = withCache.length
    ? (100 * withCache.reduce((s, r) => s + r.cache_tokens, 0)) / withCache.reduce((s, r) => s + r.input_tokens, 0)
    : null;
  const audited = runs.filter((r) => typeof r.clean_no_agy === 'boolean');
  const cleanCount = audited.filter((r) => r.clean_no_agy).length;
  return h`<section class="kpi-strip" aria-label="Tổng quan Run Insights">
    <div class="kpi"><span class="kl">Tổng số lượt</span><span class="kn">${runs.length}</span><span class="ks">${new Set(runs.map((r) => r.task)).size} bài dev</span></div>
    <div class="kpi k-ok"><span class="kl">Điểm trung bình</span><span class="kn">${avgScore != null ? dec(avgScore) : '—'}</span><span class="ks">${scored.length} lượt có điểm</span></div>
    <div class="kpi k-brass"><span class="kl">Tổng chi phí API</span><span class="kn">$${dec(totalUsd, 2)}</span><span class="ks">${cachePct != null ? `Cache ${dec(cachePct, 1)}%` : 'Chưa có cache'}</span></div>
    <div class="kpi ${audited.length && cleanCount < audited.length ? 'k-bad' : 'k-ok'}"><span class="kl">Anti-AGY Audit</span><span class="kn">${audited.length ? `${cleanCount}/${audited.length}` : '—'}</span><span class="ks">${audited.length ? 'lượt sạch 0 AGY' : 'Chưa có audit'}</span></div>
  </section>`;
}

export function tabRunInsights() {
  const allRuns = [...(S.d?.runs || [])].sort((a, b) => String(b.started || '').localeCompare(String(a.started || '')));
  if (!allRuns.length) {
    return h`<section class="card stack">
      <h2>Run Insights</h2>
      <p class="empty">Chưa có lượt chạy nào trong kho <span class="mono">kaggle-harness/ple-runs</span>. Chạy <span class="mono">bash tools/run_task.sh &lt;task-id&gt;</span> để tự động tạo báo cáo, kiểm tra Anti-AGY và upload lên đây.</p>
    </section>`;
  }

  // Unique tasks that have runs (ordered by most recent run)
  const taskCounts = new Map();
  for (const r of allRuns) taskCounts.set(r.task, (taskCounts.get(r.task) || 0) + 1);
  const taskIds = [...taskCounts.keys()];
  if (!ST.task || (ST.task !== '__all__' && !taskCounts.has(ST.task))) ST.task = taskIds[0];

  const isAll = ST.task === '__all__';
  const runs = isAll ? allRuns : allRuns.filter((r) => r.task === ST.task);
  const selectedTaskObj = !isAll ? taskOf(ST.task) : null;

  if (!runs.some((r) => r.trace === ST.runA)) ST.runA = runs[0].trace;
  if (!runs.some((r) => r.trace === ST.runB)) ST.runB = (runs[1] || runs[0]).trace;
  if (!runs.some((r) => r.trace === ST.activeRun)) ST.activeRun = ST.runA;

  const A = runs.find((r) => r.trace === ST.runA) || runs[0];
  const B = runs.find((r) => r.trace === ST.runB) || runs[0];
  const active = runs.find((r) => r.trace === ST.activeRun) || runs[0];

  setTimeout(() => mountWorkbench(A, B, active, selectedTaskObj?.disc || ''), 0);

  return h`<div class="stack" id="ri-root">
    <section class="card row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <label class="dz-so-pick" style="flex:1;min-width:260px"><span>Bài dev đang phân tích (lọc toàn trang)</span>
        <select data-chg="ri-task" aria-label="Chọn bài dev để phân tích và so sánh">
          ${taskIds.map((tid) => {
            const t = taskOf(tid);
            return h`<option value="${tid}" ${tid === ST.task ? 'selected' : ''}>${tid}${t ? ` (${DISC[t.disc] || t.disc})` : ''} · ${taskCounts.get(tid)} lượt</option>`;
          })}
          <option value="__all__" ${isAll ? 'selected' : ''}>— Tất cả ${taskIds.length} bài (${allRuns.length} lượt · cho phép so chéo bài) —</option>
        </select>
      </label>
      ${selectedTaskObj ? h`<a class="btn sm" href="${taskHref(selectedTaskObj.id)}">Mở hồ sơ bài ${selectedTaskObj.id}</a>` : ''}
    </section>

    ${kpiStrip(runs)}

    <section class="card stack">
      <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
        <div>
          <h2>So sánh 2 lượt &amp; Code${!isAll ? h` · <span class="mono">${ST.task}</span>` : ' (Mọi bài)'}</h2>
          <p class="small muted">${!isAll
            ? 'Chỉ kéo các lượt của bài đang chọn ở trên (hoặc so với nhánh GitHub mới nhất).'
            : 'Đang mở chế độ tất cả bài — có thể chọn 2 lượt khác bài hoặc so với nhánh GitHub.'}</p>
        </div>
        <div class="tabs page-tabs" role="tablist" aria-label="Chế độ so sánh Run Insights">
          <button type="button" role="tab" class="btn sm" data-act="ri-mode" data-v="log" aria-selected="${ST.mode === 'log'}">1 · So sánh log &amp; điểm</button>
          <button type="button" role="tab" class="btn sm" data-act="ri-mode" data-v="code" aria-selected="${ST.mode === 'code'}">2 · So sánh harness &amp; code (GitHub)</button>
        </div>
      </div>

      <div class="row dz-so-head" style="flex-wrap:wrap;gap:10px">
        <label class="dz-so-pick"><span>Lượt A</span>
          <select data-chg="ri-a" aria-label="Chọn lượt A">
            ${runs.map((r) => h`<option value="${r.trace}" ${r.trace === A.trace ? 'selected' : ''}>${runLabel(r, isAll)}</option>`)}
          </select>
        </label>
        ${!ST.branch && runs.length >= 2 ? h`
          <button type="button" class="btn sm" data-act="ri-swap" title="Đổi chỗ A và B">⇄ Đổi chỗ</button>
          <label class="dz-so-pick"><span>Lượt B</span>
            <select data-chg="ri-b" aria-label="Chọn lượt B">
              ${runs.map((r) => h`<option value="${r.trace}" ${r.trace === B.trace ? 'selected' : ''}>${runLabel(r, isAll)}</option>`)}
            </select>
          </label>
        ` : ''}
        <label class="dz-so-pick"><span>Hoặc so với nhánh GitHub</span>
          <select data-chg="ri-br" aria-label="So với nhánh GitHub">
            <option value="" ${!ST.branch ? 'selected' : ''}>${runs.length >= 2 ? '— So với Lượt B —' : '— Chọn nhánh để so code —'}</option>
            ${TEAM_BRANCHES.map((br) => h`<option value="${br}" ${ST.branch === br ? 'selected' : ''}>origin/${br} (mới nhất)</option>`)}
          </select>
        </label>
      </div>

      <div id="ri-compare-body"><p class="small muted" role="status">Đang tải dữ liệu so sánh…</p></div>
    </section>

    <section class="card stack">
      <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
        <h2>Các lượt chạy${!isAll ? h` của <span class="mono">${ST.task}</span>` : ''} (${runs.length})</h2>
        <span class="small muted">Bấm vào một dòng để xem Run Insights chi tiết bên dưới.</span>
      </div>
      <div style="overflow-x:auto"><table class="tbl">
        <tr><th>Bài</th><th>Người chạy</th><th>Commit</th><th class="num">Điểm</th><th class="num">Chi phí</th><th class="num">Phút</th><th class="num">Bước</th><th>Anti-AGY</th><th>Nhật ký</th></tr>
        ${runs.map((r) => h`<tr class="${r.trace === active.trace ? 'row-active' : ''}" data-act="ri-pick" data-trace="${r.trace}" style="cursor:pointer">
          <td><a class="mono task-link" href="${taskHref(r.task)}">${r.task}</a><div class="small muted">${when(r.started)}</div></td>
          <td>${who(r.uploaded?.by || 'hoc')}</td>
          <td class="mono small">${r.harness_commit ? r.harness_commit.slice(0, 7) : '—'}</td>
          <td class="num">${scoreHtml(r.score, r.valid)}</td>
          <td class="num">${isNum(r.uploaded?.cost_usd) ? `$${dec(r.uploaded.cost_usd, 2)}` : '—'}</td>
          <td class="num">${isNum(r.minutes) ? dec(r.minutes, 1) : '—'}</td>
          <td class="num">${int(r.steps)}</td>
          <td>${r.clean_no_agy === true ? h`<span class="tag-ok">CLEAN</span>` : r.clean_no_agy === false ? h`<span class="tag-bad">AGY!</span>` : h`<span class="muted">—</span>`}</td>
          <td><a href="#/luot/${r.trace}">Mở</a></td>
        </tr>`)}
      </table></div>
    </section>

    <section class="card stack">
      <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
        <h2>Chi tiết Run Insights · <span class="mono">${active.task}</span> (${when(active.started)})</h2>
        <a class="btn sm" href="#/luot/${active.trace}">Mở trang nhật ký đầy đủ</a>
      </div>
      <div id="ri-detail-body"><p class="small muted" role="status">Đang tải chi tiết lượt chạy…</p></div>
    </section>
  </div>`;
}

async function mountWorkbench(A, B, active, taskDisc = '') {
  const cmpBox = document.getElementById('ri-compare-body');
  const detBox = document.getElementById('ri-detail-body');
  if (!cmpBox || !detBox) return;

  const [da, db, dAct] = await Promise.all([
    fetchRun(A.trace).catch(() => null),
    ST.branch ? Promise.resolve(null) : fetchRun(B.trace).catch(() => null),
    active.trace === A.trace ? null : active.trace === B.trace ? null : fetchRun(active.trace).catch(() => null),
  ]);
  const fullAct = active.trace === A.trace ? da : active.trace === B.trace ? db : dAct;

  // 1. Render Compare section
  if (cmpBox.isConnected) {
    if (ST.mode === 'log' && !ST.branch) {
      if (A.trace === B.trace) {
        cmpBox.innerHTML = h`<p class="small muted">Bài <span class="mono">${A.task}</span> hiện mới có 1 lượt chạy. Hãy chạy thêm lượt thứ 2 để so điểm/log, hoặc chuyển sang <b>2 · So sánh harness &amp; code</b> và chọn một nhánh GitHub (vd: <span class="mono">origin/main</span> hoặc <span class="mono">origin/hoc</span>) để so diff code.</p>`.s;
      } else {
        const L = diffRunLogs(da, db);
      const sd = isNum(A.score) && isNum(B.score) ? B.score - A.score : null;
      const cd = isNum(A.uploaded?.cost_usd) && isNum(B.uploaded?.cost_usd) ? B.uploaded.cost_usd - A.uploaded.cost_usd : null;
      const md = isNum(A.minutes) && isNum(B.minutes) ? B.minutes - A.minutes : null;
      const T = [['steps', 'Bước'], ['minutes', 'Phút'], ['tokens', 'Token'], ['errors', 'Bước lỗi'], ['flags', 'Cờ lỗi']];
      const topTools = L.tools.slice(0, 12);
      cmpBox.innerHTML = h`<div class="stack">
        <div class="dz-so-cards">
          <div class="card dz-so-card"><span class="dz-so-k">Điểm</span><p class="dz-so-v">${scoreHtml(A.score, A.valid)} → ${scoreHtml(B.score, B.valid)}</p>${sd != null ? h`<p class="small ${sd > 0 ? 'tag-ok' : sd < 0 ? 'tag-bad' : 'muted'}">${signed(sd, (x) => dec(x))}</p>` : ''}</div>
          <div class="card dz-so-card"><span class="dz-so-k">Chi phí · Thời gian</span><p class="dz-so-v">${isNum(A.uploaded?.cost_usd) ? `$${dec(A.uploaded.cost_usd, 2)}` : '—'} → ${isNum(B.uploaded?.cost_usd) ? `$${dec(B.uploaded.cost_usd, 2)}` : '—'}</p><p class="small muted">${isNum(A.minutes) ? `${dec(A.minutes, 1)}p` : '—'} → ${isNum(B.minutes) ? `${dec(B.minutes, 1)}p` : '—'}${cd != null ? ` (${signed(cd, (x) => `$${dec(x, 2)}`)})` : ''}${md != null ? ` · ${signed(md, (x) => `${dec(x, 1)}p`)}` : ''}</p></div>
        </div>
        <div style="overflow-x:auto"><table class="tbl so-num">
          <thead><tr><th>Chỉ số</th><th class="num">Lượt A (${A.task})</th><th class="num">Lượt B (${B.task})</th><th class="num">B − A</th></tr></thead>
          <tbody>${T.map(([k, lbl]) => {
            const va = L.totals.a?.[k]; const vb = L.totals.b?.[k];
            const fmt = (x) => (k === 'minutes' ? (isNum(x) ? dec(x, 1) : '—') : int(x));
            return h`<tr><th scope="row">${lbl}</th><td class="num">${fmt(va)}</td><td class="num">${fmt(vb)}</td><td class="num">${isNum(va) && isNum(vb) ? signed(vb - va, fmt) : '—'}</td></tr>`;
          })}</tbody>
        </table></div>
        ${topTools.length ? h`<h3>So sánh công cụ gọi</h3><div style="overflow-x:auto"><table class="tbl so-num">
          <thead><tr><th>Tool</th><th class="num">A</th><th class="num">B</th><th class="num">B − A</th></tr></thead>
          <tbody>${topTools.map((x) => h`<tr><td class="mono">${x.name}</td><td class="num">${int(x.a)}</td><td class="num">${int(x.b)}</td><td class="num">${signed(x.delta)}</td></tr>`)}</tbody>
        </table></div>` : ''}
      </div>`.s;
      }
    } else {
      // Code & Snapshot mode (Run A vs Run B OR Run A vs Remote Branch)
      const shaA = String(A.harness_commit || da?.harness_commit || da?.harness_version?.commit || '').trim();
      const effectiveBr = ST.branch || (A.trace === B.trace ? 'main' : '');
      const shaB = effectiveBr || String(B.harness_commit || db?.harness_commit || db?.harness_version?.commit || '').trim();
      cmpBox.innerHTML = h`<div class="stack">
        <div id="ri-code-diff"><p class="small muted" role="status">Đang tải diff code từ GitHub…</p></div>
        <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:8px">
          <h3>Snapshot tệp tại thời điểm chạy</h3>
          <div class="row" style="gap:6px">
            <button type="button" class="btn sm" data-ri-snap="A" aria-pressed="${ST.snapSide === 'A'}">Tệp lượt A</button>
            ${!ST.branch && B.trace !== A.trace ? h`<button type="button" class="btn sm" data-ri-snap="B" aria-pressed="${ST.snapSide === 'B'}">Tệp lượt B</button>` : ''}
            ${ST.branch ? h`<button type="button" class="btn sm" data-ri-snap="BR" aria-pressed="${ST.snapSide === 'BR'}">Tệp nhánh ${ST.branch}</button>` : ''}
          </div>
        </div>
        <div id="ri-code-snap"></div>
      </div>`.s;

      const diffEl = document.getElementById('ri-code-diff');
      const snapEl = document.getElementById('ri-code-snap');
      if (diffEl) {
        if (!shaA || !shaB) {
          diffEl.innerHTML = h`<p class="small muted">Một hoặc cả hai lượt chưa gắn mã commit harness (<span class="mono">.harness-version.json</span>).</p>`.s;
        } else if (shaA === shaB) {
          diffEl.innerHTML = h`<p class="small muted">Hai bên dùng cùng một commit harness: <span class="mono">${shaA.slice(0, 7)}</span>.</p>`.s;
        } else {
          try {
            const cmp = await api(`/api/github-compare?base=${encodeURIComponent(shaA)}&head=${encodeURIComponent(shaB)}`);
            const tracedFiles = new Set([
              ...(da?.harness_trace?.referenced_files || []),
              ...(db?.harness_trace?.referenced_files || []),
            ]);
            const disc = taskDisc || taskOf(A.task)?.disc || '';
            const scope = (tracedFiles.size || disc) ? { taskDisc: disc, tracedFiles } : null;
            mountMultiFileDiff(diffEl, cmp, scope);
          } catch (e) {
            if (diffEl.isConnected) diffEl.innerHTML = h`<p class="small muted">Không tải được diff: ${e.message}</p>`.s;
          }
        }
      }
      const openSnap = (which) => {
        ST.snapSide = which;
        for (const btn of cmpBox.querySelectorAll('[data-ri-snap]')) btn.setAttribute('aria-pressed', String(btn.dataset.riSnap === which));
        if (which === 'A') mountSnapshotExplorer(snapEl, { ref: shaA, label: `Lượt A (${A.task})`, pleRun: A.uploaded?.source === 'ple-runs' ? { task: A.task, folder: A.uploaded.name } : null });
        else if (which === 'B') mountSnapshotExplorer(snapEl, { ref: shaB, label: `Lượt B (${B.task})`, pleRun: B.uploaded?.source === 'ple-runs' ? { task: B.task, folder: B.uploaded.name } : null });
        else if (which === 'BR' && ST.branch) mountSnapshotExplorer(snapEl, { ref: ST.branch, label: `Nhánh origin/${ST.branch}`, pleRun: null });
      };
      if (snapEl) {
        openSnap(ST.snapSide === 'BR' && !ST.branch ? 'A' : ST.snapSide);
        cmpBox.onclick = (e) => {
          const b = e.target.closest('[data-ri-snap]');
          if (b) openSnap(b.dataset.riSnap);
        };
      }
    }
  }

  // 2. Render Single-Run Deep Dive
  if (detBox.isConnected) {
    if (!fullAct) {
      detBox.innerHTML = h`<p class="small muted">Không đọc được chi tiết lượt <span class="mono">${active.trace}</span>.</p>`.s;
      return;
    }
    const u = fullAct.usage || {};
    const ht = fullAct.harness_trace || {};
    const aa = fullAct.api_audit || {};
    const tools = Object.entries(fullAct.tool_calls && typeof fullAct.tool_calls === 'object' ? fullAct.tool_calls : {}).sort((a, b) => b[1] - a[1]);
    const maxTool = tools[0]?.[1] || 1;
    const cachePct = u.input_tokens ? (100 * (u.cache_read_tokens || 0)) / u.input_tokens : null;

    detBox.innerHTML = h`<div class="stack">
      <div class="dz-so-cards">
        <div class="card dz-so-card"><span class="dz-so-k">Điểm &amp; Trạng thái</span><p class="dz-so-v">${scoreHtml(fullAct.score, active.valid)}</p><p class="small muted">${fullAct.ended || '—'} · ${fullAct.judge_model || 'checks'}</p></div>
        <div class="card dz-so-card"><span class="dz-so-k">Chi phí &amp; Thời gian</span><p class="dz-so-v">${isNum(fullAct.cost_usd) ? `$${dec(fullAct.cost_usd, 2)}` : '—'}</p><p class="small muted">${dec(fullAct.minutes_used, 1)} phút · ${(fullAct.timeline || []).length} bước</p></div>
        <div class="card dz-so-card"><span class="dz-so-k">Token &amp; Cache</span><p class="dz-so-v">${int(u.total_tokens)}</p><p class="small muted">Cache ${cachePct != null ? `${dec(cachePct, 1)}%` : '—'} · Thoughts ${int(u.thinking_tokens)}</p></div>
        <div class="card dz-so-card"><span class="dz-so-k">API &amp; Anti-AGY</span><p class="dz-so-v">${aa.clean_no_agy === true ? h`<span class="tag-ok">PASS CLEAN</span>` : aa.clean_no_agy === false ? h`<span class="tag-bad">AGY LEAK</span>` : '—'}</p><p class="small muted">${aa.model || fullAct.model || '—'} · ${aa.total_api_calls ?? '—'} API calls</p></div>
      </div>
      ${ht.referenced_files?.length ? h`<details class="hz-diff" open><summary><b>Tệp harness thực sự được dùng (Ground-Truth Trace · ${ht.referenced_files.length} tệp)</b></summary>
        <p class="small muted">Skills đẩy vào prompt: <span class="mono">${(ht.skills_pushed || []).join(', ') || '—'}</span> · Toolkit: <span class="mono">${(ht.toolkit_called || []).join(', ') || '—'}</span></p>
        <ul class="small mono">${ht.referenced_files.map((f) => h`<li>${f}</li>`)}</ul></details>` : ''}
      ${tools.length ? h`<h3>Tần suất gọi công cụ</h3><div class="stack" style="gap:4px">${tools.map(([name, cnt]) => h`
        <div class="row" style="gap:8px;align-items:center">
          <span class="mono small" style="width:130px;flex:0 0 auto">${name}</span>
          <div style="flex:1;height:10px;border-radius:4px;background:var(--bg2,#e4e4e7);overflow:hidden"><div style="width:${Math.round((100 * cnt) / maxTool)}%;height:100%;background:var(--accent,#2563eb)"></div></div>
          <span class="small num" style="width:36px;text-align:right">${cnt}</span>
        </div>`)}</div>` : ''}
      ${(fullAct.flags || []).length ? h`<h3>Cờ sự cố (${fullAct.flags.length})</h3><ul class="small">${fullAct.flags.map((fl) => h`<li><span class="mono">${fl.id}</span> · <b>${fl.title}</b> ${fl.excerpt ? h`<span class="muted">— ${fl.excerpt}</span>` : ''}</li>`)}</ul>` : ''}
    </div>`.s;
  }
}

function repaint() {
  const host = document.getElementById('ri-root')?.parentElement;
  if (host && here()) host.innerHTML = tabRunInsights().s;
}

actions['ri-mode'] = (t) => { ST.mode = t.dataset.v === 'code' ? 'code' : 'log'; repaint(); };
actions['ri-swap'] = () => { const tmp = ST.runA; ST.runA = ST.runB; ST.runB = tmp; repaint(); };
actions['ri-pick'] = (t, e) => { if (e.target.closest('a')) return; ST.activeRun = t.dataset.trace; repaint(); };
changes['ri-task'] = (el) => { ST.task = el.value; ST.runA = ''; ST.runB = ''; ST.activeRun = ''; repaint(); };
changes['ri-a'] = (el) => { ST.runA = el.value; ST.activeRun = el.value; repaint(); };
changes['ri-b'] = (el) => { ST.runB = el.value; repaint(); };
changes['ri-br'] = (el) => { ST.branch = el.value; if (ST.branch) ST.mode = 'code'; repaint(); };

// Hồ sơ bài (#/bai/<task>?tab=…): everything about one dev task on one page, in four tabs.
//   de       Đề & Chạy bài       the task's facts, its brief, the 4 steps of the run kit, the public bar (runs.js runKit)
//   bai-lam  Bài làm & Soát      the runs with a delivered work, and the work panel in the page (harness.js mountWork)
//   nhat-ky  Nhật ký từng bước   the runs with a log (one run opens at #/luot/<trace>) and every scored run of the task
//   phieu    Phiếu lỗi           the tickets of this task and the button that opens one; lessons written earlier for the
//                                task stay listed, read only
// The tab "Agent thấy gì" left on 2026-12-16 (its page has no menu entry any more); an old ?tab=agent shows the first tab.
// Nothing is written here twice: every part is the function its own page uses. Markup goes into the page only as the
// result of h`` (escaped), like the work panel of harness.js.
import { S, h, DISC, OWNER_OF, who, hhmm, when, taskOf, lessonTitle, st, actions, toast, render } from './core.js';
import { taskStage, lessonsByTask, ticketsByTask } from './progress.js';
import { runKit, kitRuns, scoresTable, ticketTable, newTicketDialog } from './runs.js';
import { packState, briefOf, briefHtml, workHtml, workActions, mountWork, ROUTE, blindOn, workScore, logOfWork } from './harness.js';
import { DOSSIER_TABS, taskHref, workHref, worksHref, runPairHref } from './routes.js';
import { compareView } from './workdiff.js';
import { mountSnapshotExplorer } from './codediff.js';
import { pickDefaultPair } from './rundiff.js';

const TAB_LABEL = { de: 'Đề & Chạy bài', 'bai-lam': 'Bài làm & Soát', 'nhat-ky': 'Nhật ký từng bước', phieu: 'Phiếu lỗi' };
const TICKET_ORDER = ['mo', 'dang_sua', 'cho_do', 'dong']; // open tickets first
const worksOf = (d, task) => (d?.works || []).filter((w) => w.task === task)
  .sort((a, b) => String(b.date).localeCompare(String(a.date))); // newest first
const decode = (s) => { try { return decodeURIComponent(s || ''); } catch { return s || ''; } };
const dec = (n, d = 3) => n.toFixed(d).replace('.', ','); // a score, with the decimal comma of the other pages

// An old link to one run's work ({ work, o } from routes.js): its dossier once the pack index says which task it is.
// null while the index loads (it paints the page again when it arrives).
export function workTarget(id, o = '') {
  const ps = packState();
  if (!ps?.data) {
    if (ps?.error) { toast(`Không tải được danh sách bài làm: ${ps.error}`, 'bad'); return worksHref(); }
    return null;
  }
  const w = ps.data.works.find((x) => x.id === id);
  if (!w) { toast('Bài làm này không còn trên web: lượt đã bị thay khi đóng gói lại.', 'bad'); return worksHref(); }
  return workHref(w.id, w.task, o);
}

// The line under the task's name: discipline, owner, where the task stands, its score. Painted with the page, and again
// alone when a remark is sent from the work panel: the task turns "Đã soát" while the reader stays where they were.
function factsHtml(t) {
  const stage = taskStage(S.d, t.id);
  const owner = OWNER_OF[t.disc];
  const holders = (stage.holders && stage.holders.length ? stage.holders : (stage.by ? [stage.by] : [])).map((u) => (u === S.as ? 'bạn' : who(u))).join(', ');
  const state = stage.k === 'running' ? h`<b>${stage.label}</b>: ${holders} giữ tới ${hhmm(stage.until)}`
    : stage.k === 'done' ? h`<b>${stage.label}</b>${stage.lessons ? ` · ${stage.lessons} bài học rút ra` : ''}` : h`<b>${stage.label}</b>`;
  // The score the map's cell shows: the best valid Hermes score, or the best on another harness when Hermes has none.
  // "Soát mù" on the tab of the work: the scores stay out of sight there, this line's included.
  const blind = blindOn() && /[?&]tab=bai-lam(&|$)/.test(location.hash);
  const best = blind ? ' · điểm đang ẩn (soát mù)' : stage.bestHermes != null ? ` · điểm Hermes hợp lệ tốt nhất ${dec(stage.bestHermes)}`
    : `${stage.hermes ? ' · có lượt Hermes hợp lệ' : stage.ran ? ' · chưa có lượt Hermes hợp lệ' : ''}${stage.best != null ? ` · điểm hợp lệ tốt nhất trên harness khác ${dec(stage.best)}` : ''}`;
  return h`${DISC[t.disc]} · phụ trách ${owner === S.as ? 'bạn' : who(owner)} · Trạng thái: ${state}${best}`;
}
function paintFacts(t) {
  const el = document.getElementById('dz-facts');
  if (el && el.dataset.task === t.id) el.innerHTML = h`${factsHtml(t)}`.s;
}

export function viewDossier(rawId, query) {
  const id = decode(rawId);
  const t = taskOf(id);
  if (!t) {
    return h`<div class="ph"><div><h1 tabindex="-1" class="mono">Không có bài ${id || '(trống)'}</h1><p>Bài này không nằm trong ${S.d.tasks.length} bài dev của bộ đề.</p></div>
      <a class="btn" href="#/luot">Về danh sách 29 bài dev</a></div>`;
  }
  const q = new URLSearchParams(query);
  const tab = DOSSIER_TABS.includes(q.get('tab')) ? q.get('tab') : 'de';
  const stage = taskStage(S.d, t.id);
  const ps = packState();
  const works = ps?.data ? worksOf(ps.data, t.id) : null;
  const logs = S.d.runs.filter((r) => r.task === t.id).length;
  const tickets = ticketsByTask(S.d)[t.id] || [];
  const lessons = lessonsByTask(S.d)[t.id] || [];
  // The count in a tab's name is plain text; while the index loads the tab says nothing rather than a wrong 0.
  const count = { 'bai-lam': works ? works.length : null, 'nhat-ky': logs, phieu: tickets.length };
  const body = tab === 'bai-lam' ? tabWork(t, q, ps, works, stage) : tab === 'nhat-ky' ? tabLog(t) : tab === 'phieu' ? tabTickets(t, tickets, lessons) : tabTask(t);
  // The four parts are pages of their own (each has an address), so they are links in a nav with aria-current, not an
  // ARIA tablist (modern-web-guidance "tabs": no tab pattern for page navigation).
  return h`<div class="ph"><div><h1 tabindex="-1" class="mono dz-id">${t.id}</h1>
      <p class="dz-facts" id="dz-facts" data-task="${t.id}">${factsHtml(t)}</p></div>
    <a class="btn" href="#/luot">← 29 bài dev</a></div>
  <nav class="tabs page-tabs dz-tabs" aria-label="Các phần của hồ sơ bài">${DOSSIER_TABS.map((k) => h`<a href="${taskHref(t.id, k)}" ${k === tab ? h`aria-current="page"` : ''}>${TAB_LABEL[k]}${count[k] != null ? ` · ${count[k]}` : ''}</a>`)}</nav>
  <div class="dz-body">${body}</div>`;
}

// ---------- 1 · Đề & Chạy bài ----------
// The brief comes from /api/task-brief (the work panel's cache). Once it has arrived it is drawn with the page, so a
// repaint does not flash "Đang mở đề".
const BRIEF = new Map();
function tabTask(t) {
  const ready = BRIEF.get(t.id);
  if (!ready) {
    briefOf(t.id).then((b) => { BRIEF.set(t.id, { b }); fillBrief(t.id); }, (e) => { BRIEF.set(t.id, { error: e.message }); fillBrief(t.id); });
  }
  return runKit(t, h`<section class="card stack"><h2>Đề &amp; yêu cầu</h2><div id="dz-brief" data-task="${t.id}">${briefBox(ready)}</div></section>`);
}
const briefBox = (x) => (!x ? h`<p class="muted" role="status">Đang mở đề…</p>` : x.error ? h`<p class="empty">Không mở được đề của bài này: ${x.error}</p>` : briefHtml(x.b, { fold: true }));
function fillBrief(task) {
  const el = document.getElementById('dz-brief');
  if (el && el.dataset.task === task) el.innerHTML = h`${briefBox(BRIEF.get(task))}`.s;
}

// ---------- 2 · Bài làm & Soát ----------
// Where the reader was in the panel (side panel, file), kept while the same run stays open: a repaint after a ticket
// was saved opens the panel as it was. A new address (another run, ?o=) starts from the address.
const PANEL = { key: '', at: {} };
function unifiedRuns(t, works) {
  const out = [...works];
  const logRuns = (S.d.runs || []).filter((r) => r.task === t.id);
  for (const r of logRuns) {
    if (works.some((w) => logOfWork(w)?.trace === r.trace)) continue;
    out.push({
      id: `run:${r.trace}`,
      _isLogRun: true,
      trace: r.trace,
      task: t.id,
      date: r.started || '',
      route: 'api',
      harness: r.harness || 'hermes-harness',
      model: r.model || '',
      score: typeof r.score === 'number' ? r.score : null,
      measured: typeof r.valid === 'boolean' ? r.valid : typeof r.score === 'number',
      minutes: typeof r.minutes === 'number' ? r.minutes : null,
      usd: typeof r.uploaded?.cost_usd === 'number' ? r.uploaded.cost_usd : null,
      harness_commit: r.harness_commit || '',
      pleRun: r.uploaded?.source === 'ple-runs' ? { task: t.id, folder: r.uploaded.name } : null,
    });
  }
  return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

function tabWork(t, q, ps, works, stage) {
  if (!ps || ps.loading) return h`<p class="empty" role="status">Đang tải danh sách bài làm…</p>`;
  if (ps.error) return h`<div class="empty stack"><p>Không tải được danh sách bài làm: ${ps.error}</p><div><button class="btn" data-act="hz-reload">Tải lại</button></div></div>`;
  const all = unifiedRuns(t, works);
  if (!all.length) {
    return h`<section class="card stack"><h2>Chưa có lượt chạy nào của bài này</h2>
      <p>Bài chưa có lượt chạy nào trên web hay trong kho <span class="mono">kaggle-harness/ple-runs</span>.</p>
      <p class="small muted">Chạy <span class="mono">bash tools/run_task.sh ${t.id}</span> ở tab <a href="${taskHref(t.id, 'de')}">Đề &amp; Chạy bài</a> — kết quả sẽ tự động hiện ở đây.</p></section>`;
  }
  // &so=<A>,<B> or &br=<branch>: unified comparator (workdiff.js) with 2 separate views (mode=run | mode=harness).
  if (q.has('so') || q.has('br')) {
    const mode = q.get('mode') === 'harness' || q.has('br') ? 'harness' : 'run';
    return compareView(t, all, q.get('so') || '', q.get('br') || '', mode);
  }
  const w = all.find((x) => x.id === q.get('xem')) || all[0];
  const pair = all.length >= 2 ? pickDefaultPair(all, w.id) : null;
  const o = ['nx', 'de'].includes(q.get('o')) ? q.get('o') : '';
  const key = `${w.id}|${location.hash}`;
  if (PANEL.key !== key) Object.assign(PANEL, { key, at: { side: o } });
  const runCommit = w.harness_commit || w.commit || logOfWork(w)?.harness_commit || '';
  setTimeout(() => {
    const root = document.getElementById('dz-work');
    if (root && root.dataset.id === w.id && !w._isLogRun) {
      const at = PANEL.at;
      mountWork(root, w, { side: at.front ? (at.front === 'side' ? at.cur : '') : at.side || '', cur: at.cur || '', part: at.part || '',
        onState: (x) => { if (PANEL.key === key) PANEL.at = { ...x }; }, onRemark: () => paintFacts(t), onBlind: () => render() });
    }
    const snap = document.getElementById('dz-snap-box');
    if (snap && snap.dataset.id === w.id) {
      mountSnapshotExplorer(snap, { ref: runCommit, label: `${when(w.date)} · ${w.harness}`, pleRun: w.pleRun || null });
    }
  }, 0);
  const branchCmpHref = `${taskHref(t.id, 'bai-lam')}&so=${encodeURIComponent(pair ? pair.a : w.id)},${encodeURIComponent(pair ? pair.b : w.id)}&mode=harness`;
  return h`<div class="row dz-blind"><button class="btn sm" data-act="wv-blind" aria-pressed="${blindOn()}">${blindOn() ? 'Soát mù: đang bật' : 'Bật soát mù'}</button>
      <span class="small muted">${blindOn() ? 'Điểm của mỗi lượt ẩn tới khi bạn tự đánh giá bài làm của lượt đó.' : 'Ẩn điểm tới khi bạn tự đánh giá bài làm, để mắt kỹ sư không bị điểm dẫn.'}</span></div>
    <section class="stack"><div class="row dz-runs-head" style="flex-wrap:wrap;gap:8px"><h2>Các lượt của bài này · ${all.length}</h2>
      <div class="row" style="gap:6px">
        ${pair ? h`<a class="btn sm primary" href="${runPairHref(t.id, pair.a, pair.b)}&mode=run">So sánh bài làm &amp; log</a>` : ''}
        <a class="btn sm" href="${branchCmpHref}">So sánh harness &amp; nhánh</a>
      </div></div>
      <ul class="dz-runs">${all.map((x) => h`<li><a class="dz-run" href="${workHref(x.id, t.id)}" ${x.id === w.id ? h`aria-current="true"` : ''}>
        <span class="dz-run-t">${when(x.date)}</span><span class="small muted">${x._isLogRun ? 'ple-runs' : (ROUTE[x.route] || x.route)} · ${x.harness}${x.harness_commit ? ` @ ${x.harness_commit.slice(0, 7)}` : ''}</span><span class="small">Điểm ${workScore(x)}</span></a></li>`)}</ul></section>
    ${w._isLogRun
      ? h`<section class="card stack"><h2>Lượt trên ple-runs · ${when(w.date)}</h2>
          <p class="small">Model: <span class="mono">${w.model || '—'}</span> · Harness: <span class="mono">${w.harness}</span>${runCommit ? h` @ <span class="mono">${runCommit.slice(0, 7)}</span>` : ''} · Điểm: <b>${workScore(w)}</b> · <a href="#/luot/${w.trace}">Mở nhật ký chi tiết</a></p></section>`
      : h`<section class="stack"><h2>Đọc bài làm · ${when(w.date)}</h2>
          <div class="dz-work" id="dz-work" data-id="${w.id}">${workHtml(w)}<div class="row dz-acts">${workActions(w)}</div></div></section>`}
    <section class="card stack"><h2>Snapshot tệp harness tại thời điểm chạy${runCommit ? h` (<span class="mono">${runCommit.slice(0, 7)}</span>)` : ''}</h2>
      <div id="dz-snap-box" data-id="${w.id}"></div></section>`;
}

// ---------- 3 · Nhật ký từng bước ----------
function tabLog(t) {
  return h`${kitRuns(t)}${scoresTable(S.d.scores.filter((r) => r.task === t.id), 'Lượt có điểm của bài này')}`;
}

// ---------- 4 · Phiếu lỗi ----------
// Lessons written for the task before 2026-12-16 stay listed, read only: Bài học has no menu entry and nothing here
// starts a new one or links to its page.
function tabTickets(t, tickets, lessons) {
  const list = [...tickets].sort((a, b) => TICKET_ORDER.indexOf(a.status) - TICKET_ORDER.indexOf(b.status));
  const open = list.filter((x) => x.status !== 'dong').length;
  return h`<div class="row dz-acts"><button class="btn primary" data-act="dz-ticket" data-task="${t.id}">Mở phiếu lỗi cho bài này</button></div>
    <section class="stack"><h2>Phiếu lỗi · ${list.length}</h2>
      ${list.length ? h`<p class="small muted">${open} phiếu chưa đóng, xếp trước.</p><div style="overflow-x:auto">${ticketTable(list, true)}</div>`
        : h`<p class="empty">Bài này chưa có phiếu lỗi nào. Phiếu mở từ một cờ lỗi trong lượt chạy, từ bài làm, hoặc bằng nút ở trên.</p>`}</section>
    ${lessons.length ? h`<section class="stack"><h2>Bài học đã có · ${lessons.length}</h2>
      <p class="small muted">Viết từ bài này trước đây, chỉ để đọc.</p>
      <div class="list-rows">${lessons.map((l) => h`<div class="lrow"><div>${lessonTitle(l)}<div class="sub">${DISC[l.disc]} · ${who(l.by)}</div></div>${st(l.status)}</div>`)}</div></section>` : ''}`;
}
actions['dz-ticket'] = (el) => {
  const t = taskOf(el.dataset.task); if (!t) return;
  newTicketDialog({ task: t.id, disc: t.disc, owner: OWNER_OF[t.disc] || S.as }, `Phiếu gắn với bài ${t.id} (${DISC[t.disc]}). Ghi rõ agent sai hay thiếu chỗ nào.`);
};

// Live Run Insights & Global 2-Run + Code Comparator (#/harness?tab=run-insights).
// Reads runs from S.d.runs (including private kaggle-harness/ple-runs), fetches full run digests
// via GET /api/run/<trace>, deliverables via GET /api/ple-run-deliverables, and reuses codediff.js + rundiff.js.
import { S, h, api, copy, who, when, scoreHtml, actions, changes, taskHref, taskOf, DISC } from './core.js';
import { lang } from './i18n.js';
import { diffRunLogs, diffLines, foldSame, changedSpan } from './rundiff.js';
import { mountMultiFileDiff, mountSnapshotExplorer } from './codediff.js';

const TEAM_BRANCHES = ['main', 'chau', 'phuong', 'hoc', 'tuan', 'hung'];
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const dec = (x, d = 3) => (isNum(x) ? x.toFixed(d).replace('.', ',') : '—');
const int = (x) => (isNum(x) ? Math.round(x).toLocaleString('vi-VN') : '—');
const signed = (x, f = int) => (!isNum(x) ? '' : x > 0 ? `+${f(x)}` : x < 0 ? `−${f(-x)}` : '±0');

export const riLang = () => lang();

// ---------- Pure helpers (exported for unit tests without DOM) ----------

const SKILL_TOOLS = new Set(['skill_view', 'skills_list', 'read_skill']);
const TOOLKIT_TOOLS = new Set(['inspect_files', 'calculator', 'engtools', 'view_image']);
const STEP_META = {
  err: { label: 'Lỗi', tag: '×' },
  skill: { label: 'Skill', tag: 'SK' },
  toolkit: { label: 'Toolkit/Plugin', tag: 'TK' },
  ok: { label: 'OK', tag: '✓' },
};

/**
 * Classify a single timeline step for the Visual Step Waterfall.
 * Priority: err > skill > toolkit > ok.
 */
export function classifyStep(step) {
  if (!step || typeof step !== 'object') return 'ok';
  const exitVal = step.exit;
  const nonZeroExit = exitVal !== null && exitVal !== undefined && exitVal !== ''
    && Number.isFinite(Number(exitVal)) && Number(exitVal) !== 0;
  if (String(step.state || '').toUpperCase() === 'ERROR' || nonZeroExit) return 'err';

  const tool = String(step.tool || '').trim().toLowerCase();
  const kind = String(step.kind || '').trim().toLowerCase();
  const what = String(step.what || '');

  if (SKILL_TOOLS.has(tool) || kind === 'skill') return 'skill';

  if (TOOLKIT_TOOLS.has(tool) || tool.includes('engtools')) return 'toolkit';
  const isFileIo = tool === 'write_file' || tool === 'read_file';
  if (!isFileIo && (/\/tmp\/team\/[^\s'"]+\.py\b/i.test(what) || /\b(?:inspect_files|calculator|engtools|view_image)\b/i.test(what))) {
    return 'toolkit';
  }
  return 'ok';
}

/**
 * Summarize step counts and error positions across a run timeline.
 */
export function summarizeSteps(timeline) {
  const list = Array.isArray(timeline) ? timeline : [];
  const counts = { total: list.length, ok: 0, err: 0, skill: 0, toolkit: 0, firstErrIdx: -1, errorIndices: [] };
  for (let idx = 0; idx < list.length; idx++) {
    const cls = classifyStep(list[idx]);
    counts[cls]++;
    if (cls === 'err') {
      if (counts.firstErrIdx < 0) counts.firstErrIdx = idx;
      counts.errorIndices.push(idx);
    }
  }
  return counts;
}

/**
 * Format elapsed step seconds as mm:ss (e.g. 14 -> "00:14", 400 -> "06:40").
 */
export function formatStepTime(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n < 0) return '00:00';
  const total = Math.round(n);
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

// Secret & restricted-path redactors for Fix Prompt generation (no literal key prefixes in source).
const SECRET_PATTERNS = [
  new RegExp(`\\b${['A', 'I', 'z', 'a'].join('')}[0-9A-Za-z_-]{15,}\\b`, 'g'),
  new RegExp(`\\b${['y', 'a', '2', '9', '\\.'].join('')}[0-9A-Za-z_.-]{15,}`, 'g'),
  new RegExp(`\\b${['g', 'h', 'p', '_'].join('')}[0-9A-Za-z_]{15,}\\b`, 'g'),
  new RegExp(`\\b${['g', 'i', 't', 'h', 'u', 'b', '_', 'p', 'a', 't', '_'].join('')}[0-9A-Za-z_]{15,}\\b`, 'g'),
  new RegExp(`\\b${['s', 'k', '-'].join('')}(?:ant-|proj-)?[0-9A-Za-z_-]{12,}\\b`, 'g'),
  /\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|secret[_-]?key|client[_-]?secret|password|bearer)\s*[:=]\s*["']?[^\s"';,]{6,}["']?/gi,
];
const FORBIDDEN_PATH_RE = new RegExp(`\\b(?:${['gr', 'ader'].join('')}|${['arti', 'facts'].join('')})\\/[^\\s"'\x60),;]*`, 'gi');
const FORBIDDEN_DIR_RE = new RegExp(`(?:${['gr', 'ader'].join('')}|${['arti', 'facts'].join('')})\\/`, 'gi');

function sanitizePromptText(value, maxLen = 0) {
  let s = String(value ?? '').replace(/\s+/g, ' ').trim();
  for (const re of SECRET_PATTERNS) s = s.replace(re, '[REDACTED]');
  s = s.replace(FORBIDDEN_PATH_RE, '[omitted-path]').replace(FORBIDDEN_DIR_RE, '[omitted]/');
  if (maxLen > 0 && s.length > maxLen) s = `${s.slice(0, maxLen - 1)}…`;
  return s;
}

function runScoreOf(r) {
  if (isNum(r?.score)) return r.score;
  if (isNum(r?.upload?.summary?.score)) return r.upload.summary.score;
  return null;
}

function runCostOf(r) {
  if (isNum(r?.cost_usd)) return r.cost_usd;
  if (isNum(r?.uploaded?.cost_usd)) return r.uploaded.cost_usd;
  return null;
}

function runMinutesOf(r) {
  if (isNum(r?.minutes_used)) return r.minutes_used;
  if (isNum(r?.minutes)) return r.minutes;
  return null;
}

function runBranchOf(r) {
  return sanitizePromptText(r?.harness_branch || r?.harness_version?.branch || '—', 40) || '—';
}

function runCommitOf(r) {
  const sha = String(r?.harness_commit || r?.harness_version?.commit || '').trim();
  return sha ? sanitizePromptText(sha.slice(0, 10), 10) : '—';
}

function antiAgyStatusOf(r) {
  const val = typeof r?.api_audit?.clean_no_agy === 'boolean'
    ? r.api_audit.clean_no_agy
    : typeof r?.clean_no_agy === 'boolean' ? r.clean_no_agy : null;
  if (val === true) return 'PASS CLEAN (0 AGY)';
  if (val === false) return 'FAIL (AGY LEAK)';
  return 'Chưa có audit';
}

function formatErrorLines(timeline, limit = 8) {
  const list = Array.isArray(timeline) ? timeline : [];
  const errs = [];
  for (const s of list) {
    if (classifyStep(s) !== 'err') continue;
    const tool = sanitizePromptText(s?.tool || s?.kind || 'unknown', 40);
    const exitPart = s?.exit !== null && s?.exit !== undefined && s?.exit !== '' ? ` exit=${Number(s.exit)}` : '';
    const cmd = sanitizePromptText(s?.what || s?.vi || '(không rõ lệnh)', 140);
    errs.push(`- #${s?.i ?? '?'} [${formatStepTime(s?.t)}] tool=${tool} state=${sanitizePromptText(s?.state || 'ERROR', 16)}${exitPart}: ${cmd}`);
    if (errs.length >= limit) break;
  }
  return errs;
}

function collectReferencedFiles(...runs) {
  const seen = new Set();
  const out = [];
  for (const r of runs) {
    const files = Array.isArray(r?.harness_trace?.referenced_files) ? r.harness_trace.referenced_files : [];
    for (const f of files) {
      const clean = sanitizePromptText(f, 200);
      if (!clean || clean.includes('[omitted') || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Build a sanitized, copy-ready AI diagnosis & fix prompt for either a single run or a Run A -> Run B comparison.
 * Never outputs secrets or restricted evaluation paths.
 */
export function buildFixPrompt(run, compareRun = null) {
  const rA = run && typeof run === 'object' ? run : {};
  const rB = compareRun && typeof compareRun === 'object' ? compareRun : null;
  const target = rB || rA;
  const task = sanitizePromptText(target.task || rA.task || 'unknown-task', 120) || 'unknown-task';
  const lines = [];

  if (!rB) {
    const score = runScoreOf(rA);
    const cost = runCostOf(rA);
    const mins = runMinutesOf(rA);
    const sum = summarizeSteps(rA.timeline);
    lines.push(`# Chẩn đoán & Sửa Harness — ${task}`);
    lines.push('');
    lines.push('## Thông tin lượt chạy');
    lines.push(`- Task ID: ${task}`);
    if (rA.trace) lines.push(`- Trace: ${sanitizePromptText(rA.trace, 100)}`);
    lines.push(`- Điểm: ${score != null ? score.toFixed(3) : 'chưa có điểm'}${rA.ended ? ` · Kết thúc: ${sanitizePromptText(rA.ended, 32)}` : ''}`);
    lines.push(`- Harness: branch=${runBranchOf(rA)} · commit=${runCommitOf(rA)}${rA.harness ? ` (${sanitizePromptText(rA.harness, 60)})` : ''}`);
    lines.push(`- Anti-AGY: ${antiAgyStatusOf(rA)}`);
    lines.push(`- Tài nguyên: ${mins != null ? `${mins.toFixed(1)} phút` : '—'} · ${cost != null ? `$${cost.toFixed(2)}` : '—'} · ${sum.total} bước (${sum.err} lỗi, ${sum.skill} skill, ${sum.toolkit} toolkit/plugin)`);
  } else {
    const sA = runScoreOf(rA);
    const sB = runScoreOf(rB);
    const delta = sA != null && sB != null ? sB - sA : null;
    const deltaStr = delta == null ? '—' : `${delta > 0 ? '+' : ''}${delta.toFixed(3)}`;
    const verdict = delta == null ? 'chưa đủ điểm để so' : delta < 0 ? 'GIẢM ĐIỂM (regression)' : delta > 0 ? 'TĂNG ĐIỂM (improvement)' : 'KHÔNG ĐỔI';
    const sumA = summarizeSteps(rA.timeline);
    const sumB = summarizeSteps(rB.timeline);
    lines.push(`# Chẩn đoán chênh lệch 2 lượt (A → B) — ${task}`);
    lines.push('');
    lines.push('## Tổng quan so sánh A → B');
    lines.push(`- Task ID: ${rA.task && rB.task && rA.task !== rB.task ? `${sanitizePromptText(rA.task, 80)} → ${task}` : task}`);
    lines.push(`- Điểm: A=${sA != null ? sA.toFixed(3) : '—'} → B=${sB != null ? sB.toFixed(3) : '—'} (Δ=${deltaStr} · ${verdict})`);
    lines.push(`- Lượt A: trace=${sanitizePromptText(rA.trace || '—', 80)} · branch=${runBranchOf(rA)} · commit=${runCommitOf(rA)} · Anti-AGY: ${antiAgyStatusOf(rA)} · ${sumA.err}/${sumA.total} bước lỗi`);
    lines.push(`- Lượt B: trace=${sanitizePromptText(rB.trace || '—', 80)} · branch=${runBranchOf(rB)} · commit=${runCommitOf(rB)} · Anti-AGY: ${antiAgyStatusOf(rB)} · ${sumB.err}/${sumB.total} bước lỗi`);
  }

  // Error steps (up to 8)
  lines.push('');
  const errLines = formatErrorLines(target.timeline, 8);
  lines.push(`## Bước lỗi nổi bật${rB ? ' (Lượt B)' : ''} (tối đa 8 bước)`);
  if (errLines.length) {
    lines.push(...errLines);
  } else {
    lines.push('- Không có bước lỗi lệnh (exit khác 0 / ERROR). Hãy tập trung rà soát sai sót phương pháp, thiếu mục bài nộp, hoặc quy trình kiểm tra trước khi chốt.');
    if (rB) {
      const errA = formatErrorLines(rA.timeline, 4);
      if (errA.length) {
        lines.push('- Tham khảo bước lỗi ở Lượt A:');
        lines.push(...errA);
      }
    }
  }

  // Flags
  const flags = Array.isArray(target.flags) ? target.flags.slice(0, 10) : [];
  lines.push('');
  lines.push(`## Cờ sự cố (${flags.length})`);
  if (flags.length) {
    for (const fl of flags) {
      const id = sanitizePromptText(fl?.id || 'FLAG', 16);
      const title = sanitizePromptText(fl?.title || '', 120);
      const stepPart = fl?.step != null ? ` (bước #${fl.step})` : '';
      const ex = fl?.excerpt ? ` — ${sanitizePromptText(fl.excerpt, 160)}` : '';
      lines.push(`- [${id}] ${title}${stepPart}${ex}`);
    }
  } else {
    lines.push('- Không có cờ sự cố nào được gắn.');
  }

  // Ground-Truth Referenced Harness Files
  const refFiles = collectReferencedFiles(target, rB ? rA : null);
  const skillsPushed = Array.isArray(target.harness_trace?.skills_pushed) ? target.harness_trace.skills_pushed.map((x) => sanitizePromptText(x, 60)).filter(Boolean) : [];
  const toolkitCalled = Array.isArray(target.harness_trace?.toolkit_called) ? target.harness_trace.toolkit_called.map((x) => sanitizePromptText(x, 60)).filter(Boolean) : [];
  lines.push('');
  lines.push(`## Tệp harness thực sự được dùng (${refFiles.length} tệp)`);
  if (skillsPushed.length || toolkitCalled.length) {
    lines.push(`- Skills đẩy vào prompt: ${skillsPushed.join(', ') || '—'} · Toolkit đã gọi: ${toolkitCalled.join(', ') || '—'}`);
  }
  if (refFiles.length) {
    for (const f of refFiles.slice(0, 40)) lines.push(`- ${f}`);
  } else {
    const pushed = Array.isArray(target.notes_pushed || target.pushed) ? (target.notes_pushed || target.pushed).map((x) => sanitizePromptText(x, 60)).filter(Boolean) : [];
    lines.push(pushed.length ? `- Notes đã đẩy vào prompt: ${pushed.join(', ')}` : '- Chưa có harness_trace.referenced_files cho lượt này.');
  }

  // Workflow instructions
  lines.push('');
  lines.push('## Yêu cầu chẩn đoán & Quy trình sửa (team_git.sh)');
  lines.push('1. Chỉ ra nguyên nhân gốc rễ làm mất điểm / phát sinh lỗi (prompt/skill, plugin/toolkit hay hạ tầng), đối chiếu đúng các tệp harness liệt kê ở trên.');
  lines.push('2. Thiết kế bản sửa tổng quát cho cả họ bài cùng loại — tuyệt đối KHÔNG hard-code theo tên bài dev, KHÔNG rẽ nhánh theo task ID, KHÔNG đọc dữ liệu chấm điểm.');
  lines.push('3. Thực hiện theo đúng quy trình chuẩn của đội:');
  lines.push(`   edit source skills/prompts/plugins -> bash tools/team_git.sh commit "<mô tả ngắn>" -> bash tools/run_task.sh ${task}`);
  lines.push('4. Kiểm tra Anti-AGY vẫn PASS CLEAN sau khi sửa.');

  return lines.join('\n');
}

/**
 * Normalize & pair deliverables from Run A and Run B for Tab 1 file-to-file visual diff.
 * Fails open to final_message.md whenever a side has no deliverables.
 */
export function pairDeliverables(filesA, filesB, fallbackFinalA = '', fallbackFinalB = '') {
  const norm = (list) => (Array.isArray(list) ? list : [])
    .filter((f) => f && typeof f.name === 'string' && f.name.trim())
    .map((f) => ({
      name: String(f.name).trim(),
      kind: String(f.kind || 'text'),
      size: isNum(f.size) ? f.size : String(f.text ?? '').length,
      is_preview: Boolean(f.is_preview),
      text: typeof f.text === 'string' ? f.text : '',
    }));

  const A = norm(filesA);
  const B = norm(filesB);
  const finA = String(fallbackFinalA ?? '');
  const finB = String(fallbackFinalB ?? '');

  if (!A.length && finA.trim()) A.push({ name: 'final_message.md', kind: 'md', size: finA.length, is_preview: false, text: finA });
  if (!B.length && finB.trim()) B.push({ name: 'final_message.md', kind: 'md', size: finB.length, is_preview: false, text: finB });

  // If one side fell back to final_message.md and the other has a final_message too, include it so both sides match.
  const hasFinalA = A.some((f) => f.name === 'final_message.md');
  const hasFinalB = B.some((f) => f.name === 'final_message.md');
  if (hasFinalB && !hasFinalA && finA.trim()) A.push({ name: 'final_message.md', kind: 'md', size: finA.length, is_preview: false, text: finA });
  if (hasFinalA && !hasFinalB && finB.trim()) B.push({ name: 'final_message.md', kind: 'md', size: finB.length, is_preview: false, text: finB });

  const mapB = new Map(B.map((f) => [f.name, f]));
  const out = [];

  for (const a of A) {
    const b = mapB.get(a.name) || null;
    if (b) mapB.delete(a.name);
    if (!b) {
      out.push({ name: a.name, status: 'onlyA', a, b: null, diff: null, stats: null, truncated: false });
      continue;
    }
    const noText = !a.text && !b.text && (a.size > 0 || b.size > 0);
    if (noText) {
      out.push({ name: a.name, status: a.size === b.size ? 'same' : 'changed', a, b, diff: null, stats: null, truncated: false });
      continue;
    }
    const diff = diffLines(a.text.split(/\r?\n/), b.text.split(/\r?\n/));
    out.push({
      name: a.name,
      status: diff.stats.changed > 0 ? 'changed' : 'same',
      a,
      b,
      diff,
      stats: diff.stats,
      truncated: diff.truncated,
    });
  }

  for (const b of mapB.values()) {
    out.push({ name: b.name, status: 'onlyB', a: null, b, diff: null, stats: null, truncated: false });
  }
  return out;
}

// ---------- Data caches & runtime state ----------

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

const DELIV_CACHE = new Map();
function fetchDeliverables(runSummary) {
  if (runSummary?.uploaded?.source !== 'ple-runs' || !runSummary?.task || !runSummary?.uploaded?.name) {
    return Promise.resolve([]);
  }
  const task = runSummary.task;
  const folder = runSummary.uploaded.name;
  const key = `${task}/${folder}`;
  if (!DELIV_CACHE.has(key)) {
    const p = api(`/api/ple-run-deliverables?task=${encodeURIComponent(task)}&folder=${encodeURIComponent(folder)}`)
      .then((res) => (Array.isArray(res?.files) ? res.files : []))
      .catch(() => []);
    DELIV_CACHE.set(key, p);
  }
  return DELIV_CACHE.get(key);
}

function ensureInsightsCss() {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.querySelector('link[href="/insights.css"], link[href="./insights.css"]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = '/insights.css';
  document.head.appendChild(link);
}

const ST = {
  task: '',          // default: latest run's task; '__all__' allows cross-task comparison
  runA: '',
  runB: '',
  mode: 'log',       // 'log' | 'code'
  branch: '',        // '' | 'main' | 'chau' | ...
  activeRun: '',
  snapSide: 'A',
  wfTrace: '',
  wfIdx: null,
  wfOnlyErr: false,
  delivKey: '',
  delivFile: '',
  delivOnlyDiff: true,
};

let mountSeq = 0;

const runLabel = (r, showTask = false) => `${showTask ? `${r.task} · ` : ''}${when(r.started)} · ${who(r.uploaded?.by || 'hoc')}${r.harness_commit ? ` @ ${r.harness_commit.slice(0, 7)}` : ''} · ${isNum(r.score) ? dec(r.score) : '—'}`;
const here = () => typeof location !== 'undefined' && /^#\/harness\b/.test(location.hash || '') && new URLSearchParams((location.hash || '').split('?')[1] || '').get('tab') === 'run-insights';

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
  ensureInsightsCss();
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

// ---------- Interactive Step Waterfall Renderer (Single-Run Deep Dive) ----------

function stepInspectorHtml(timeline, idx) {
  const s = timeline[idx];
  if (!s) {
    return h`<div class="ri-insp"><p class="small muted">Bấm vào một bước trên thanh waterfall để xem lệnh, mã thoát và suy luận.</p></div>`;
  }
  const cls = classifyStep(s);
  const meta = STEP_META[cls] || STEP_META.ok;
  const exitText = s.exit !== null && s.exit !== undefined && s.exit !== '' ? `exit ${s.exit}` : '';
  const stateLabel = `${s.state || 'DONE'}${exitText ? ` · ${exitText}` : ''}`;
  const flags = Array.isArray(s.flags) ? s.flags : [];

  return h`<div class="ri-insp" aria-live="polite">
    <div class="ri-insp-head">
      <div class="ri-insp-meta">
        <span class="ri-insp-idx">#${s.i ?? idx + 1}</span>
        <span class="ri-insp-time">${formatStepTime(s.t)}</span>
        <span class="chip mono">${s.tool || s.kind || '—'}</span>
        <span class="ri-wf-stat is-${cls}"><span class="ri-wf-dot" aria-hidden="true"></span>${meta.label}</span>
        <span class="chip ${cls === 'err' ? 'out-miss' : 'out-ok'}">${stateLabel}</span>
        ${isNum(s.secs) && s.secs > 0 ? h`<span class="small muted">${s.secs}s</span>` : ''}
      </div>
      <div class="ri-insp-nav">
        <button type="button" class="btn sm" data-wf-step-nav="${idx - 1}" ${idx <= 0 ? 'disabled' : ''} aria-label="Bước trước">‹ Trước</button>
        <button type="button" class="btn sm" data-wf-step-nav="${idx + 1}" ${idx >= timeline.length - 1 ? 'disabled' : ''} aria-label="Bước tiếp theo">Sau ›</button>
      </div>
    </div>
    ${s.vi ? h`<div><span class="ri-insp-lbl">Diễn giải</span><p class="ri-insp-vi">${s.vi}</p></div>` : ''}
    <div>
      <span class="ri-insp-lbl">Lệnh / Đích tác động (what)</span>
      <pre class="mono ri-insp-pre">${s.what || '—'}</pre>
    </div>
    ${s.think ? h`<div class="ri-insp-think"><span class="ri-insp-lbl">Suy luận (think)</span><span>${s.think}</span></div>` : ''}
    ${flags.length ? h`<div class="row" style="gap:6px"><span class="ri-insp-lbl">Cờ gắn vào bước:</span>${flags.map((f) => h`<span class="chip mono">${f}</span>`)}</div>` : ''}
    ${s.out ? h`<details class="small"><summary>Kết quả đầu ra (stdout/stderr)</summary><pre class="mono ri-insp-pre" style="margin-top:6px">${s.out}</pre></details>` : ''}
  </div>`;
}

function renderWaterfall(container, timeline) {
  if (!container?.isConnected) return;
  const list = Array.isArray(timeline) ? timeline : [];
  if (!list.length) {
    container.innerHTML = h`<p class="small muted">Lượt này chưa có dữ liệu timeline từng bước.</p>`.s;
    return;
  }
  const sum = summarizeSteps(list);
  const shown = [];
  for (let idx = 0; idx < list.length; idx++) {
    const cls = classifyStep(list[idx]);
    if (ST.wfOnlyErr && cls !== 'err') continue;
    shown.push({ idx, s: list[idx], cls });
  }

  if (ST.wfIdx != null && (ST.wfIdx < 0 || ST.wfIdx >= list.length)) ST.wfIdx = null;
  if (ST.wfOnlyErr && ST.wfIdx != null && classifyStep(list[ST.wfIdx]) !== 'err') {
    ST.wfIdx = sum.firstErrIdx >= 0 ? sum.firstErrIdx : null;
  }

  container.innerHTML = h`<section class="ri-wf" aria-label="Biểu đồ waterfall từng bước chạy">
    <div class="ri-wf-head">
      <div class="row" style="gap:10px;align-items:center">
        <h3>Step Waterfall (${sum.total} bước)</h3>
        <div class="ri-wf-counters" aria-label="Thống kê phân loại bước">
          <span class="ri-wf-stat is-ok"><span class="ri-wf-dot" aria-hidden="true"></span>OK ${sum.ok}</span>
          <span class="ri-wf-stat is-err"><span class="ri-wf-dot" aria-hidden="true"></span>Lỗi ${sum.err}</span>
          <span class="ri-wf-stat is-skill"><span class="ri-wf-dot" aria-hidden="true"></span>Skill ${sum.skill}</span>
          <span class="ri-wf-stat is-toolkit"><span class="ri-wf-dot" aria-hidden="true"></span>Toolkit/Plugin ${sum.toolkit}</span>
        </div>
      </div>
      <div class="ri-wf-controls" role="toolbar" aria-label="Bộ lọc waterfall">
        <button type="button" class="btn sm ri-wf-toggle" data-wf-only-err aria-pressed="${ST.wfOnlyErr}">Chỉ bước lỗi</button>
        <button type="button" class="btn sm" data-wf-first-err ${sum.firstErrIdx < 0 ? 'disabled' : ''}>Bước lỗi đầu tiên</button>
      </div>
    </div>
    ${shown.length ? h`<div class="ri-wf-track" role="group" aria-label="Thanh từng bước chạy">
      ${shown.map(({ idx, s, cls }) => {
        const meta = STEP_META[cls] || STEP_META.ok;
        const tip = `#${s.i ?? idx + 1} · ${formatStepTime(s.t)} · ${s.tool || s.kind || 'step'} · ${s.state || 'DONE'}${s.exit != null ? ` (exit ${s.exit})` : ''} — ${String(s.what || '').slice(0, 90)}`;
        return h`<button type="button" class="ri-wf-step ri-wf-${cls}" data-wf-idx="${idx}" aria-pressed="${ST.wfIdx === idx}" title="${tip}">
          <span>#${s.i ?? idx + 1}</span>
          <span class="ri-wf-step-tag" aria-hidden="true">${meta.tag}</span>
        </button>`;
      })}
    </div>` : h`<p class="small muted">Không có bước lỗi nào trong lượt chạy này.</p>`}
    ${ST.wfIdx != null ? stepInspectorHtml(list, ST.wfIdx) : h`<p class="small muted">Bấm vào một ô bước bất kỳ ở trên để soi chi tiết lệnh, mã thoát và suy luận.</p>`}
  </section>`.s;
}

// ---------- Deliverable File-to-File Diff Renderer (Tab 1) ----------

const DELIV_STATUS = { changed: 'khác', same: 'giống', onlyA: 'chỉ A', onlyB: 'chỉ B' };

function renderDeliverablePairHtml(pair, A, B) {
  if (!pair) return h`<div class="ri-deliv-empty">Không có tệp bài nộp hay lời đáp cuối để so sánh.</div>`;
  if (!pair.a || !pair.b) {
    const side = pair.a ? 'A' : 'B';
    const file = pair.a || pair.b;
    const lines = file.text ? file.text.split(/\r?\n/) : [];
    return h`<div class="ri-deliv-box">
      <div class="ri-deliv-bar">
        <span><b class="mono">${pair.name}</b> · chỉ có ở Lượt ${side} (${when((pair.a ? A : B).started)})${file.is_preview ? ' · bản preview văn bản' : ''}</span>
        <span class="muted">${int(file.size)} byte</span>
      </div>
      ${lines.length ? h`<div class="ri-deliv-scroll"><table class="so-t so-one"><tbody>
        ${lines.slice(0, 120).map((l, idx) => h`<tr><td class="so-n">${idx + 1}</td><td>${l}</td></tr>`)}
      </tbody></table></div>${lines.length > 120 ? h`<p class="small muted" style="padding:6px 10px">Hiển thị 120/${lines.length} dòng đầu.</p>` : ''}`
        : h`<div class="ri-deliv-empty">Tệp nhị phân hoặc chưa trích xuất được văn bản preview.</div>`}
    </div>`;
  }
  if (!pair.diff) {
    return h`<div class="ri-deliv-box">
      <div class="ri-deliv-bar"><b class="mono">${pair.name}</b><span class="muted">A ${int(pair.a.size)} byte · B ${int(pair.b.size)} byte</span></div>
      <div class="ri-deliv-empty">Tệp này không có bản văn bản preview để so từng dòng (${pair.status === 'same' ? 'cùng dung lượng' : 'khác dung lượng'}).</div>
    </div>`;
  }

  const d = pair.diff;
  const rows = ST.delivOnlyDiff ? foldSame(d.rows) : d.rows;
  const cell = (r, side) => {
    if (r.op === 'mod') {
      const s = changedSpan(r.a, r.b);
      const kept = s.pre.length + s.post.length;
      if (kept < 0.3 * Math.max(r.a.length, r.b.length)) return side === 'a' ? r.a : r.b;
      return side === 'a' ? h`${s.pre}<span class="so-x">${s.a}</span>${s.post}` : h`${s.pre}<span class="so-y">${s.b}</span>${s.post}`;
    }
    return side === 'a' ? r.a ?? '' : r.b ?? '';
  };
  const signA = (r) => (r.op === 'del' ? '−' : r.op === 'mod' ? '~' : '');
  const signB = (r) => (r.op === 'add' ? '+' : r.op === 'mod' ? '~' : '');

  return h`<div class="ri-deliv-box">
    <div class="ri-deliv-bar">
      <span><b class="mono">${pair.name}</b>${pair.a.is_preview || pair.b.is_preview ? ' · bản preview văn bản' : ''}</span>
      <span class="muted">${d.stats.changed
        ? h`<span class="ghd-add-t">+${d.stats.add}</span> / <span class="ghd-del-t">−${d.stats.del}</span> · ~${d.stats.mod} dòng đổi`
        : 'Giống nhau từng dòng'} · A ${d.stats.aLines} dòng, B ${d.stats.bLines} dòng${d.truncated ? ' (600 dòng đầu)' : ''}</span>
    </div>
    ${d.stats.changed || !ST.delivOnlyDiff ? h`<div class="so-tw ri-deliv-scroll"><table class="so-t">
      <thead><tr><th class="so-n">#</th><th>Lượt A · ${when(A.started)}</th><th class="so-n">#</th><th>Lượt B · ${when(B.started)}</th></tr></thead>
      <tbody>${rows.map((r) => (r.op === 'skip'
        ? h`<tr class="so-skip"><td colspan="4">… ${r.n} dòng giống nhau …</td></tr>`
        : h`<tr class="so-${r.op}"><td class="so-n">${r.ia ?? ''}${signA(r) ? h`<span class="so-sign">${signA(r)}</span>` : ''}</td><td class="so-a">${r.ia ? cell(r, 'a') : ''}</td>
            <td class="so-n">${r.ib ?? ''}${signB(r) ? h`<span class="so-sign">${signB(r)}</span>` : ''}</td><td class="so-b">${r.ib ? cell(r, 'b') : ''}</td></tr>`))}</tbody>
    </table></div>` : h`<div class="ri-deliv-empty">Hai tệp giống nhau hoàn toàn từng dòng. Bỏ chọn "Chỉ hiện chỗ khác" để xem toàn văn.</div>`}
  </div>`;
}

function mountDeliverablesDiff(container, pairs, A, B) {
  if (!container?.isConnected) return;
  const key = `${A.trace}|${B.trace}`;
  if (ST.delivKey !== key) {
    ST.delivKey = key;
    const first = pairs.find((p) => p.status === 'changed' && p.diff) || pairs.find((p) => p.status !== 'same') || pairs[0];
    ST.delivFile = first?.name || '';
  }

  const paint = () => {
    if (!container.isConnected) return;
    if (!pairs.length) {
      container.innerHTML = h`<div class="ri-deliv-head"><h3>So sánh bài nộp (Deliverables · tệp đối tệp)</h3></div>
        <p class="small muted">Cả hai lượt đều chưa có tệp bài nộp (deliverables) hoặc lời đáp cuối để đối chiếu.</p>`.s;
      return;
    }
    const active = pairs.find((p) => p.name === ST.delivFile) || pairs[0];
    ST.delivFile = active.name;
    const diffCount = pairs.filter((p) => p.status !== 'same').length;

    container.innerHTML = h`<div class="ri-deliv-head">
      <div class="row" style="gap:8px;align-items:center">
        <h3>So sánh bài nộp (Deliverables · tệp đối tệp)</h3>
        <span class="chip">${diffCount ? `${diffCount}/${pairs.length} tệp khác` : `${pairs.length} tệp giống nhau`}</span>
      </div>
      <label class="wv-check small"><input type="checkbox" data-ri-deliv-only ${ST.delivOnlyDiff ? 'checked' : ''}> Chỉ hiện chỗ khác</label>
    </div>
    <div class="ri-deliv-files" role="group" aria-label="Chọn tệp bài nộp để so sánh">
      ${pairs.map((p) => h`<button type="button" class="ri-deliv-file" data-ri-deliv-file="${p.name}" aria-pressed="${p.name === active.name}">
        <span class="mono">${p.name}</span>
        <span class="ri-deliv-st st-${p.status}">${DELIV_STATUS[p.status] || p.status}${p.stats?.changed ? ` · ${p.stats.changed} dòng` : ''}</span>
      </button>`)}
    </div>
    ${renderDeliverablePairHtml(active, A, B)}`.s;
  };

  paint();
  container.onclick = (e) => {
    const btn = e.target.closest('[data-ri-deliv-file]');
    if (!btn) return;
    ST.delivFile = btn.dataset.riDelivFile;
    paint();
  };
  container.onchange = (e) => {
    if (e.target.matches('[data-ri-deliv-only]')) {
      ST.delivOnlyDiff = e.target.checked;
      paint();
    }
  };
}

// ---------- Copy button feedback helper ----------

const copyTimers = new WeakMap();
let lastCopyAnnouncement = '';
async function handleCopyFixPrompt(btn, promptText, toastMsg) {
  await copy(promptText, toastMsg);
  if (!btn?.isConnected) return;
  clearTimeout(copyTimers.get(btn));
  btn.dataset.copied = 'true';
  const statusEl = btn.parentElement?.querySelector('.ri-copy-status');
  if (statusEl) {
    let msg = 'Đã chép prompt sửa lỗi';
    if (msg === lastCopyAnnouncement) msg += '\u00A0';
    lastCopyAnnouncement = msg;
    statusEl.textContent = msg;
  }
  copyTimers.set(btn, setTimeout(() => {
    if (btn.isConnected) delete btn.dataset.copied;
    if (statusEl?.isConnected) statusEl.textContent = '';
  }, 2400));
}

// ---------- Main async workbench mounter ----------

async function mountWorkbench(A, B, active, taskDisc = '') {
  const seq = ++mountSeq;
  const cmpBox = document.getElementById('ri-compare-body');
  const detBox = document.getElementById('ri-detail-body');
  if (!cmpBox || !detBox) return;

  const [da, db, dAct] = await Promise.all([
    fetchRun(A.trace).catch(() => null),
    ST.branch ? Promise.resolve(null) : fetchRun(B.trace).catch(() => null),
    active.trace === A.trace ? null : active.trace === B.trace ? null : fetchRun(active.trace).catch(() => null),
  ]);
  if (seq !== mountSeq) return;
  const fullAct = active.trace === A.trace ? da : active.trace === B.trace ? db : dAct;

  // 1. Render Compare section
  if (cmpBox.isConnected) {
    if (ST.mode === 'log' && !ST.branch) {
      if (A.trace === B.trace) {
        cmpBox.innerHTML = h`<p class="small muted">Bài <span class="mono">${A.task}</span> hiện mới có 1 lượt chạy. Hãy chạy thêm lượt thứ 2 để so điểm/log, hoặc chuyển sang <b>2 · So sánh harness &amp; code</b> và chọn một nhánh GitHub (vd: <span class="mono">origin/main</span> hoặc <span class="mono">origin/hoc</span>) để so diff code.</p>`.s;
        cmpBox.onclick = null;
      } else {
        const L = diffRunLogs(da, db);
        const sd = isNum(A.score) && isNum(B.score) ? B.score - A.score : null;
        const cd = isNum(A.uploaded?.cost_usd) && isNum(B.uploaded?.cost_usd) ? B.uploaded.cost_usd - A.uploaded.cost_usd : null;
        const md = isNum(A.minutes) && isNum(B.minutes) ? B.minutes - A.minutes : null;
        const T = [['steps', 'Bước'], ['minutes', 'Phút'], ['tokens', 'Token'], ['errors', 'Bước lỗi'], ['flags', 'Cờ lỗi']];
        const topTools = L.tools.slice(0, 12);
        const mergedA = { ...A, ...(da || {}) };
        const mergedB = { ...B, ...(db || {}) };

        cmpBox.innerHTML = h`<div class="stack">
          <div class="ri-action-bar">
            <div class="ri-action-meta small muted">
              <span>So sánh <b class="mono">${A.harness_commit ? A.harness_commit.slice(0, 7) : 'A'}</b> → <b class="mono">${B.harness_commit ? B.harness_commit.slice(0, 7) : 'B'}</b></span>
              ${sd != null ? h`<span class="chip ${sd > 0 ? 'out-ok' : sd < 0 ? 'out-miss' : ''}">Δ điểm ${signed(sd, (x) => dec(x))}</span>` : ''}
            </div>
            <div class="ri-action-cta">
              <span class="ri-copy-status small" role="status"></span>
              <button type="button" class="btn sm primary ri-fix-btn" data-ri-copy-cmp>Chép prompt sửa lỗi cho AI</button>
            </div>
          </div>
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
          <section class="ri-deliv" id="ri-deliv-diff"><p class="small muted" role="status">Đang tải tệp bài nộp (deliverables) của 2 lượt…</p></section>
        </div>`.s;

        cmpBox.onclick = (e) => {
          const btn = e.target.closest('[data-ri-copy-cmp]');
          if (btn) {
            const prompt = buildFixPrompt(mergedA, mergedB);
            handleCopyFixPrompt(btn, prompt, 'Đã chép prompt chẩn đoán so sánh A → B. Dán vào AI để sửa harness.');
          }
        };

        // Load deliverables for A and B in parallel (fail-open to final_message.md)
        const delivBox = document.getElementById('ri-deliv-diff');
        if (delivBox) {
          Promise.all([fetchDeliverables(A), fetchDeliverables(B)]).then(([filesA, filesB]) => {
            if (seq !== mountSeq || !delivBox.isConnected) return;
            const pairs = pairDeliverables(filesA, filesB, da?.final_message || '', db?.final_message || '');
            mountDeliverablesDiff(delivBox, pairs, A, B);
          });
        }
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
            if (seq !== mountSeq) return;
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
      detBox.onclick = null;
      return;
    }
    const mergedAct = { ...active, ...fullAct };
    const u = fullAct.usage || {};
    const ht = fullAct.harness_trace || {};
    const aa = fullAct.api_audit || {};
    const timeline = Array.isArray(fullAct.timeline) ? fullAct.timeline : [];
    const tools = Object.entries(fullAct.tool_calls && typeof fullAct.tool_calls === 'object' ? fullAct.tool_calls : {}).sort((a, b) => b[1] - a[1]);
    const maxTool = tools[0]?.[1] || 1;
    const cachePct = u.input_tokens ? (100 * (u.cache_read_tokens || 0)) / u.input_tokens : null;

    if (ST.wfTrace !== active.trace) {
      ST.wfTrace = active.trace;
      ST.wfOnlyErr = false;
      const sum = summarizeSteps(timeline);
      ST.wfIdx = sum.firstErrIdx >= 0 ? sum.firstErrIdx : (timeline.length ? 0 : null);
    }

    detBox.innerHTML = h`<div class="stack">
      <div class="ri-action-bar">
        <div class="ri-action-meta small muted">
          <span class="mono">${active.trace}</span>
          <span>· nhánh <b class="mono">${runBranchOf(mergedAct)}</b> @ <b class="mono">${runCommitOf(mergedAct)}</b></span>
        </div>
        <div class="ri-action-cta">
          <span class="ri-copy-status small" role="status"></span>
          <button type="button" class="btn sm primary ri-fix-btn" data-ri-copy-single>Chép prompt sửa lỗi cho AI</button>
        </div>
      </div>
      <div class="dz-so-cards">
        <div class="card dz-so-card"><span class="dz-so-k">Điểm &amp; Trạng thái</span><p class="dz-so-v">${scoreHtml(fullAct.score, active.valid)}</p><p class="small muted">${fullAct.ended || '—'} · ${fullAct.judge_model || 'checks'}</p></div>
        <div class="card dz-so-card"><span class="dz-so-k">Chi phí &amp; Thời gian</span><p class="dz-so-v">${isNum(fullAct.cost_usd) ? `$${dec(fullAct.cost_usd, 2)}` : '—'}</p><p class="small muted">${dec(fullAct.minutes_used, 1)} phút · ${timeline.length} bước</p></div>
        <div class="card dz-so-card"><span class="dz-so-k">Token &amp; Cache</span><p class="dz-so-v">${int(u.total_tokens)}</p><p class="small muted">Cache ${cachePct != null ? `${dec(cachePct, 1)}%` : '—'} · Thoughts ${int(u.thinking_tokens)}</p></div>
        <div class="card dz-so-card"><span class="dz-so-k">API &amp; Anti-AGY</span><p class="dz-so-v">${aa.clean_no_agy === true ? h`<span class="tag-ok">PASS CLEAN</span>` : aa.clean_no_agy === false ? h`<span class="tag-bad">AGY LEAK</span>` : '—'}</p><p class="small muted">${aa.model || fullAct.model || '—'} · ${aa.total_api_calls ?? '—'} API calls</p></div>
      </div>
      <div id="ri-waterfall"></div>
      ${ht.referenced_files?.length ? h`<details class="hz-diff" open><summary><b>Tệp harness thực sự được dùng (Ground-Truth Trace · ${ht.referenced_files.length} tệp)</b></summary>
        <p class="small muted">Skills đẩy vào prompt: <span class="mono">${(ht.skills_pushed || []).join(', ') || '—'}</span> · Toolkit: <span class="mono">${(ht.toolkit_called || []).join(', ') || '—'}</span></p>
        <ul class="small mono">${ht.referenced_files.map((f) => h`<li>${f}</li>`)}</ul></details>` : ''}
      ${tools.length ? h`<h3>Tần suất gọi công cụ</h3><div class="stack" style="gap:4px">${tools.map(([name, cnt]) => h`
        <div class="row" style="gap:8px;align-items:center">
          <span class="mono small" style="width:130px;flex:0 0 auto">${name}</span>
          <div class="ri-tool-bar-bg"><div class="ri-tool-bar-fill" style="width:${Math.round((100 * cnt) / maxTool)}%"></div></div>
          <span class="small num" style="width:36px;text-align:right">${cnt}</span>
        </div>`)}</div>` : ''}
      ${(fullAct.flags || []).length ? h`<h3>Cờ sự cố (${fullAct.flags.length})</h3><ul class="small">${fullAct.flags.map((fl) => h`<li><span class="mono">${fl.id}</span> · <b>${fl.title}</b> ${fl.excerpt ? h`<span class="muted">— ${fl.excerpt}</span>` : ''}</li>`)}</ul>` : ''}
    </div>`.s;

    const wfHost = document.getElementById('ri-waterfall');
    renderWaterfall(wfHost, timeline);

    detBox.onclick = (e) => {
      const copyBtn = e.target.closest('[data-ri-copy-single]');
      if (copyBtn) {
        const prompt = buildFixPrompt(mergedAct, null);
        handleCopyFixPrompt(copyBtn, prompt, 'Đã chép prompt sửa lỗi cho AI.');
        return;
      }
      const stepBtn = e.target.closest('[data-wf-idx]');
      if (stepBtn) {
        ST.wfIdx = Number(stepBtn.dataset.wfIdx);
        renderWaterfall(wfHost, timeline);
        return;
      }
      const navBtn = e.target.closest('[data-wf-step-nav]');
      if (navBtn && !navBtn.disabled) {
        const nextIdx = Number(navBtn.dataset.wfStepNav);
        if (nextIdx >= 0 && nextIdx < timeline.length) {
          ST.wfIdx = nextIdx;
          if (ST.wfOnlyErr && classifyStep(timeline[nextIdx]) !== 'err') ST.wfOnlyErr = false;
          renderWaterfall(wfHost, timeline);
          wfHost?.querySelector(`[data-wf-idx="${nextIdx}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
        }
        return;
      }
      if (e.target.closest('[data-wf-only-err]')) {
        ST.wfOnlyErr = !ST.wfOnlyErr;
        renderWaterfall(wfHost, timeline);
        return;
      }
      if (e.target.closest('[data-wf-first-err]')) {
        const sum = summarizeSteps(timeline);
        if (sum.firstErrIdx >= 0) {
          ST.wfIdx = sum.firstErrIdx;
          renderWaterfall(wfHost, timeline);
          wfHost?.querySelector(`[data-wf-idx="${sum.firstErrIdx}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
        }
      }
    };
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

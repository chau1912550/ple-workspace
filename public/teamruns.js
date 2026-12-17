// The pure rules of the scoreboard's team runs (scoreboard.js) and of "So sánh phiên bản" (compare.js): no DOM, no
// import, no HTTP, so tests/scoreboard.test.mjs imports this file as it is.
// The site shows only runs made with the team's Hermes harness (Châu, 2026-12-16): one rule, the harness name has
// "hermes" in it. Runs on the Antigravity plan (agy, agy-v3, agy-harness…) are not listed, counted or offered.

export const isHermes = (harness) => /hermes/i.test(String(harness ?? ''));
export const DISCS = ['E', 'M', 'C', 'S'];
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const time = (s) => Date.parse(String(s ?? '').trim().replace(' ', 'T'));
// Two records are the same run when they are of the same task and either name the same trace or started within six
// minutes of each other (the server's matchScore uses the same window between a log and its summary.json).
const NEAR = 6 * 60e3;
export function sameRun(a, b) {
  if (!a || !b || !a.task || a.task !== b.task) return false;
  if (a.trace && (a.trace === b.trace || a.trace === b.run)) return true;
  const d = Math.abs(time(a.started) - time(b.started));
  return Number.isFinite(d) && d < NEAR;
}

// A run a member uploaded (an S.d.runs line with `uploaded`, built by runsNotes() in server.mjs) in the shape of a
// row of the metrics file (lib/backend.mjs runMetrics), plus who uploaded it. A number the package did not carry is null.
export function uploadRow(r) {
  const u = r.uploaded || {};
  return {
    task: String(r.task ?? ''), run: String(r.trace ?? ''), trace: String(r.trace ?? ''), harness: String(r.harness || u.harness || ''),
    route: u.route === 'api' ? 'api' : '', model: String(r.model ?? ''), effort: String(r.effort ?? ''), started: String(r.started ?? ''),
    status: String(r.status ?? ''), minutes: num(r.minutes), model_min: null, model_calls: num(u.model_calls), tool_calls: num(u.tool_calls ?? r.steps),
    prompt_mtok: null, cache_share: null, out_ktok: null, think_ktok: null, usd: num(u.cost_usd), usd_is_estimate: false, final_chars: num(u.final_chars),
    score: num(r.score), measured: typeof u.measured === 'boolean' ? u.measured : r.valid !== false,
    upload: { by: String(u.by ?? ''), at: String(u.at ?? ''), trace: String(r.trace ?? '') }, src: 'upload',
  };
}

// The rows of "Lượt của đội": the Hermes runs of the metrics file and the Hermes runs members uploaded, one row per run,
// newest first. A run that is in both keeps the metrics row (it has the cost columns), takes the numbers only the
// package had, and carries the upload so its uploader still sees who sent it and can delete it.
export function mergeRuns(metricRuns = [], stateRuns = []) {
  const rows = (Array.isArray(metricRuns) ? metricRuns : []).filter((x) => x && isHermes(x.harness)).map((x) => ({ ...x, upload: null, src: 'metrics' }));
  for (const r of Array.isArray(stateRuns) ? stateRuns : []) {
    if (!r?.uploaded) continue;
    const u = uploadRow(r);
    if (!isHermes(u.harness)) continue;
    const twin = rows.find((x) => x.src === 'metrics' && !x.upload && sameRun(u, x));
    if (!twin) { rows.push(u); continue; }
    for (const [k, v] of Object.entries(u)) if ((twin[k] === null || twin[k] === undefined || twin[k] === '') && v !== null && v !== '') twin[k] = v;
    Object.assign(twin, { upload: u.upload, trace: u.trace, src: 'both' });
  }
  return rows.sort((a, b) => String(b.started).localeCompare(String(a.started)) || String(b.run).localeCompare(String(a.run)));
}

// A score that counts: a number, and not from a run the package itself says was not measured.
const counts = (r) => num(r.score) !== null && r.measured !== false;
// One block per task: its runs newest first, how many, and the best score. Blocks of the most recently run task first.
// `disc` is a discipline key or 'all'; `q` keeps the tasks whose name holds it (any case).
export function groupRuns(rows, tasks = [], { disc = 'all', q = '' } = {}) {
  const discOf = new Map((tasks || []).map((t) => [t.id, t.disc]));
  const needle = String(q || '').trim().toLowerCase();
  const by = new Map();
  for (const r of rows || []) { if (!by.has(r.task)) by.set(r.task, []); by.get(r.task).push(r); }
  return [...by].map(([task, runs]) => {
    runs.sort((a, b) => String(b.started).localeCompare(String(a.started)));
    const scored = runs.filter(counts).map((r) => r.score);
    return { task, disc: discOf.get(task) || '', runs, n: runs.length, best: scored.length ? Math.max(...scored) : null, last: String(runs[0]?.started ?? '') };
  }).filter((g) => (disc === 'all' || g.disc === disc) && (!needle || g.task.toLowerCase().includes(needle)))
    .sort((a, b) => b.last.localeCompare(a.last) || a.task.localeCompare(b.task));
}
// How many tasks with runs each discipline pill stands for ('all' included).
export function discCounts(rows, tasks = []) {
  const groups = groupRuns(rows, tasks);
  return Object.fromEntries([['all', groups.length], ...DISCS.map((d) => [d, groups.filter((g) => g.disc === d).length])]);
}

// ---------- So sánh phiên bản ----------
// A milestone is a Hermes harness label with at least one measured (valid) score, newest first.
export function milestones(scores = []) {
  const by = {};
  for (const s of scores) {
    if (!s?.valid || !isHermes(s.harness)) continue;
    const m = (by[s.harness] ||= { key: s.harness, tasks: new Set(), last: '', runs: 0 });
    m.tasks.add(s.task); m.runs++; if (String(s.date) > m.last) m.last = String(s.date);
  }
  return Object.values(by).sort((a, b) => b.last.localeCompare(a.last) || a.key.localeCompare(b.key));
}
// The newest milestone on the right; on the left the one that shares the most tasks with it.
export function defaultPair(ms) {
  const right = ms[0]?.key || '';
  const paired = (a, b) => [...(ms.find((m) => m.key === a)?.tasks || [])].filter((t) => ms.find((m) => m.key === b)?.tasks.has(t)).length;
  const left = ms.slice(1).sort((a, b) => paired(b.key, right) - paired(a.key, right))[0]?.key || right;
  return { left, right };
}
// A run whose harness crashed (status "harness: …") is measured with score 0: a machine failure, not a knowledge change.
export const crashed = (s) => /^harness/i.test(String(s.status || ''));
// The score of one task under one milestone by the chosen rule. `scores` are newest first (server.mjs scores()).
export function pickScore(scores, task, harness, rule, noCrash) {
  const list = scores.filter((s) => s.valid && s.task === task && s.harness === harness && typeof s.score === 'number' && !(noCrash && crashed(s)));
  if (!list.length) return null;
  if (rule === 'best') { const b = list.reduce((x, y) => (y.score > x.score ? y : x)); return { score: b.score, n: list.length, judges: new Set([b.judge]), crash: crashed(b) ? 1 : 0 }; }
  if (rule === 'mean') return { score: list.reduce((s, x) => s + x.score, 0) / list.length, n: list.length, judges: new Set(list.map((x) => x.judge)), crash: list.filter(crashed).length };
  return { score: list[0].score, n: list.length, judges: new Set([list[0].judge]), crash: crashed(list[0]) ? 1 : 0 };
}
export const EPS = 0.0005;
// Numbers the Vietnamese way: decimal comma; a signed difference with a real minus sign.
export const dec3 = (x) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(3).replace('.', ',') : '—');
export const signed = (d) => (Math.abs(d) < EPS ? '±0,000' : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(3).replace('.', ',')}`);
// The one sentence above the comparison table. rows: [{ disc, L, R }] with L and R null or { score }; names: disc key →
// name. With `byDisc` the sentence ends with each discipline that has a pair.
export function compareSentence(rows, names = {}, byDisc = true) {
  const paired = rows.filter((r) => r.L && r.R);
  if (!paired.length) return 'Chưa có bài nào có điểm ở cả hai mốc.';
  const mean = (list, side) => list.reduce((s, r) => s + r[side].score, 0) / list.length;
  const L = mean(paired, 'L'); const R = mean(paired, 'R');
  const up = paired.filter((r) => r.R.score - r.L.score > EPS).length;
  const down = paired.filter((r) => r.R.score - r.L.score < -EPS).length;
  const parts = [`Trung bình ${paired.length} bài có cả hai mốc: ${dec3(L)} → ${dec3(R)} (${signed(R - L)})`, `tăng ${up}`, `tụt ${down}`, `giữ ${paired.length - up - down}`];
  if (byDisc) {
    for (const d of DISCS) {
      const list = paired.filter((r) => r.disc === d);
      if (list.length) parts.push(`${names[d] || d} ${list.length} bài ${signed(mean(list, 'R') - mean(list, 'L'))}`);
    }
  }
  return parts.join(' · ');
}

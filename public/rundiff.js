// Two runs of one task side by side (the task dossier, #/bai/<task>?tab=bai-lam&so=<A>,<B>): what changed in the work
// and in how the agent worked. No DOM and no import: the data of GET /api/work/<id> and GET /api/run/<trace> go in,
// plain rows come out, so tests/rundiff.test.mjs runs this file as it is. The page (workdiff.js) draws the rows with
// h`` (escaped).

// ---------- a work's file as lines ----------
const runsText = (runs) => (runs || []).map((r) => (r && r.t != null ? String(r.t) : '')).join('');
const KIND = { pdf: 'PDF', image: 'ảnh', none: 'tệp' };
const colName = (c) => { let s = ''; let n = c + 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
export const cellRef = (row, col) => `${colName(col)}${row + 1}`;
function docLines(v) {
  const out = [];
  for (const b of v.blocks || []) {
    if (b.t === 'table') {
      for (const r of b.rows || []) out.push(`| ${(r.cells || []).map((c) => (c.lines || []).map(runsText).join(' / ')).join(' | ')} |`);
      continue;
    }
    const text = runsText(b.runs);
    if (!text.trim()) continue; // an empty paragraph says nothing; it only shifts the lines
    out.push(b.t === 'h' ? `${'#'.repeat(Math.min(Math.max(Number(b.n) || 1, 1), 6))} ${text}` : b.t === 'li' ? `• ${text}` : text);
  }
  for (const m of v.media || []) out.push(`[hình] ${m.name}`);
  return out;
}
function sheetLines(v) {
  const out = [];
  for (const s of v.sheets || []) {
    out.push(`## ${s.name}`);
    for (const row of s.rows || []) {
      const cells = row.map((c) => String(c ?? ''));
      while (cells.length && !cells[cells.length - 1].trim()) cells.pop();
      out.push(cells.join(' | '));
    }
  }
  return out;
}
// One file of a work (an item of GET /api/work/<id>, or { name, view: { kind: 'md', text } } for the final message) as
// the lines a reader compares: paragraphs and headings of a Word file, table rows as "| a | b |", rows of each sheet,
// the lines of a text. A file the web does not read is one line naming it.
export function flattenWorkItem(item) {
  const v = item?.view || {};
  if (v.kind === 'doc') return docLines(v);
  if (v.kind === 'md' || v.kind === 'text') return String(v.text ?? '').split(/\r?\n/);
  if (v.kind === 'sheets') return sheetLines(v);
  return [`[${KIND[v.kind] || 'tệp'}] ${item?.name ?? ''}${Number.isFinite(item?.bytes) ? ` · ${item.bytes} byte` : ''}`];
}

// ---------- lines ----------
// A line diff (longest common subsequence after the common head and tail are set aside). Rows for two columns:
//   eq   the same line on both sides      del  only in A      add  only in B
//   mod  a line of A that became a line of B (a block of removed lines next to a block of added ones, paired in order)
// ia, ib: line numbers from 1 (null on the side that has none). Each side is cut at maxLines (truncated: true).
export function diffLines(a, b, { maxLines = 600 } = {}) {
  let A = (a || []).map(String); let B = (b || []).map(String); let truncated = false;
  if (A.length > maxLines) { A = A.slice(0, maxLines); truncated = true; }
  if (B.length > maxLines) { B = B.slice(0, maxLines); truncated = true; }
  let head = 0;
  while (head < A.length && head < B.length && A[head] === B[head]) head++;
  let tail = 0;
  while (tail < A.length - head && tail < B.length - head && A[A.length - 1 - tail] === B[B.length - 1 - tail]) tail++;
  const a0 = head; const b0 = head;
  const n = A.length - head - tail; const m = B.length - head - tail;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[a0 + i] === B[b0 + j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const rows = [];
  const row = (op, ia, ib) => rows.push({ op, a: ia == null ? null : A[ia], b: ib == null ? null : B[ib], ia: ia == null ? null : ia + 1, ib: ib == null ? null : ib + 1 });
  for (let k = 0; k < head; k++) row('eq', k, k);
  let dels = []; let adds = [];
  const flush = () => {
    const k = Math.min(dels.length, adds.length);
    for (let x = 0; x < k; x++) row('mod', dels[x], adds[x]);
    for (let x = k; x < dels.length; x++) row('del', dels[x], null);
    for (let x = k; x < adds.length; x++) row('add', null, adds[x]);
    dels = []; adds = [];
  };
  let i = 0; let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && A[a0 + i] === B[b0 + j]) { flush(); row('eq', a0 + i, b0 + j); i++; j++; }
    else if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) { dels.push(a0 + i); i++; }
    else { adds.push(b0 + j); j++; }
  }
  flush();
  for (let k = tail; k > 0; k--) row('eq', A.length - k, B.length - k);
  const stats = { eq: 0, add: 0, del: 0, mod: 0 };
  for (const r of rows) stats[r.op]++;
  return { rows, stats: { ...stats, changed: stats.add + stats.del + stats.mod, aLines: A.length, bLines: B.length }, truncated };
}
// "Chỉ hiện chỗ khác": each run of unchanged lines longer than 2·context + 1 becomes one row { op: 'skip', n }, keeping
// `context` lines on each side of a change.
export function foldSame(rows, context = 2) {
  const out = []; let run = [];
  const flush = (atEnd) => {
    const keepHead = out.length ? context : 0; const keepTail = atEnd ? 0 : context;
    if (run.length > keepHead + keepTail + 1) {
      out.push(...run.slice(0, keepHead), { op: 'skip', n: run.length - keepHead - keepTail }, ...run.slice(run.length - keepTail));
    } else out.push(...run);
    run = [];
  };
  for (const r of rows) { if (r.op === 'eq') run.push(r); else { flush(false); out.push(r); } }
  flush(true);
  return out;
}
// The part of a changed line that changed: the common start and end set aside (on word edges, so a number is shown
// whole), what is left on each side.
export function changedSpan(a, b) {
  const x = String(a ?? ''); const y = String(b ?? '');
  let p = 0;
  while (p < x.length && p < y.length && x[p] === y[p]) p++;
  while (p > 0 && /\S/.test(x[p - 1] || '') && (/\S/.test(x[p] || '') || /\S/.test(y[p] || ''))) p--;
  let s = 0;
  while (s < x.length - p && s < y.length - p && x[x.length - 1 - s] === y[y.length - 1 - s]) s++;
  while (s > 0 && /\S/.test(x[x.length - s] || '') && (/\S/.test(x[x.length - 1 - s] || '') || /\S/.test(y[y.length - 1 - s] || ''))) s--;
  return { pre: x.slice(0, p), a: x.slice(p, x.length - s), b: y.slice(p, y.length - s), post: x.slice(x.length - s) };
}

// ---------- files of two works ----------
// The files of two works, matched by their path in the work (then by name), the final message last. status:
//   onlyA, onlyB   the file is in one work only
//   same, changed  by the lines of flattenWorkItem
export function pairItems(workA, workB, { maxLines = 600 } = {}) {
  const keyOf = (it) => `${it.in ? `${it.in}/` : ''}${it.path || it.name}`;
  const list = (w) => [...(w?.items || []).map((it, n) => ({ key: keyOf(it), it, n })),
    ...(w?.final ? [{ key: '\u0000final', it: { name: 'Lời đáp cuối', view: { kind: 'md', text: w.final } }, n: -1 }] : [])];
  const A = list(workA); const B = list(workB);
  const byKey = new Map(B.map((x) => [x.key, x]));
  const out = [];
  for (const x of A) {
    const y = byKey.get(x.key); byKey.delete(x.key);
    out.push({ key: x.key, name: x.it.name, a: x, b: y || null });
  }
  for (const y of byKey.values()) out.push({ key: y.key, name: y.it.name, a: null, b: y });
  for (const p of out) {
    if (!p.a || !p.b) { p.status = p.a ? 'onlyA' : 'onlyB'; continue; }
    const kind = p.a.it.view?.kind === p.b.it.view?.kind ? p.a.it.view?.kind : 'mixed';
    const d = diffLines(flattenWorkItem(p.a.it), flattenWorkItem(p.b.it), { maxLines });
    p.kind = kind; p.stats = d.stats; p.truncated = d.truncated;
    p.status = d.stats.changed || (p.a.it.bytes !== p.b.it.bytes && !['doc', 'md', 'text', 'sheets'].includes(kind)) ? 'changed' : 'same';
  }
  // The final message stays last; the rest keep the order of A, then the files only B has.
  return [...out.filter((p) => p.key !== '\u0000final'), ...out.filter((p) => p.key === '\u0000final')];
}

// ---------- workbooks ----------
// The cells that differ between the workbooks of two works, sheet by sheet (matched by name). Each sheet: onlyA, onlyB,
// same or changed, with its size on each side; the cells (at most maxCells) as { sheet, ref, a, b }.
export function diffSheets(viewA, viewB, { maxCells = 400 } = {}) {
  const sa = new Map((viewA?.sheets || []).map((s) => [s.name, s]));
  const sb = new Map((viewB?.sheets || []).map((s) => [s.name, s]));
  const dims = (s) => (s ? [s.rows.length, Math.max(0, ...s.rows.map((r) => r.length))] : null);
  const sheets = []; const cells = []; let changed = 0; let truncated = false;
  for (const name of [...new Set([...sa.keys(), ...sb.keys()])]) {
    const x = sa.get(name); const y = sb.get(name);
    if (!x || !y) { sheets.push({ name, status: x ? 'onlyA' : 'onlyB', dimsA: dims(x), dimsB: dims(y), changed: 0 }); continue; }
    let n = 0;
    const R = Math.max(x.rows.length, y.rows.length);
    for (let r = 0; r < R; r++) {
      const ra = x.rows[r] || []; const rb = y.rows[r] || [];
      for (let c = 0; c < Math.max(ra.length, rb.length); c++) {
        const va = String(ra[c] ?? '').trim(); const vb = String(rb[c] ?? '').trim();
        if (va === vb) continue;
        n++;
        if (cells.length < maxCells) cells.push({ sheet: name, ref: cellRef(r, c), a: va, b: vb }); else truncated = true;
      }
    }
    changed += n;
    sheets.push({ name, status: n ? 'changed' : 'same', dimsA: dims(x), dimsB: dims(y), changed: n, cut: !!(x.cut || y.cut) });
  }
  return { sheets, cells, changed, truncated };
}

// ---------- how the agent worked ----------
// Two run logs (GET /api/run/<trace>, the step digest; a missing log is null): the tools called and the kinds of step,
// each sorted by how much the count moved (|B − A|), the notes put in the prompt and the notes the agent opened, the
// flags each run raised (by code), and the totals.
const toolCounts = (d) => { const out = {}; for (const r of d?.rounds || []) for (const [k, n] of Object.entries(r?.tools || {})) out[k] = (out[k] || 0) + (Number(n) || 0); return out; };
const kindCounts = (d) => { const out = {}; for (const s of d?.timeline || []) { const k = s?.kind || 'khác'; out[k] = (out[k] || 0) + 1; } return out; };
const byDelta = (A, B) => [...new Set([...Object.keys(A), ...Object.keys(B)])]
  .map((name) => ({ name, a: A[name] || 0, b: B[name] || 0, delta: (B[name] || 0) - (A[name] || 0) }))
  .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta) || (y.a + y.b) - (x.a + x.b) || x.name.localeCompare(y.name));
const sets = (A, B) => {
  const a = new Set(A || []); const b = new Set(B || []);
  return { common: [...a].filter((x) => b.has(x)).sort(), onlyA: [...a].filter((x) => !b.has(x)).sort(), onlyB: [...b].filter((x) => !a.has(x)).sort() };
};
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
function totals(d) {
  if (!d) return null;
  return {
    steps: num(d.tool_calls) ?? (Array.isArray(d.timeline) ? d.timeline.length : num(d.steps)),
    rounds: Array.isArray(d.rounds) ? d.rounds.length : num(d.rounds),
    minutes: num(d.minutes_used) ?? num(d.minutes),
    tokens: num(d.usage?.total_tokens) ?? num(d.tokens),
    errors: Array.isArray(d.timeline) ? d.timeline.filter((s) => s?.state === 'ERROR').length : null,
    flags: (d.flags || []).length,
  };
}
export function diffRunLogs(a, b) {
  const flagCount = (d) => { const out = {}; for (const f of d?.flags || []) { const k = f.id || f.code || 'khác'; (out[k] ||= { n: 0, title: f.title || '' }).n++; } return out; };
  const fa = flagCount(a); const fb = flagCount(b);
  const row = (id) => ({ id, title: fa[id]?.title || fb[id]?.title || '', a: fa[id]?.n || 0, b: fb[id]?.n || 0 });
  const ids = [...new Set([...Object.keys(fa), ...Object.keys(fb)])].sort();
  return {
    has: { a: !!a, b: !!b },
    totals: { a: totals(a), b: totals(b) },
    tools: byDelta(toolCounts(a), toolCounts(b)),
    kinds: byDelta(kindCounts(a), kindCounts(b)),
    notes: { pushed: sets(a?.notes_pushed ?? a?.pushed, b?.notes_pushed ?? b?.pushed), opened: sets(a?.opened, b?.opened) },
    flags: { onlyA: ids.filter((k) => fa[k] && !fb[k]).map(row), onlyB: ids.filter((k) => fb[k] && !fa[k]).map(row), both: ids.filter((k) => fa[k] && fb[k]).map(row) },
  };
}

// ---------- which two runs ----------
// The two runs the page opens with: the run in view (else the newest) as B, the run before it (else the next one) as
// A. works: the task's works, any order. { a, b } ids, or null with fewer than two works.
export function pickDefaultPair(works, current = '') {
  const list = [...(works || [])].sort((x, y) => String(y.date).localeCompare(String(x.date)));
  if (list.length < 2) return null;
  const b = list.find((w) => w.id === current) || list[0];
  const a = list.find((w) => w.id !== b.id && String(w.date) < String(b.date)) || list.find((w) => w.id !== b.id);
  return { a: a.id, b: b.id };
}
// ?so=<A>,<B> as the page reads it: both must be works of the task and not the same one, else the default pair.
export function parsePair(so, works) {
  const [a, b] = String(so || '').split(',');
  const ids = new Set((works || []).map((w) => w.id));
  return a && b && a !== b && ids.has(a) && ids.has(b) ? { a, b } : pickDefaultPair(works);
}

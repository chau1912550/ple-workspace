// Pure core for line-level diff, 3-way merge, lesson field merge, and sequential write queueing.
// Zero I/O, zero DOM, zero external dependencies — shared by server.mjs and unit tests.
import { createHash } from 'node:crypto';

export const normalizeText = (t) => String(t ?? '').replace(/\r\n?/g, '\n');
export const splitLines = (t) => {
  const s = normalizeText(t);
  return s === '' ? [] : s.split('\n');
};
export const textHash = (t) => createHash('sha256').update(normalizeText(t)).digest('hex').slice(0, 16);

// Serialize async read-modify-write work so concurrent HTTP requests never clobber state.json.
export function createWriteQueue() {
  let tail = Promise.resolve();
  return (fn) => {
    const run = tail.then(fn, fn);
    tail = run.catch(() => {});
    return run;
  };
}

// Longest Common Subsequence line diff: returns [{ op: 'eq'|'del'|'add', line, aLine, bLine }]
export function diffLines(aText, bText) {
  const a = splitLines(aText);
  const b = splitLines(bText);
  const n = a.length;
  const m = b.length;
  // Trim common prefix & suffix so large notes stay very fast and memory-light.
  let pre = 0;
  while (pre < n && pre < m && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < n - pre && suf < m - pre && a[n - 1 - suf] === b[m - 1 - suf]) suf++;

  const an = n - pre - suf;
  const bm = m - pre - suf;
  const L = Array.from({ length: an + 1 }, () => new Uint32Array(bm + 1));
  for (let i = an - 1; i >= 0; i--) {
    for (let j = bm - 1; j >= 0; j--) {
      L[i][j] = a[pre + i] === b[pre + j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }
  const ops = [];
  for (let k = 0; k < pre; k++) ops.push({ op: 'eq', line: a[k], aLine: k + 1, bLine: k + 1 });
  let i = 0;
  let j = 0;
  while (i < an || j < bm) {
    if (i < an && j < bm && a[pre + i] === b[pre + j]) {
      ops.push({ op: 'eq', line: a[pre + i], aLine: pre + i + 1, bLine: pre + j + 1 });
      i++;
      j++;
    } else if (j < bm && (i >= an || L[i][j + 1] >= L[i + 1][j])) {
      ops.push({ op: 'add', line: b[pre + j], aLine: null, bLine: pre + j + 1 });
      j++;
    } else {
      ops.push({ op: 'del', line: a[pre + i], aLine: pre + i + 1, bLine: null });
      i++;
    }
  }
  for (let k = 0; k < suf; k++) {
    ops.push({ op: 'eq', line: a[n - suf + k], aLine: n - suf + k + 1, bLine: m - suf + k + 1 });
  }
  return ops;
}

// Summarized unified hunks with `ctx` context lines around each change.
export function diffHunks(aText, bText, ctx = 2) {
  const ops = diffLines(aText, bText);
  let added = 0;
  let removed = 0;
  for (const o of ops) {
    if (o.op === 'add') added++;
    else if (o.op === 'del') removed++;
  }
  if (!added && !removed) return { added: 0, removed: 0, hunks: [] };
  const keep = new Uint8Array(ops.length);
  for (let i = 0; i < ops.length; i++) {
    if (ops[i].op !== 'eq') {
      for (let k = Math.max(0, i - ctx); k <= Math.min(ops.length - 1, i + ctx); k++) keep[k] = 1;
    }
  }
  const hunks = [];
  let cur = null;
  for (let i = 0; i < ops.length; i++) {
    if (keep[i]) {
      if (!cur) { cur = []; hunks.push(cur); }
      cur.push(ops[i]);
    } else {
      cur = null;
    }
  }
  return { added, removed, hunks };
}

// Convert diffLines(base, target) into base-coordinate edit chunks: { start, end, lines }
// where base[start..end) is replaced by `lines`. Adjacent del/add collapse into one edit.
function editsFromBase(baseText, targetText) {
  const ops = diffLines(baseText, targetText);
  const edits = [];
  let baseIdx = 0;
  let cur = null;
  const flush = () => { if (cur) { edits.push(cur); cur = null; } };
  for (const o of ops) {
    if (o.op === 'eq') {
      flush();
      baseIdx++;
    } else if (o.op === 'del') {
      if (!cur) cur = { start: baseIdx, end: baseIdx, lines: [] };
      cur.end++;
      baseIdx++;
    } else {
      if (!cur) cur = { start: baseIdx, end: baseIdx, lines: [] };
      cur.lines.push(o.line);
    }
  }
  flush();
  return edits;
}

const sameLines = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// Overlap check for half-open base spans [s1, e1) and [s2, e2), treating pure insertions (s === e) carefully:
// Two insertions at the exact same point conflict; an insertion inside or at the boundary of a deletion conflicts.
function spansOverlap(a, b) {
  if (a.start === a.end && b.start === b.end) return a.start === b.start;
  if (a.start === a.end) return a.start >= b.start && a.start <= b.end;
  if (b.start === b.end) return b.start >= a.start && b.start <= a.end;
  return a.start < b.end && b.start < a.end;
}

// Line-level 3-way merge of `base -> current` and `base -> proposed`.
// Returns:
// - status: 'clean' | 'noop' | 'conflict'
// - autoMerged: boolean (true when current !== base and merged cleanly)
// - merged: string (clean merged text, or conflict-marked text when status === 'conflict')
// - conflicts: [{ id, baseStart, baseEnd, base, current, proposed }]
// - blocks: [{ type: 'ok', lines } | { type: 'conflict', id, base, current, proposed }]
export function threeWayMerge(baseRaw, currentRaw, proposedRaw) {
  const baseText = normalizeText(baseRaw);
  const currentText = normalizeText(currentRaw);
  const proposedText = normalizeText(proposedRaw);

  if (currentText === proposedText) {
    const lines = splitLines(currentText);
    return { status: 'noop', autoMerged: false, merged: currentText, conflicts: [], blocks: lines.length ? [{ type: 'ok', lines }] : [] };
  }
  if (baseText === currentText) {
    const lines = splitLines(proposedText);
    return { status: 'clean', autoMerged: false, merged: proposedText, conflicts: [], blocks: lines.length ? [{ type: 'ok', lines }] : [] };
  }
  if (baseText === proposedText) {
    const lines = splitLines(currentText);
    return { status: 'noop', autoMerged: false, merged: currentText, conflicts: [], blocks: lines.length ? [{ type: 'ok', lines }] : [] };
  }

  const base = splitLines(baseText);
  const curEdits = editsFromBase(baseText, currentText);
  const propEdits = editsFromBase(baseText, proposedText);

  const blocks = [];
  const conflicts = [];
  const pushOk = (lines) => {
    if (!lines.length) return;
    const prev = blocks[blocks.length - 1];
    if (prev && prev.type === 'ok') prev.lines.push(...lines);
    else blocks.push({ type: 'ok', lines: [...lines] });
  };

  let ci = 0;
  let pi = 0;
  let pos = 0;
  while (ci < curEdits.length || pi < propEdits.length) {
    const ce = curEdits[ci];
    const pe = propEdits[pi];
    if (!pe || (ce && ce.end < pe.start && !(ce.start === ce.end && ce.start === pe.start))) {
      pushOk(base.slice(pos, ce.start));
      pushOk(ce.lines);
      pos = ce.end;
      ci++;
    } else if (!ce || (pe.end < ce.start && !(pe.start === pe.end && pe.start === ce.start))) {
      pushOk(base.slice(pos, pe.start));
      pushOk(pe.lines);
      pos = pe.end;
      pi++;
    } else if (!spansOverlap(ce, pe)) {
      // Strictly adjacent without overlap (e.g. ce.end === pe.start and neither is a zero-length insert at boundary).
      if (ce.start <= pe.start) {
        pushOk(base.slice(pos, ce.start));
        pushOk(ce.lines);
        pos = ce.end;
        ci++;
      } else {
        pushOk(base.slice(pos, pe.start));
        pushOk(pe.lines);
        pos = pe.end;
        pi++;
      }
    } else {
      // Collect transitively overlapping edits from both sides into one region [rStart, rEnd).
      let rStart = Math.min(ce.start, pe.start);
      let rEnd = Math.max(ce.end, pe.end);
      const cGroup = [];
      const pGroup = [];
      let grew = true;
      while (grew) {
        grew = false;
        while (ci < curEdits.length && spansOverlap(curEdits[ci], { start: rStart, end: rEnd })) {
          const e = curEdits[ci++];
          cGroup.push(e);
          if (e.start < rStart) { rStart = e.start; grew = true; }
          if (e.end > rEnd) { rEnd = e.end; grew = true; }
        }
        while (pi < propEdits.length && spansOverlap(propEdits[pi], { start: rStart, end: rEnd })) {
          const e = propEdits[pi++];
          pGroup.push(e);
          if (e.start < rStart) { rStart = e.start; grew = true; }
          if (e.end > rEnd) { rEnd = e.end; grew = true; }
        }
      }
      pushOk(base.slice(pos, rStart));
      const applyGroup = (group) => {
        const out = [];
        let p = rStart;
        for (const e of group) {
          out.push(...base.slice(p, e.start));
          out.push(...e.lines);
          p = e.end;
        }
        out.push(...base.slice(p, rEnd));
        return out;
      };
      const curRegion = applyGroup(cGroup);
      const propRegion = applyGroup(pGroup);
      if (sameLines(curRegion, propRegion)) {
        // Both sides made the exact same change: clean merge!
        pushOk(curRegion);
      } else {
        const id = `c${conflicts.length + 1}`;
        const baseRegion = base.slice(rStart, rEnd);
        const item = { id, baseStart: rStart + 1, baseEnd: rEnd, base: baseRegion, current: curRegion, proposed: propRegion };
        conflicts.push(item);
        blocks.push({ type: 'conflict', ...item });
      }
      pos = rEnd;
    }
  }
  pushOk(base.slice(pos));

  const mergedLines = [];
  for (const bl of blocks) {
    if (bl.type === 'ok') mergedLines.push(...bl.lines);
    else {
      mergedLines.push('<<<<<<< Bản hiện tại', ...bl.current, '=======', ...bl.proposed, '>>>>>>> Đơn sửa này');
    }
  }
  return {
    status: conflicts.length ? 'conflict' : 'clean',
    autoMerged: !conflicts.length,
    merged: mergedLines.join('\n'),
    conflicts,
    blocks,
  };
}

// Reconstruct resolved text from merge blocks + per-conflict choice ('current' | 'proposed' | 'both' | 'both_rev').
export function resolveBlocks(blocks, choices = {}) {
  const out = [];
  for (const bl of blocks) {
    if (bl.type === 'ok') out.push(...bl.lines);
    else {
      const ch = choices[bl.id];
      if (ch === 'current') out.push(...bl.current);
      else if (ch === 'proposed') out.push(...bl.proposed);
      else if (ch === 'both') out.push(...bl.current, ...bl.proposed);
      else if (ch === 'both_rev') out.push(...bl.proposed, ...bl.current);
      else throw new Error(`Chưa chọn cách xử lý xung đột ${bl.id}`);
    }
  }
  return out.join('\n');
}

// Field-level 3-way merge for structured Lesson objects.
export const LESSON_FIELDS = ['disc', 'topic', 'tpl', 'khi', 'lam', 'kiem', 'visao', 'source', 'en'];
const sameVal = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');
export const lessonSnapshot = (l) => Object.fromEntries(LESSON_FIELDS.map((k) => [k, structuredClone(l?.[k] ?? (k === 'source' ? { own: true, where: '' } : ''))]));
export const lessonHash = (l) => textHash(JSON.stringify(lessonSnapshot(l)));

export function mergeLessonFields(baseObj, currentObj, proposedObj) {
  const base = lessonSnapshot(baseObj);
  const cur = lessonSnapshot(currentObj);
  const prop = lessonSnapshot(proposedObj);
  const merged = {};
  const conflicts = [];
  let changedFromCur = false;
  let autoMerged = false;

  for (const k of LESSON_FIELDS) {
    const b = base[k];
    const c = cur[k];
    const p = prop[k];
    if (sameVal(c, p)) {
      merged[k] = structuredClone(c);
    } else if (sameVal(b, c)) {
      merged[k] = structuredClone(p);
      changedFromCur = true;
    } else if (sameVal(b, p)) {
      merged[k] = structuredClone(c);
      autoMerged = true;
    } else {
      merged[k] = structuredClone(c);
      conflicts.push({ field: k, base: b, current: c, proposed: p });
    }
  }
  if (!sameVal(base, cur) && changedFromCur && !conflicts.length) autoMerged = true;
  return {
    status: conflicts.length ? 'conflict' : changedFromCur ? 'clean' : 'noop',
    autoMerged,
    merged,
    conflicts,
  };
}

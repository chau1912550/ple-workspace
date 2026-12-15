// "Quét nhanh kỹ thuật": a static look at one run's work as lib/workview.mjs reads it (no AI, no file system, no HTTP),
// for what a reviewer would otherwise find by scrolling: Excel error values, formulas saved without a result, an empty
// sheet or Word file or a 0-byte file, and placeholder words left in the text. Only counts, places and short excerpts:
// nothing of the work is sent twice.
const EXCEL_ERR = /^#(REF|DIV\/0|VALUE|NAME\?|N\/A|NUM|NULL|SPILL|CALC)!?$/i;
const PLACEHOLDER = /\b(TODO|TBD|FIXME|PLACEHOLDER)\b|\[insert\b/gi;
const MAX_SAMPLES = 20; const MAX_SNIPS = 5; const SNIP = 80;

export const isExcelError = (v) => EXCEL_ERR.test(String(v ?? '').trim());
// 0 → A, 25 → Z, 26 → AA.
export function colName(c) {
  let s = ''; let n = c + 1;
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
export const cellRef = (row, col) => `${colName(col)}${row + 1}`;
const runsText = (runs) => (runs || []).map((r) => r.t).join('');
function docText(view) {
  const out = [];
  for (const b of view.blocks || []) {
    if (b.t === 'table') for (const r of b.rows || []) for (const c of r.cells || []) for (const l of c.lines || []) out.push(runsText(l));
    else out.push(runsText(b.runs));
  }
  return out.join('\n');
}
// A short excerpt around a match: at most SNIP characters, on one line.
function snip(text, at, len) {
  const start = Math.max(0, at - Math.floor((SNIP - len) / 2));
  return text.slice(start, start + SNIP).replace(/\s+/g, ' ').trim();
}

export function lintWork(work) {
  const items = Array.isArray(work?.items) ? work.items : [];
  const excel = { count: 0, samples: [], bySheet: {} };
  const formulas = []; const empty = []; const ph = { count: 0, samples: [] };
  const scanText = (text, itemIdx, file) => {
    const t = String(text || '');
    for (const m of t.matchAll(PLACEHOLDER)) {
      ph.count++;
      if (ph.samples.length < MAX_SNIPS) ph.samples.push({ itemIdx, file, text: snip(t, m.index, m[0].length) });
    }
  };
  items.forEach((it, itemIdx) => {
    const v = it?.view || {}; const file = String(it?.name || '');
    if (it?.bytes === 0) empty.push({ kind: 'file', itemIdx, file });
    if (v.kind === 'sheets') {
      for (const s of v.sheets || []) {
        const rows = s.rows || [];
        if (!rows.length) empty.push({ kind: 'sheet', itemIdx, file, sheet: s.name });
        if (s.formulas > 0) formulas.push({ itemIdx, file, sheet: s.name, count: s.formulas });
        rows.forEach((r, row) => r.forEach((value, col) => {
          if (!isExcelError(value)) return;
          excel.count++;
          const key = `${itemIdx}|${s.name}`;
          excel.bySheet[key] = (excel.bySheet[key] || 0) + 1;
          if (excel.samples.length < MAX_SAMPLES) excel.samples.push({ itemIdx, file, sheet: s.name, row, col, ref: cellRef(row, col), value: String(value).trim() });
        }));
      }
    } else if (v.kind === 'doc') {
      const text = docText(v);
      if (!text.trim()) empty.push({ kind: 'doc', itemIdx, file });
      scanText(text, itemIdx, file);
    } else if (v.kind === 'md' || v.kind === 'text') scanText(v.text, itemIdx, file);
  });
  scanText(work?.final, -1, 'Lời đáp cuối');
  const issues = [];
  if (excel.count) issues.push({ kind: 'excel_error', count: excel.count, samples: excel.samples, bySheet: excel.bySheet });
  if (formulas.length) issues.push({ kind: 'unsaved_formula', count: formulas.reduce((n, f) => n + f.count, 0), list: formulas });
  if (empty.length) issues.push({ kind: 'empty', count: empty.length, list: empty });
  if (ph.count) issues.push({ kind: 'placeholder', count: ph.count, samples: ph.samples });
  return {
    summary: { total: issues.length, excelErrors: excel.count, unsavedFormulas: formulas.reduce((n, f) => n + f.count, 0), empty: empty.length, placeholders: ph.count },
    issues,
  };
}

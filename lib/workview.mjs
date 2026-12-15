// What the work of one run looks like on the page: every delivered file turned into plain data a browser can lay out
// (never markup taken from the file). A Word file becomes headings, paragraphs and tables; a workbook or a CSV becomes
// grids; text and code stay text; a delivered zip is opened one level. The page builds the markup and escapes every
// value. Read with node:zlib and regular expressions only, no library: enough to read a memo, not to print it.
import { zipEntries, zipRead } from './zip.mjs';

const MAX_FINAL = 120_000;   // characters of the final message
const MAX_TEXT = 200_000;    // characters of one text view
const MAX_BLOCKS = 4000;     // paragraphs and tables of one Word file
const MAX_ROWS = 400; const MAX_COLS = 40; const MAX_SHEETS = 12; const MAX_CELL = 400;
const MAX_ITEMS = 40;        // files shown for one run
const MAX_TOTAL = 3_000_000; // characters of all views of one run together (a Vercel answer stops at 4.5 MB)

const TEXT_EXT = new Set(['txt', 'py', 'json', 'yaml', 'yml', 'toml', 'sh', 'js', 'mjs', 'ts', 'html', 'xml', 'ifc', 'log', 'ini', 'cfg', 'sql', 'r', 'm', 'tex', 'geojson', 'inp', 'csv', 'tsv', 'md']);
const MAX_MEDIA = 20;        // pictures listed from one Word file
const ext = (name) => (String(name).match(/\.([A-Za-z0-9]+)$/)?.[1] || '').toLowerCase();
// Pictures the page shows: only these four formats, and only when the first bytes say the format the name says. An SVG
// is never among them (it can carry script): it stays a download.
const IMG_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
export function imageMime(name, buf) {
  const mime = IMG_MIME[ext(name)];
  if (!mime || !buf || buf.length < 12) return null;
  const ok = mime === 'image/png' ? buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    : mime === 'image/jpeg' ? buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
      : mime === 'image/gif' ? /^GIF8[79]a$/.test(buf.subarray(0, 6).toString('latin1'))
        : buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP';
  return ok ? mime : null;
}
// The pictures inside a Word file (word/media/), in the order of the zip, checked like a delivered picture.
function docxMedia(buf, entries = zipEntries(buf)) {
  const out = [];
  for (const e of entries) {
    if (!e.name.startsWith('word/media/') || e.name.endsWith('/') || !IMG_MIME[ext(e.name)]) continue;
    let data = null;
    try { data = zipRead(buf, e); } catch { continue; }
    const mime = imageMime(e.name, data);
    if (mime) out.push({ name: baseName(e.name), mime, bytes: data.length, data });
    if (out.length >= MAX_MEDIA) break;
  }
  return out;
}
const baseName = (name) => String(name).split('/').pop();
const none = (why) => ({ kind: 'none', why });

function xmlText(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, c) => {
    if (c === 'amp') return '&'; if (c === 'lt') return '<'; if (c === 'gt') return '>'; if (c === 'quot') return '"'; if (c === 'apos') return "'";
    const n = c[1] === 'x' ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
    try { return String.fromCodePoint(n); } catch { return ''; }
  });
}
const attr = (tag, name) => { const m = String(tag).match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)); return m ? xmlText(m[1]) : ''; };

// ---------- Word: word/document.xml → blocks ----------
// A block is { t: 'h', n, runs } | { t: 'p', runs } | { t: 'li', ol, runs } | { t: 'table', rows: [{ head, cells: [{ span, lines: [runs] }] }] }
// and runs is [{ t: text, b: bold }]. Pictures, headers, footers and colours are left out.
export function docxBlocks(xml) {
  const body = xml.slice(Math.max(0, xml.indexOf('<w:body')));
  const blocks = []; const tables = [];
  let para = null; let run = null; let inText = false; let chars = 0; let cut = false;
  const isOff = (a) => /w:val="(0|false|off)"/.test(a);
  const add = (text) => {
    if (!para || !text) return;
    const b = !!run?.b; const last = para.runs.at(-1);
    if (last && last.b === b) last.t += text; else para.runs.push({ t: text, b });
    chars += text.length;
  };
  const cell = () => tables.at(-1)?.rows.at(-1)?.cells.at(-1);
  const re = /<(\/?)w:(tbl|tr|tc|p|r|t|tab|br|cr|b|pStyle|numPr|gridSpan|tblHeader|noBreakHyphen)\b([^>]*?)(\/?)>|<[^>]*>|([^<]+)/g;
  let m;
  while ((m = re.exec(body))) {
    if (m[2] === undefined) { if (inText && m[5] !== undefined) add(xmlText(m[5])); continue; }
    const close = m[1] === '/'; const tag = m[2]; const a = m[3]; const self = m[4] === '/';
    if (tag === 'tbl') {
      if (!close) { tables.push({ rows: [] }); continue; }
      const t = tables.pop(); if (!t) continue;
      const rows = t.rows.filter((r) => r.cells.length);
      if (!rows.length) continue;
      // A table inside a cell: its rows become lines of that cell, cells joined by " | ".
      if (tables.length) { const c = cell(); if (c) for (const r of rows) c.lines.push([{ t: r.cells.map((x) => x.lines.map((l) => l.map((y) => y.t).join('')).join(' ')).join(' | '), b: false }]); } else blocks.push({ t: 'table', rows });
    } else if (tag === 'tr') { if (!close && tables.length) tables.at(-1).rows.push({ head: false, cells: [] });
    } else if (tag === 'tblHeader') { const r = tables.at(-1)?.rows.at(-1); if (r && !close && !isOff(a)) r.head = true;
    } else if (tag === 'tc') { const r = tables.at(-1)?.rows.at(-1); if (r && !close) r.cells.push({ span: 1, lines: [] });
    } else if (tag === 'gridSpan') { const c = cell(); const n = parseInt(attr(a, 'w:val'), 10); if (c && n > 1 && n < 200) c.span = n;
    } else if (tag === 'p') {
      if (!close) { para = self ? null : { style: '', list: false, runs: [] }; continue; }
      const p = para; para = null; run = null; inText = false;
      if (!p || !p.runs.some((r) => r.t.trim())) continue;
      const c = cell();
      if (c) { c.lines.push(p.runs); continue; }
      const hd = p.style.match(/^heading\s*([1-9])/i);
      if (hd || /^(title|subtitle)$/i.test(p.style)) blocks.push({ t: 'h', n: hd ? +hd[1] : /^title$/i.test(p.style) ? 1 : 2, runs: p.runs });
      else if (p.list || /^list/i.test(p.style)) blocks.push({ t: 'li', ol: /number/i.test(p.style), runs: p.runs });
      else blocks.push({ t: 'p', runs: p.runs });
    } else if (tag === 'pStyle') { if (para) para.style = attr(a, 'w:val');
    } else if (tag === 'numPr') { if (para && !close) para.list = true;
    } else if (tag === 'r') { run = close || self ? null : { b: false };
    } else if (tag === 'b') { if (run && !close && !isOff(a)) run.b = true;
    } else if (tag === 't') { inText = !close && !self;
    } else if (tag === 'tab') add('\t');
    else if (tag === 'br' || tag === 'cr') add('\n');
    else if (tag === 'noBreakHyphen') add('-');
    if (blocks.length >= MAX_BLOCKS || chars > MAX_TEXT * 2) { cut = true; break; }
  }
  return { blocks, cut };
}

// ---------- Excel: sheets → grids of text ----------
const colIndex = (ref) => { let n = 0; for (const ch of String(ref).replace(/[^A-Za-z]/g, '').toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const tidyNumber = (v) => (/^-?\d+\.\d{7,}$/.test(v) || /e/i.test(v) ? String(+(+v).toPrecision(10)) : v);
function gridOf(cells) {
  // cells: [row, col, text]. The grid stops at the last filled row and column, inside the caps.
  let rows = 0; let cols = 0; let cut = false;
  for (const [r, c, t] of cells) { if (!t) continue; if (r >= MAX_ROWS || c >= MAX_COLS) { cut = true; continue; } rows = Math.max(rows, r + 1); cols = Math.max(cols, c + 1); }
  const grid = Array.from({ length: rows }, () => Array(cols).fill(''));
  for (const [r, c, t] of cells) if (t && r < rows && c < cols) grid[r][c] = t.length > MAX_CELL ? `${t.slice(0, MAX_CELL)}…` : t;
  return { rows: grid, cut };
}
export function xlsxSheets(buf) {
  const entries = zipEntries(buf);
  const read = (name) => { const e = entries.find((x) => x.name === name); return e ? zipRead(buf, e).toString('utf8') : ''; };
  const shared = [];
  for (const si of read('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    shared.push([...si[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => xmlText(x[1])).join(''));
  }
  const target = {};
  for (const r of read('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b([^>]*)>/g)) target[attr(r[1], 'Id')] = attr(r[1], 'Target').replace(/^\/?(xl\/)?/, 'xl/');
  let list = [...read('xl/workbook.xml').matchAll(/<sheet\b([^>]*)>/g)].map((s) => ({ name: attr(s[1], 'name'), file: target[attr(s[1], 'r:id')] }));
  if (!list.some((s) => s.file)) list = entries.filter((e) => /^xl\/worksheets\/[^/]+\.xml$/.test(e.name)).map((e) => ({ name: baseName(e.name).replace(/\.xml$/, ''), file: e.name }));
  const out = [];
  for (const s of list.filter((x) => x.file).slice(0, MAX_SHEETS)) {
    const xml = read(s.file); const cells = []; let rowNo = -1; let formulas = 0;
    for (const row of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const r = parseInt(attr(row[1], 'r'), 10); rowNo = Number.isFinite(r) ? r - 1 : rowNo + 1;
      let colNo = -1;
      for (const c of (row[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(c[1], 'r'); colNo = ref ? colIndex(ref) : colNo + 1;
        const inner = c[2] || ''; const type = attr(c[1], 't');
        const v = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1]; const f = inner.match(/<f\b[^>]*>([\s\S]*?)<\/f>/)?.[1];
        let text = '';
        if (type === 'inlineStr') text = [...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => xmlText(x[1])).join('');
        else if (v !== undefined && v !== '') text = type === 's' ? (shared[+v] ?? '') : type === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : type === 'str' || type === 'e' ? xmlText(v) : tidyNumber(v);
        else if (f) { text = `=${xmlText(f)}`; formulas++; } // a formula saved without its result (written by a script, never opened in Excel)
        if (text) cells.push([rowNo, colNo, text]);
      }
    }
    out.push({ name: s.name || 'Sheet', ...gridOf(cells), formulas });
  }
  return { sheets: out, more: Math.max(0, list.length - out.length) };
}
export function csvSheet(name, text, sep = ',') {
  const cells = []; let r = 0; let c = 0; let cur = ''; let quoted = false;
  const put = () => { if (cur) cells.push([r, c, cur]); cur = ''; };
  for (let i = 0; i < text.length && r <= MAX_ROWS; i++) {
    const ch = text[i];
    if (quoted) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else quoted = false; } else cur += ch; continue; }
    if (ch === '"' && !cur) quoted = true;
    else if (ch === sep) { put(); c++; } else if (ch === '\n') { put(); r++; c = 0; } else if (ch !== '\r') cur += ch;
  }
  put();
  return { name, ...gridOf(cells), formulas: 0 };
}

// ---------- one file → one view ----------
function textOf(buf) {
  if (buf.subarray(0, 4000).includes(0)) return null; // binary
  const t = buf.toString('utf8');
  return t.charCodeAt(0) === 0xFEFF ? t.slice(1) : t;
}
export function viewOf(name, buf) {
  const e = ext(name);
  try {
    if (e === 'docx' || e === 'docm') {
      const entries = zipEntries(buf); const doc = entries.find((x) => x.name === 'word/document.xml');
      if (!doc) return none('Tệp Word này thiếu phần nội dung (word/document.xml).');
      const pictures = entries.filter((x) => x.name.startsWith('word/media/')).length;
      // The pictures the page can show (a link per picture, read through /api/work/<id>/docx-media/<n>/<m>).
      const media = docxMedia(buf, entries).map(({ name: nm, mime, bytes }, idx) => ({ idx, name: nm, mime, bytes }));
      return { kind: 'doc', ...docxBlocks(zipRead(buf, doc).toString('utf8')), pictures, media };
    }
    if (IMG_MIME[e]) {
      const mime = imageMime(name, buf);
      return mime ? { kind: 'image', mime, bytes: buf.length } : none('Tệp mang đuôi ảnh nhưng nội dung không phải ảnh đó: tải bài làm về để kiểm.');
    }
    if (e === 'svg') return none('Hình SVG: tải bài làm về để mở (web không hiện SVG ngay trong trang, vì SVG có thể chứa mã chạy).');
    if (e === 'xlsx' || e === 'xlsm') return { kind: 'sheets', ...xlsxSheets(buf) };
    if (e === 'pdf') return buf.subarray(0, 5).toString('latin1') === '%PDF-' ? { kind: 'pdf' } : none('Tệp mang đuôi .pdf nhưng không phải PDF.');
    if (e === 'dxf' || e === 'dwg') return none('Bản vẽ CAD: tải bài làm về rồi mở bằng phần mềm CAD.');
    if (e === 'zip') return none('Tệp zip này không mở được trên web (zip hỏng, hoặc zip nằm trong một zip khác): tải bài làm về để mở.');
    if (TEXT_EXT.has(e) || !e) {
      const t = textOf(buf);
      if (t === null) return none('Tệp nhị phân: tải bài làm về để mở.');
      if (e === 'csv' || e === 'tsv') return { kind: 'sheets', sheets: [csvSheet(baseName(name), t.slice(0, MAX_TEXT * 2), e === 'tsv' ? '\t' : ',')], more: 0 };
      return { kind: e === 'md' ? 'md' : 'text', text: t.slice(0, MAX_TEXT), cut: t.length > MAX_TEXT, lines: t.split('\n').length };
    }
  } catch (err) { return none(`Không đọc được tệp này: ${String(err.message).slice(0, 160)}`); }
  return none('Loại tệp này chưa xem được trên web: tải bài làm về để mở.');
}

// ---------- the work zip of one run (final_message.md + deliverables/…) ----------
// Every delivered file in the order of the zip, a delivered zip opened one level: { name, path, in, bytes, read() }.
function workFiles(zip) {
  const out = [];
  for (const e of zipEntries(zip)) {
    if (e.name.endsWith('/') || !e.name.startsWith('deliverables/')) continue;
    const path = e.name.slice('deliverables/'.length);
    if (ext(path) === 'zip') {
      let inner = null; let data = null;
      try { data = zipRead(zip, e); inner = zipEntries(data).filter((x) => !x.name.endsWith('/')); } catch { /* shown as one file that cannot be opened */ }
      if (inner?.length) { for (const x of inner) out.push({ name: baseName(x.name), path: x.name, in: baseName(path), bytes: x.size, read: () => zipRead(data, x) }); continue; }
    }
    out.push({ name: baseName(path), path, in: '', bytes: e.size, read: () => zipRead(zip, e) });
  }
  return out.slice(0, MAX_ITEMS);
}
// { final, items: [{ name, path, in, bytes, view }] }: what GET /api/work/<id> sends.
export function workViews(zip) {
  const fm = zipEntries(zip).find((x) => x.name === 'final_message.md');
  const final = fm ? zipRead(zip, fm).toString('utf8').slice(0, MAX_FINAL) : '';
  let total = 0;
  const items = workFiles(zip).map((f) => {
    let view;
    if (total > MAX_TOTAL) view = none('Bài làm này quá lớn để hiện hết trên web: tải về để xem tệp này.');
    else { try { view = viewOf(f.path, f.read()); } catch (err) { view = none(`Không đọc được tệp này: ${String(err.message).slice(0, 160)}`); } total += JSON.stringify(view).length; }
    return { name: f.name, path: f.path, in: f.in, bytes: f.bytes, view };
  });
  return { final, items };
}
// The bytes of delivered file number n when it is a picture the page shows (checked as above), else null.
export function workAsset(zip, n) {
  const f = workFiles(zip)[n];
  if (!f || !IMG_MIME[ext(f.path)]) return null;
  const data = f.read();
  const mime = imageMime(f.path, data);
  return mime ? { data, mime, name: f.name } : null;
}
// Picture number m inside delivered file number n, a Word file, else null.
export function workDocxMedia(zip, n, m) {
  const f = workFiles(zip)[n];
  if (!f || !['docx', 'docm'].includes(ext(f.path))) return null;
  const pic = docxMedia(f.read())[m];
  return pic ? { data: pic.data, mime: pic.mime, name: pic.name } : null;
}
// The bytes of delivered file number n when it is a PDF (the page opens it in a new browser tab), else null.
export function workPdf(zip, n) {
  const f = workFiles(zip)[n];
  if (!f || ext(f.path) !== 'pdf') return null;
  const data = f.read();
  return data.subarray(0, 5).toString('latin1') === '%PDF-' ? { name: f.name, data } : null;
}

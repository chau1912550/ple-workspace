// PLE knowledge workspace (prototype). Node built-ins only. Run: node server.mjs → http://localhost:5181
// Paths to the hackathon project come from config.json (copy config.example.json). The server reads the project's
// skills/ notes, task briefs (server side only, for the leak checks; never sent to the browser), results summaries
// and run digests. It writes only under .data/ here: it never touches the project's skills/.
import { createServer } from 'node:http';
import { readFile, writeFile, readdir, mkdir, stat, rm } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = JSON.parse(await readFile(join(HERE, 'config.json'), 'utf8').catch(() => readFile(join(HERE, 'config.example.json'), 'utf8')));
const PROJECT = CONFIG.project;
const SKILLS = join(PROJECT, 'skills');
const BRIEFS = join(PROJECT, 'docs', 'tasks', '_briefs');
const DIGESTS = CONFIG.digests || join(PROJECT, 'team-web', 'prototype', 'data');
const DATA = join(HERE, '.data');
const FILES = join(DATA, 'files');
const PUBLISHED = join(DATA, 'published');
const STATE = join(DATA, 'state.json');
const PORT = Number(process.env.PORT || CONFIG.port || 5181);
const MAX_UPLOAD = 4.5 * 1024 * 1024; // like a Vercel function body
const RES_MAX_FILE = 1024 * 1024;
const RES_MAX_TOTAL = 5 * 1024 * 1024;
const RES_MAX_COUNT = 40;
const LESSON_BUDGET = 1000;
const HIDDEN = { E: 18, M: 23, C: 9, S: 6 };
const DISC_FILE = { E: 'electrical', M: 'mechanical', F: 'fire', C: 'civil', S: 'structural', G: 'general' };
const OWNER = { E: 'chau', M: 'hung', F: 'hung', C: 'tuan', S: 'tuan', G: 'phuong' };
const TEXT_EXT = new Set(['csv', 'json', 'md', 'txt', 'py']);
const PUB = join(HERE, 'public');
const STATIC = { '/': ['index.html', PUB], '/index.html': ['index.html', PUB], '/ws.js': ['ws.js', PUB], '/ws.css': ['ws.css', PUB],
  '/base.css': ['base.css', PUB] };
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.csv': 'text/plain; charset=utf-8', '.json': 'text/plain; charset=utf-8', '.py': 'text/plain; charset=utf-8' };

// ---------- leak checks: the same rules as tools/check_skill_drafts.py ----------
const WORD = /[A-Za-z0-9][A-Za-z0-9'.-]*/g;
const words = (t) => (String(t).match(WORD) || []).map((w) => w.toLowerCase());
const grams = (ws, n = 9) => { const s = new Set(); for (let i = 0; i + n <= ws.length; i++) s.add(ws.slice(i, i + n).join(' ')); return s; };
let BRIEF = null;
async function briefs() {
  if (BRIEF) return BRIEF;
  const ids = []; const g = new Set(); const names = new Set(); const tasks = [];
  for (const f of (await readdir(BRIEFS)).filter((f) => f.endsWith('.md') && f !== 'README.md')) {
    const id = f.slice(0, -3);
    ids.push(id);
    const instr = (await readFile(join(BRIEFS, f), 'utf8')).split('## Instruction').pop();
    for (const x of grams(words(instr))) g.add(x);
    for (const m of instr.matchAll(/\b([A-Z][a-z]{2,}(?: [A-Z][a-z]{2,}){1,2})\b/g)) names.add(m[1]);
  }
  for (const c of ['Use When', 'The Agent', 'Project Record', 'Final Message']) names.delete(c);
  const tsv = await readFile(join(BRIEFS, 'INDEX.tsv'), 'utf8').catch(() => '');
  const DMAP = { Electrical: 'E', Mechanical: 'M', Civil: 'C', Structural: 'S' };
  for (const line of tsv.split(/\r?\n/)) {
    const [id, disc, grading] = line.split('\t');
    if (id && ids.includes(id)) tasks.push({ id, disc: DMAP[(disc || '').split(' ')[0]] || '?', grading });
  }
  BRIEF = { ids, grams: g, names, tasks };
  return BRIEF;
}
async function leaks(text) {
  const b = await briefs();
  const out = [];
  const ids = b.ids.filter((id) => text.includes(id));
  if (ids.length) out.push({ level: 'bad', msg: `Có mã bài dev: ${ids.join(', ')}` });
  const copied = [...grams(words(text))].filter((x) => b.grams.has(x));
  if (copied.length) out.push({ level: 'bad', msg: `${copied.length} đoạn 9 từ liên tiếp trùng với đề, ví dụ: "${copied[0]}"` });
  const names = [...b.names].filter((n) => text.includes(n));
  if (names.length) out.push({ level: 'bad', msg: `Tên riêng lấy từ đề: ${names.slice(0, 6).join(', ')}` });
  return out;
}

// ---------- notes ----------
function noteInfo(name) {
  const disc = /^(ref-ee-|electrical$|lessons-electrical)/.test(name) ? 'E' : /^(ref-me-|mechanical$|lessons-mechanical)/.test(name) ? 'M'
    : /^(ref-fire-|fire$|lessons-fire)/.test(name) ? 'F' : /^(ref-ce-|civil$|lessons-civil)/.test(name) ? 'C'
    : /^(ref-st-|structural$|lessons-structural)/.test(name) ? 'S' : 'G';
  const type = name.startsWith('lessons-') ? 'lessons' : name.startsWith('ref-') ? 'ref' : name.startsWith('family-') ? 'family'
    : ['general', 'reading-documents', 'office-outputs'].includes(name) ? 'always' : 'core';
  const limit = type === 'lessons' ? LESSON_BUDGET : type === 'core' ? 1900 : 1700;
  return { disc, type, limit, owner: OWNER[disc] };
}
const header = (text) => {
  const lines = String(text).split(/\r?\n/);
  return { title: (lines[0] || '').replace(/^#\s*/, ''), use: /^use when:/i.test(lines[1] || '') ? lines[1].split(':').slice(1).join(':').trim() : '' };
};
async function noteCheck(name, text) {
  const issues = [];
  const lines = String(text).split(/\r?\n/);
  const info = noteInfo(name);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) issues.push({ level: 'bad', msg: 'Tên note chỉ gồm chữ thường, số và dấu gạch ngang' });
  if (!lines[0]?.startsWith('# ')) issues.push({ level: 'bad', msg: 'Dòng 1 phải là "# Tiêu đề"' });
  if (!lines[1]?.startsWith('Use when:')) issues.push({ level: 'bad', msg: 'Dòng 2 phải là "Use when: …"' });
  else if (lines[1].split(/\s+/).filter(Boolean).length - 2 > 30) issues.push({ level: 'bad', msg: `"Use when" có ${lines[1].split(/\s+/).length - 2} chữ (tối đa 30)` });
  const n = String(text).split(/\s+/).filter(Boolean).length;
  if (n > info.limit) issues.push({ level: 'bad', msg: `${n} chữ, vượt ngân sách ${info.limit}` });
  for (const bad of ['mcp_', '{bridge}', 'view_image', 'check_deliverable']) if (text.includes(bad)) issues.push({ level: 'bad', msg: `Có chữ riêng của công cụ: ${bad}` });
  issues.push(...await leaks(text));
  const h = header(text);
  return { issues, words: n, limit: info.limit, catalog: `- \`/tmp/skills/${name}.md\` (${h.title})${h.use ? `: ${h.use}` : ''}` };
}
async function listNotes(state) {
  const out = [];
  for (const f of (await readdir(SKILLS)).filter((f) => f.endsWith('.md'))) {
    const name = f.slice(0, -3);
    const text = await readFile(join(SKILLS, f), 'utf8');
    const draft = state.drafts[name];
    const cur = draft?.text ?? text;
    out.push({ name, ...noteInfo(name), ...header(cur), words: cur.split(/\s+/).filter(Boolean).length, draft: draft ? { by: draft.by, status: draft.status, at: draft.at, review: draft.review } : null });
  }
  for (const [name, d] of Object.entries(state.drafts)) {
    if (!out.some((n) => n.name === name)) out.push({ name, ...noteInfo(name), ...header(d.text), words: d.text.split(/\s+/).filter(Boolean).length, draft: { by: d.by, status: d.status, at: d.at, review: d.review }, isNew: true });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- lessons and resources ----------
const lessonLine = (l) => String(l.en || '').trim().replace(/^[-*]\s*/, '');
const LIVE = ['dang_thu', 'cho_duyet', 'da_duyet', 'trong_harness'];
function lessonsWords(state, disc, except) {
  return state.lessons.filter((l) => l.disc === disc && l.id !== except && LIVE.includes(l.status))
    .reduce((s, l) => s + lessonLine(l).split(/\s+/).filter(Boolean).length, 0);
}
async function lessonCheck(state, l) {
  const issues = [];
  for (const [k, label] of [['khi', 'Khi'], ['lam', 'Làm'], ['kiem', 'Kiểm']]) if (!String(l[k] || '').trim()) issues.push({ level: 'bad', msg: `Chưa điền ô ${label}` });
  if (!l.source?.own && !l.source?.file) issues.push({ level: 'warn', msg: 'Chưa chọn Nguồn (tệp trong Tài liệu, hoặc "kinh nghiệm của tôi")' });
  const en = lessonLine(l);
  if (!en) issues.push({ level: 'bad', msg: 'Chưa có bản tiếng Anh (bản vào harness): bấm "Chép prompt dịch", dán kết quả vào ô số 3' });
  else if (!/^when\b/i.test(en)) issues.push({ level: 'warn', msg: 'Bản tiếng Anh nên bắt đầu bằng "When …" để agent nhận ra lúc áp dụng' });
  issues.push(...await leaks([l.khi, l.lam, l.kiem, l.visao, en].join('\n')));
  const own = en.split(/\s+/).filter(Boolean).length;
  const used = lessonsWords(state, l.disc, l.id);
  if (used + own > LESSON_BUDGET) issues.push({ level: 'bad', msg: `File bài học ${DISC_FILE[l.disc]} sẽ có ${used + own} chữ, vượt ${LESSON_BUDGET}` });
  return { issues, words: own, used, limit: LESSON_BUDGET, file: `lessons-${DISC_FILE[l.disc]}.md` };
}
async function resourceCheck(state, f, content) {
  const issues = [];
  if (f.target !== 'harness') return { issues };
  if (!TEXT_EXT.has(f.ext)) issues.push({ level: 'bad', msg: `Tệp vào harness phải là tệp chữ (csv, json, md, txt, py); đây là .${f.ext}${f.ext === 'xlsx' ? ': đổi sang csv' : ''}` });
  if (f.size > RES_MAX_FILE) issues.push({ level: 'bad', msg: `Tệp ${Math.round(f.size / 1024)} KB, vượt 1 MB` });
  if (!['tu_lam', 'cong_khai'].includes(f.license)) issues.push({ level: 'bad', msg: 'Chỉ tệp tự làm hoặc công khai miễn phí mới vào harness (repo sẽ công khai)' });
  const use = String(f.use || '').trim();
  if (!use) issues.push({ level: 'bad', msg: 'Chưa có dòng "Use when" cho tệp (agent dựa vào đó để mở tệp)' });
  else if (use.split(/\s+/).length > 30) issues.push({ level: 'warn', msg: `"Use when" có ${use.split(/\s+/).length} chữ (tối đa 30)` });
  if (f.ext === 'py' && /\b(?:import|from)\s+(?:requests|urllib|socket|http)\b/.test(content || '')) issues.push({ level: 'bad', msg: 'Script có thư viện mạng: harness không được gọi web' });
  if (content && TEXT_EXT.has(f.ext)) issues.push(...await leaks(content));
  const live = state.files.filter((x) => x.target === 'harness' && x.id !== f.id && x.status !== 'tra_lai');
  if (live.length + 1 > RES_MAX_COUNT) issues.push({ level: 'bad', msg: `Tài nguyên sẽ có ${live.length + 1} tệp, vượt ${RES_MAX_COUNT}` });
  const total = live.reduce((s, x) => s + x.size, 0) + f.size;
  if (total > RES_MAX_TOTAL) issues.push({ level: 'bad', msg: `Tài nguyên sẽ nặng ${(total / 1048576).toFixed(1)} MB, vượt 5 MB` });
  return { issues };
}

// ---------- state ----------
function seed() {
  const at = new Date().toISOString();
  return { seq: 3, files: [], drafts: {}, requests: [], published: { version: 0, files: [] }, lessons: [
    { id: 'L1', seed: true, disc: 'S', topic: 'Khả năng chịu tải của hãng', tpl: 'bay', by: 'tuan', at, status: 'cho_duyet',
      khi: 'Đề cho bảng khả năng chịu tải hay độ cứng của hãng (sàn thép, liên kết, neo).',
      lam: 'Xác định bảng ghi giá trị danh định, LRFD (đã nhân φ) hay ASD (đã chia Ω) trước khi tính tỉ số chịu tải.',
      kiem: 'Tính tỉ số theo cả hai cách (từ giá trị danh định và từ giá trị bảng) phải ra cùng một số.',
      visao: 'Lẫn hệ số φ hay Ω làm sai 1,5–2 lần mà không báo lỗi.', source: { own: true, where: '' },
      en: 'When a vendor capacity or stiffness table is given, first establish whether it lists nominal, LRFD (φ applied) or ASD (Ω applied) values; check the demand/capacity ratio by both routes before using it, because mixing φ and Ω silently errs by 1.5–2x.' },
    { id: 'L2', seed: true, disc: 'E', topic: 'Hiệu chỉnh khả năng mang dòng', tpl: 'cong_thuc', by: 'chau', at, status: 'nhap',
      khi: 'Nhiệt độ môi trường của dây khác nhiệt độ gốc của bảng khả năng mang dòng.',
      lam: 'Nhân khả năng mang dòng của bảng với hệ số hiệu chỉnh nhiệt độ và hệ số số dây mang tải trong cùng ống trước khi chọn cỡ dây.',
      kiem: 'Dòng sau hiệu chỉnh ≥ dòng thiết kế; ghi rõ nhiệt độ gốc của bảng và cột nhiệt độ cách điện đã dùng.',
      visao: 'Bảng khả năng mang dòng lập ở một nhiệt độ gốc; dùng thẳng ở nơi nóng hơn sẽ chọn dây nhỏ quá.', source: { own: true, where: '' }, en: '' },
    { id: 'L3', seed: true, disc: 'M', topic: 'Lưu lượng nước theo tải nhiệt', tpl: 'cong_thuc', by: 'hung', at, status: 'dang_thu',
      khi: 'Phải tính lưu lượng nước lạnh hay nước nóng từ tải nhiệt và chênh lệch nhiệt độ.',
      lam: 'Dùng Q = ṁ·cp·ΔT; với nước theo đơn vị Mỹ: Q [Btu/h] = 500 × lưu lượng [gpm] × ΔT [°F].',
      kiem: 'Đổi lại một lần sang SI (kW, L/s, K) phải khớp; hệ số 500 chỉ đúng cho nước, glycol phải dùng hệ số riêng.',
      visao: 'Hay quên hệ số 500 chỉ dành cho nước, hoặc trộn °C với °F.', source: { own: true, where: '' },
      en: 'When sizing chilled or hot water flow from a heat load, use Q = m·cp·ΔT (for water in US units Q[Btu/h] = 500 × gpm × ΔT[°F]); check by a second SI calculation and use the glycol-specific factor instead of 500 for glycol mixes.' },
  ] };
}
async function load() {
  try { return JSON.parse(await readFile(STATE, 'utf8')); } catch { await mkdir(FILES, { recursive: true }); const s = seed(); await save(s); return s; }
}
async function save(s) { await mkdir(DATA, { recursive: true }); await writeFile(STATE, JSON.stringify(s, null, 1)); }
const nextId = (s, p) => `${p}${++s.seq}`;

// ---------- runs: which notes the agent got pushed and which it opened (real digests) ----------
async function runsNotes() {
  const out = [];
  for (const f of (await readdir(DIGESTS).catch(() => [])).filter((f) => f.endsWith('-task.json'))) {
    const d = JSON.parse(await readFile(join(DIGESTS, f), 'utf8'));
    const opened = new Set();
    for (const it of d.timeline) {
      const what = String(it.what || '');
      for (const m of what.matchAll(/\/tmp\/skills\/([\w-]+)\.md/g)) opened.add(m[1]);
      for (const m of what.matchAll(/\/tmp\/resources\/([\w./-]+)/g)) opened.add(`resources/${m[1]}`);
    }
    out.push({ trace: d.trace, task: d.task, started: d.started, ended: d.ended, pushed: d.notes_pushed || [],
      opened: [...opened].filter((n) => !(d.notes_pushed || []).includes(n)) });
  }
  const results = [];
  for (const task of await readdir(join(PROJECT, 'results')).catch(() => [])) {
    for (const run of await readdir(join(PROJECT, 'results', task)).catch(() => [])) {
      if (!run.startsWith('run-')) continue;
      const s = JSON.parse(await readFile(join(PROJECT, 'results', task, run, 'summary.json'), 'utf8').catch(() => 'null'));
      if (s) results.push({ task: s.task, date: s.date, score: s.score, status: s.status, harness: s.harness });
    }
  }
  for (const r of out) {
    const t = Date.parse(String(r.started).replace(' ', 'T'));
    const m = results.filter((x) => x.task === r.task && Math.abs(Date.parse(x.date.replace(' ', 'T')) - t) < 6 * 60e3)[0];
    if (m) Object.assign(r, { score: m.score, status: m.status, harness: m.harness });
  }
  return out;
}

async function coverage(state, notes) {
  const out = {};
  for (const d of ['E', 'M', 'C', 'S']) {
    const discs = d === 'M' ? ['M', 'F'] : [d];
    const noteWords = notes.filter((n) => discs.includes(n.disc) && n.type !== 'lessons').reduce((s, n) => s + n.words, 0);
    const lessons = state.lessons.filter((l) => discs.includes(l.disc) && ['da_duyet', 'trong_harness'].includes(l.status));
    const lw = lessons.reduce((s, l) => s + lessonLine(l).split(/\s+/).filter(Boolean).length, 0);
    const res = state.files.filter((f) => discs.includes(f.disc) && f.target === 'harness' && ['da_duyet', 'trong_harness'].includes(f.status));
    out[d] = { hidden: HIDDEN[d], words: noteWords + lw, perTask: Math.round((noteWords + lw) / HIDDEN[d]), lessons: lessons.length, resources: res.length };
  }
  return out;
}

// ---------- publish: what the run machine would pull into skills/ and resources/ ----------
async function publish(state, by) {
  const version = state.published.version + 1;
  const dir = join(PUBLISHED, `v${version}`);
  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, 'skills'), { recursive: true });
  await mkdir(join(dir, 'resources'), { recursive: true });
  const files = [];
  for (const l of state.lessons) if (l.status === 'da_duyet') l.status = 'trong_harness';
  for (const [d, name] of Object.entries(DISC_FILE)) {
    const list = state.lessons.filter((l) => l.disc === d && l.status === 'trong_harness');
    if (!list.length) continue;
    const label = { E: 'Electrical', M: 'Mechanical', F: 'Fire protection', C: 'Civil', S: 'Structural', G: 'General' }[d];
    const text = `# Team lessons: ${label}\nUse when: Any ${label.toLowerCase()} task; short checked rules from the team's reviews, read before calculating.\n\n${list.map((l) => `- ${lessonLine(l)}`).join('\n')}\n`;
    await writeFile(join(dir, 'skills', `lessons-${name}.md`), text);
    files.push({ path: `skills/lessons-${name}.md`, words: text.split(/\s+/).filter(Boolean).length, preview: text });
  }
  for (const [name, dft] of Object.entries(state.drafts)) {
    if (dft.status === 'da_duyet') dft.status = 'trong_harness';
    if (dft.status !== 'trong_harness') continue;
    await writeFile(join(dir, 'skills', `${name}.md`), dft.text);
    files.push({ path: `skills/${name}.md`, words: dft.text.split(/\s+/).filter(Boolean).length });
  }
  const index = ['# Team resources', 'Use when: a task needs a lookup table, a calculation script or a template listed below.', ''];
  for (const f of state.files) {
    if (f.target !== 'harness') continue;
    if (f.status === 'da_duyet') f.status = 'trong_harness';
    if (f.status !== 'trong_harness') continue;
    const disc = DISC_FILE[f.disc];
    await mkdir(join(dir, 'resources', disc), { recursive: true });
    await writeFile(join(dir, 'resources', disc, f.name.split('/').pop()), await readFile(join(FILES, f.id)));
    index.push(`- \`/tmp/resources/${disc}/${f.name.split('/').pop()}\`: ${f.use}`);
    files.push({ path: `resources/${disc}/${f.name.split('/').pop()}`, bytes: f.size });
  }
  if (index.length > 3) {
    await writeFile(join(dir, 'resources', 'INDEX.md'), index.join('\n') + '\n');
    files.push({ path: 'resources/INDEX.md', preview: index.join('\n') });
  }
  state.published = { version, at: new Date().toISOString(), by, files, dir: `.data/published/v${version}` };
  return state.published;
}

// ---------- http ----------
function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
async function body(req, max = 7 * 1024 * 1024) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw Object.assign(new Error('Quá cỡ: tối đa khoảng 4,5 MB mỗi lần gửi'), { code: 413 }); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}
const find = (state, type, id) => (type === 'lesson' ? state.lessons.find((x) => x.id === id) : type === 'file' ? state.files.find((x) => x.id === id) : state.drafts[id]);
const FLOW = { nhap: ['dang_thu'], tra_lai: ['dang_thu', 'nhap'], dang_thu: ['cho_duyet', 'nhap'], cho_duyet: ['da_duyet', 'tra_lai'], da_duyet: ['tra_lai'], trong_harness: [] };

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = decodeURIComponent(url.pathname);
  try {
    if (req.method === 'GET' && STATIC[path]) {
      const [f, dir] = STATIC[path];
      return send(res, 200, await readFile(join(dir, f)), MIME[extname(f)]);
    }
    const state = await load();
    if (path === '/api/state') {
      const notes = await listNotes(state);
      return send(res, 200, { state: { ...state, drafts: undefined }, notes, coverage: await coverage(state, notes),
        tasks: (await briefs()).tasks, runs: await runsNotes(), limits: { lesson: LESSON_BUDGET, resFile: RES_MAX_FILE, resTotal: RES_MAX_TOTAL, resCount: RES_MAX_COUNT, upload: MAX_UPLOAD } });
    }
    const nm = path.match(/^\/api\/note\/([a-z0-9-]+)$/);
    if (nm) {
      const current = await readFile(join(SKILLS, `${nm[1]}.md`), 'utf8').catch(() => '');
      return send(res, 200, { current, text: state.drafts[nm[1]]?.text ?? current, draft: state.drafts[nm[1]] || null });
    }
    const fm = path.match(/^\/api\/file\/([\w-]+)$/);
    if (fm && req.method === 'GET') {
      const f = state.files.find((x) => x.id === fm[1]);
      if (!f) return send(res, 404, { error: 'không có tệp' });
      return send(res, 200, await readFile(join(FILES, f.id)), MIME[`.${f.ext}`] || 'application/octet-stream');
    }
    if (req.method !== 'POST') return send(res, 404, { error: 'không có' });
    const b = await body(req);
    if (path === '/api/check') {
      if (b.kind === 'note') return send(res, 200, await noteCheck(b.name, b.text || ''));
      if (b.kind === 'lesson') return send(res, 200, await lessonCheck(state, b.lesson || {}));
      if (b.kind === 'file') {
        const f = state.files.find((x) => x.id === b.id);
        const content = f && TEXT_EXT.has(f.ext) ? await readFile(join(FILES, f.id), 'utf8') : '';
        return send(res, 200, await resourceCheck(state, { ...f, ...(b.meta || {}) }, content));
      }
    }
    if (path === '/api/lesson') {
      const l = b.lesson || {};
      const keep = ['disc', 'topic', 'tpl', 'khi', 'lam', 'kiem', 'visao', 'source', 'en'];
      let row = l.id && state.lessons.find((x) => x.id === l.id);
      if (!row) { row = { id: nextId(state, 'L'), by: b.by, at: new Date().toISOString(), status: 'nhap' }; state.lessons.unshift(row); }
      for (const k of keep) if (l[k] !== undefined) row[k] = l[k];
      row.updatedAt = new Date().toISOString();
      await save(state);
      return send(res, 200, { lesson: row });
    }
    if (path === '/api/file') {
      const data = Buffer.from(String(b.data || ''), 'base64');
      if (data.length > MAX_UPLOAD) return send(res, 413, { error: 'Tệp quá 4,5 MB: dùng link ngoài' });
      const name = String(b.name || '').replace(/\\/g, '/').split('/').filter((p) => p && p !== '..').join('/').slice(0, 200);
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (['html', 'htm', 'svg', 'js', 'exe', 'bat', 'cmd', 'ps1', 'sh', 'zip'].includes(ext)) return send(res, 400, { error: `Không nhận tệp .${ext}` });
      const id = `f${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
      await mkdir(FILES, { recursive: true });
      await writeFile(join(FILES, id), data);
      const m = b.meta || {};
      const row = { id, name, ext, size: data.length, disc: m.disc || 'G', topic: m.topic || '', kind: m.kind || 'ghi_chu', license: m.license || 'tu_lam',
        target: m.target || 'tham_khao', use: m.use || '', link: m.link || '', fromZip: m.fromZip || '', by: b.by, at: new Date().toISOString(), status: 'nhap' };
      state.files.unshift(row);
      await save(state);
      return send(res, 200, { file: row });
    }
    if (path === '/api/file-meta') {
      const f = state.files.find((x) => x.id === b.id);
      for (const k of ['disc', 'topic', 'kind', 'license', 'target', 'use', 'link']) if (b.meta?.[k] !== undefined) f[k] = b.meta[k];
      await save(state);
      return send(res, 200, { file: f });
    }
    if (path === '/api/draft') {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.name || '')) return send(res, 400, { error: 'Tên note không hợp lệ' });
      state.drafts[b.name] = { ...(state.drafts[b.name] || { status: 'nhap' }), text: String(b.text || ''), by: b.by, at: new Date().toISOString() };
      if (state.drafts[b.name].status === 'trong_harness') state.drafts[b.name].status = 'nhap';
      await save(state);
      return send(res, 200, { ok: true });
    }
    if (path === '/api/status') {
      const item = find(state, b.type, b.id);
      if (!item) return send(res, 404, { error: 'không có' });
      if (!(FLOW[item.status] || []).includes(b.status)) return send(res, 409, { error: `Không chuyển được từ ${item.status} sang ${b.status}` });
      if (['da_duyet', 'tra_lai'].includes(b.status) && b.by !== 'chau') return send(res, 403, { error: 'Chỉ Châu duyệt' });
      item.status = b.status;
      if (b.review) item.review = { ...b.review, by: b.by, at: new Date().toISOString() };
      await save(state);
      return send(res, 200, { ok: true });
    }
    if (path === '/api/request') {
      const r = { id: nextId(state, 'R'), type: b.type, item: b.id, tasks: (b.tasks || []).slice(0, 2), by: b.by, at: new Date().toISOString(), status: 'cho_bat' };
      state.requests.unshift(r);
      await save(state);
      return send(res, 200, { request: r });
    }
    if (path === '/api/request-run') {
      if (b.by !== 'chau') return send(res, 403, { error: 'Chỉ Châu bật chạy thử' });
      const r = state.requests.find((x) => x.id === b.id);
      r.status = 'xong_mau';
      r.doneAt = new Date().toISOString();
      await save(state);
      return send(res, 200, { request: r });
    }
    if (path === '/api/publish') {
      if (b.by !== 'chau') return send(res, 403, { error: 'Chỉ Châu xuất bản' });
      const p = await publish(state, b.by);
      await save(state);
      return send(res, 200, { published: p });
    }
    return send(res, 404, { error: 'không có' });
  } catch (e) {
    return send(res, e.code === 413 ? 413 : 500, { error: e.message });
  }
}).listen(PORT, () => console.log(`workspace prototype on http://localhost:${PORT}`));

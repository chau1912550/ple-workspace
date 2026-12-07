// PLE knowledge workspace (prototype). Node built-ins only. Run: node server.mjs → http://localhost:5181
// Paths to the hackathon project come from config.json (copy config.example.json). The server reads the project's
// skills/ notes, task briefs (server side only, for the leak checks; never sent to the browser), results summaries
// and run digests. It writes only under .data/ here: it never touches the project's skills/.
import { createServer } from 'node:http';
import { readFile, writeFile, readdir, mkdir, stat, rm } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';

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
// Every html, css and js file directly in public/ (no subfolders, no other types).
const STATIC = { '/': ['index.html', PUB] };
for (const f of await readdir(PUB)) if (/^[\w-]+\.(?:html|css|js)$/.test(f)) STATIC[`/${f}`] = [f, PUB];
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
  const ids = []; const g = new Set(); const names = new Set(); const tasks = []; const byId = {};
  for (const f of (await readdir(BRIEFS)).filter((f) => f.endsWith('.md') && f !== 'README.md')) {
    const id = f.slice(0, -3);
    ids.push(id);
    const full = await readFile(join(BRIEFS, f), 'utf8');
    const instr = full.split('## Instruction').pop();
    // The harness counts a task as "with apps" when it offers MCP servers; the brief lists them under "## MCP servers".
    const mcp = (full.split(/^## MCP servers\s*$/m)[1] || '').split(/^## /m)[0];
    byId[id] = { instr, hasApps: /^- \S/m.test(mcp) };
    for (const x of grams(words(instr))) g.add(x);
    for (const m of instr.matchAll(/\b([A-Z][a-z]{2,}(?: [A-Z][a-z]{2,}){1,2})\b/g)) names.add(m[1]);
  }
  for (const c of ['Use When', 'The Agent', 'Project Record', 'Final Message']) names.delete(c);
  const tsv = await readFile(join(BRIEFS, 'INDEX.tsv'), 'utf8').catch(() => '');
  const DMAP = { Electrical: 'E', Mechanical: 'M', Civil: 'C', Structural: 'S' };
  for (const line of tsv.split(/\r?\n/)) {
    const [id, disc, grading] = line.split('\t');
    if (id && ids.includes(id)) tasks.push({ id, disc: DMAP[(disc || '').split(' ')[0]] || '?', grading, hasApps: byId[id].hasApps });
  }
  BRIEF = { ids, grams: g, names, tasks, byId };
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

// ---------- routing: the same note choice as agy-harness/harness.py (notes_for, pick_families, pick_skills) ----------
// Keep in step with DISCIPLINE_WORDS in harness.py: the patterns are copied as they are (lower-cased text).
const DISCIPLINE_WORDS = {
  electrical: [String.raw`\bnec\b`, String.raw`\bnfpa 70`, String.raw`\bieee (?:1547|1584|519|80)\b`, String.raw`\bdivision 26\b`,
    String.raw`\b(?:one|single)-line`, String.raw`\bpanel ?(?:board|schedule)`, String.raw`\bswitch(?:gear|board)`, String.raw`\bfeeders?\b`,
    String.raw`\bbranch circuit`, String.raw`\bampacity`, String.raw`\bvoltage drop`, String.raw`\bduct ?banks?\b`, String.raw`\bcables?\b`,
    String.raw`\bconductors?\b`, String.raw`\bshort[- ]circuit`, String.raw`\bfault current`, String.raw`\barc[- ]flash`, String.raw`\brelays?\b`,
    String.raw`\brecloser`, String.raw`\btransformers?\b`, String.raw`\bkva\b`, String.raw`\bkcmil\b`, String.raw`\bawg\b`, String.raw`\bground(?:ing|ed)\b`,
    String.raw`\binterconnection`, String.raw`\bpre-application`, String.raw`\bhosting capacity`, String.raw`\bpermission to operate`,
    String.raw`\bbackfeed`, String.raw`\bwitness test`, String.raw`\bphotovoltaic`, String.raw`\bsolar\b`, String.raw`\bpv\b`, String.raw`\binverters?\b`,
    String.raw`\bbess\b`, String.raw`\bgenerators?\b`, String.raw`\bups\b`, String.raw`\bbreakers?\b`, String.raw`\bkv\b`, String.raw`\benergiz`,
    String.raw`\bdevice takeoff`, String.raw`\bluminaire`, String.raw`\belectrical\b`, String.raw`\bdevices?\b`, String.raw`\breceptacles?\b`,
    String.raw`\blighting\b`, String.raw`\bpdus?\b`, String.raw`\bbusway`],
  mechanical: [String.raw`\bhvac\b`, String.raw`\bchillers?\b`, String.raw`\bchilled`, String.raw`\bcooling tower`, String.raw`\bcondenser`,
    String.raw`\bpumps?\b`, String.raw`\bpiping\b`, String.raw`\bductwork`, String.raw`\bducts?\b(?! ?banks?)`, String.raw`\bcfm\b`, String.raw`\bgpm\b`,
    String.raw`\bthermal\b`, String.raw`\bmep\b`, String.raw`\bflush`, String.raw`\bpassivation`, String.raw`\bboilers?\b`, String.raw`\bair[- ]handl`,
    String.raw`\bahu`, String.raw`\brefrigera`, String.raw`\bventilation`, String.raw`\bplumbing`, String.raw`\bheat exchanger`, String.raw`\bheat rejection`,
    String.raw`\bairflow`, String.raw`\bpsychrometr`, String.raw`\bcoils?\b`, String.raw`\bdampers?\b`, String.raw`\bvav\b`, String.raw`\bcrah\b`,
    String.raw`\bcrac\b`, String.raw`\btest(?:ing)?,? and balanc`, String.raw`\btab report`, String.raw`\bsequences? of operation`, String.raw`\bashrae`,
    String.raw`\blife[- ]cycle cost`, String.raw`\bdomestic water`, String.raw`\bsteam\b`, String.raw`\bhydronic`],
  fire: [String.raw`\bfire\b`, String.raw`\bfds\b`, String.raw`\bfirefoam`, String.raw`\bcfd\b`, String.raw`\blarge-eddy`, String.raw`\bsmoke\b`,
    String.raw`\bsprinklers?\b`, String.raw`\bheat release`, String.raw`\bhrr\b`, String.raw`\btenability`, String.raw`\begress\b`, String.raw`\bfurnace`,
    String.raw`\bflames?\b`, String.raw`\b(?:astm )?e119\b`, String.raw`\bul 263\b`, String.raw`\bnfpa (?:13|14|20|72|92|101)\b`,
    String.raw`\bfire[- ]resistance`, String.raw`\baset\b`, String.raw`\brset\b`, String.raw`\bplumes?\b`, String.raw`\bstandpipe`, String.raw`\bfire pump`,
    String.raw`\bwildfire`, String.raw`\bfire[- ]?rat`],
  structural: [String.raw`\basce 7`, String.raw`\baisc\b`, String.raw`\baci 318`, String.raw`\bsdi\b`, String.raw`\bsji\b`, String.raw`\bdiaphragms?\b`,
    String.raw`\bshear walls?\b`, String.raw`\bseismic`, String.raw`\bwind loads?\b`, String.raw`\broof deck`, String.raw`\bdecks?\b`, String.raw`\bbeams?\b`,
    String.raw`\bjoists?\b`, String.raw`\bgirders?\b`, String.raw`\bbraced frame`, String.raw`\bmoment frame`, String.raw`\blateral\b`, String.raw`\bdrift\b`,
    String.raw`\bcollectors?\b`, String.raw`\bchords?\b`, String.raw`\bparapets?\b`, String.raw`\bsnow\b`, String.raw`\bbase shear`, String.raw`\banchor(?:age|s)?\b`,
    String.raw`\bwelds?\b`, String.raw`\bbase plates?`, String.raw`\bsteel frame`, String.raw`\bframe extension`, String.raw`\bengineer[- ]of[- ]record`,
    String.raw`\beor\b`, String.raw`\bprecast`, String.raw`\breinforc`, String.raw`\bpunching`, String.raw`\bequipment supports?`, String.raw`\bdunnage`,
    String.raw`\breshoring`, String.raw`\bscaffold`],
  civil: [String.raw`\bsettlement`, String.raw`\bfootings?\b`, String.raw`\bfoundations?\b`, String.raw`\bgeotechnical`, String.raw`\bborings?\b`,
    String.raw`\bgrading\b`, String.raw`\bdrainage`, String.raw`\bstorm ?water`, String.raw`\bstorm drain`, String.raw`\bspillway`, String.raw`\bexcavation`,
    String.raw`\bshoring`, String.raw`\bcompaction`, String.raw`\bearthwork`, String.raw`\bestimate`, String.raw`\bsite plan`, String.raw`\blandscape`,
    String.raw`\bwetland`, String.raw`\bculverts?\b`, String.raw`\bdetention`, String.raw`\bmanholes?\b`, String.raw`\bsewer`, String.raw`\bwater mains?\b`,
    String.raw`\bpavement`, String.raw`\bproctor`, String.raw`\bsoils?\b`, String.raw`\bgroundwater`, String.raw`\bberm\b`, String.raw`\briprap`,
    String.raw`\berosion`, String.raw`\bswppp\b`, String.raw`\beasements?\b`, String.raw`\bsetbacks?\b`],
};
const DW_RE = Object.fromEntries(Object.entries(DISCIPLINE_WORDS).map(([k, list]) => [k, list.map((p) => new RegExp(p, 'g'))]));
const ALWAYS_NOTES = ['general', 'reading-documents', 'office-outputs'];
const HARNESS_DISC = { E: 'electrical', M: 'mechanical', F: 'fire', C: 'civil', S: 'structural' };
// What a task's own discipline expects the harness to pick (fire tasks are filed under Mechanical in the index).
const EXPECT = { E: ['electrical'], M: ['mechanical', 'fire'], C: ['civil'], S: ['structural'] };
function pickFamilies(text, hasApps, skills) {
  const isBim = /ifcopenshell|\bifc4\b|\bbim model\b|\bmodel\.ifc\b|(?:deliver|submit|produce|generate|write|build|output|create|save)[^.\n]{0,50}(?:\.ifc\b|\bifc\b)/.test(text);
  const isCalc = /submission\.zip|\b[\w-]+\.zip\b|constraint[_ ]register|\btemplates\//.test(text);
  const isRecord = hasApps || (!isCalc && !isBim && /\.docx\b|\bword (?:document|memo|letter|note|technical note)\b|\bmemo\b|\bmemorandum\b|\bletter\b|\breply\b|\bresponse\b|\bdisposition\b|acceptance (?:determination|record)|technical note|where to put your answer|for (?:my|the [^.\n]{0,30}) signature/.test(text));
  const fam = [];
  if (isBim) fam.push('family-bim-ifc');
  if (isCalc) fam.push('family-calc-package');
  if (isRecord || !fam.length) fam.push('family-project-record');
  return fam.filter((n) => skills.has(n));
}
function disciplineHits(text, skills) {
  const out = {};
  for (const [d, list] of Object.entries(DW_RE)) if (skills.has(d)) out[d] = list.reduce((s, re) => s + (text.match(re) || []).length, 0);
  return out;
}
// Python sorts (count, name) pairs in reverse: ties go to the name later in the alphabet. Keep that.
const pickSkills = (hits, limit = 2) => Object.entries(hits).filter(([, c]) => c > 0)
  .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1)).map(([d]) => d).slice(0, limit);

// The knowledge "being tried": what is in harness now, plus every item in test, review or approved, plus the item looked at.
const STAGED = ['dang_thu', 'cho_duyet', 'da_duyet', 'trong_harness'];
function lessonsText(list, d) {
  const label = { E: 'Electrical', M: 'Mechanical', F: 'Fire protection', C: 'Civil', S: 'Structural', G: 'General' }[d];
  return `# Team lessons: ${label}\nUse when: Any ${label.toLowerCase()} task; short checked rules from the team's reviews, read before calculating.\n\n${list.map((l) => `- ${lessonLine(l)}`).join('\n')}\n`;
}
async function stagedSkills(state, item) {
  const map = new Map(); // name -> { text, staged }
  for (const f of (await readdir(SKILLS)).filter((f) => f.endsWith('.md'))) map.set(f.slice(0, -3), { text: await readFile(join(SKILLS, f), 'utf8'), staged: false });
  for (const [name, d] of Object.entries(state.drafts)) {
    const mine = item?.type === 'note' && item.id === name;
    if (STAGED.includes(d.status) || mine) map.set(name, { text: d.text, staged: d.status !== 'trong_harness' || mine, item: mine });
  }
  for (const [d, name] of Object.entries(DISC_FILE)) {
    const list = state.lessons.filter((l) => l.disc === d && lessonLine(l) && (STAGED.includes(l.status) || (item?.type === 'lesson' && item.id === l.id)));
    if (!list.length) continue;
    const isItem = item?.type === 'lesson' && list.some((l) => l.id === item.id);
    map.set(`lessons-${name}`, { text: lessonsText(list, d), staged: list.some((l) => l.status !== 'trong_harness') || isItem, item: isItem, lessons: true, disc: d });
  }
  return map;
}
const nWords = (t) => String(t).split(/\s+/).filter(Boolean).length;
async function routeFor(state, taskId, item, lessonsPushed) {
  const b = await briefs();
  const t = b.byId[taskId];
  const meta = b.tasks.find((x) => x.id === taskId);
  if (!t || !meta) return null;
  const map = await stagedSkills(state, item);
  const skills = new Set(map.keys());
  const text = t.instr.toLowerCase();
  const families = pickFamilies(text, t.hasApps, skills);
  const hits = disciplineHits(text, skills);
  const picked = pickSkills(hits);
  const why = {};
  for (const n of ALWAYS_NOTES) why[n] = 'Luôn đẩy';
  for (const n of families) why[n] ??= 'Dạng bài';
  for (const n of picked) why[n] ??= `Ngành: ${hits[n]} từ khớp`;
  // Change 1 of the harness (WORKSPACE.md §4): lessons-<discipline> goes with each picked discipline.
  if (lessonsPushed) for (const n of picked) if (skills.has(`lessons-${n}`)) why[`lessons-${n}`] ??= 'Bài học của ngành được chọn';
  if (lessonsPushed && skills.has('lessons-general')) why['lessons-general'] ??= 'Bài học chung';
  const pushedNames = Object.keys(why).filter((n) => skills.has(n));
  const pushed = pushedNames.map((n) => ({ name: n, why: why[n], words: nWords(map.get(n).text), staged: !!map.get(n).staged, item: !!map.get(n).item }));
  const catalog = [...skills].sort().filter((n) => !pushedNames.includes(n)).map((n) => {
    const h = header(map.get(n).text);
    return { name: n, line: `- \`/tmp/skills/${n}.md\` (${h.title})${h.use ? `: ${h.use}` : ''}`, staged: !!map.get(n).staged, item: !!map.get(n).item };
  });
  let placement = { where: 'none', text: 'Chưa chọn mục để xem nó nằm đâu.' };
  if (item?.type === 'file') {
    placement = { where: 'later', text: 'Tệp tài nguyên vào /tmp/resources/ và dòng của nó vào danh mục resources/INDEX.md khi harness có sửa đổi số 2 (việc của Phương). Hiện harness chưa chép resources/.' };
  } else if (item) {
    const p = pushed.find((x) => x.item); const c = catalog.findIndex((x) => x.item);
    if (p) placement = { where: 'prompt', text: `Vào thẳng prompt qua ${p.name}.md (${p.why.toLowerCase()}). Agent đọc nó trước khi làm bài.` };
    else if (c >= 0) {
      const lessonNote = item.type === 'lesson' ? (lessonsPushed ? ` Bài này harness không chọn ngành của bài học, nên file bài học chỉ nằm trong danh mục.` : ' Harness chưa có sửa đổi số 1, nên file bài học chỉ nằm trong danh mục; sau sửa đổi nó được đẩy vào prompt khi ngành đó được chọn.') : '';
      placement = { where: 'catalog', text: `Chỉ nằm trong danh mục (dòng ${c + 1}/${catalog.length}). Agent thấy dòng "Use when" và tự quyết có mở hay không.${lessonNote}` };
    } else placement = { where: 'none', text: item.type === 'lesson' ? 'Bài học chưa có bản tiếng Anh nên chưa vào file bài học nào.' : 'Mục này chưa vào bản đang thử.' };
  }
  const expect = EXPECT[meta.disc] || [];
  return { task: taskId, disc: meta.disc, grading: meta.grading, hasApps: t.hasApps, families, hits, picked, pushed, catalog, placement,
    words: pushed.reduce((s, x) => s + x.words, 0), routeOk: !expect.length || picked.some((d) => expect.includes(d)) };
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
// Collections added by the redesign (docs/REDESIGN.md); older state files get them empty.
const EXTRA = () => ({ tickets: [], verdicts: {}, tests: [], activity: [], harnessTodo: {}, versions: [], engChecks: {}, comments: [] });
async function load() {
  let s;
  try { s = JSON.parse(await readFile(STATE, 'utf8')); } catch { await mkdir(FILES, { recursive: true }); s = seed(); await save(s); }
  for (const [k, v] of Object.entries(EXTRA())) if (s[k] === undefined) s[k] = v;
  return s;
}
function log(state, by, what, href = '') {
  state.activity.unshift({ at: new Date().toISOString(), by, what: String(what).slice(0, 240), href });
  state.activity.length = Math.min(state.activity.length, 200);
}
// Who gets a ticket by flag class (run_digest.py CLASSES), and who keeps each discipline.
const CLASS_OWNER = { ha_tang: 'hoc', cong_cu: 'phuong', nhip: 'phuong', ket_thuc: 'phuong', code_agent: 'phuong' };
const ownerFor = (cls, disc) => CLASS_OWNER[cls] || OWNER[disc] || 'chau';
async function save(s) { await mkdir(DATA, { recursive: true }); await writeFile(STATE, JSON.stringify(s, null, 1)); }
const nextId = (s, p) => `${p}${++s.seq}`;

// ---------- runs: which notes the agent got pushed and which it opened (real digests) ----------
// Scores only: results/<task>/run-*/summary.json. Never grader/ or artifacts/.
async function scores() {
  const out = [];
  for (const task of await readdir(join(PROJECT, 'results')).catch(() => [])) {
    for (const run of await readdir(join(PROJECT, 'results', task)).catch(() => [])) {
      if (!run.startsWith('run-')) continue;
      const s = JSON.parse(await readFile(join(PROJECT, 'results', task, run, 'summary.json'), 'utf8').catch(() => 'null'));
      if (s) out.push({ task: s.task, run: s.run, date: s.date, score: s.score, status: s.status, harness: s.harness, model: s.model,
        // Same rule as tools/collect_results.py: only "measured" runs count (not quota, crash, harness error).
        judge: s.judge || '', minutes: Math.round((s.seconds || 0) / 6) / 10, valid: typeof s.measured === 'boolean' ? s.measured : String(s.status) === 'ok' });
    }
  }
  return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
const readDigest = async (f) => JSON.parse(await readFile(join(DIGESTS, f), 'utf8'));
function openedNotes(d) {
  const opened = new Set();
  for (const it of d.timeline || []) {
    const what = String(it.what || '');
    for (const m of what.matchAll(/\/tmp\/skills\/([\w-]+)\.md/g)) opened.add(m[1]);
    for (const m of what.matchAll(/\/tmp\/resources\/([\w./-]+)/g)) opened.add(`resources/${m[1]}`);
  }
  return [...opened].filter((n) => !(d.notes_pushed || []).includes(n));
}
const matchScore = (all, task, started) => {
  const t = Date.parse(String(started).replace(' ', 'T'));
  return all.find((x) => x.task === task && Math.abs(Date.parse(String(x.date).replace(' ', 'T')) - t) < 6 * 60e3);
};
// One line per digest (the run_digest.py output): enough for lists, desks and the engineer queue.
async function runsNotes(all) {
  const out = [];
  for (const f of (await readdir(DIGESTS).catch(() => [])).filter((f) => f.endsWith('-task.json'))) {
    const d = await readDigest(f);
    const codes = {}; const classes = {};
    for (const fl of d.flags || []) { codes[fl.id] = (codes[fl.id] || 0) + 1; classes[fl.class] = (classes[fl.class] || 0) + 1; }
    const r = { trace: d.trace, task: d.task, started: d.started, ended: d.ended, model: d.model, effort: d.effort, minutes: d.minutes_used,
      limit: d.minutes_limit, rounds: (d.rounds || []).length, pushed: d.notes_pushed || [], opened: openedNotes(d), codes, classes,
      flags: (d.flags || []).map((fl) => ({ key: fl.key, id: fl.id, cls: fl.class, sev: fl.sev, title: fl.title, step: fl.step, round: fl.round,
        excerpt: String(fl.excerpt || '').slice(0, 400), source: fl.source || '' })) };
    const m = matchScore(all, d.task, d.started);
    if (m) Object.assign(r, { score: m.score, status: m.status, harness: m.harness, valid: m.valid });
    out.push(r);
  }
  return out.sort((a, b) => String(b.started).localeCompare(String(a.started)));
}
let FLAG_CATALOG = null;
async function flagCatalog() {
  FLAG_CATALOG ??= JSON.parse(await readFile(join(DIGESTS, 'catalog.json'), 'utf8').catch(() => '{"classes":{},"flags":{}}'));
  return FLAG_CATALOG;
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
  // What this version adds: the approved items. Tickets linked to them wait for a new run to be measured.
  const added = [
    ...state.lessons.filter((l) => l.status === 'da_duyet').map((l) => ({ type: 'lesson', id: l.id, title: l.topic || l.id })),
    ...Object.entries(state.drafts).filter(([, d]) => d.status === 'da_duyet').map(([n]) => ({ type: 'note', id: n, title: `${n}.md` })),
    ...state.files.filter((f) => f.target === 'harness' && f.status === 'da_duyet').map((f) => ({ type: 'file', id: f.id, title: f.name })),
  ];
  for (const t of state.tickets) {
    if (t.status !== 'dong' && (t.links || []).some((k) => added.some((a) => a.type === k.type && a.id === k.id))) { t.status = 'cho_do'; t.version = version; t.updatedAt = new Date().toISOString(); }
  }
  // Lessons merged into a note (#6) leave lessons-<ngành>.md in the version that publishes that note.
  const notesOut = Object.entries(state.drafts).filter(([, d]) => d.status === 'da_duyet').map(([n]) => n);
  const merged = state.lessons.filter((l) => l.mergeInto && notesOut.includes(l.mergeInto) && ['trong_harness', 'da_duyet'].includes(l.status));
  for (const l of merged) { l.status = 'da_gop'; l.mergedIn = version; }
  if (merged.length) log(state, by, `gộp ${merged.length} bài học vào ${[...new Set(merged.map((l) => l.mergeInto))].join(', ')} (phiên bản ${version})`, '#/bai-hoc');
  for (const l of state.lessons) if (l.status === 'da_duyet') l.status = 'trong_harness';
  for (const [d, name] of Object.entries(DISC_FILE)) {
    const list = state.lessons.filter((l) => l.disc === d && l.status === 'trong_harness');
    if (!list.length) continue;
    const text = lessonsText(list, d);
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
  state.versions.unshift({ version, at: state.published.at, by, files: files.length, items: added });
  log(state, by, `xuất bản phiên bản kiến thức ${version} (${added.length} mục mới)`, '#/thu?tab=xuat-ban');
  return state.published;
}

// ---------- similar items: a lesson or note that already says nearly the same thing ----------
const STOP = new Set('when with that this from have will must into than then them they their there were what which while also only each other used uses using task tasks before after given does make more most such these those should would could value values check first agent where note notes table tables khi làm kiểm trong được những theo một cho của với các không này phải trước người hoặc bằng'.split(' '));
const terms = (t) => new Set((String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length >= 4 && !STOP.has(w)));
function overlap(a, b) {
  if (a.size < 4 || b.size < 4) return 0;
  let n = 0; for (const w of a) if (b.has(w)) n++;
  return n / Math.min(a.size, b.size);
}
async function similar(state, text, self) {
  const q = terms(text);
  const out = [];
  for (const l of state.lessons) {
    if (self?.type === 'lesson' && l.id === self.id) continue;
    for (const body of [lessonLine(l), [l.khi, l.lam, l.kiem].join(' ')]) {
      const s = overlap(q, terms(body));
      if (s >= 0.4) { out.push({ type: 'lesson', id: l.id, title: l.topic || l.id, snippet: body.slice(0, 220), score: s }); break; }
    }
  }
  for (const f of (await readdir(SKILLS)).filter((f) => f.endsWith('.md'))) {
    const name = f.slice(0, -3);
    if (self?.type === 'note' && self.id === name) continue;
    const parts = (await readFile(join(SKILLS, f), 'utf8')).split(/\n\s*\n|\n(?=#)/);
    let best = null;
    for (const p of parts) { const s = overlap(q, terms(p)); if (s >= 0.4 && (!best || s > best.score)) best = { type: 'note', id: name, title: `${name}.md`, snippet: p.trim().slice(0, 220), score: s }; }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5).map((x) => ({ ...x, score: Math.round(x.score * 100) }));
}

// ---------- routing over all tasks and the note catalog (Phương's tools) ----------
async function routesAll(state, notes, runs) {
  const b = await briefs();
  const lessonsPushed = !!state.harnessTodo[1]?.done;
  const matrix = [];
  for (const t of b.tasks) {
    const r = await routeFor(state, t.id, null, lessonsPushed);
    matrix.push({ task: t.id, disc: t.disc, grading: t.grading, hasApps: r.hasApps, families: r.families, picked: r.picked, hits: r.hits,
      words: r.words, routeOk: r.routeOk, pushed: r.pushed.map((p) => p.name) });
  }
  const opened = {};
  for (const r of runs) for (const n of r.opened) opened[n] = (opened[n] || 0) + 1;
  const pushedIn = {};
  for (const m of matrix) for (const n of m.pushed) pushedIn[n] = (pushedIn[n] || 0) + 1;
  const lint = notes.map((n) => ({ name: n.name, disc: n.disc, type: n.type, title: n.title, use: n.use, useWords: nWords(n.use),
    pushedIn: pushedIn[n.name] || 0, opened: opened[n.name] || 0, terms: terms(n.use) }));
  for (const a of lint) {
    a.overlaps = lint.filter((b2) => b2 !== a && a.type === 'ref' && b2.type === 'ref').map((b2) => ({ name: b2.name, score: overlap(a.terms, b2.terms) }))
      .filter((x) => x.score >= 0.5).sort((x, y) => y.score - x.score).slice(0, 3).map((x) => ({ ...x, score: Math.round(x.score * 100) }));
  }
  for (const a of lint) delete a.terms;
  return { matrix, lint, lessonsPushed, runsCount: runs.length, patterns: DISCIPLINE_WORDS };
}

// ---------- routing sandbox (#7): try a rule on all 29 tasks without touching harness.py ----------
// Rule tried: keep the second discipline only if its hits reach `ratio` of the first and at least `minHits`;
// optionally add or remove keyword patterns. The real routing (routeFor) stays the copy of harness.py.
function pickWith(hits, o) {
  const ranked = Object.entries(hits).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1)).map(([d]) => d).slice(0, o.limit);
  if (ranked.length === 2 && (hits[ranked[1]] < o.ratio * hits[ranked[0]] || hits[ranked[1]] < o.minHits)) ranked.length = 1;
  return ranked;
}
async function simulateRoutes(state, body) {
  const o = { ratio: Math.min(1, Math.max(0, Number(body.ratio) || 0)), minHits: Math.min(100, Math.max(0, Math.round(Number(body.minHits) || 0))), limit: Number(body.limit) === 1 ? 1 : 2 };
  const dw = Object.fromEntries(Object.entries(DISCIPLINE_WORDS).map(([k, v]) => [k, [...v]]));
  for (const r of (body.remove || []).slice(0, 40)) if (dw[r.disc]) dw[r.disc] = dw[r.disc].filter((p) => p !== r.pattern);
  for (const a of (body.add || []).slice(0, 40)) {
    if (!dw[a.disc]) throw Object.assign(new Error(`Không có ngành ${a.disc}`), { code: 400 });
    const p = String(a.pattern || '').slice(0, 80);
    try { new RegExp(p, 'g'); } catch { throw Object.assign(new Error(`Mẫu từ khóa không hợp lệ: ${p}`), { code: 400 }); }
    if (p && !dw[a.disc].includes(p)) dw[a.disc].push(p);
  }
  const re = Object.fromEntries(Object.entries(dw).map(([k, list]) => [k, list.map((p) => new RegExp(p, 'g'))]));
  const b = await briefs();
  const map = await stagedSkills(state, null);
  const skills = new Set(map.keys());
  const lessonsPushed = !!state.harnessTodo[1]?.done;
  const words = (names) => names.filter((n) => skills.has(n)).reduce((s, n) => s + nWords(map.get(n).text), 0);
  const pushedOf = (fam, picked) => [...new Set([...ALWAYS_NOTES, ...fam, ...picked, ...(lessonsPushed ? picked.map((d) => `lessons-${d}`) : [])])];
  const rows = [];
  for (const t of b.tasks) {
    const text = b.byId[t.id].instr.toLowerCase();
    const fam = pickFamilies(text, b.byId[t.id].hasApps, skills);
    const baseHits = disciplineHits(text, skills);
    const simHits = {};
    for (const [d, list] of Object.entries(re)) if (skills.has(d)) simHits[d] = list.reduce((s, r) => s + (text.match(r) || []).length, 0);
    const basePicked = pickSkills(baseHits); const simPicked = pickWith(simHits, o);
    const expect = EXPECT[t.disc] || [];
    rows.push({ task: t.id, disc: t.disc, baseHits, simHits, basePicked, simPicked, baseWords: words(pushedOf(fam, basePicked)), simWords: words(pushedOf(fam, simPicked)),
      baseOk: !expect.length || basePicked.some((d) => expect.includes(d)), simOk: !expect.length || simPicked.some((d) => expect.includes(d)) });
  }
  const changed = rows.filter((r) => r.basePicked.join() !== r.simPicked.join());
  const saved = rows.reduce((s, r) => s + r.baseWords - r.simWords, 0);
  return { opts: o, rows, summary: { tasks: rows.length, changed: changed.length, saved, savedPerChanged: changed.length ? Math.round(saved / changed.length) : 0,
    savedPerTask: Math.round(saved / rows.length), baseOff: rows.filter((r) => !r.baseOk).length, simOff: rows.filter((r) => !r.simOk).length,
    lost: rows.filter((r) => r.baseOk && !r.simOk).map((r) => r.task) } };
}

// ---------- comments (#5): @Tên nhắc người, chỉ thông báo trong web ----------
const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const USERS = ['chau', 'phuong', 'hoc', 'tuan', 'hung'];
const mentionsIn = (text, by) => [...new Set([...String(text).matchAll(/@([\p{L}]+)/gu)].map((m) => fold(m[1])).filter((u) => USERS.includes(u) && u !== by))];
async function commentTarget(state, type, id) {
  if (type === 'ticket') return !!state.tickets.find((t) => t.id === id);
  if (type === 'lesson') return !!state.lessons.find((l) => l.id === id);
  if (type === 'file') return !!state.files.find((f) => f.id === id);
  if (type === 'note') return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && (!!state.drafts[id] || !!(await stat(join(SKILLS, `${id}.md`)).catch(() => null)));
  return false;
}
const str = (v, n) => String(v ?? '').slice(0, n);

// ---------- run machine status (Học): only when asked, read-only (tools/queue_alive.sh) ----------
function machine() {
  const wslPath = String(PROJECT).replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/mnt/${d.toLowerCase()}`);
  const distro = CONFIG.wslDistro || 'Ubuntu-24.04';
  return new Promise((resolve) => {
    execFile('wsl.exe', ['-d', distro, '-u', 'root', '--', 'bash', `${wslPath}/tools/queue_alive.sh`], { timeout: 15000, windowsHide: true },
      (err, out, errOut) => {
        const lines = String(out || '').replace(/\0/g, '').trim().split(/\r?\n/).filter(Boolean);
        resolve({ ok: !err && lines.length > 0, alive: lines.at(-1) === 'ALIVE', last: lines.slice(0, -1).join('\n').slice(0, 600),
          error: err ? String(errOut || err.message).replace(/\0/g, '').slice(0, 300) : '', at: new Date().toISOString() });
      });
  });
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
const find = (state, type, id) => (type === 'lesson' ? state.lessons.find((x) => x.id === id) : type === 'file' ? state.files.find((x) => x.id === id) : type === 'note' ? state.drafts[id] : null);
function titleOf(state, type, id) {
  if (type === 'ticket') return `phiếu ${id}`;
  const x = find(state, type, id);
  if (type === 'lesson') return `bài học "${x?.topic || id}"`;
  if (type === 'file') return `tệp ${x?.name || id}`;
  return `note ${id}.md`;
}
const hrefOf = (type, id) => (type === 'lesson' ? `#/bai-hoc/${id}` : type === 'file' ? `#/tai-lieu?f=${id}` : type === 'ticket' ? `#/phieu?p=${id}` : `#/skill/${id}`);
const FLOW = { nhap: ['dang_thu'], tra_lai: ['dang_thu', 'nhap'], dang_thu: ['cho_duyet', 'nhap'], cho_duyet: ['da_duyet', 'tra_lai'], da_duyet: ['tra_lai'], trong_harness: [], da_gop: [] };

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
      const all = await scores();
      return send(res, 200, { state: { ...state, drafts: undefined }, notes, coverage: await coverage(state, notes),
        tasks: (await briefs()).tasks, runs: await runsNotes(all), scores: all, flagCatalog: await flagCatalog(),
        limits: { lesson: LESSON_BUDGET, resFile: RES_MAX_FILE, resTotal: RES_MAX_TOTAL, resCount: RES_MAX_COUNT, upload: MAX_UPLOAD, testsPerDay: 2 } });
    }
    const rm = path.match(/^\/api\/run\/([\w-]+)$/);
    if (rm && req.method === 'GET') {
      const f = (await readdir(DIGESTS).catch(() => [])).find((x) => x === `${rm[1]}.json`);
      if (!f) return send(res, 404, { error: 'Không có bản tóm tắt log này' });
      const d = await readDigest(f);
      const m = matchScore(await scores(), d.task, d.started);
      return send(res, 200, { run: { ...d, opened: openedNotes(d) }, score: m || null, catalog: await flagCatalog() });
    }
    if (path === '/api/route' && req.method === 'GET') {
      const q = url.searchParams;
      const item = q.get('type') && q.get('id') ? { type: q.get('type'), id: q.get('id') } : null;
      const r = await routeFor(state, q.get('task'), item, !!state.harnessTodo[1]?.done);
      return r ? send(res, 200, { route: r, lessonsPushed: !!state.harnessTodo[1]?.done }) : send(res, 404, { error: 'Không có bài này' });
    }
    if (path === '/api/routes' && req.method === 'GET') {
      const notes = await listNotes(state);
      return send(res, 200, await routesAll(state, notes, await runsNotes(await scores())));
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
      const isNew = !row;
      if (!row) { row = { id: nextId(state, 'L'), by: b.by, at: new Date().toISOString(), status: 'nhap' }; state.lessons.unshift(row); }
      for (const k of keep) if (l[k] !== undefined) row[k] = l[k];
      row.updatedAt = new Date().toISOString();
      // A lesson written from a ticket stays linked to it: the ticket moves to "đang sửa".
      const tk = isNew && l.ticket && state.tickets.find((t) => t.id === l.ticket);
      if (tk) {
        row.ticket = tk.id;
        tk.links = [...(tk.links || []), { type: 'lesson', id: row.id }];
        if (tk.status === 'mo') tk.status = 'dang_sua';
        tk.updatedAt = row.updatedAt;
      }
      if (isNew) log(state, b.by, `bắt đầu bài học "${row.topic || row.id}"${tk ? ` từ phiếu ${tk.id}` : ''}`, `#/bai-hoc/${row.id}`);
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
      log(state, b.by, `tải lên ${name}${row.fromZip ? ` (từ ${row.fromZip})` : ''}`, `#/tai-lieu?f=${id}`);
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
      // Check 5 of the review ("đã tự thử") must be provable: at least one test result on the item.
      if (b.status === 'cho_duyet' && !state.tests.some((t) => t.type === b.type && t.item === b.id)) {
        return send(res, 409, { error: 'Cần ít nhất một bằng chứng thử (Agent thấy gì, Hỏi thử đã dán kết quả, hoặc Chạy thử) trước khi gửi duyệt' });
      }
      item.status = b.status;
      if (b.review) item.review = { ...b.review, by: b.by, at: new Date().toISOString() };
      const title = titleOf(state, b.type, b.id);
      const verb = { dang_thu: 'gửi thử', cho_duyet: 'gửi duyệt', da_duyet: 'nhận', tra_lai: 'trả lại', nhap: 'đưa về nháp' }[b.status] || b.status;
      log(state, b.by, `${verb} ${title}`, hrefOf(b.type, b.id));
      await save(state);
      return send(res, 200, { ok: true });
    }
    if (path === '/api/request') {
      const r = { id: nextId(state, 'R'), type: b.type, item: b.id, tasks: (b.tasks || []).slice(0, 2), by: b.by, at: new Date().toISOString(), status: 'cho_bat' };
      state.requests.unshift(r);
      log(state, b.by, `xin chạy thử ${r.tasks.join(', ')} cho ${titleOf(state, b.type, b.id)}`, '#/thu?tab=chay');
      await save(state);
      return send(res, 200, { request: r });
    }
    if (path === '/api/request-run') {
      if (b.by !== 'chau') return send(res, 403, { error: 'Chỉ Châu bật chạy thử' });
      const r = state.requests.find((x) => x.id === b.id);
      if (!r) return send(res, 404, { error: 'không có yêu cầu này' });
      r.status = 'xong_mau';
      r.doneAt = new Date().toISOString();
      // Prototype: the result is the newest run of each task that has a digest (the real queue comes later).
      const runs = await runsNotes(await scores());
      const lines = r.tasks.map((t) => { const x = runs.find((y) => y.task === t); return x ? { task: t, trace: x.trace, score: x.score ?? null } : { task: t, trace: '', score: null }; });
      state.tests.unshift({ id: nextId(state, 'T'), type: r.type, item: r.item, kind: 'chay_thu', by: r.by, at: r.doneAt, verdict: 'mau', runs: lines,
        summary: lines.map((x) => `${x.task}: ${x.trace ? `lượt mẫu ${typeof x.score === 'number' ? x.score.toFixed(3) : 'chưa có điểm'}` : 'chưa có lượt nào có log'}`).join(' · ') });
      log(state, b.by, `bật chạy thử ${r.tasks.join(', ')} (bản mẫu: lấy lượt có log gần nhất)`, hrefOf(r.type, r.item));
      await save(state);
      return send(res, 200, { request: r });
    }
    if (path === '/api/ticket') {
      const t = b.ticket || {};
      const now = new Date().toISOString();
      let row = t.id && state.tickets.find((x) => x.id === t.id);
      const isNew = !row;
      if (!row) {
        if (!String(t.title || '').trim()) return send(res, 400, { error: 'Phiếu lỗi cần tiêu đề' });
        if (t.trace && t.key && state.tickets.some((x) => x.trace === t.trace && x.key === t.key)) return send(res, 409, { error: 'Cờ này đã có phiếu lỗi' });
        row = { id: nextId(state, 'P'), by: b.by, at: now, status: 'mo', links: [] };
        state.tickets.unshift(row);
      }
      const before = row.status; const ownerBefore = row.owner;
      for (const k of ['title', 'code', 'cls', 'sev', 'trace', 'key', 'task', 'disc', 'step', 'excerpt', 'owner', 'status', 'note', 'resolution']) {
        if (t[k] !== undefined) row[k] = typeof t[k] === 'string' ? t[k].slice(0, k === 'excerpt' || k === 'note' || k === 'resolution' ? 1500 : 200) : t[k];
      }
      if (!['mo', 'dang_sua', 'cho_do', 'dong'].includes(row.status)) return send(res, 400, { error: 'Trạng thái phiếu không hợp lệ' });
      if (row.status === 'dong' && !String(row.resolution || '').trim()) return send(res, 400, { error: 'Ghi kết quả trước khi đóng phiếu' });
      row.owner ||= ownerFor(row.cls, row.disc);
      if (t.link && !row.links.some((k) => k.type === t.link.type && k.id === t.link.id)) row.links.push({ type: t.link.type, id: t.link.id });
      row.updatedAt = now;
      const label = { mo: 'mở', dang_sua: 'nhận sửa', cho_do: 'chuyển sang chờ đo', dong: 'đóng' }[row.status];
      if (isNew) log(state, b.by, `mở phiếu ${row.id} cho ${row.owner}: ${row.title}`, `#/phieu?p=${row.id}`);
      else if (before !== row.status) log(state, b.by, `${label} phiếu ${row.id}: ${row.title}`, `#/phieu?p=${row.id}`);
      else if (ownerBefore && ownerBefore !== row.owner) log(state, b.by, `chuyển phiếu ${row.id} cho ${row.owner}`, `#/phieu?p=${row.id}`);
      await save(state);
      return send(res, 200, { ticket: row });
    }
    if (path === '/api/verdict') {
      if (!/^[\w-]+$/.test(b.trace || '') || !/^[\w-]+$/.test(b.key || '')) return send(res, 400, { error: 'Thiếu lượt hay cờ' });
      if (!['dung', 'sai', 'chua_ro', ''].includes(b.v)) return send(res, 400, { error: 'Chấm không hợp lệ' });
      const k = `${b.trace}:${b.key}`;
      if (!b.v) delete state.verdicts[k];
      else state.verdicts[k] = { v: b.v, note: String(b.note || '').slice(0, 600), by: b.by, at: new Date().toISOString() };
      if (b.v) log(state, b.by, `chấm ${{ dung: 'đúng', sai: 'sai', chua_ro: 'chưa rõ' }[b.v]} một giả định của agent ở ${b.task || b.trace}`, `#/luot/${b.trace}?f=${b.key}`);
      await save(state);
      return send(res, 200, { verdict: state.verdicts[k] || null });
    }
    if (path === '/api/test') {
      if (!find(state, b.type, b.id)) return send(res, 404, { error: 'không có mục này' });
      if (!['hoi_thu', 'xem_prompt'].includes(b.kind)) return send(res, 400, { error: 'Loại thử không hợp lệ' });
      const row = { id: nextId(state, 'T'), type: b.type, item: b.id, kind: b.kind, by: b.by, at: new Date().toISOString(),
        verdict: String(b.verdict || '').slice(0, 20), task: String(b.task || '').slice(0, 80), summary: String(b.summary || '').slice(0, 400),
        question: String(b.question || '').slice(0, 600), answer: String(b.answer || '').slice(0, 8000) };
      state.tests.unshift(row);
      log(state, b.by, `ghi bằng chứng ${b.kind === 'hoi_thu' ? 'hỏi thử' : 'xem agent thấy gì'} cho ${titleOf(state, b.type, b.id)}`, hrefOf(b.type, b.id));
      await save(state);
      return send(res, 200, { test: row });
    }
    if (path === '/api/similar') {
      return send(res, 200, { similar: await similar(state, String(b.text || '').slice(0, 20000), b.self || null) });
    }
    if (path === '/api/harness-todo') {
      const n = Number(b.n);
      if (![1, 2, 3, 4].includes(n)) return send(res, 400, { error: 'Không có việc này' });
      if (!['phuong', 'chau'].includes(b.by)) return send(res, 403, { error: 'Chỉ Phương hay Châu đánh dấu việc harness' });
      state.harnessTodo[n] = { done: !!b.done, by: b.by, at: new Date().toISOString() };
      log(state, b.by, `${b.done ? 'xong' : 'mở lại'} việc harness số ${n}`, '#/ban');
      await save(state);
      return send(res, 200, { harnessTodo: state.harnessTodo });
    }
    if (path === '/api/routes-sim') {
      return send(res, 200, await simulateRoutes(state, b));
    }
    if (path === '/api/eng-check') {
      if (!/^[\w-]+$/.test(b.trace || '')) return send(res, 400, { error: 'Thiếu lượt chạy' });
      const old = state.engChecks[b.trace]?.rows || [];
      const rows = (b.rows || []).slice(0, 60).map((r) => {
        const id = /^[\w-]{1,24}$/.test(r.id || '') ? r.id : `r${randomBytes(3).toString('hex')}`;
        return { id, what: str(r.what, 200), agent: str(r.agent, 60), mine: str(r.mine, 60), unit: str(r.unit, 30),
          ok: ['dung', 'sai', 'chua_ro', ''].includes(r.ok) ? r.ok : '', note: str(r.note, 400), by: old.find((x) => x.id === id)?.by || b.by };
      }).filter((r) => r.what || r.agent || r.mine);
      state.engChecks[b.trace] = { task: str(b.task, 80), rows, by: b.by, updatedAt: new Date().toISOString() };
      const wrong = rows.filter((r) => r.ok === 'sai').length;
      if (rows.length !== old.length || wrong !== old.filter((r) => r.ok === 'sai').length) {
        log(state, b.by, `đối chiếu kỹ sư ở ${b.task || b.trace}: ${rows.length} hạng mục, ${wrong} sai`, `#/luot/${b.trace}?tab=dc`);
      }
      await save(state);
      return send(res, 200, { engCheck: state.engChecks[b.trace] });
    }
    if (path === '/api/comment') {
      const text = String(b.text || '').trim().slice(0, 2000);
      if (!text) return send(res, 400, { error: 'Viết nội dung trước' });
      if (!(await commentTarget(state, b.type, b.id))) return send(res, 404, { error: 'Không có mục này' });
      const row = { id: nextId(state, 'C'), type: b.type, item: b.id, by: b.by, text, at: new Date().toISOString(), mentions: mentionsIn(text, b.by), read: {} };
      state.comments.push(row);
      log(state, b.by, `bình luận ở ${titleOf(state, b.type, b.id)}${row.mentions.length ? `, nhắc ${row.mentions.join(', ')}` : ''}`, hrefOf(b.type, b.id));
      await save(state);
      return send(res, 200, { comment: row });
    }
    if (path === '/api/comment-read') {
      const now = new Date().toISOString(); let n = 0;
      for (const c of state.comments) if (c.type === b.type && c.item === b.id && c.mentions.includes(b.by) && !c.read[b.by]) { c.read[b.by] = now; n++; }
      if (n) await save(state);
      return send(res, 200, { read: n });
    }
    if (path === '/api/merge' && b.cancel) {
      const list = state.lessons.filter((l) => (b.lessons || []).includes(l.id) && l.mergeInto && l.status !== 'da_gop' && (b.by === 'chau' || OWNER[l.disc] === b.by));
      for (const l of list) { delete l.mergeInto; delete l.mergeAt; }
      if (list.length) log(state, b.by, `bỏ gộp ${list.length} bài học`, '#/bai-hoc');
      await save(state);
      return send(res, 200, { lessons: list.map((l) => l.id) });
    }
    if (path === '/api/merge') {
      const disc = String(b.disc || '');
      if (!DISC_FILE[disc]) return send(res, 400, { error: 'Chọn ngành' });
      if (b.by !== 'chau' && OWNER[disc] !== b.by) return send(res, 403, { error: 'Chỉ Châu hay người giữ ngành này gộp bài học' });
      const note = String(b.note || '');
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(note) || note.startsWith('lessons-')) return send(res, 400, { error: 'Chọn note đích' });
      const current = await readFile(join(SKILLS, `${note}.md`), 'utf8').catch(() => null);
      const d = state.drafts[note];
      if (current === null && !d) return send(res, 404, { error: 'Không có note này' });
      if (d && ['dang_thu', 'cho_duyet', 'da_duyet'].includes(d.status)) return send(res, 409, { error: `Note đích đang ${d.status === 'dang_thu' ? 'thử' : 'chờ duyệt'}: đợi xong vòng đó rồi gộp` });
      const list = state.lessons.filter((l) => (b.lessons || []).includes(l.id) && l.disc === disc && l.status === 'trong_harness' && !l.mergeInto && lessonLine(l));
      if (!list.length) return send(res, 400, { error: 'Chọn ít nhất một bài học đang trong harness' });
      const now = new Date().toISOString();
      const base = String(d && d.status !== 'trong_harness' ? d.text : (current ?? d.text)).replace(/\s*$/, '');
      const section = `\n\n## Team lessons (merged ${now.slice(0, 10)})\n${list.map((l) => `- ${lessonLine(l)}`).join('\n')}\n`;
      state.drafts[note] = { ...(d || {}), status: 'nhap', text: base + section, by: b.by, at: now, review: undefined };
      for (const l of list) { l.mergeInto = note; l.mergeAt = now; }
      log(state, b.by, `đưa ${list.length} bài học vào bản nháp ${note}.md để gộp`, `#/skill/${note}`);
      await save(state);
      return send(res, 200, { note, lessons: list.map((l) => l.id), words: nWords(base + section) });
    }
    if (path === '/api/machine') {
      return send(res, 200, { machine: await machine() });
    }
    if (path === '/api/publish') {
      if (b.by !== 'chau') return send(res, 403, { error: 'Chỉ Châu xuất bản' });
      const p = await publish(state, b.by);
      await save(state);
      return send(res, 200, { published: p });
    }
    return send(res, 404, { error: 'không có' });
  } catch (e) {
    return send(res, Number.isInteger(e.code) && e.code >= 400 && e.code < 500 ? e.code : 500, { error: e.message });
  }
}).listen(PORT, () => console.log(`workspace prototype on http://localhost:${PORT}`));

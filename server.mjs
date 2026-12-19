// PLE knowledge workspace. Node built-ins only. Two ways to run the same handler (lib/backend.mjs):
// - on the machine: node server.mjs → http://localhost:<port>. Paths to the hackathon project come from config.json
//   (copy config.example.json). Reads the project's skills/ notes, task briefs (server side only, for the leak checks;
//   never sent to the browser), results summaries, run digests and run metrics; writes only under .data/ here, never
//   the project's skills/. No login: the page's "Xem như" picks the person.
// - on Vercel: api/index.mjs calls handle(). Data in Upstash Redis (env KV_REST_API_URL + KV_REST_API_TOKEN); the
//   project's data arrives from tools/sync-vercel.mjs; every /api call needs a login (lib/auth.mjs).
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, extname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { zipEntries, zipRead } from './lib/zip.mjs';
import { workViews, workPdf, workAsset, workDocxMedia } from './lib/workview.mjs';
import { lintWork } from './lib/worklint.mjs';
import { readHarnessZip, canFile, compareHarness, harnessFile, HC_ZIP_MAX, cleanAbout } from './lib/harnesscheck.mjs';
import { summarizeTree, TREE_URL, HARNESS_REPO, RUNS_REPO, REF_RE, summarizeBranches, summarizeCompare, summarizeRunsTree, summarizeSnapshotTree, parseClaimIssues, formatClaimBody } from './lib/harnessrepo.mjs';
import { normalizeText, textHash, diffHunks, threeWayMerge, resolveBlocks, lessonSnapshot, lessonHash, mergeLessonFields, createWriteQueue } from './lib/merge3.mjs';
import { fileBackend, redisBackend, redisEnv, storeEnvNames, DIST_ID } from './lib/backend.mjs';
import { authRoute, sessionUser } from './lib/auth.mjs';
import { isHarnessMarker, harnessZipFiles } from './lib/docrules.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = JSON.parse(await readFile(join(HERE, 'config.json'), 'utf8').catch(() => readFile(join(HERE, 'config.example.json'), 'utf8')).catch(() => '{}'));
const PROJECT = CONFIG.project;
const DATA = process.env.PLE_DATA_DIR || join(HERE, '.data');
// Redis when its env is set (Vercel, or a test with a mock); the folders otherwise. On Vercel without Redis there is
// no backend: every /api call answers 503 with what Châu has to connect.
const REDIS = redisEnv();
const HOSTED = !!REDIS;
const BE = REDIS ? redisBackend(REDIS) : process.env.VERCEL || !PROJECT ? null
  : fileBackend({ project: PROJECT, digests: CONFIG.digests, data: DATA });
// Run packages members upload from their own machine (Lượt chạy → Bộ chạy bài): <trace>.json (the run_digest.py digest,
// plus who uploaded it and the score from summary.json) and <trace>.zip (the package as sent, for Châu to download).
// Who may upload a run of which task: engineers their own disciplines; Châu, Phương and Học (reviewer, harness,
// infrastructure) any task. Mirrors PEOPLE[...].tasks in public/core.js (an empty list there means every task).
const SEES_ALL = new Set(['chau', 'phuong', 'hoc']);
const USER_DISCS = { tuan: ['C', 'S'], hung: ['M'] };
const PORT = Number(process.env.PORT || CONFIG.port || 5181);
const writeQueue = createWriteQueue();
// A Vercel function takes at most 4,5 MB per request, and the file travels as base64 (4/3 bigger): 3 MB of file.
const MAX_UPLOAD = 3 * 1024 * 1024;
const RES_MAX_FILE = 1024 * 1024;
const RES_MAX_TOTAL = 5 * 1024 * 1024;
const RES_MAX_COUNT = 40;
const LESSON_BUDGET = 1000;
const HIDDEN = { E: 18, M: 23, C: 9, S: 6 };
const DISC_FILE = { E: 'electrical', M: 'mechanical', F: 'fire', C: 'civil', S: 'structural', G: 'general' };
const OWNER = { E: 'chau', M: 'hung', F: 'hung', C: 'tuan', S: 'tuan', G: 'phuong' };
const TEXT_EXT = new Set(['csv', 'json', 'md', 'txt', 'py']);
const PUB = join(HERE, 'public');
// Every html, css, js and json file directly in public/ (no subfolders, no other types). The only json there is public
// data the page reads as it is: leaderboard.json, the public leaderboard copied by tools/pull-leaderboard.mjs.
const STATIC = { '/': ['index.html', PUB] };
for (const f of await readdir(PUB).catch(() => [])) if (/^[\w-]+\.(?:html|css|m?js|json)$/.test(f)) STATIC[`/${f}`] = [f, PUB];
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.csv': 'text/plain; charset=utf-8', '.json': 'text/plain; charset=utf-8', '.py': 'text/plain; charset=utf-8' };

// ---------- leak checks: the same rules as tools/check_skill_drafts.py ----------
const WORD = /[A-Za-z0-9][A-Za-z0-9'.-]*/g;
const words = (t) => (String(t).match(WORD) || []).map((w) => w.toLowerCase());
const grams = (ws, n = 9) => { const s = new Set(); for (let i = 0; i + n <= ws.length; i++) s.add(ws.slice(i, i + n).join(' ')); return s; };
let BRIEF = null;
// One task's brief laid out for the "Đề & yêu cầu" side of the work panel (GET /api/task-brief/<bài>): what the task
// asks, what goes in, where the answer goes. Châu asked for it on 2026-12-10 so an engineer reads the task next to
// the agent's work; it is sent one task at a time, only to a logged-in member, and never rides in /api/state.
function briefView(full, sections) {
  const head = sections[0] || '';
  const body = (name) => { const s = sections.find((x) => x.startsWith(name)); return s ? s.slice(s.indexOf('\n') + 1).trim() : ''; };
  const meta = (label) => ((head.match(new RegExp(`^- ${label}:\\s*(.+)$`, 'm')) || [])[1] || '').trim().slice(0, 400);
  const at = full.search(/^## Instruction.*$/m);
  const inputs = body('Input files').split(/\r?\n/).filter((l) => l.startsWith('- ')).slice(0, 300).map((l) => {
    const m = l.match(/^- path: (.+?), format: ([\w.+-]+), bytes: (\d+)\s*$/);
    return m ? { path: m[1].slice(0, 300), format: m[2].slice(0, 20), bytes: Number(m[3]) } : { path: l.slice(2, 302), format: '', bytes: null };
  });
  return { title: ((head.match(/^# [^:\n]+:\s*(.+)$/m) || [])[1] || '').trim().slice(0, 300), summary: meta('Summary'), limits: meta('Time limit'),
    deliver: body('Deliverables').slice(0, 2000), inputs,
    instruction: (at < 0 ? '' : full.slice(at).replace(/^## Instruction.*\r?\n/, '')).trim().slice(0, 60000) };
}
const OUT_TYPES =new Set(['pdf', 'xlsx', 'xls', 'csv', 'docx', 'doc', 'md', 'txt', 'json', 'png', 'jpg', 'jpeg', 'svg', 'dxf', 'dwg', 'ifc', 'zip', 'py', 'html', 'pptx']);
async function briefs() {
  if (BRIEF) return BRIEF;
  const ids = []; const g = new Set(); const names = new Set(); const tasks = []; const byId = {};
  const src = await BE.briefs();
  for (const [id, full] of src.files) {
    ids.push(id);
    const instr = full.split('## Instruction').pop();
    // The harness counts a task as "with apps" when it offers MCP servers; the brief lists them under "## MCP servers".
    const mcp = (full.split(/^## MCP servers\s*$/m)[1] || '').split(/^## /m)[0];
    // Two facts from the brief go to the browser (Châu agreed 2026-12-08): how many input documents the dossier has, and
    // which file types the deliverable names. Numbers and extensions only: never a document name or any brief text.
    const sections = full.split(/^## /m);
    const inputs = ((sections.find((s) => s.startsWith('Input files')) || '').match(/^- /gm) || []).length;
    const fromOut = sections.filter((s) => /^(Deliverable|What to deliver|Where to put your answer)/.test(s)).join('\n');
    const typesIn = (t) => [...new Set((t.match(/\.([a-z0-9]{2,4})\b/gi) || []).map((x) => x.slice(1).toLowerCase()).filter((x) => OUT_TYPES.has(x)))].sort();
    const outTypes = typesIn(fromOut).length ? typesIn(fromOut) : typesIn(instr);
    byId[id] = { instr, hasApps: /^- \S/m.test(mcp), inputs, outTypes, outFrom: typesIn(fromOut).length ? 'deliverable' : outTypes.length ? 'instruction' : '', view: briefView(full, sections) };
    for (const x of grams(words(instr))) g.add(x);
    for (const m of instr.matchAll(/\b([A-Z][a-z]{2,}(?: [A-Z][a-z]{2,}){1,2})\b/g)) names.add(m[1]);
  }
  for (const c of ['Use When', 'The Agent', 'Project Record', 'Final Message']) names.delete(c);
  const tsv = src.tsv;
  const DMAP = { Electrical: 'E', Mechanical: 'M', Civil: 'C', Structural: 'S' };
  for (const line of tsv.split(/\r?\n/)) {
    const [id, disc, grading] = line.split('\t');
    if (id && ids.includes(id)) {
      const x = byId[id];
      tasks.push({ id, disc: DMAP[(disc || '').split(' ')[0]] || '?', grading, hasApps: x.hasApps, inputs: x.inputs, outTypes: x.outTypes, outFrom: x.outFrom });
    }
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
  for (const [name, text] of await BE.skills()) map.set(name, { text, staged: false });
  for (const [name, d] of Object.entries(state.drafts)) {
    const mine = item?.type === 'note' && item.id === name;
    if (STAGED.includes(d.status) || mine) map.set(name, { text: d.text, staged: d.status !== 'trong_harness' || mine, item: mine });
  }
  // If inspecting a specific Proposal ("Đơn sửa"), overlay its merged content so "Agent thấy gì" tests it directly.
  const prop = item?.type === 'proposal' ? (state.proposals || []).find((x) => x.id === item.id) : null;
  if (prop?.targetType === 'note') {
    const ev = await evaluateProposal(state, prop);
    const txt = ev.merge.status === 'conflict' ? prop.afterText : ev.merge.merged;
    map.set(prop.targetId, { text: txt, staged: true, item: true });
  }
  for (const [d, name] of Object.entries(DISC_FILE)) {
    const tried = state.lessons.filter((l) => l.disc === d && lessonLine(l) && (STAGED.includes(l.status) || (item?.type === 'lesson' && item.id === l.id)));
    const kept = state.lessons.filter((l) => underEdit(l) && l.live.disc === d && !tried.includes(l)).map((l) => l.live);
    let list = [...tried, ...kept];
    let propHit = false;
    if (prop?.targetType === 'lesson') {
      const ev = await evaluateProposal(state, prop);
      const cand = { ...(ev.merge.status === 'conflict' ? prop.afterFields : ev.merge.merged), id: prop.targetId };
      list = list.filter((x) => x.id !== prop.targetId);
      if (cand.disc === d && lessonLine(cand)) { list.push(cand); propHit = true; }
    }
    if (!list.length) continue;
    const isItem = (item?.type === 'lesson' && list.some((l) => l.id === item.id)) || propHit;
    map.set(`lessons-${name}`, { text: lessonsText(list, d), staged: tried.some((l) => l.status !== 'trong_harness') || isItem, item: isItem, lessons: true, disc: d });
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
  for (const [name, text] of await BE.skills()) {
    const draft = state.drafts[name];
    const cur = draft?.text ?? text;
    out.push({ name, ...noteInfo(name), ...header(cur), words: cur.split(/\s+/).filter(Boolean).length, draft: draft ? { by: draft.by, status: draft.status, at: draft.at, sentAt: draft.sentAt, review: draft.review, proposals: draft.proposals } : null });
  }
  for (const [name, d] of Object.entries(state.drafts)) {
    if (!out.some((n) => n.name === name)) out.push({ name, ...noteInfo(name), ...header(d.text), words: d.text.split(/\s+/).filter(Boolean).length, draft: { by: d.by, status: d.status, at: d.at, sentAt: d.sentAt, review: d.review, proposals: d.proposals }, isNew: true });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- lessons and resources ----------
const lessonLine = (l) => String(l.en || '').trim().replace(/^[-*]\s*/, '');
const LIVE = ['dang_thu', 'cho_duyet', 'da_duyet', 'trong_harness'];
// A lesson in harness that someone edits keeps its published version in `live` until the edit is published:
// the lessons file keeps carrying the old line, so the harness never loses a rule while it is under review.
const LESSON_KEEP = ['disc', 'topic', 'tpl', 'khi', 'lam', 'kiem', 'visao', 'source', 'en'];
const underEdit = (l) => !!l.live && !['trong_harness', 'da_gop'].includes(l.status);
// The line a lesson puts in lessons-<disc>.md now (published file), as [disc, object with en] or null.
function fileEntry(l) {
  if (l.status === 'trong_harness') return [l.disc, l];
  if (underEdit(l)) return [l.live.disc, l.live];
  return null;
}
const lineWords = (l) => lessonLine(l).split(/\s+/).filter(Boolean).length;
function lessonsWords(state, disc, except) {
  let n = 0;
  for (const l of state.lessons) {
    if (l.id === except) continue;
    if (LIVE.includes(l.status) && l.disc === disc) n += lineWords(l);
    else if (underEdit(l) && l.live.disc === disc) n += lineWords(l.live);
  }
  return n;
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
// tools: what members post on the Harness & Tool page; toolRunners: who runs each tool (the project's groups too).
// claims: who is running which task right now (#/bai/<task>); pin: the team's latest decisions, pinned by Châu on the desk;
// bellSeen: what each person has already seen in the bell.
const EXTRA = () => ({ tickets: [], verdicts: {}, tests: [], activity: [], harnessTodo: {}, versions: [], engChecks: {}, comments: [], proposals: [], kanban: [], tools: [], toolRunners: {},
  claims: [], pin: null, bellSeen: {}, packs: [], annotations: [], blindReviews: [] });
// Inline review of a run's work (harness.js, the work panel): a passage or a cell an engineer marks with one of three
// tags and a sentence. The quote and the words around it find the passage again when the work is opened (annotate.js).
const ANN_TAGS = ['sai_vat_ly', 'thieu', 'tot'];
const ANN_TAG_LABEL = { sai_vat_ly: 'sai vật lý / tiêu chuẩn', thieu: 'thiếu kiểm tra / thiếu mục', tot: 'tốt / giữ lại' };
// "Soát mù ẩn điểm": the engineer's own judgement of a work before its score is shown (one per person and work).
const BLIND_LEVELS = ['cao', 'trung_binh', 'thap'];
const cut = (v, n) => String(v ?? '').replace(/\r/g, '').slice(0, n);
// Shared GitHub REST helper (60s TTL cache) for private kaggle-harness/hermes-bundle & kaggle-harness/ple-runs.
const GH_CACHE = new Map();
const GH_TTL = 60e3;
async function ghJson(apiUrl, fresh = false) {
  const hit = GH_CACHE.get(apiUrl);
  if (hit && !fresh && Date.now() - hit.at < GH_TTL) return { data: hit.data, at: hit.at, cached: true };
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'ple-workspace' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const r = await fetch(apiUrl, { headers, signal: AbortSignal.timeout(10e3) });
  if (!r.ok) throw Object.assign(new Error(`GitHub trả ${r.status}${r.status === 404 && !process.env.GITHUB_TOKEN ? ' (thiếu GITHUB_TOKEN cho repo riêng tư)' : ''}`), { status: r.status });
  const data = await r.json();
  const entry = { at: Date.now(), data };
  GH_CACHE.set(apiUrl, entry);
  return { data, at: entry.at, cached: false };
}
// The members' folders of the GitHub repo (harness/<member>/…, lib/harnessrepo.mjs): the raw tree is kept HREPO_TTL so the
// page asks GitHub at most once in 5 minutes (60 calls an hour without a token). GITHUB_TOKEN, if set, only raises that
// limit; the repo is public. A failed call keeps showing the last tree, marked stale.
let HREPO = null; const HREPO_TTL = 300e3;
async function harnessRepoTree(fresh) {
  if (HREPO && !fresh && Date.now() - HREPO.at < HREPO_TTL) return { tree: HREPO.tree, at: HREPO.at, cached: true };
  try {
    const headers = { accept: 'application/vnd.github+json', 'user-agent': 'ple-workspace' };
    if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const r = await fetch(TREE_URL, { headers, signal: AbortSignal.timeout(10e3) });
    if (!r.ok) throw new Error(`GitHub trả ${r.status}`);
    HREPO = { at: Date.now(), tree: await r.json() };
    return { tree: HREPO.tree, at: HREPO.at, cached: false };
  } catch (e) {
    if (HREPO) return { tree: HREPO.tree, at: HREPO.at, cached: true, stale: e.message };
    throw e;
  }
}
// A claim ("Tôi nhận chạy bài này") tells the others to stay off a task for 24h: backed by GitHub Issues in
// kaggle-harness/ple-runs (label: ple-claim) when GITHUB_TOKEN is set, with local state.claims fallback otherwise.
const CLAIM_HOURS = 24;
const liveClaims = (state, now = Date.now()) => (state.claims || []).filter((c) => Date.parse(c.until) > now);
let GH_CLAIMS = null;
const GH_CLAIMS_TTL = 15e3;
async function ghWrite(method, apiUrl, payload) {
  const headers = { accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'ple-workspace' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const r = await fetch(apiUrl, { method, headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(10e3) });
  if (!r.ok) throw new Error(`GitHub ${method} trả ${r.status}`);
  return r.json();
}
async function ghClaims(fresh = false) {
  if (!process.env.GITHUB_TOKEN) return null;
  if (GH_CLAIMS && !fresh && Date.now() - GH_CLAIMS.at < GH_CLAIMS_TTL) return GH_CLAIMS.data;
  try {
    // Use GraphQL to avoid GitHub REST edge-cache read-after-write lag.
    const [owner, name] = RUNS_REPO.split('/');
    const gql = await ghWrite('POST', 'https://api.github.com/graphql', {
      query: 'query($o:String!,$n:String!){repository(owner:$o,name:$n){issues(states:OPEN,first:100,orderBy:{field:CREATED_AT,direction:DESC}){nodes{number title body url createdAt labels(first:10){nodes{name}}}}}}',
      variables: { o: owner, n: name },
    });
    const nodes = gql?.data?.repository?.issues?.nodes || [];
    const normalized = nodes.map((x) => ({
      number: x.number,
      title: x.title,
      body: x.body,
      html_url: x.url,
      created_at: x.createdAt,
      labels: (x.labels?.nodes || []).map((l) => ({ name: l.name })),
    }));
    const parsed = parseClaimIssues(normalized, Date.now(), CLAIM_HOURS);
    // Lazy sweep: close expired (>24h) claim issues asynchronously without blocking the response
    for (const ex of parsed.expired) {
      ghWrite('PATCH', `https://api.github.com/repos/${RUNS_REPO}/issues/${ex.number}`, { state: 'closed' }).catch(() => {});
    }
    GH_CLAIMS = { at: Date.now(), data: parsed.active };
    return parsed.active;
  } catch {
    return GH_CLAIMS?.data || null;
  }
}
// The credit the paid Hermes runs draw on (Google Cloud, about 300 USD: Châu, 2026-12-08). The page shows the measured
// cost of the team's API runs against it.
const CREDIT_USD = 300;
// A member's tool keeps the bytes of this many earlier versions (the list of versions itself is kept longer).
const TOOL_KEEP = 5;
// The sample data is written only when there is no state file yet. A file that exists but cannot be read or parsed
// is never replaced: the request fails with a clear message, and the team's data stays on disk to be restored.
// Which stored version each loaded state came from: a save on the web swaps only that version (lib/backend.mjs).
const TAGS = new WeakMap();
async function load() {
  let got = await BE.loadState();
  if (!got) {
    try { await BE.saveState(JSON.stringify(seed(), null, 1), ''); } catch (e) { if (e.code !== 'CONFLICT') throw e; }
    got = await BE.loadState();
  }
  let s;
  try { s = JSON.parse(got.raw); } catch (e) {
    throw Object.assign(new Error(`state.json hỏng (${e.message}); không ghi đè. Khôi phục từ bản sao lưu rồi bật lại máy chủ.`), { code: 503 });
  }
  for (const [k, v] of Object.entries(EXTRA())) if (s[k] === undefined) s[k] = v;
  TAGS.set(s, got.tag);
  return s;
}
function log(state, by, what, href = '') {
  state.activity.unshift({ at: new Date().toISOString(), by, what: String(what).slice(0, 240), href });
  state.activity.length = Math.min(state.activity.length, 200);
}
// Who gets a ticket by flag class (run_digest.py CLASSES), and who keeps each discipline.
const CLASS_OWNER = { ha_tang: 'hoc', cong_cu: 'phuong', nhip: 'phuong', ket_thuc: 'phuong', code_agent: 'phuong' };
const ownerFor = (cls, disc) => CLASS_OWNER[cls] || OWNER[disc] || 'chau';
// The machine: atomic file save (temporary file, then rename). The web: a save fails with CONFLICT when someone saved
// since this state was loaded; retrying() then runs the whole step again on the fresh state.
async function save(s) {
  TAGS.set(s, await BE.saveState(JSON.stringify(s, null, 1), TAGS.get(s)));
}
async function retrying(res, fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (e.code !== 'CONFLICT') throw e;
      if (res.headersSent || i >= 5) throw Object.assign(e, { code: 409, message: 'Có người vừa sửa cùng lúc: tải lại trang rồi làm lại' });
      await new Promise((r) => setTimeout(r, 40 * (i + 1) + Math.random() * 60));
    }
  }
}
const nextId = (s, p) => `${p}${++s.seq}`;

// ---------- runs: which notes the agent got pushed and which it opened (real digests) ----------
// Scores only: results/<task>/run-*/summary.json. Never grader/ or artifacts/.
async function scores() {
  const out = [];
  for (const s of await BE.summaries()) {
    {
      out.push({ task: s.task, run: s.run, date: s.date, score: s.score, status: s.status, harness: s.harness, model: s.model,
        // Same rule as tools/collect_results.py: only "measured" runs count (not quota, crash, harness error).
        judge: s.judge || '', minutes: Math.round((s.seconds || 0) / 6) / 10, valid: typeof s.measured === 'boolean' ? s.measured : String(s.status) === 'ok' });
    }
  }
  // Hermes runs members uploaded with a numeric score are scores of their task too, under their harness label, so the
  // comparison and the team's progress use them. The same run already in results/ (same task, started within six
  // minutes: matchScore) is not counted twice. A package that says measured: false is listed but never valid.
  for (const d of await uploadedDigests()) {
    const x = uploadedScore(d);
    if (x && !matchScore(out, x.task, x.date)) out.push(x);
  }
  return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
const readDigest = (f) => BE.digest(f);
// The team's main harness, by its label (hermes-harness, hermes-harness-v2, hermes-toolnote…).
export const isHermesHarness = (name) => /hermes/i.test(String(name || ''));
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
// Uploaded run packages are a .zip (digest + summary.json + raw log): read with zipEntries and zipRead of lib/zip.mjs.
// ---------- Harness & Tool page: tools members post ----------
// A tool is always sent back as a download (never shown inline), so scripts and zips are fine here. Before it is kept
// it is searched for what must not go on the web: key files, grader/ or artifacts/ folders, and text that looks like a
// key or token. A message names the file and the kind of secret, never the value.
const TOOL_EXT = new Set(['zip', 'py', 'sh', 'mjs', 'js', 'ps1', 'md', 'txt', 'json', 'yaml', 'yml', 'toml', 'ipynb']);
const TOOL_TEXT = /\.(py|sh|mjs|js|ps1|md|txt|json|ya?ml|toml|cfg|ini|ipynb)$/i;
const TOOL_BANNED = /(^|\/)(\.env[^/]*|[^/]*\.env|[^/]*credential[^/]*|[^/]*\.pem|[^/]*\.key|[^/]*\.p12)$|(^|\/)(grader|artifacts)(\/|$)/i;
const TOOL_SECRET = [
  ['khóa Google API', /AIza[0-9A-Za-z_-]{30,}/],
  ['khóa Anthropic', /sk-ant-[A-Za-z0-9_-]{16,}/],
  ['khóa kiểu OpenAI', /\bsk-[A-Za-z0-9]{32,}/],
  ['token Google OAuth', /ya29\.[A-Za-z0-9_-]{20,}/],
  ['khóa riêng (private key)', /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ['token GitHub', /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ['token Slack', /\bxox[abpr]-[A-Za-z0-9-]{10,}/],
  ['token ghi thẳng trong tệp', /\b(?:token|secret|password|passwd|api[_-]?key)\b\s*[:=]\s*["'][A-Za-z0-9_\-+/=.]{28,}["']/i],
  ['mã tài khoản thanh toán', /\b[0-9A-F]{6}-[0-9A-F]{6}-[0-9A-F]{6}\b/],
];
export function toolProblems(fileName, ext, data) {
  const out = [];
  const scan = (name, buf) => {
    const text = buf.toString('utf8');
    const hit = TOOL_SECRET.filter(([, rx]) => rx.test(text)).map(([n]) => n);
    if (hit.length) out.push(`${name} có đoạn giống ${hit.join(', ')}: bỏ khóa ra khỏi tệp rồi tải lại`);
  };
  if (ext !== 'zip') { scan(fileName, data); return out; }
  let entries;
  try { entries = zipEntries(data); } catch (e) { return [`Không đọc được tệp zip: ${e.message}`]; }
  if (!entries.some((e) => !e.name.endsWith('/'))) return ['Gói zip không có tệp nào'];
  for (const e of entries) {
    if (e.name.endsWith('/')) continue;
    if (TOOL_BANNED.test(e.name)) { out.push(`Gói có ${e.name}: không đưa tệp khóa, grader/ hay artifacts/ lên. Bỏ ra rồi nén lại`); continue; }
    if (e.size <= 1024 * 1024 && TOOL_TEXT.test(e.name)) { try { scan(e.name, zipRead(data, e)); } catch { /* an entry that cannot be read is not searched */ } }
  }
  return out;
}
const teamList = (v) => [...new Set((Array.isArray(v) ? v : []).filter((u) => USERS.includes(u)))];

// ---------- Project packs: a member's whole project in one fixed shape, for the team to read and download ----------
// The member copies a prompt from the desk into the AI that works in their project; the AI lays the project out as
//   manifest.json  { format: "ple-pack/1", project, owner, made, summary, status, next: [], items: [{ path, kind, what, run }] }
//   TOM-TAT.md     one page for a person
//   tools/  skills/  tai-lieu/  ket-qua/
// and zips it. The zip is searched like a posted tool (key files, grader/ and artifacts/ folders, text that looks like a
// key), then the manifest is read: a pack that does not have the shape is refused with what to fix, so every pack the
// team sees opens the same way. The same person sending the same project again makes the next version of that pack.
const PACK_FORMAT = 'ple-pack/1';
const PACK_KINDS = ['tool', 'skill', 'tai-lieu', 'ket-qua', 'khac'];
const PACK_DIRS = ['tools', 'skills', 'tai-lieu', 'ket-qua'];
const PACK_KEEP = 5;
const packFold = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
// The files of a pack by their path inside it: the pack sits at the root of the zip, or in the one folder that was zipped.
function packFiles(data) {
  const entries = zipEntries(data).filter((e) => !e.name.endsWith('/'));
  const tops = new Set(entries.map((e) => e.name.split('/')[0]));
  const root = !entries.some((e) => e.name === 'manifest.json') && tops.size === 1 && entries.every((e) => e.name.includes('/')) ? `${[...tops][0]}/` : '';
  return { entries, byName: new Map(entries.map((e) => [e.name.slice(root.length), e])) };
}
function packRead(fileName, data) {
  const problems = toolProblems(fileName, 'zip', data);
  let files;
  try { files = packFiles(data); } catch { return { problems }; }
  const { entries, byName } = files;
  if (!entries.length) return { problems };
  const mf = byName.get('manifest.json');
  const doc = byName.get('TOM-TAT.md');
  if (!mf) problems.push('Gói thiếu manifest.json ở gốc: chạy lại prompt đóng gói để AI tạo tệp này');
  if (!doc) problems.push('Gói thiếu TOM-TAT.md ở gốc: chạy lại prompt đóng gói để AI viết trang tóm tắt');
  else if (doc.size < 200) problems.push('TOM-TAT.md quá ngắn (dưới 200 ký tự): bảo AI viết đủ các mục của trang tóm tắt');
  let m = null;
  if (mf) {
    try { m = JSON.parse(zipRead(data, mf).toString('utf8').replace(/^\uFEFF/, '')); } catch { problems.push('manifest.json không đọc được như JSON: bảo AI viết lại tệp này'); }
    if (m !== null && (typeof m !== 'object' || Array.isArray(m))) { problems.push('manifest.json phải là một đối tượng JSON'); m = null; }
  }
  const info = { project: '', owner: '', made: '', summary: '', status: '', next: [], items: [], counts: {}, files: entries.length, rawBytes: entries.reduce((s, e) => s + e.size, 0), warnings: [] };
  if (!m) return { problems, info };
  if (m.format !== PACK_FORMAT) problems.push(`manifest.json phải có "format": "${PACK_FORMAT}"`);
  info.project = str(m.project, 80).trim();
  info.summary = str(m.summary, 600).trim();
  if (info.project.length < 3) problems.push('manifest.json thiếu "project": tên dự án, ít nhất 3 ký tự');
  if (info.summary.length < 20) problems.push('manifest.json thiếu "summary": hai ba câu dự án này làm gì');
  if (!Array.isArray(m.items)) problems.push('manifest.json thiếu danh sách "items": mỗi tệp trong gói một dòng');
  Object.assign(info, { owner: str(m.owner, 60).trim(), made: /^\d{4}-\d{2}-\d{2}$/.test(String(m.made)) ? String(m.made) : '', status: str(m.status, 300).trim(),
    next: (Array.isArray(m.next) ? m.next : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, 8).map((x) => str(x, 200).trim()) });
  const rows = (Array.isArray(m.items) ? m.items : []).filter((x) => x && typeof x === 'object').slice(0, 300)
    .map((x) => ({ path: str(x.path, 200).replace(/\\/g, '/').replace(/^\.?\//, ''), kind: PACK_KINDS.includes(x.kind) ? x.kind : 'khac', what: str(x.what, 240).trim(), run: str(x.run, 240).trim() }))
    .filter((r) => r.path);
  const missing = rows.filter((r) => !byName.has(r.path)).map((r) => r.path);
  if (missing.length) problems.push(`manifest.json kể ${missing.length} tệp không có trong gói: ${missing.slice(0, 3).join(', ')}`);
  const listed = new Set(rows.map((r) => r.path));
  const content = [...byName.keys()].filter((n) => n !== 'manifest.json' && n !== 'TOM-TAT.md');
  const stray = content.filter((n) => !PACK_DIRS.includes(n.split('/')[0]));
  const unlisted = content.filter((n) => !listed.has(n));
  const bare = rows.filter((r) => !r.what).length;
  if (stray.length) info.warnings.push(`${stray.length} tệp nằm ngoài tools/, skills/, tai-lieu/, ket-qua/ (ví dụ ${stray[0]})`);
  if (unlisted.length) info.warnings.push(`${unlisted.length} tệp chưa có dòng trong "items" của manifest.json (ví dụ ${unlisted[0]})`);
  if (bare) info.warnings.push(`${bare} dòng của "items" chưa ghi tệp đó làm gì ("what")`);
  info.items = rows.slice(0, 150);
  for (const r of rows) info.counts[r.kind] = (info.counts[r.kind] || 0) + 1;
  return { problems, info };
}
// A download: the bytes as they are, under a plain ASCII file name.
function sendDownload(res, buf, name, type = 'application/octet-stream') {
  const safe = String(name).replace(/[^\w.-]/g, '_').replace(/^\.+/, '').slice(0, 160) || 'tep';
  res.writeHead(200, { 'content-type': type, 'content-disposition': `attachment; filename="${safe}"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(buf);
}

// The common run format ("ple-run/1", made by the member's agent from any harness's log): fill what the run pages need
// and cap free text, so a package from Hermes reads like a run_digest.py digest.
const FLAG_CLASSES = ['ky_su', 'ha_tang', 'cong_cu', 'code_agent', 'nhip', 'ket_thuc'];
// The "Chỉnh giao diện" list, checked field by field: only known kinds, short strings, a page key, a hex colour and a
// radius factor in range. Text is only ever set as text in the page (never as HTML), the length caps keep state small.
const TWEAK_KINDS = ['rename', 'hide', 'note'];
export function cleanTweaks(t) {
  if (t == null) return { value: { items: [], tokens: {} } };
  if (typeof t !== 'object') return { error: 'Dữ liệu chỉnh giao diện không đúng dạng' };
  const items = Array.isArray(t.items) ? t.items : [];
  if (items.length > 200) return { error: 'Tối đa 200 chỗ chỉnh: đưa bớt vào mã rồi xóa khỏi danh sách' };
  const str = (v, n) => String(v ?? '').slice(0, n);
  const out = [];
  for (const it of items) {
    if (!it || !TWEAK_KINDS.includes(it.kind)) return { error: 'Loại chỉnh không biết' };
    const page = it.page === '*' || /^[a-z-]{1,20}$/.test(String(it.page || '')) ? String(it.page) : null;
    if (!page) return { error: 'Trang của chỗ chỉnh không đúng' };
    const row = { id: /^[\w-]{1,40}$/.test(String(it.id || '')) ? String(it.id) : `t${out.length + 1}`, kind: it.kind, page,
      sel: str(it.sel, 400), text: str(it.text, 200), at: /^\d{4}-\d\d-\d\dT/.test(String(it.at || '')) ? String(it.at).slice(0, 30) : new Date().toISOString() };
    if (it.kind === 'rename') {
      row.from = str(it.from, 200).trim(); row.to = str(it.to, 200).trim();
      if (!row.from || !row.to) return { error: 'Đổi chữ cần chữ cũ và chữ mới' };
    }
    if (it.kind === 'hide' && !row.sel) return { error: 'Ẩn cần biết thành phần nào' };
    if (it.kind === 'note') { row.note = str(it.note, 500).trim(); if (!row.note) return { error: 'Ghi chú đang trống' }; }
    out.push(row);
  }
  const tokens = {};
  const tk = t.tokens && typeof t.tokens === 'object' ? t.tokens : {};
  if (tk.accent) { if (!/^#[0-9a-f]{6}$/i.test(String(tk.accent))) return { error: 'Màu nhấn phải dạng #rrggbb' }; tokens.accent = String(tk.accent).toLowerCase(); }
  if (tk.radius != null && tk.radius !== '') { const r = Number(tk.radius); if (!(r >= 0 && r <= 2)) return { error: 'Bo góc từ 0 tới 2 lần' }; tokens.radius = Math.round(r * 100) / 100; }
  return { value: { items: out, tokens } };
}

// The optional numbers of the format the scoreboard shows (model and tool calls, cost, minutes): kept only as finite
// numbers ≥ 0, so a package never puts text or a negative count in a column. The route is said only when it is "api".
const RUN_NUMBERS = ['model_calls', 'tool_calls', 'cost_usd', 'minutes_used'];
export function normalizeRun(d) {
  const str = (v, n) => String(v ?? '').slice(0, n);
  for (const k of RUN_NUMBERS) if (Object.hasOwn(d, k) && !(typeof d[k] === 'number' && Number.isFinite(d[k]) && d[k] >= 0)) delete d[k];
  if (Object.hasOwn(d, 'route') && d.route !== 'api') delete d.route;
  if (Object.hasOwn(d, 'score') && !(typeof d.score === 'number' && Number.isFinite(d.score))) delete d.score;
  if (Object.hasOwn(d, 'harness')) d.harness = str(d.harness, 60);
  if (Object.hasOwn(d, 'agent')) d.agent = str(d.agent, 80);
  d.timeline =d.timeline.slice(0, 5000).map((x, k) => ({
    i: Number.isFinite(x?.i) ? x.i : k + 1, round: Number.isFinite(x?.round) ? x.round : 0, t: Number(x?.t) || 0,
    kind: str(x?.kind || 'khác', 24), what: str(x?.what, 400), secs: Number(x?.secs) || 0,
    state: x?.state === 'ERROR' || (x?.exit != null && Number(x.exit) !== 0) ? 'ERROR' : 'DONE', flags: Array.isArray(x?.flags) ? x.flags.map((f) => str(f, 12)) : [],
    ...(x?.exit != null ? { exit: Number(x.exit) } : {}), ...(x?.out ? { out: str(x.out, 4000) } : {}),
    ...(x?.tool ? { tool: str(x.tool, 60) } : {}), ...(x?.vi ? { vi: str(x.vi, 400) } : {}), ...(x?.think ? { think: str(x.think, 400) } : {}),
  }));
  d.rounds = Array.isArray(d.rounds) && d.rounds.length ? d.rounds
    : [{ n: 0, why: null, status: d.ended === 'answered' ? 'SUCCESS' : 'ERROR', secs: Math.round((Number(d.minutes_used) || 0) * 60), tools: {} }];
  d.flags = (Array.isArray(d.flags) ? d.flags : []).slice(0, 200).map((f, k) => ({ ...f, key: str(f?.key || `u${k + 1}`, 12), id: str(f?.id || 'U', 12),
    class: FLAG_CLASSES.includes(f?.class) ? f.class : 'cong_cu', sev: ['bad', 'warn', 'info'].includes(f?.sev) ? f.sev : 'warn', title: str(f?.title || 'Cờ do agent đánh', 160) }));
  d.notes_pushed = Array.isArray(d.notes_pushed) ? d.notes_pushed.map((n) => str(n, 80)) : [];
  d.notebook = d.notebook && typeof d.notebook === 'object' && !Array.isArray(d.notebook) ? d.notebook : {};
  d.usage = d.usage && typeof d.usage === 'object' ? d.usage : {};
  d.images = Array.isArray(d.images) ? d.images : [];
  d.tool_calls ??= d.timeline.length;
  d.minutes_limit ??= 360;
  d.model = str(d.model || '?', 80); d.effort = str(d.effort || '', 20);
  d.started = str(d.started || d.date || '', 30); d.ended = str(d.ended || '', 20);
  if (d.final_message) d.final_message = str(d.final_message, 40000);
  return d;
}
// The uploaded digests are read by scores() and runsNotes() in the same request (and each one can be large on the web
// store): one read is shared for a few seconds, and an upload or a delete on this server drops it at once.
let UPLOADED = null;
const UPLOADED_TTL = 3000;
// Fetch and cache ple-run.json digests from private kaggle-harness/ple-runs (active when GITHUB_TOKEN is set).
let PLE_RUNS_DIGESTS = null;
const PLE_RUNS_TTL = 60e3;
async function pleRunsDigests() {
  if (!process.env.GITHUB_TOKEN) return [];
  if (PLE_RUNS_DIGESTS && Date.now() - PLE_RUNS_DIGESTS.at < PLE_RUNS_TTL) return PLE_RUNS_DIGESTS.list;
  try {
    const got = await ghJson(`https://api.github.com/repos/${RUNS_REPO}/git/trees/main?recursive=1`);
    const sum = summarizeRunsTree(got.data, { repo: RUNS_REPO, branch: 'main' });
    const list = [];
    await Promise.all(sum.runs.slice(0, 40).map(async (r) => {
      if (!r.files.includes('ple-run.json')) return;
      try {
        const rawUrl = `https://api.github.com/repos/${RUNS_REPO}/contents/runs/${encodeURIComponent(r.task)}/${encodeURIComponent(r.folder)}/ple-run.json`;
        const c = await ghJson(rawUrl);
        if (!c?.data?.content) return;
        const d = JSON.parse(Buffer.from(c.data.content, 'base64').toString('utf8'));
        if (!d?.trace || !Array.isArray(d.timeline)) return;
        const secs = (Number(d.minutes_used) || 0) * 60;
        d.harness_commit ||= r.commit || '';
        d.upload = {
          by: r.member || 'hoc',
          at: d.started || new Date().toISOString(),
          name: r.folder,
          bytes: Number(c.data.size) || 0,
          source: 'ple-runs',
          url: r.url,
          summary: {
            score: typeof d.score === 'number' ? d.score : null,
            status: d.ended === 'answered' ? 'ok' : String(d.ended || 'ok'),
            harness: String(d.harness || 'hermes-harness'),
            measured: typeof d.measured === 'boolean' ? d.measured : typeof d.score === 'number',
            model: String(d.model || ''),
            judge: String(d.judge_model || ''),
            date: String(d.started || ''),
            seconds: secs,
          },
        };
        list.push(d);
      } catch { /* skip single unreadable run file */ }
    }));
    PLE_RUNS_DIGESTS = { at: Date.now(), list };
    return list;
  } catch {
    return PLE_RUNS_DIGESTS?.list || [];
  }
}
function uploadedDigests() {
  if (!UPLOADED || Date.now() - UPLOADED.at > UPLOADED_TTL) {
    const p = (async () => {
      const out = [];
      const seen = new Set();
      for (const d of await BE.runs()) {
        if (d?.trace && d.upload && Array.isArray(d.timeline)) { out.push(d); seen.add(d.trace); }
      }
      for (const d of await pleRunsDigests()) {
        if (d?.trace && !seen.has(d.trace)) { out.push(d); seen.add(d.trace); }
      }
      return out;
    })();
    UPLOADED = { at: Date.now(), p };
    p.catch(() => { if (UPLOADED?.p === p) UPLOADED = null; });
  }
  return UPLOADED.p;
}
const forgetUploaded = () => { UPLOADED = null; };
// The harness of an uploaded run: its summary.json first, else the run file of the common format.
const uploadHarness = (d) => String(d.upload?.summary?.harness || d.harness || '').slice(0, 60);
// An uploaded run is scored from the summary.json it carried (results/<task>/run-*/summary.json), never from grader/.
const uploadScore = (d) => {
  const sm = d.upload?.summary;
  return sm && typeof sm.score === 'number' ? { score: sm.score, status: sm.status || '', harness: uploadHarness(d), valid: typeof sm.measured === 'boolean' ? sm.measured : String(sm.status || 'ok') === 'ok' } : null;
};
// The same, as a line of scores(): only a Hermes run with a finite numeric score.
function uploadedScore(d) {
  const sm = d.upload?.summary || {};
  const harness = uploadHarness(d);
  if (!/hermes/i.test(harness) || typeof sm.score !== 'number' || !Number.isFinite(sm.score)) return null;
  const secs = typeof sm.seconds === 'number' && Number.isFinite(sm.seconds) ? sm.seconds : (Number(d.minutes_used) || 0) * 60;
  return { task: d.task, run: d.trace, date: String(sm.date || d.started || '').slice(0, 30), score: sm.score, status: String(sm.status || '').slice(0, 60), harness,
    model: String(sm.model || d.model || '').slice(0, 80), judge: String(sm.judge || '').slice(0, 60), minutes: Math.round(secs / 6) / 10,
    valid: typeof sm.measured === 'boolean' ? sm.measured : String(sm.status || 'ok') === 'ok', uploaded: String(d.upload.by || '') };
}
// What the scoreboard shows of an uploaded run beyond the score: the numbers the package carried (null when it did not).
function uploadFacts(d) {
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const sm = d.upload?.summary || {};
  return { harness: uploadHarness(d), route: d.route === 'api' ? 'api' : '', model_calls: num(d.model_calls), tool_calls: num(d.tool_calls), cost_usd: num(d.cost_usd),
    measured: typeof sm.measured === 'boolean' ? sm.measured : null,
    // The final message is kept up to 40 000 characters: a longer one has no exact length here.
    final_chars: typeof d.final_message === 'string' && d.final_message.length < 40000 ? d.final_message.length : null };
}
// One line per digest (the run_digest.py output, and the ones members uploaded): enough for lists, desks and the
// engineer queue.
async function runsNotes(all) {
  const out = [];
  const own = [];
  for (const f of (await BE.digestNames()).filter((f) => f.endsWith('-task.json'))) own.push(await readDigest(f));
  for (const d of [...own, ...await uploadedDigests()]) {
    const codes = {}; const classes = {};
    for (const fl of d.flags || []) { codes[fl.id] = (codes[fl.id] || 0) + 1; classes[fl.class] = (classes[fl.class] || 0) + 1; }
    const r = { trace: d.trace, task: d.task, started: d.started, ended: d.ended, model: d.model, effort: d.effort, minutes: d.minutes_used,
      limit: d.minutes_limit, rounds: (d.rounds || []).length, pushed: d.notes_pushed || [], opened: openedNotes(d), codes, classes,
      flags: (d.flags || []).map((fl) => ({ key: fl.key, id: fl.id, cls: fl.class, sev: fl.sev, title: fl.title, step: fl.step, round: fl.round,
        excerpt: String(fl.excerpt || '').slice(0, 400), source: fl.source || '' })) };
    r.tokens = d.usage?.total_tokens ?? null;
    r.input_tokens = d.usage?.input_tokens ?? null;
    r.cache_tokens = d.usage?.cache_read_tokens ?? null;
    r.clean_no_agy = typeof d.api_audit?.clean_no_agy === 'boolean' ? d.api_audit.clean_no_agy : null;
    r.steps = typeof d.tool_calls === 'number' ? d.tool_calls : (d.timeline || []).length;
    if (d.upload) {
      r.uploaded = { by: d.upload.by, at: d.upload.at, name: d.upload.name, bytes: d.upload.bytes, ...(d.upload.source ? { source: d.upload.source, url: d.upload.url } : {}), ...uploadFacts(d) };
      if (d.harness_commit) r.harness_commit = d.harness_commit;
      const sc = uploadScore(d); if (sc) Object.assign(r, sc);
      r.harness ||= r.uploaded.harness;
    } else {
      const m = matchScore(all, d.task, d.started);
      if (m) Object.assign(r, { score: m.score, status: m.status, harness: m.harness, valid: m.valid });
    }
    out.push(r);
  }
  return out.sort((a, b) => String(b.started).localeCompare(String(a.started)));
}
let FLAG_CATALOG = null;
async function flagCatalog() {
  FLAG_CATALOG ??= await BE.catalog();
  return FLAG_CATALOG;
}

async function coverage(state, notes) {
  const out = {};
  for (const d of ['E', 'M', 'C', 'S']) {
    const discs = d === 'M' ? ['M', 'F'] : [d];
    const noteWords = notes.filter((n) => discs.includes(n.disc) && n.type !== 'lessons').reduce((s, n) => s + n.words, 0);
    const lessons = state.lessons.filter((l) => (discs.includes(l.disc) && ['da_duyet', 'trong_harness'].includes(l.status)) || (underEdit(l) && discs.includes(l.live.disc)));
    const lw = lessons.reduce((s, l) => s + lineWords(['da_duyet', 'trong_harness'].includes(l.status) ? l : l.live), 0);
    const res = state.files.filter((f) => discs.includes(f.disc) && f.target === 'harness' && ['da_duyet', 'trong_harness'].includes(f.status));
    out[d] = { hidden: HIDDEN[d], words: noteWords + lw, perTask: Math.round((noteWords + lw) / HIDDEN[d]), lessons: lessons.length, resources: res.length };
  }
  return out;
}

// ---------- publish: what the run machine would pull into skills/ and resources/ ----------
async function publish(state, by) {
  const version = state.published.version + 1;
  await BE.clearPublished(version);
  const files = [];
  // What this version adds: the approved items. Tickets linked to them wait for a new run to be measured.
  const added = [
    ...state.lessons.filter((l) => l.status === 'da_duyet').map((l) => ({ type: 'lesson', id: l.id, title: l.topic || l.id })),
    ...Object.entries(state.drafts).filter(([, d]) => d.status === 'da_duyet' && !d.proposals?.length).map(([n]) => ({ type: 'note', id: n, title: `${n}.md` })),
    ...state.files.filter((f) => f.target === 'harness' && f.status === 'da_duyet').map((f) => ({ type: 'file', id: f.id, title: f.name })),
    ...(state.proposals || []).filter((p) => p.status === 'da_duyet').map((p) => ({ type: 'proposal', id: p.id, title: `${p.id} · ${p.title}` })),
  ];
  for (const t of state.tickets) {
    if (t.status !== 'dong' && (t.links || []).some((k) => added.some((a) => a.type === k.type && a.id === k.id))) { t.status = 'cho_do'; t.version = version; t.updatedAt = new Date().toISOString(); }
  }
  const publishing = new Set((state.proposals || []).filter((p) => p.status === 'da_duyet').map((p) => p.id));
  for (const p of (state.proposals || [])) if (p.status === 'da_duyet') { p.status = 'trong_harness'; p.publishedIn = version; }
  // Lessons merged into a note (#6) leave lessons-<ngành>.md only in the version that publishes the proposal carrying
  // them. Another approved change to the same note does not carry their rules, so it must not move them out.
  const notesOut = Object.entries(state.drafts).filter(([, d]) => d.status === 'da_duyet' && !d.proposals?.length).map(([n]) => n);
  const merged = state.lessons.filter((l) => l.mergeInto && ['trong_harness', 'da_duyet'].includes(l.status)
    && (l.mergeProposal ? publishing.has(l.mergeProposal) : notesOut.includes(l.mergeInto)));
  for (const l of merged) { l.status = 'da_gop'; l.mergedIn = version; }
  if (merged.length) log(state, by, `gộp ${merged.length} bài học vào ${[...new Set(merged.map((l) => l.mergeInto))].join(', ')} (phiên bản ${version})`, '#/bai-hoc');
  for (const l of state.lessons) if (l.status === 'da_duyet') { l.status = 'trong_harness'; delete l.live; }
  for (const [d, name] of Object.entries(DISC_FILE)) {
    const list = state.lessons.map(fileEntry).filter((e) => e && e[0] === d).map((e) => e[1]);
    if (!list.length) continue;
    const text = lessonsText(list, d);
    await BE.putPublished(version, `skills/lessons-${name}.md`, text);
    files.push({ path: `skills/lessons-${name}.md`, words: text.split(/\s+/).filter(Boolean).length, preview: text });
  }
  for (const [name, dft] of Object.entries(state.drafts)) {
    if (dft.status === 'da_duyet') { dft.status = 'trong_harness'; delete dft.live; }
    // A published note that is being edited stays in the version with its published text.
    const text = dft.status === 'trong_harness' ? dft.text : dft.live;
    if (typeof text !== 'string') continue;
    await BE.putPublished(version, `skills/${name}.md`, text);
    files.push({ path: `skills/${name}.md`, words: text.split(/\s+/).filter(Boolean).length });
  }
  const index = ['# Team resources', 'Use when: a task needs a lookup table, a calculation script or a template listed below.', ''];
  for (const f of state.files) {
    if (f.target !== 'harness') continue;
    if (f.status === 'da_duyet') f.status = 'trong_harness';
    if (f.status !== 'trong_harness') continue;
    const disc = DISC_FILE[f.disc];
    await BE.putPublished(version, `resources/${disc}/${f.name.split('/').pop()}`, (await BE.getFile(f.id)) || Buffer.alloc(0));
    index.push(`- \`/tmp/resources/${disc}/${f.name.split('/').pop()}\`: ${f.use}`);
    files.push({ path: `resources/${disc}/${f.name.split('/').pop()}`, bytes: f.size });
  }
  if (index.length > 3) {
    await BE.putPublished(version, 'resources/INDEX.md', index.join('\n') + '\n');
    files.push({ path: 'resources/INDEX.md', preview: index.join('\n') });
  }
  state.published = { version, at: new Date().toISOString(), by, files, dir: BE.publishedWhere(version) };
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
  for (const [name, text] of await BE.skills()) {
    if (self?.type === 'note' && self.id === name) continue;
    const parts = text.split(/\n\s*\n|\n(?=#)/);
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
const NAME = { chau: 'Châu', phuong: 'Phương', hoc: 'Học', tuan: 'Tuấn', hung: 'Hưng' };
// Harness zips (lib/harnesscheck.mjs): per member, through the backend's file store and never in the state, the
// cleaned zip (hc-zip-<id>.zip, read for the line diff) and the small record of its hashes (hc-meta-<id>.json, read for
// the comparison): .data/files/ on the machine, plews:file:<name> in Redis.
const hcZip = (u) => `hc-zip-${u}.zip`;
const hcMeta = (u) => `hc-meta-${u}.json`;
async function hcRead() {
  const out = {};
  await Promise.all(USERS.map(async (u) => {
    const buf = await BE.getFile(hcMeta(u)).catch(() => null);
    if (!buf) return;
    try { out[u] = JSON.parse(buf.toString('utf8')); } catch { /* a broken record counts as not filed */ }
  }));
  return out;
}
const mentionsIn = (text, by) => [...new Set([...String(text).matchAll(/@([\p{L}]+)/gu)].map((m) => fold(m[1])).filter((u) => USERS.includes(u) && u !== by))];
// What a comment may hang on: null when there is no such thing, else { ref }. ref is the name to show for a target
// the team's data does not hold: the work of a run ("Nhận xét kỹ sư" in the work panel) and a tool of the project's
// packs come from dist/, so the comment carries the task or the tool's name itself.
async function commentTarget(state, type, id) {
  const ok = (x) => (x ? {} : null);
  if (typeof id !== 'string') return null;
  if (type === 'ticket') return ok(state.tickets.find((t) => t.id === id));
  if (type === 'lesson') return ok(state.lessons.find((l) => l.id === id));
  if (type === 'file') return ok(state.files.find((f) => f.id === id));
  if (type === 'proposal') return ok((state.proposals || []).find((p) => p.id === id));
  if (type === 'kanban') return ok((state.kanban || []).find((k) => k.id === id));
  if (type === 'note') return ok(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && (!!state.drafts[id] || (await BE.skills()).has(id)));
  if (type === 'work') { const w = DIST_ID.test(id) && (await BE.dist()).works.find((x) => x.id === id); return w ? { ref: w.task, task: w.task } : null; }
  if (type === 'tool') {
    const t = state.tools.find((x) => x.id === id) || (DIST_ID.test(id) && (await BE.dist()).tools.find((x) => x.id === id));
    return t ? { ref: t.name } : null;
  }
  return null;
}
const str = (v, n) => String(v ?? '').slice(0, n);

// ---------- proposals ("Đơn sửa"): conflict-free change requests with 3-way merge ----------
const ACTIVE_PROP = ['nhap', 'dang_thu', 'cho_duyet', 'tra_lai'];
// The approved or published text of a note. A draft of a published note keeps the published text in `live`
// while it is being edited, so the head never falls back to the file on disk and loses what the web published.
async function noteHeadText(state, name) {
  const d = state.drafts[name];
  if (d && ['da_duyet', 'trong_harness'].includes(d.status)) return normalizeText(d.text);
  if (d && typeof d.live === 'string') return normalizeText(d.live);
  const disk = (await BE.skills()).get(name) ?? '';
  return normalizeText(disk);
}
function lessonHeadObj(state, id) {
  const l = state.lessons.find((x) => x.id === id);
  return l ? lessonSnapshot(l) : null;
}
function proposalDisc(state, p) {
  if (p.targetType === 'note') return noteInfo(p.targetId).disc;
  return p.afterFields?.disc || state.lessons.find((x) => x.id === p.targetId)?.disc || 'G';
}
async function evaluateProposal(state, p) {
  const otherOpen = (state.proposals || [])
    .filter((x) => x.id !== p.id && x.targetType === p.targetType && x.targetId === p.targetId && ACTIVE_PROP.includes(x.status))
    .map((x) => ({ id: x.id, by: x.by, title: x.title, status: x.status }));
  if (p.targetType === 'note') {
    const head = await noteHeadText(state, p.targetId);
    const headHash = textHash(head);
    const drifted = headHash !== p.baseHash;
    const merge = threeWayMerge(p.baseText, head, p.afterText);
    const origDiff = diffHunks(p.baseText, p.afterText, 2);
    const effectiveText = merge.status === 'conflict' ? p.afterText : merge.merged;
    const effectiveDiff = merge.status === 'conflict' ? null : diffHunks(head, merge.merged, 2);
    const check = await noteCheck(p.targetId, effectiveText);
    return { drifted, headHash, headText: head, merge, origDiff, effectiveDiff, check, otherOpen, disc: proposalDisc(state, p) };
  }
  const headObj = lessonHeadObj(state, p.targetId);
  const headHash = headObj ? lessonHash(headObj) : '';
  const drifted = headHash !== p.baseHash;
  const merge = headObj
    ? mergeLessonFields(p.baseFields, headObj, p.afterFields)
    : { status: 'conflict', autoMerged: false, merged: p.afterFields, conflicts: [{ field: 'lesson', base: '', current: '(bài học đã bị xóa)', proposed: '' }] };
  const changedFields = Object.keys(p.afterFields || {}).filter((k) => JSON.stringify(p.baseFields?.[k]) !== JSON.stringify(p.afterFields?.[k]))
    .map((k) => ({ field: k, before: p.baseFields?.[k] ?? '', after: p.afterFields?.[k] ?? '' }));
  const effectiveFields = merge.status === 'conflict' ? p.afterFields : merge.merged;
  const effectiveChanges = headObj
    ? Object.keys(effectiveFields || {}).filter((k) => JSON.stringify(headObj[k]) !== JSON.stringify(effectiveFields[k]))
      .map((k) => ({ field: k, before: headObj[k] ?? '', after: effectiveFields[k] ?? '' }))
    : changedFields;
  const check = await lessonCheck(state, { ...(headObj || {}), ...effectiveFields, id: p.targetId });
  return { drifted, headHash, headObj, merge, changedFields, effectiveChanges, check, otherOpen, disc: proposalDisc(state, p) };
}
async function proposalMetaAll(state) {
  const out = {};
  for (const p of (state.proposals || [])) {
    if (ACTIVE_PROP.includes(p.status)) {
      const ev = await evaluateProposal(state, p);
      out[p.id] = {
        disc: ev.disc,
        drifted: ev.drifted,
        mergeStatus: ev.merge.status,
        autoMerged: ev.merge.autoMerged,
        conflicts: ev.merge.conflicts.length,
        added: p.targetType === 'note' ? (ev.effectiveDiff?.added ?? ev.origDiff.added) : ev.effectiveChanges.length,
        removed: p.targetType === 'note' ? (ev.effectiveDiff?.removed ?? ev.origDiff.removed) : 0,
        otherCount: ev.otherOpen.length,
        otherOpen: ev.otherOpen,
        redCount: ev.check.issues.filter((i) => i.level === 'bad').length,
      };
    } else {
      const d = p.targetType === 'note' ? diffHunks(p.baseText, p.appliedText ?? p.afterText, 0) : null;
      out[p.id] = {
        disc: proposalDisc(state, p),
        drifted: false,
        mergeStatus: 'clean',
        autoMerged: !!p.autoMerged,
        conflicts: 0,
        added: d ? d.added : 0,
        removed: d ? d.removed : 0,
        otherCount: 0,
        otherOpen: [],
        redCount: 0,
      };
    }
  }
  return out;
}

// ---------- run machine status (Học): only when asked, read-only (tools/queue_alive.sh) ----------
function machine() {
  if (HOSTED) return { ok: false, alive: false, last: '', error: 'Nút này chỉ chạy khi web chạy ở máy chạy bài (có WSL). Bản trên mạng không gọi được máy đó: hỏi Học, hay mở web ở máy bằng node server.mjs.', at: new Date().toISOString() };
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
  for await (const c of req) { n += c.length; if (n > max) throw Object.assign(new Error('Quá cỡ: tệp tối đa 3 MB mỗi lần gửi'), { code: 413 }); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}
const find = (state, type, id) => (type === 'lesson' ? state.lessons.find((x) => x.id === id)
  : type === 'file' ? state.files.find((x) => x.id === id)
    : type === 'proposal' ? (state.proposals || []).find((x) => x.id === id)
      : type === 'kanban' ? (state.kanban || []).find((x) => x.id === id)
        : type === 'note' ? state.drafts[id] : null);
function titleOf(state, type, id, ref = '') {
  if (type === 'ticket') return `phiếu ${id}`;
  if (type === 'work') return `bài làm ${ref || id}`;
  if (type === 'tool') return `tool ${ref || id}`;
  const x = find(state, type, id);
  if (type === 'kanban') return `thẻ ${id} (${x?.title || ''})`;
  if (type === 'proposal') return `đơn sửa ${id} (${x?.targetType === 'note' ? `${x.targetId}.md` : x?.targetId || ''})`;
  if (type === 'lesson') return `bài học "${x?.topic || id}"`;
  if (type === 'file') return `tệp ${x?.name || id}`;
  return `note ${id}.md`;
}
const ownerOf = (item) => item?.by;
async function redIssues(state, type, id) {
  const item = find(state, type, id);
  if (!item) return [];
  let issues = [];
  if (type === 'proposal') issues = (await evaluateProposal(state, item)).check.issues;
  else if (type === 'lesson') issues = (await lessonCheck(state, item)).issues;
  else if (type === 'note') issues = (await noteCheck(id, item.text || '')).issues;
  else if (type === 'file') {
    const content = TEXT_EXT.has(item.ext) ? String((await BE.getFile(item.id)) || '') : '';
    issues = (await resourceCheck(state, item, content)).issues;
  }
  return issues.filter((i) => i.level === 'bad');
}
// The work of a run opens in its task's dossier (public/routes.js, workHref); without the task, the list of works finds it.
const hrefOf = (type, id, task = '') => (type === 'lesson' ? `#/bai-hoc/${id}` : type === 'file' ? `#/tai-lieu?f=${id}` : type === 'ticket' ? `#/phieu?p=${id}` : type === 'proposal' ? `#/don/${id}` : type === 'kanban' ? `#/kanban?k=${id}`
  : type === 'work' ? (task ? `#/bai/${encodeURIComponent(task)}?tab=bai-lam&xem=${id}&o=nx` : `#/luot?tab=bai-lam&xem=${id}&o=nx`) : type === 'tool' ? `#/harness?tab=tool&t=${id}` : `#/skill/${id}`);
const FLOW = { nhap: ['dang_thu'], tra_lai: ['dang_thu', 'nhap'], dang_thu: ['cho_duyet', 'nhap'], cho_duyet: ['da_duyet', 'tra_lai', 'nhap'], da_duyet: ['tra_lai'], trong_harness: [], da_gop: [] };
const FLOW_PROPOSAL = { nhap: ['dang_thu'], tra_lai: ['dang_thu', 'nhap'], dang_thu: ['cho_duyet', 'nhap'], cho_duyet: ['da_duyet', 'tra_lai', 'nhap'], da_duyet: [], trong_harness: [] };
const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();

// Which source bundle the caches (briefs, flag catalog) were built from: a new sync on the web clears them.
let SRC_TAG = null;
// One handler for both ways to run. On Vercel, vercel.json sends /api/<path> to api/index.mjs with the path in __path.
export async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const viaRewrite = url.searchParams.get('__path');
  const path = viaRewrite !== null ? `/api/${viaRewrite.replace(/^\/+/, '')}` : decodeURIComponent(url.pathname);
  url.searchParams.delete('__path');
  try {
    const km = req.method === 'GET' && path.match(/^\/kit\/([\w-]+\.(?:png|webp))$/);
    if (km) {
      const img = await readFile(join(PUB, 'kit', km[1])).catch(() => null);
      return img ? send(res, 200, img, MIME[extname(km[1])]) : send(res, 404, { error: 'không có' });
    }
    if (req.method === 'GET' && STATIC[path]) {
      const [f, dir] = STATIC[path];
      // MIME sends .json as plain text (it is for files members upload); the page's own json is served as json.
      return send(res, 200, await readFile(join(dir, f)), extname(f) === '.json' ? 'application/json; charset=utf-8' : MIME[extname(f)]);
    }
    let me = null;
    if (path.startsWith('/api/')) {
      if (!BE) return send(res, 503, { error: 'Web chưa nối kho dữ liệu (Upstash Redis).', setup: true, stage: 'store', envNames: storeEnvNames() });
      if (HOSTED) {
        if ((req.method === 'POST' || req.method === 'DELETE') && req.headers['x-requested-with'] !== 'ple') return send(res, 403, { error: 'Yêu cầu không đến từ trang của web' });
        if (path === '/api/auth' || path === '/api/users') {
          await authRoute({ req, res, path, body: req.method === 'POST' ? await body(req, 64 * 1024) : {}, kv: BE.kv, send });
          return;
        }
        const u = await sessionUser(req, BE.kv);
        if (!u) return send(res, 401, { error: 'Cần đăng nhập', login: true });
        if (u.mustChange) return send(res, 403, { error: 'Đổi mật khẩu tạm trước khi dùng web', mustChange: true });
        me = u.id;
      }
      const tag = await BE.sourceTag();
      if (tag !== SRC_TAG) { SRC_TAG = tag; BRIEF = null; FLAG_CATALOG = null; }
    }
    if (req.method === 'GET') {
      // The team's own runs with cost metrics (Bảng điểm): read-only project data, no state needed. Shape and limits are
      // set in lib/backend.mjs (runMetrics); no run-metrics.json yet answers an empty list.
      if (path === '/api/metrics') { const m = await BE.metrics(); return send(res, 200, { ...m, runs: (m.runs || []).filter((r) => isHermesHarness(r.harness)) }); }
      // Is every member's harness the same as the base (Châu's unless ?base=<member>)? (public/harnesscheck.js,
      // lib/harnesscheck.mjs). The records are kept one per member outside the state (hcMeta), so /api/state never
      // carries them.
      if (path === '/api/harness-check') {
        const want = url.searchParams.get('base') || 'chau';
        return send(res, 200, compareHarness(await hcRead(), { users: USERS, names: NAME, base: USERS.includes(want) ? want : 'chau' }));
      }
      // One file of the harness a member sent, for the line diff: ?member=<id>&path=<path in the harness>. Text up to
      // 256 KB comes back as text; a binary or bigger file comes back with its hash only.
      if (path === '/api/harness-file') {
        const u = url.searchParams.get('member') || '';
        if (!USERS.includes(u)) return send(res, 400, { error: 'Không có thành viên này' });
        const zip = await BE.getFile(hcZip(u));
        if (!zip) return send(res, 404, { error: `${NAME[u]} chưa gửi harness` });
        const got = harnessFile(zip, url.searchParams.get('path'));
        return got.error ? send(res, got.code, { error: got.error }) : send(res, 200, { member: u, ...got.value });
      }
      // The members' harness folders in the GitHub repo (public/harness.js, repoSection): counts per tool/prompt/skill,
      // and how far each member's folder is from the base member's. ?base=<member>, ?fresh=1 asks GitHub again.
      if (path === '/api/harness-repo') {
        const want = url.searchParams.get('base') || 'chau';
        try {
          const got = await harnessRepoTree(url.searchParams.get('fresh') === '1');
          const sum = summarizeTree(got.tree, { users: USERS, names: NAME, base: USERS.includes(want) ? want : 'chau' });
          return send(res, 200, { ...sum, at: new Date(got.at).toISOString(), cached: got.cached, ...(got.stale ? { stale: got.stale } : {}) });
        } catch (e) {
          return send(res, 502, { error: `Không đọc được kho GitHub: ${e.message}` });
        }
      }
      // Live branch & PR status from private kaggle-harness/hermes-bundle (requires GITHUB_TOKEN in env).
      if (path === '/api/harness-branches') {
        const fresh = url.searchParams.get('fresh') === '1';
        try {
          const [brRes, prRes] = await Promise.all([
            ghJson(`https://api.github.com/repos/${HARNESS_REPO}/branches?per_page=100`, fresh),
            ghJson(`https://api.github.com/repos/${HARNESS_REPO}/pulls?state=open&base=main&per_page=50`, fresh),
          ]);
          const brNames = new Set((Array.isArray(brRes.data) ? brRes.data : []).map((b) => b.name));
          const comparisons = {};
          await Promise.all(USERS.filter((u) => brNames.has(u)).map(async (u) => {
            try {
              const cmp = await ghJson(`https://api.github.com/repos/${HARNESS_REPO}/compare/main...${encodeURIComponent(u)}`, fresh);
              comparisons[u] = cmp.data;
            } catch { /* single branch compare failure does not block others */ }
          }));
          // The last commit of main and of each member's branch: when, by whom, what (one call each, cached like the rest).
          const heads = {};
          await Promise.all(['main', ...USERS].filter((b) => brNames.has(b)).map(async (b) => {
            try { heads[b] = (await ghJson(`https://api.github.com/repos/${HARNESS_REPO}/commits/${encodeURIComponent(b)}`, fresh)).data; } catch { /* the card just has no time */ }
          }));
          const sum = summarizeBranches({ repo: HARNESS_REPO, mainBranch: 'main', branches: brRes.data, comparisons, pulls: prRes.data, users: USERS, names: NAME, heads });
          return send(res, 200, { ...sum, at: new Date(brRes.at).toISOString(), cached: brRes.cached });
        } catch (e) {
          return send(res, 502, { error: `Không đọc được nhánh GitHub (${HARNESS_REPO}): ${e.message}` });
        }
      }
      // File-level commit diff between two harness commits/branches on kaggle-harness/hermes-bundle (used by Compare 2 Runs).
      if (path === '/api/github-compare') {
        const base = String(url.searchParams.get('base') || '').trim();
        const head = String(url.searchParams.get('head') || '').trim();
        if (!REF_RE.test(base) || !REF_RE.test(head) || base.includes('..') || head.includes('..')) {
          return send(res, 400, { error: 'Thiếu hoặc sai định dạng base/head commit' });
        }
        try {
          const got = await ghJson(`https://api.github.com/repos/${HARNESS_REPO}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`, url.searchParams.get('fresh') === '1');
          return send(res, 200, { ...summarizeCompare(got.data, { repo: HARNESS_REPO, base, head }), at: new Date(got.at).toISOString(), cached: got.cached });
        } catch (e) {
          return send(res, 502, { error: `Không so được commit ${base}..${head}: ${e.message}` });
        }
      }
      // Run archive index from private kaggle-harness/ple-runs (runs/<task>/<trace>-<member>-<sha7>/).
      if (path === '/api/ple-runs') {
        try {
          const got = await ghJson(`https://api.github.com/repos/${RUNS_REPO}/git/trees/main?recursive=1`, url.searchParams.get('fresh') === '1');
          return send(res, 200, { ...summarizeRunsTree(got.data, { repo: RUNS_REPO, branch: 'main' }), at: new Date(got.at).toISOString(), cached: got.cached });
        } catch (e) {
          return send(res, 502, { error: `Không đọc được kho kết quả (${RUNS_REPO}): ${e.message}` });
        }
      }
      // Point-in-time file tree at a specific commit/branch on kaggle-harness/hermes-bundle (Snapshot Explorer).
      if (path === '/api/github-tree') {
        const ref = String(url.searchParams.get('ref') || 'main').trim();
        if (!REF_RE.test(ref) || ref.includes('..')) return send(res, 400, { error: 'Sai định dạng commit/nhánh' });
        try {
          const got = await ghJson(`https://api.github.com/repos/${HARNESS_REPO}/git/trees/${encodeURIComponent(ref)}?recursive=1`, url.searchParams.get('fresh') === '1');
          return send(res, 200, { ...summarizeSnapshotTree(got.data, { repo: HARNESS_REPO, ref }), at: new Date(got.at).toISOString(), cached: got.cached });
        } catch (e) {
          return send(res, 502, { error: `Không đọc được cây tệp tại ${ref}: ${e.message}` });
        }
      }
      // Point-in-time file content at a specific commit/branch on kaggle-harness/hermes-bundle.
      if (path === '/api/github-file') {
        const ref = String(url.searchParams.get('ref') || 'main').trim();
        const rel = String(url.searchParams.get('path') || '').trim().replace(/^\/+/, '');
        if (!REF_RE.test(ref) || ref.includes('..') || !rel || rel.includes('..') || /[^\w./@+-]/.test(rel)) {
          return send(res, 400, { error: 'Thiếu hoặc sai định dạng ref/path' });
        }
        try {
          const encPath = rel.split('/').map(encodeURIComponent).join('/');
          const got = await ghJson(`https://api.github.com/repos/${HARNESS_REPO}/contents/${encPath}?ref=${encodeURIComponent(ref)}`, url.searchParams.get('fresh') === '1');
          const rawText = got?.data?.content ? Buffer.from(got.data.content, 'base64').toString('utf8') : '';
          return send(res, 200, {
            repo: HARNESS_REPO, ref, path: rel,
            size: Number(got?.data?.size) || rawText.length,
            truncated: rawText.length > 120000,
            content: rawText.slice(0, 120000),
            htmlUrl: got?.data?.html_url || `https://github.com/${HARNESS_REPO}/blob/${encodeURIComponent(ref)}/${encPath}`,
          });
        } catch (e) {
          return send(res, 502, { error: `Không đọc được tệp ${rel} tại ${ref}: ${e.message}` });
        }
      }
      // Read a sanitized audit/report file from private kaggle-harness/ple-runs (e.g. api-request-audit.log).
      if (path === '/api/ple-run-file') {
        const task = String(url.searchParams.get('task') || '').trim();
        const folder = String(url.searchParams.get('folder') || '').trim();
        const file = String(url.searchParams.get('file') || '').trim();
        const ALLOW = new Set(['api-request-audit.log', 'bao-cao-log.md', 'final_message.md', 'harness-version.json', 'summary.json']);
        if (!/^[\w-]+$/.test(task) || !/^[\w.-]+$/.test(folder) || !ALLOW.has(file)) {
          return send(res, 400, { error: 'Tham số task/folder/file không hợp lệ' });
        }
        try {
          const got = await ghJson(`https://api.github.com/repos/${RUNS_REPO}/contents/runs/${encodeURIComponent(task)}/${encodeURIComponent(folder)}/${encodeURIComponent(file)}`);
          const rawText = got?.data?.content ? Buffer.from(got.data.content, 'base64').toString('utf8') : '';
          return send(res, 200, { repo: RUNS_REPO, task, folder, file, size: Number(got?.data?.size) || rawText.length, content: rawText.slice(0, 120000) });
        } catch (e) {
          return send(res, 404, { error: `Không tìm thấy ${file} trong lượt này (${e.message})` });
        }
      }
      // Read deliverable text/preview files listed in runs/<task>/<folder>/deliverables/manifest.json on kaggle-harness/ple-runs.
      if (path === '/api/ple-run-deliverables') {
        const task = String(url.searchParams.get('task') || '').trim();
        const folder = String(url.searchParams.get('folder') || '').trim();
        const fresh = url.searchParams.get('fresh') === '1';
        if (!/^[A-Za-z0-9-]+$/.test(task) || !/^[A-Za-z0-9_.-]+$/.test(folder) || folder.includes('..')) {
          return send(res, 400, { error: 'Tham số task/folder không hợp lệ' });
        }
        const baseUrl = `https://api.github.com/repos/${RUNS_REPO}/contents/runs/${encodeURIComponent(task)}/${encodeURIComponent(folder)}/deliverables`;
        let manifestRes;
        try {
          manifestRes = await ghJson(`${baseUrl}/manifest.json`, fresh);
        } catch (e) {
          if (e?.status === 404 || /\b404\b/.test(String(e?.message || ''))) {
            return send(res, 200, { repo: RUNS_REPO, task, folder, files: [] });
          }
          return send(res, 502, { error: `Không đọc được deliverables/manifest.json (${e.message})` });
        }
        let manifest = null;
        try {
          const rawManifest = manifestRes?.data?.content
            ? Buffer.from(manifestRes.data.content, 'base64').toString('utf8')
            : '';
          manifest = JSON.parse(rawManifest || '{}');
        } catch {
          return send(res, 200, { repo: RUNS_REPO, task, folder, files: [] });
        }
        const entries = Array.isArray(manifest) ? manifest : (Array.isArray(manifest?.files) ? manifest.files : []);
        const TEXT_DELIV_RE = /\.(?:preview\.md|md|markdown|txt|csv|tsv|json|ya?ml|py|sh|js|mjs|ts|html?|css|xml|sql|toml|ini|cfg|log|rst|tex|fds|inp|idf|r|m)$/i;
        const BIN_DELIV_RE = /\.(?:pdf|docx?|xlsx?|pptx?|zip|tar|gz|7z|rar|png|jpe?g|gif|webp|bmp|ico|svg|ifc|dwg|rvt|bin|exe|dll|so|dylib|wasm)$/i;
        const eligible = [];
        for (const entry of entries) {
          const rawPath = String(entry?.path || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
          if (!rawPath || rawPath.includes('..') || /[\x00-\x1f]/.test(rawPath) || /grader|artifacts|tests/i.test(rawPath)) continue;
          const subPath = rawPath.startsWith('deliverables/') ? rawPath.slice('deliverables/'.length) : rawPath;
          if (!subPath || subPath.includes('..') || /grader|artifacts|tests/i.test(subPath)) continue;
          const isPreview = Boolean(entry?.is_preview) || /\.preview\.md$/i.test(subPath);
          const kindStr = String(entry?.kind || '').toLowerCase();
          const isTextOk = isPreview || TEXT_DELIV_RE.test(subPath) || (['text', 'md', 'markdown', 'preview', 'csv', 'json', 'code'].includes(kindStr) && !BIN_DELIV_RE.test(subPath));
          if (!isTextOk) continue;
          eligible.push({ entry, subPath, isPreview });
          if (eligible.length >= 10) break;
        }
        const fetched = await Promise.all(eligible.map(async ({ entry, subPath, isPreview }) => {
          try {
            const encPath = subPath.split('/').map(encodeURIComponent).join('/');
            const got = await ghJson(`${baseUrl}/${encPath}`, fresh);
            if (!got?.data?.content) return null;
            const decoded = Buffer.from(got.data.content, 'base64').toString('utf8');
            return {
              name: String(entry?.name || subPath.replace(/\.preview\.md$/i, '') || subPath),
              kind: String(entry?.kind || (isPreview || /\.md$/i.test(subPath) ? 'md' : 'text')),
              size: Number(entry?.size ?? got.data.size) || decoded.length,
              is_preview: isPreview,
              text: decoded.slice(0, 60000),
            };
          } catch {
            return null;
          }
        }));
        return send(res, 200, { repo: RUNS_REPO, task, folder, files: fetched.filter(Boolean) });
      }
      // What the hackathon project packed for the team (Harness & Tool page): harness versions, tool groups, the work
      // of each run. Read-only project data; shape and limits are set in lib/backend.mjs (distIndex).
      // Works of Hermes runs only, like /api/state (isHermesHarness).
      // uploads: the harness each member last dropped on their own card (POST /api/harness-zip). The page lists them with
      // the packs, newest first, so whoever sends a harness from the web has it numbered and downloadable at once.
      if (path === '/api/dist') {
        const d = await BE.dist();
        const recs = await hcRead();
        const uploads = USERS.filter((u) => recs[u]?.at).map((u) => {
          const r = recs[u];
          return { member: u, at: r.at, by: r.by || '', name: r.name || '', bytes: r.bytes || 0, files: r.files_count || 0, overall: r.overall || '',
            label: r.label || '', note: r.note || '', root: r.root || '' };
        });
        return send(res, 200, { ...d, works: (d.works || []).filter((w) => isHermesHarness(w.harness)), uploads });
      }
      // The harness zip a member sent (cleaned: kept files only), as a download: ?member=<id>.
      if (path === '/api/harness-zip') {
        const u = url.searchParams.get('member') || '';
        if (!USERS.includes(u)) return send(res, 400, { error: 'Không có thành viên này' });
        const zip = await BE.getFile(hcZip(u));
        if (!zip) return send(res, 404, { error: `${NAME[u]} chưa gửi harness` });
        const meta = await BE.getFile(hcMeta(u)).then((b) => (b ? JSON.parse(b.toString('utf8')) : {})).catch(() => ({}));
        return sendDownload(res, zip, String(meta.name || `harness-${u}.zip`).replace(/[^\w.-]/g, '_'), 'application/zip');
      }
      const dz = path.match(/^\/api\/dist\/(harness|tools|works)\/([\w.-]{3,120})$/);
      if (dz) {
        const row = (await BE.dist())[dz[1]].find((r) => r.id === dz[2]);
        const zip = row ? await BE.distZip(dz[1], dz[2]) : null;
        if (!zip) return send(res, 404, { error: 'Không có gói này' });
        return sendDownload(res, zip, `${dz[1] === 'works' ? `${row.task}__${row.run}` : row.id}.zip`, 'application/zip');
      }
      // One run's work, to read on the page without downloading: the final message and every delivered file as plain
      // data the page lays out (lib/workview.mjs). /pdf/<n> sends delivered file n, a PDF, for a new browser tab.
      // /asset/<n>: delivered file n when it is a picture; /docx-media/<n>/<m>: picture m inside delivered Word file n.
      // Both are checked by their first bytes (lib/workview.mjs, imageMime) and never sent as anything else.
      const wk = path.match(/^\/api\/work\/([\w.-]{3,120})(?:\/pdf\/(\d{1,3})|\/asset\/(\d{1,3})|\/docx-media\/(\d{1,3})\/(\d{1,3}))?$/);
      if (wk) {
        const row = (await BE.dist()).works.find((r) => r.id === wk[1]);
        const zip = row ? await BE.distZip('works', wk[1]) : null;
        if (!zip) return send(res, 404, { error: 'Không có bài làm của lượt này' });
        if (wk[3] !== undefined || wk[4] !== undefined) {
          let pic = null;
          try { pic = wk[3] !== undefined ? workAsset(zip, +wk[3]) : workDocxMedia(zip, +wk[4], +wk[5]); } catch { /* answered as not found */ }
          if (!pic) return send(res, 404, { error: 'Không có hình này trong bài làm' });
          const safe = pic.name.replace(/[^\w.-]/g, '_').replace(/^\.+/, '').slice(0, 160) || 'hinh';
          res.writeHead(200, { 'content-type': pic.mime, 'content-disposition': `inline; filename="${safe}"`, 'cache-control': 'private, max-age=300', 'x-content-type-options': 'nosniff' });
          return res.end(pic.data);
        }
        if (wk[2] !== undefined) {
          let pdf = null;
          try { pdf = workPdf(zip, +wk[2]); } catch { /* answered as not found */ }
          if (!pdf) return send(res, 404, { error: 'Không có tệp PDF này trong bài làm' });
          const safe = pdf.name.replace(/[^\w.-]/g, '_').replace(/^\.+/, '').slice(0, 160) || 'tep.pdf';
          res.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${safe}"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
          return res.end(pdf.data);
        }
        let view = { final: '', items: [] };
        try { view = workViews(zip); } catch { /* the download still works */ }
        // "Quét nhanh kỹ thuật" (lib/worklint.mjs): counts and places of what a reviewer should look at first.
        let lint = null;
        try { lint = lintWork(view); } catch { /* the work is still readable without it */ }
        return send(res, 200, { work: row, ...view, lint });
      }
      // The page's light check (the bell asks every few minutes): one short tag that changes when the team's data or
      // the project's packs change. No state is loaded; the page loads /api/state again only when the tag moved.
      if (path === '/api/pulse') return send(res, 200, { tag: await BE.pulseTag() });
      // One task's brief for the work panel ("Đề & yêu cầu" next to the agent's work): see briefView().
      const tb = path.match(/^\/api\/task-brief\/([a-z0-9][a-z0-9-]{2,80})$/);
      if (tb) {
        const x = (await briefs()).byId[tb[1]];
        return x ? send(res, 200, { task: tb[1], ...x.view }) : send(res, 404, { error: 'Không có bài này' });
      }
      // Read before the state: a save that lands in between leaves the page with an older tag, so its next check
      // loads again (never the other way round).
      const tag = path === '/api/state' ? await BE.pulseTag() : '';
      const state = await load();
      const tf = path.match(/^\/api\/tool-file\/([\w-]{3,40})$/);
      if (tf) {
        // ?v=<n> is an earlier version of the tool, while its bytes are kept (TOOL_KEEP).
        const t = state.tools.find((x) => x.id === tf[1]);
        const want = Number(url.searchParams.get('v') || 0);
        const old = t && want && want !== (t.v || 1) ? (t.history || []).find((x) => x.v === want) : null;
        if (t && want && want !== (t.v || 1) && !old?.file) return send(res, 404, { error: 'Bản này không còn giữ tệp' });
        const buf = t ? await BE.getFile(old ? old.file : t.file || t.id) : null;
        if (!buf) return send(res, 404, { error: 'Không có tool này' });
        return sendDownload(res, buf, old ? old.fileName : t.fileName);
      }
      // A project pack: the zip as it was sent (?v=<n> an earlier version while its bytes are kept), or its summary page.
      const pf = path.match(/^\/api\/pack-(file|doc)\/([\w-]{3,40})$/);
      if (pf) {
        const p = (state.packs || []).find((x) => x.id === pf[2]);
        const want = Number(url.searchParams.get('v') || 0);
        const old = p && want && want !== p.v ? (p.history || []).find((x) => x.v === want) : null;
        if (p && want && want !== p.v && !old?.file) return send(res, 404, { error: 'Bản này không còn giữ tệp' });
        const buf = p ? await BE.getFile(old ? old.file : p.file) : null;
        if (!buf) return send(res, 404, { error: 'Không có gói này' });
        if (pf[1] === 'file') return sendDownload(res, buf, old ? old.fileName : p.fileName, 'application/zip');
        let text = '';
        try { const e = packFiles(buf).byName.get('TOM-TAT.md'); if (e) text = zipRead(buf, e).toString('utf8').slice(0, 40000); } catch { /* a pack that no longer opens has no page to show */ }
        return send(res, 200, { id: p.id, v: old ? old.v : p.v, text });
      }
      if (path === '/api/state') {
        const notes = await listNotes(state);
        // The web shows the team's main harness only (Châu, 2026-12-16/17): runs of any other harness (the Antigravity
        // plan, the old harnesses) stay in results/ for the team's own analysis but never reach a page.
        const all = (await scores()).filter((r) => isHermesHarness(r.harness));
        const proposalMeta = await proposalMetaAll(state);
        const proposals = (state.proposals || []).map(({ baseText, afterText, appliedText, ...rest }) => rest);
        // The harness packs with the knowledge version each one carries (newest first), and what the team's API runs
        // have cost so far. Both are extras: a pack index or a metrics file caught half-written must not stop the page.
        const packs = await BE.dist().catch(() => null);
        // The main harness first (index "main", tools/publish_harness.py), then the team's own packs; a member's own pack
        // (a row with "by" that is not the bundle) is not a version of the team's harness.
        const cand = (packs?.harness || []).filter((x) => !x.by || x.source === 'bundle');
        const builds = [...cand.filter((x) => x.id === packs.main), ...cand.filter((x) => x.id !== packs.main)].map(({ id, made, commit, knowledge_version, knowledge_pulled }) => ({ id, made, commit, knowledge_version, knowledge_pulled }));
        // The tasks that have a work to read on the web. A run that scored zero or died is left out of the pack, so a
        // task can have a measured run and still nothing to review (public/progress.js, state "nowork").
        const workTasks = [...new Set((packs?.works || []).filter((w) => isHermesHarness(w.harness)).map((w) => w.task))];
        const paid = ((await BE.metrics().catch(() => null))?.runs || []).filter((r) => typeof r.usd === 'number' && !r.usd_is_estimate);
        const spend = { usd: Math.round(paid.reduce((s, r) => s + r.usd, 0) * 100) / 100, runs: paid.length, credit: CREDIT_USD };
        // A harness zip dropped on Tài liệu (lib/docrules.mjs) is kept in the data but not listed: it is code, not a document.
        const offFiles = harnessZipFiles(state.files);
        const files = offFiles.size ? state.files.filter((f) => !offFiles.has(f.id)) : state.files;
        const activeClaims = (await ghClaims()) ?? liveClaims(state);
        return send(res, 200, { host: { hosted: HOSTED, me }, tag, state: { ...state, files, drafts: undefined, proposals, claims: activeClaims }, proposalMeta, notes, coverage: await coverage(state, notes),
          tasks: (await briefs()).tasks, runs: (await runsNotes(all)).filter((r) => isHermesHarness(r.harness)), scores: all, flagCatalog: await flagCatalog(), builds, workTasks, spend,
          limits: { lesson: LESSON_BUDGET, resFile: RES_MAX_FILE, resTotal: RES_MAX_TOTAL, resCount: RES_MAX_COUNT, upload: MAX_UPLOAD, testsPerDay: 2, claimHours: CLAIM_HOURS } });
      }
      const pm = path.match(/^\/api\/proposal\/([\w-]+)$/);
      if (pm) {
        const p = (state.proposals || []).find((x) => x.id === pm[1]);
        if (!p) return send(res, 404, { error: 'Không có đơn sửa này' });
        return send(res, 200, { proposal: p, eval: await evaluateProposal(state, p) });
      }
      const rm = path.match(/^\/api\/run\/([\w-]+)$/);
      if (rm) {
        const f = (await BE.digestNames()).find((x) => x === `${rm[1]}.json`);
        if (!f) {
          let d = await BE.getRun(rm[1]);
          if (!d?.upload) d = (await pleRunsDigests()).find((x) => x.trace === rm[1]) || null;
          if (!d?.upload) return send(res, 404, { error: 'Không có bản tóm tắt log này' });
          return send(res, 200, { run: { ...d, opened: openedNotes(d) }, score: uploadScore(d), catalog: await flagCatalog() });
        }
        const d = await readDigest(f);
        const m = matchScore(await scores(), d.task, d.started);
        return send(res, 200, { run: { ...d, opened: openedNotes(d) }, score: m || null, catalog: await flagCatalog() });
      }
      // The package a member uploaded, as sent (Châu downloads it to check).
      const zm = path.match(/^\/api\/run-zip\/([\w-]{3,80})$/);
      if (zm) {
        const zip = await BE.getRunZip(zm[1]);
        if (!zip) return send(res, 404, { error: 'Không có gói này' });
        res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${zm[1]}.zip"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
        return res.end(zip);
      }
      if (path === '/api/route') {
        const q = url.searchParams;
        const item = q.get('type') && q.get('id') ? { type: q.get('type'), id: q.get('id') } : null;
        const r = await routeFor(state, q.get('task'), item, !!state.harnessTodo[1]?.done);
        return r ? send(res, 200, { route: r, lessonsPushed: !!state.harnessTodo[1]?.done }) : send(res, 404, { error: 'Không có bài này' });
      }
      if (path === '/api/routes') {
        const notes = await listNotes(state);
        return send(res, 200, await routesAll(state, notes, await runsNotes(await scores())));
      }
      const nm = path.match(/^\/api\/note\/([a-z0-9-]+)$/);
      if (nm) {
        const current = (await BE.skills()).get(nm[1]) ?? '';
        const head = await noteHeadText(state, nm[1]);
        const openProposals = (state.proposals || []).filter((x) => x.targetType === 'note' && x.targetId === nm[1] && ACTIVE_PROP.includes(x.status))
          .map(({ id, by, title, status, updatedAt }) => ({ id, by, title, status, updatedAt }));
        return send(res, 200, { current, head, text: state.drafts[nm[1]]?.text ?? current, draft: state.drafts[nm[1]] || null, openProposals });
      }
      const fm = path.match(/^\/api\/file\/([\w-]+)$/);
      if (fm) {
        const f = state.files.find((x) => x.id === fm[1]);
        if (!f) return send(res, 404, { error: 'không có tệp' });
        const buf = await BE.getFile(f.id);
        if (!buf) return send(res, 404, { error: 'không có tệp' });
        return send(res, 200, buf, MIME[`.${f.ext}`] || 'application/octet-stream');
      }
      return send(res, 404, { error: 'không có' });
    }
    // DELETE exists for one thing only: taking back an inline review note (/api/annotation).
    if (req.method !== 'POST' && !(req.method === 'DELETE' && path === '/api/annotation')) return send(res, 404, { error: 'không có' });
    const b = await body(req);
    // On the web the person is the one logged in, whatever the page sent.
    if (me) b.by = me;
    // Read-only POST endpoints (no state mutation, do not block the write queue).
    if (path === '/api/check') {
      const state = await load();
      if (b.kind === 'note') return send(res, 200, await noteCheck(b.name, b.text || ''));
      if (b.kind === 'lesson') return send(res, 200, await lessonCheck(state, b.lesson || {}));
      if (b.kind === 'file') {
        const f = state.files.find((x) => x.id === b.id);
        const content = f && TEXT_EXT.has(f.ext) ? String((await BE.getFile(f.id)) || '') : '';
        return send(res, 200, await resourceCheck(state, { ...f, ...(b.meta || {}) }, content));
      }
    }
    if (path === '/api/similar') {
      const state = await load();
      return send(res, 200, { similar: await similar(state, String(b.text || '').slice(0, 20000), b.self || null) });
    }
    if (path === '/api/routes-sim') {
      const state = await load();
      return send(res, 200, await simulateRoutes(state, b));
    }
    if (path === '/api/machine') {
      return send(res, 200, { machine: await machine() });
    }
    // Every state-mutating request runs sequentially through writeQueue so concurrent edits never clobber state.json.
    return await writeQueue(() => retrying(res, async () => {
    const state = await load();
    if (path === '/api/proposal') {
      const now = new Date().toISOString();
      let row = b.id && (state.proposals || []).find((x) => x.id === b.id);
      if (!row) {
        const targetType = b.targetType;
        if (!['note', 'lesson'].includes(targetType)) return send(res, 400, { error: 'Đơn sửa chỉ hỗ trợ Note hoặc Bài học' });
        const targetId = String(b.targetId || '').trim();
        let baseText = ''; let afterText = ''; let baseFields = null; let afterFields = null; let baseHash = ''; let isNew = false;
        if (targetType === 'note') {
          if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(targetId) || targetId.startsWith('lessons-')) return send(res, 400, { error: 'Tên note không hợp lệ' });
          const head = await noteHeadText(state, targetId);
          isNew = !head && !(await BE.skills()).has(targetId) && !state.drafts[targetId];
          baseText = head;
          baseHash = textHash(baseText);
          afterText = b.afterText !== undefined ? normalizeText(b.afterText) : baseText;
        } else {
          const l = state.lessons.find((x) => x.id === targetId);
          if (!l) return send(res, 404, { error: 'Không có bài học này' });
          if (l.status === 'da_gop') return send(res, 409, { error: 'Bài học đã gộp vào note: hãy tạo đơn sửa cho note đó' });
          if (l.mergeInto) return send(res, 409, { error: `Bài học đang chờ gộp vào ${l.mergeInto}.md: bỏ gộp trước khi sửa` });
          baseFields = lessonSnapshot(l);
          baseHash = lessonHash(baseFields);
          afterFields = b.afterFields ? lessonSnapshot({ ...baseFields, ...b.afterFields }) : structuredClone(baseFields);
        }
        const title = str(b.title || (targetType === 'note' ? `Sửa ${targetId}.md` : `Sửa bài học ${targetId}`), 160).trim() || `Đơn sửa ${targetId}`;
        row = { id: nextId(state, 'D'), targetType, targetId, isNew, by: b.by, title, reason: str(b.reason || '', 1200), ticket: str(b.ticket || '', 40),
          baseVersion: state.published.version, baseHash, ...(targetType === 'note' ? { baseText, afterText } : { baseFields, afterFields }),
          status: 'nhap', at: now, updatedAt: now };
        state.proposals.unshift(row);
        const tk = row.ticket && state.tickets.find((t) => t.id === row.ticket);
        if (tk) {
          tk.links = [...(tk.links || []), { type: 'proposal', id: row.id }];
          if (tk.status === 'mo') tk.status = 'dang_sua';
          tk.updatedAt = now;
        }
        log(state, b.by, `tạo đơn sửa ${row.id} cho ${targetType === 'note' ? `${targetId}.md` : targetId}: ${title}`, `#/don/${row.id}`);
        await save(state);
        return send(res, 200, { proposal: row, eval: await evaluateProposal(state, row) });
      }
      if (row.by !== b.by && b.by !== 'chau') return send(res, 403, { error: 'Chỉ người tạo đơn (hay Châu) sửa được đơn này' });
      if (['cho_duyet', 'da_duyet', 'trong_harness'].includes(row.status)) return send(res, 409, { error: 'Đơn sửa đang khóa (chờ duyệt hoặc đã duyệt): rút lại trước khi sửa' });
      if (b.title !== undefined) row.title = str(b.title, 160).trim() || row.title;
      if (b.reason !== undefined) row.reason = str(b.reason, 1200);
      let contentChanged = false;
      if (row.targetType === 'note' && b.afterText !== undefined) {
        const next = normalizeText(b.afterText);
        if (next !== row.afterText) { row.afterText = next; contentChanged = true; }
      } else if (row.targetType === 'lesson' && b.afterFields) {
        const next = lessonSnapshot({ ...row.afterFields, ...b.afterFields });
        if (JSON.stringify(next) !== JSON.stringify(row.afterFields)) { row.afterFields = next; contentChanged = true; }
      }
      row.updatedAt = now;
      if (contentChanged) row.contentUpdatedAt = now;
      await save(state);
      return send(res, 200, { proposal: row, eval: await evaluateProposal(state, row) });
    }
    if (path === '/api/proposal-rebase') {
      const row = (state.proposals || []).find((x) => x.id === b.id);
      if (!row) return send(res, 404, { error: 'Không có đơn sửa này' });
      const can = b.by === 'chau' || (row.by === b.by && !['cho_duyet', 'da_duyet', 'trong_harness'].includes(row.status));
      if (!can) return send(res, 403, { error: 'Bạn không có quyền cập nhật xung đột cho đơn này' });
      if (['da_duyet', 'trong_harness'].includes(row.status)) return send(res, 409, { error: 'Đơn đã duyệt rồi' });
      const ev = await evaluateProposal(state, row);
      const now = new Date().toISOString();
      if (row.targetType === 'note') {
        let nextText;
        if (typeof b.resolvedText === 'string') nextText = normalizeText(b.resolvedText);
        else if (ev.merge.status === 'conflict') {
          try { nextText = resolveBlocks(ev.merge.blocks, b.choices || {}); } catch (err) { return send(res, 400, { error: err.message }); }
        } else nextText = ev.merge.merged;
        row.baseText = ev.headText;
        row.baseHash = ev.headHash;
        row.afterText = nextText;
      } else {
        if (!ev.headObj) return send(res, 409, { error: 'Bài học gốc không còn tồn tại' });
        let nextFields;
        if (b.resolvedFields) nextFields = lessonSnapshot({ ...ev.headObj, ...b.resolvedFields });
        else if (ev.merge.status === 'conflict') {
          nextFields = structuredClone(ev.merge.merged);
          for (const cf of ev.merge.conflicts) {
            const pick = b.choices?.[cf.field];
            if (pick === 'current') nextFields[cf.field] = structuredClone(cf.current);
            else if (pick === 'proposed') nextFields[cf.field] = structuredClone(cf.proposed);
            else return send(res, 400, { error: `Chưa chọn cách xử lý xung đột ở mục ${cf.field}` });
          }
        } else nextFields = ev.merge.merged;
        row.baseFields = ev.headObj;
        row.baseHash = ev.headHash;
        row.afterFields = nextFields;
      }
      row.updatedAt = now;
      log(state, b.by, `cập nhật đơn sửa ${row.id} theo bản mới nhất${ev.merge.status === 'conflict' ? ' (đã giải quyết xung đột)' : ''}`, `#/don/${row.id}`);
      await save(state);
      return send(res, 200, { proposal: row, eval: await evaluateProposal(state, row) });
    }
    if (path === '/api/lesson') {
      const l = b.lesson || {};
      const keep = ['disc', 'topic', 'tpl', 'khi', 'lam', 'kiem', 'visao', 'source', 'en'];
      let row = l.id && state.lessons.find((x) => x.id === l.id);
      const isNew = !row;
      const changed = row && keep.some((k) => l[k] !== undefined && JSON.stringify(l[k]) !== JSON.stringify(row[k]));
      if (row && changed && row.by !== b.by && b.by !== 'chau') {
        return send(res, 403, { error: row.status === 'trong_harness'
          ? `Bài học của ${NAME[row.by] || row.by} đang trong harness: bấm "Tạo đơn sửa" để đề xuất thay đổi`
          : 'Chỉ người viết hay Châu sửa được bản nháp này' });
      }
      if (changed && ['cho_duyet', 'da_duyet', 'da_gop'].includes(row.status)) return send(res, 409, { error: 'Bài học đang khóa (chờ duyệt, đã duyệt hay đã gộp): không sửa được' });
      if (changed && row.status === 'trong_harness') {
        if (row.mergeInto) return send(res, 409, { error: `Bài học đang chờ gộp vào ${row.mergeInto}.md: bỏ gộp trước khi sửa` });
        row.live = Object.fromEntries(LESSON_KEEP.map((k) => [k, structuredClone(row[k])]));
        row.status = 'nhap';
        log(state, b.by, `mở bản sửa của bài học "${row.topic || row.id}" (harness vẫn dùng bản cũ tới khi bản sửa được xuất bản)`, `#/bai-hoc/${row.id}`);
      }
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
      if (data.length > MAX_UPLOAD) return send(res, 413, { error: 'Tệp quá 3 MB: dùng link ngoài' });
      const name = String(b.name || '').replace(/\\/g, '/').split('/').filter((p) => p && p !== '..').join('/').slice(0, 200);
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (['html', 'htm', 'svg', 'js', 'exe', 'bat', 'cmd', 'ps1', 'sh', 'zip'].includes(ext)) return send(res, 400, { error: `Không nhận tệp .${ext}` });
      if (isHarnessMarker(name)) return send(res, 400, { error: `${name.split('/').pop()} là tệp của một harness: gửi cả thư mục harness ở trang Harness, không ở Tài liệu` });
      const id = `f${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
      await BE.putFile(id, data);
      const m = b.meta || {};
      const row = { id, name, ext, size: data.length, disc: m.disc || 'G', topic: m.topic || '', kind: m.kind || 'ghi_chu', license: m.license || 'tu_lam',
        target: m.target || 'tham_khao', use: m.use || '', link: m.link || '', fromZip: m.fromZip || '', by: b.by, at: new Date().toISOString(), status: 'nhap' };
      state.files.unshift(row);
      log(state, b.by, `tải lên ${name}${row.fromZip ? ` (từ ${row.fromZip})` : ''}`, `#/tai-lieu?f=${id}`);
      // A save that loses a race runs the step again with a new id: drop the bytes this attempt stored.
      try { await save(state); } catch (e) { await BE.delFile(id).catch(() => {}); throw e; }
      return send(res, 200, { file: row });
    }
    // Harness & Tool page: a member posts a tool (one file or a zip) and says who runs it.
    if (path === '/api/tool') {
      if (!USERS.includes(b.by)) return send(res, 400, { error: 'Chọn người ở ô "Xem như" trước' });
      const data = Buffer.from(String(b.data || ''), 'base64');
      if (!data.length) return send(res, 400, { error: 'Chưa chọn tệp' });
      if (data.length > MAX_UPLOAD) return send(res, 413, { error: 'Tệp quá 3 MB: bỏ bớt tệp lớn rồi nén lại' });
      const fileName = String(b.fileName || '').replace(/\\/g, '/').split('/').pop().replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120);
      const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
      if (!TOOL_EXT.has(ext)) return send(res, 400, { error: `Không nhận tệp .${ext || '?'}. Tool là tệp ${[...TOOL_EXT].map((x) => `.${x}`).join(', ')}` });
      const name = str(b.name, 80).trim();
      const purpose = str(b.purpose, 400).trim();
      if (name.length < 3) return send(res, 400, { error: 'Đặt tên tool, ít nhất 3 ký tự' });
      if (purpose.length < 10) return send(res, 400, { error: 'Viết một câu: tool này dùng để làm gì' });
      const found = toolProblems(fileName, ext, data);
      if (found.length) return send(res, 422, { error: found.slice(0, 3).join(' · '), problems: found.slice(0, 20) });
      const id = `t${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
      await BE.putFile(id, data);
      const row = { id, name, purpose, cmd: str(b.cmd, 300).trim(), fileName, ext, size: data.length, by: b.by, at: new Date().toISOString() };
      state.tools.unshift(row);
      const runners = teamList(b.runners);
      if (runners.length) state.toolRunners[id] = runners;
      log(state, b.by, `đăng tool ${name}`, '#/harness?tab=tool');
      // A save that loses a race runs the step again with a new id: drop the bytes this attempt stored.
      try { await save(state); } catch (e) { await BE.delFile(id).catch(() => {}); throw e; }
      return send(res, 200, { tool: row, runners });
    }
    // Who runs a tool: Châu for any tool; the person who posted it for their own.
    if (path === '/api/tool-runners') {
      const id = String(b.id || '');
      const own = state.tools.find((x) => x.id === id);
      const packed = own ? null : (await BE.dist()).tools.find((x) => x.id === id);
      if (!own && !packed) return send(res, 404, { error: 'Không có tool này' });
      if (b.by !== 'chau' && own?.by !== b.by) return send(res, 403, { error: own ? 'Chỉ người đăng tool hay Châu đổi được người chạy' : 'Chỉ Châu đổi được người chạy của tool trong gói của đội' });
      const runners = teamList(b.runners);
      state.toolRunners[id] = runners;
      log(state, b.by, `giao ${own?.name || packed.name} cho ${runners.map((u) => NAME[u]).join(', ') || 'chưa ai'}`, '#/harness?tab=tool');
      await save(state);
      return send(res, 200, { id, runners });
    }
    // A new version of a member's tool, in place: the id stays, so the people who run it, its comments and the list of
    // earlier versions stay with it. The bytes of the last TOOL_KEEP earlier versions can still be downloaded.
    if (path === '/api/tool-update') {
      const t = state.tools.find((x) => x.id === String(b.id || ''));
      if (!t) return send(res, 404, { error: 'Không có tool này' });
      if (b.by !== 'chau' && t.by !== b.by) return send(res, 403, { error: 'Chỉ người đăng tool hay Châu cập nhật được' });
      const data = Buffer.from(String(b.data || ''), 'base64');
      if (!data.length) return send(res, 400, { error: 'Chưa chọn tệp của bản mới' });
      if (data.length > MAX_UPLOAD) return send(res, 413, { error: 'Tệp quá 3 MB: bỏ bớt tệp lớn rồi nén lại' });
      const fileName = String(b.fileName || '').replace(/\\/g, '/').split('/').pop().replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120);
      const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
      if (!TOOL_EXT.has(ext)) return send(res, 400, { error: `Không nhận tệp .${ext || '?'}. Tool là tệp ${[...TOOL_EXT].map((x) => `.${x}`).join(', ')}` });
      const note = str(b.note, 300).trim();
      if (note.length < 5) return send(res, 400, { error: 'Viết một câu: bản này đổi gì so với bản trước' });
      const purpose = b.purpose === undefined ? t.purpose : str(b.purpose, 400).trim();
      if (purpose.length < 10) return send(res, 400, { error: 'Viết một câu: tool này dùng để làm gì' });
      const found = toolProblems(fileName, ext, data);
      if (found.length) return send(res, 422, { error: found.slice(0, 3).join(' · '), problems: found.slice(0, 20) });
      const now = new Date().toISOString();
      const v = (t.v || 1) + 1;
      const key = `${t.id}-v${v}-${randomBytes(2).toString('hex')}`;
      await BE.putFile(key, data);
      const history = [{ v: t.v || 1, fileName: t.fileName, size: t.size, by: t.updatedBy || t.by, at: t.updatedAt || t.at, note: t.note || '', file: t.file || t.id }, ...(t.history || [])].slice(0, 20);
      const gone = history.slice(TOOL_KEEP).filter((x) => x.file).map((x) => x.file);
      for (const x of history.slice(TOOL_KEEP)) delete x.file;
      Object.assign(t, { v, fileName, ext, size: data.length, file: key, note, purpose, cmd: b.cmd === undefined ? t.cmd : str(b.cmd, 300).trim(), updatedAt: now, updatedBy: b.by, history });
      log(state, b.by, `cập nhật tool ${t.name} lên bản ${v}: ${note}`, `#/harness?tab=tool&t=${t.id}`);
      // A save that loses a race runs the step again with a new key: drop the bytes this attempt stored.
      try { await save(state); } catch (e) { await BE.delFile(key).catch(() => {}); throw e; }
      for (const k of gone) await BE.delFile(k).catch(() => {});
      return send(res, 200, { tool: t });
    }
    if (path === '/api/tool-delete') {
      const t = state.tools.find((x) => x.id === String(b.id || ''));
      if (!t) return send(res, 404, { error: 'Không có tool này' });
      if (b.by !== 'chau' && t.by !== b.by) return send(res, 403, { error: 'Chỉ người đăng tool hay Châu xóa được' });
      state.tools = state.tools.filter((x) => x.id !== t.id);
      delete state.toolRunners[t.id];
      state.comments = state.comments.filter((c) => !(c.type === 'tool' && c.item === t.id));
      log(state, b.by, `xóa tool ${t.name}`, '#/harness?tab=tool');
      await save(state);
      for (const k of [t.file || t.id, ...(t.history || []).map((x) => x.file).filter(Boolean)]) await BE.delFile(k).catch(() => {});
      return send(res, 200, { deleted: true });
    }
    // A project pack (the box on the desk): the zip a member's AI made from the pack prompt. Checked, kept, listed for
    // the whole team. The same person sending the same project again makes the next version; the list keeps what each
    // version was, and the bytes of the last PACK_KEEP earlier ones.
    if (path === '/api/pack') {
      if (!USERS.includes(b.by)) return send(res, 400, { error: 'Chọn người ở ô "Xem như" trước' });
      const data = Buffer.from(String(b.data || ''), 'base64');
      if (!data.length) return send(res, 400, { error: 'Chưa chọn tệp' });
      if (data.length > MAX_UPLOAD) return send(res, 413, { error: 'Gói quá 3 MB: bảo AI bỏ dữ liệu nặng, ảnh và log thô rồi nén lại' });
      const fileName = String(b.fileName || '').replace(/\\/g, '/').split('/').pop().replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120);
      if (!/\.zip$/i.test(fileName)) return send(res, 400, { error: 'Chỉ nhận tệp .zip: bảo AI nén thư mục ple-pack thành zip (bước 5 của prompt)' });
      const { problems, info } = packRead(fileName, data);
      if (problems.length) return send(res, 422, { error: problems.slice(0, 3).join(' · '), problems: problems.slice(0, 20) });
      const now = new Date().toISOString();
      const key = `p${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
      state.packs ||= [];
      const same = state.packs.find((p) => p.by === b.by && packFold(p.project) === packFold(info.project));
      await BE.putFile(key, data);
      const fresh = { ...info, fileName, size: data.length, file: key, at: now };
      let row; let gone = [];
      if (same) {
        const history = [{ v: same.v, fileName: same.fileName, size: same.size, at: same.at, files: same.files, file: same.file }, ...(same.history || [])].slice(0, 20);
        gone = history.slice(PACK_KEEP).filter((x) => x.file).map((x) => x.file);
        for (const x of history.slice(PACK_KEEP)) delete x.file;
        row = Object.assign(same, fresh, { v: same.v + 1, history });
        state.packs = [row, ...state.packs.filter((p) => p !== row)];
      } else {
        row = { id: key, by: b.by, v: 1, history: [], ...fresh };
        state.packs.unshift(row);
      }
      log(state, b.by, row.v > 1 ? `gửi bản ${row.v} của gói dự án ${row.project}` : `gửi gói dự án ${row.project}`, '#/ban');
      // A save that loses a race runs the step again with a new key: drop the bytes this attempt stored.
      try { await save(state); } catch (e) { await BE.delFile(key).catch(() => {}); throw e; }
      for (const k of gone) await BE.delFile(k).catch(() => {});
      return send(res, 200, { pack: row });
    }
    if (path === '/api/pack-delete') {
      const p = (state.packs || []).find((x) => x.id === String(b.id || ''));
      if (!p) return send(res, 404, { error: 'Không có gói này' });
      if (b.by !== 'chau' && p.by !== b.by) return send(res, 403, { error: 'Chỉ người gửi gói hay Châu xóa được' });
      state.packs = state.packs.filter((x) => x.id !== p.id);
      log(state, b.by, `xóa gói dự án ${p.project}`, '#/ban');
      await save(state);
      for (const k of [p.file, ...(p.history || []).map((x) => x.file).filter(Boolean)]) await BE.delFile(k).catch(() => {});
      return send(res, 200, { deleted: true });
    }
    // "Tôi nhận chạy bài này" on the task list: 24h claims synced 2-way with GitHub Issues (ple-runs).
    // Web UI stays 1-claimer per task (returns 409 if taken); parallel co-claims from CLI (--force-claim) are preserved
    // as separate issues so each runner only renews/releases their own claim.
    if (path === '/api/claim') {
      if (!USERS.includes(b.by)) return send(res, 400, { error: 'Chọn người ở ô "Xem như" trước' });
      const task = (await briefs()).tasks.find((t) => t.id === b.task);
      if (!task) return send(res, 404, { error: 'Không có bài này' });
      const now = Date.now();
      const ghLive = await ghClaims(true);
      const claims = ghLive ? [...ghLive] : liveClaims(state, now);
      const taskClaims = claims.filter((c) => c.task === task.id);
      const mine = taskClaims.find((c) => c.by === b.by);
      const others = taskClaims.filter((c) => c.by !== b.by);
      if (b.action === 'release') {
        const targetBy = b.target ? String(b.target) : '';
        if (targetBy && targetBy !== b.by && b.by !== 'chau') {
          return send(res, 403, { error: `Chỉ ${NAME[targetBy] || targetBy} hay Châu bỏ nhận được lượt này` });
        }
        let targets = [];
        if (targetBy) targets = taskClaims.filter((c) => c.by === targetBy);
        else if (mine) targets = [mine];
        else if (b.by === 'chau') targets = taskClaims;
        else if (others.length) {
          const names = others.map((c) => NAME[c.by] || c.by).join(', ');
          return send(res, 403, { error: `Chỉ ${names} hay Châu bỏ nhận được bài này` });
        }
        if (targets.length) {
          const dropSet = new Set(targets);
          if (ghLive) {
            for (const t of targets) {
              if (t.number) await ghWrite('PATCH', `https://api.github.com/repos/${RUNS_REPO}/issues/${t.number}`, { state: 'closed' }).catch(() => {});
            }
            GH_CLAIMS = null;
          }
          state.claims = claims.filter((c) => !dropSet.has(c));
          for (const t of targets) {
            log(state, b.by, `bỏ nhận chạy bài ${task.id}${t.by !== b.by ? ` của ${NAME[t.by] || t.by}` : ''}`, `#/bai/${encodeURIComponent(task.id)}`);
          }
        }
      } else {
        if (!SEES_ALL.has(b.by) && !(USER_DISCS[b.by] || []).includes(task.disc)) return send(res, 403, { error: `Bài ${task.id} không thuộc ngành của bạn` });
        if (others.length && !mine) {
          const names = others.map((c) => NAME[c.by] || c.by).join(', ');
          return send(res, 409, { error: `${names} đã nhận chạy bài này tới ${others[0].until || '24h'}. Chọn bài khác, hoặc nhắn ${names} nếu cần chạy cùng.`, claim: others[0], claims: others });
        }
        const at = new Date(now).toISOString();
        const until = new Date(now + CLAIM_HOURS * 3600e3).toISOString();
        let row = { task: task.id, by: b.by, at, until };
        if (ghLive !== null) {
          const body = formatClaimBody({ task: task.id, by: b.by, at, until, hours: CLAIM_HOURS });
          if (mine?.number) {
            const upd = await ghWrite('PATCH', `https://api.github.com/repos/${RUNS_REPO}/issues/${mine.number}`, { title: `[claim] ${task.id} (${b.by})`, body });
            row = { ...row, number: upd.number, url: upd.html_url || mine.url, source: 'github' };
          } else {
            const created = await ghWrite('POST', `https://api.github.com/repos/${RUNS_REPO}/issues`, { title: `[claim] ${task.id} (${b.by})`, body, labels: ['ple-claim'] });
            row = { ...row, number: created.number, url: created.html_url || '', source: 'github' };
          }
          GH_CLAIMS = null;
        }
        state.claims = [...claims.filter((c) => !(c.task === task.id && c.by === b.by)), row];
        if (!mine) log(state, b.by, `nhận chạy bài ${task.id} (24h)`, `#/bai/${encodeURIComponent(task.id)}`);
      }
      await save(state);
      return send(res, 200, { claims: state.claims });
    }
    // Inline review and blind review of a run's work. Always from the page (x-requested-with, here on the machine too);
    // the person is the one logged in on the web (b.by set above) or the one chosen in "Xem như" on the machine; the
    // task and the score come from the pack index, never from the page.
    if (path === '/api/annotation' || path === '/api/blind-review') {
      if (req.headers['x-requested-with'] !== 'ple') return send(res, 403, { error: 'Yêu cầu không đến từ trang của web' });
      if (!USERS.includes(b.by)) return send(res, 400, { error: 'Chọn người ở ô "Xem như" trước' });
      state.annotations ||= []; state.blindReviews ||= [];
      if (path === '/api/annotation' && req.method === 'DELETE') {
        const i = state.annotations.findIndex((a) => a.id === String(b.id || ''));
        if (i < 0) return send(res, 404, { error: 'Không có ghi chú này' });
        const a = state.annotations[i];
        if (a.by !== b.by && b.by !== 'chau') return send(res, 403, { error: 'Chỉ người viết ghi chú hay Châu xóa được' });
        state.annotations.splice(i, 1);
        log(state, b.by, `xóa ghi chú gắn trên bài làm ${a.task}`, `#/bai/${a.task}?tab=bai-lam&xem=${a.work}`);
        await save(state);
        return send(res, 200, { annotations: state.annotations });
      }
      const row = (await BE.dist().catch(() => ({ works: [] }))).works.find((r) => r.id === String(b.work || ''));
      if (!row) return send(res, 404, { error: 'Không có bài làm của lượt này' });
      const href = `#/bai/${row.task}?tab=bai-lam&xem=${row.id}`;
      if (path === '/api/annotation') {
        // A link to a ticket opened from an existing note (its writer or Châu), else a new note.
        if (b.id) {
          const a = state.annotations.find((x) => x.id === String(b.id));
          if (!a) return send(res, 404, { error: 'Không có ghi chú này' });
          if (a.by !== b.by && b.by !== 'chau') return send(res, 403, { error: 'Chỉ người viết ghi chú hay Châu sửa được' });
          if (b.ticketId !== undefined) a.ticketId = /^[\w-]{1,40}$/.test(String(b.ticketId)) ? String(b.ticketId) : '';
          await save(state);
          return send(res, 200, { annotation: a, annotations: state.annotations });
        }
        if (!ANN_TAGS.includes(b.tag)) return send(res, 400, { error: 'Chọn một nhãn: sai vật lý, thiếu, hay tốt' });
        const a = { id: `an${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, work: row.id, task: row.task,
          part: cut(b.part, 40), quote: cut(b.quote, 400).trim(), prefix: cut(b.prefix, 60), suffix: cut(b.suffix, 60), cellRef: cut(b.cellRef, 80).trim(),
          tag: b.tag, note: cut(b.note, 1000).trim(), by: b.by, at: new Date().toISOString(), ticketId: '' };
        if (!/^(f\d{1,3}|final)$/.test(a.part)) return send(res, 400, { error: 'Không rõ tệp nào của bài làm' });
        if (a.quote.length < 4 && !a.cellRef) return send(res, 400, { error: 'Bôi đen ít nhất 4 ký tự, hoặc chọn một ô' });
        if (state.annotations.length >= 5000) return send(res, 409, { error: 'Đã có 5000 ghi chú: dọn bớt ghi chú cũ trước' });
        state.annotations.push(a);
        log(state, b.by, `gắn ghi chú "${ANN_TAG_LABEL[a.tag]}" trên bài làm ${row.task}`, href);
        await save(state);
        return send(res, 200, { annotation: a, annotations: state.annotations });
      }
      // /api/blind-review: one per person and work; saving again replaces it.
      if (!BLIND_LEVELS.includes(b.level)) return send(res, 400, { error: 'Chọn mức: cao, trung bình hay thấp' });
      const c = b.checks && typeof b.checks === 'object' ? b.checks : {};
      const review = { id: '', work: row.id, task: row.task, checks: { vat_ly: !!c.vat_ly, du_yeu_cau: !!c.du_yeu_cau, so_lieu: !!c.so_lieu },
        level: b.level, scoreAtReview: typeof row.score === 'number' && Number.isFinite(row.score) ? row.score : null, by: b.by, at: new Date().toISOString() };
      const old = state.blindReviews.find((x) => x.work === row.id && x.by === b.by);
      if (old) { review.id = old.id; Object.assign(old, review); } else { review.id = `br${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; state.blindReviews.push(review); }
      log(state, b.by, `đánh giá soát mù bài làm ${row.task}: mức ${review.level.replace('_', ' ')}`, href);
      await save(state);
      return send(res, 200, { blindReview: old || review, blindReviews: state.blindReviews });
    }
    // "Chốt mới nhất của đội": at most three short lines Châu pins at the top of every desk. Empty text takes it down.
    if (path === '/api/pin') {
      if (b.by !== 'chau') return send(res, 403, { error: 'Chỉ Châu ghim chốt của đội' });
      const lines = String(b.text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length > 3) return send(res, 400, { error: 'Tối đa 3 dòng: giữ lại điều cả đội cần nhớ trong tuần này' });
      const text = lines.join('\n');
      if (text.length > 400) return send(res, 400, { error: `Bảng tin dài ${text.length} ký tự, tối đa 400` });
      state.pin = text ? { text, by: b.by, at: new Date().toISOString() } : null;
      log(state, b.by, text ? 'ghim chốt mới của đội' : 'gỡ bảng tin ghim', '#/ban');
      await save(state);
      return send(res, 200, { pin: state.pin });
    }
    if (path === '/api/file-meta') {
      const f = state.files.find((x) => x.id === b.id);
      if (!f) return send(res, 404, { error: 'Không có tệp này' });
      if (f.by !== b.by && b.by !== 'chau') return send(res, 403, { error: 'Chỉ người tải hay Châu sửa được thông tin tệp' });
      if (f.target === 'harness' && ['cho_duyet', 'da_duyet', 'trong_harness'].includes(f.status)) return send(res, 409, { error: 'Tệp đang chờ duyệt hoặc đã vào harness: không đổi thông tin được' });
      for (const k of ['disc', 'topic', 'kind', 'license', 'target', 'use', 'link']) if (b.meta?.[k] !== undefined) f[k] = b.meta[k];
      await save(state);
      return send(res, 200, { file: f });
    }
    if (path === '/api/draft') {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.name || '')) return send(res, 400, { error: 'Tên note không hợp lệ' });
      const prev = state.drafts[b.name];
      if (prev && ['cho_duyet', 'da_duyet'].includes(prev.status)) return send(res, 409, { error: 'Note đang chờ duyệt hoặc đã duyệt: hãy tạo Đơn sửa riêng để tránh ghi đè' });
      if (prev && ['nhap', 'dang_thu', 'tra_lai'].includes(prev.status) && prev.by && prev.by !== b.by && b.by !== 'chau') {
        return send(res, 409, { error: `${prev.by} đang giữ bản nháp note này: hãy bấm "Tạo đơn sửa" riêng để không đè bài nhau` });
      }
      const next = { ...(prev || { status: 'nhap' }), text: String(b.text || ''), by: prev?.by && prev.status !== 'trong_harness' ? prev.by : b.by, at: new Date().toISOString() };
      if (prev?.status === 'trong_harness') {
        // A new edit cycle of a published note: keep the published text, and forget which proposals made it
        // (otherwise the approved edit is hidden from review lists and from the version's "new items").
        next.live = prev.text; next.status = 'nhap';
        delete next.proposals; delete next.review;
      }
      state.drafts[b.name] = next;
      await save(state);
      return send(res, 200, { ok: true });
    }
    if (path === '/api/status') {
      const item = find(state, b.type, b.id);
      if (!item) return send(res, 404, { error: 'không có' });
      const table = b.type === 'proposal' ? FLOW_PROPOSAL : FLOW;
      if (!(table[item.status] || []).includes(b.status)) return send(res, 409, { error: `Không chuyển được từ ${item.status} sang ${b.status}` });
      if (['da_duyet', 'tra_lai'].includes(b.status) && b.by !== 'chau') return send(res, 403, { error: 'Chỉ Châu duyệt' });
      if (['dang_thu', 'cho_duyet', 'nhap'].includes(b.status) && b.by !== ownerOf(item) && b.by !== 'chau') return send(res, 403, { error: 'Chỉ người viết (hay Châu) chuyển bước này' });
      // For proposals, evaluate 3-way merge against current head before approving!
      let propEval = null;
      if (b.type === 'proposal' && ['dang_thu', 'cho_duyet', 'da_duyet'].includes(b.status)) {
        propEval = await evaluateProposal(state, item);
        if (b.status === 'da_duyet' && propEval.merge.status === 'conflict') {
          return send(res, 409, { error: `Đơn ${item.id} đang xung đột (${propEval.merge.conflicts.length} chỗ) với bản vừa duyệt: giải quyết xung đột hoặc trả lại người viết trước` });
        }
        if (b.status === 'da_duyet' && propEval.merge.status === 'noop') {
          return send(res, 409, { error: `Đơn ${item.id} không còn thay đổi nào so với bản hiện tại` });
        }
      }
      // The checks run again here, not only while typing: a red issue blocks every step forward.
      if (['dang_thu', 'cho_duyet', 'da_duyet'].includes(b.status)) {
        const bad = propEval ? propEval.check.issues.filter((i) => i.level === 'bad') : await redIssues(state, b.type, b.id);
        if (bad.length) return send(res, 409, { error: `Còn ${bad.length} lỗi đỏ ở phần Kiểm: ${bad[0].msg}` });
      }
      // Check 5 of the review ("đã tự thử") must be provable: at least one test result on the item.
      if (b.status === 'cho_duyet' && !state.tests.some((t) => t.type === b.type && t.item === b.id)) {
        return send(res, 409, { error: 'Cần ít nhất một bằng chứng thử (Agent thấy gì, Hỏi thử đã dán kết quả, hoặc Chạy thử) trước khi gửi duyệt' });
      }
      const now = new Date().toISOString();
      if (b.type === 'proposal' && b.status === 'da_duyet') {
        if (item.targetType === 'note') {
          const prev = state.drafts[item.targetId];
          // Someone is editing this note directly: their draft becomes a proposal of its own, based on the head they
          // wrote on, so it is merged three-way against the text approved now instead of being overwritten.
          if (prev && ['nhap', 'dang_thu', 'cho_duyet', 'tra_lai'].includes(prev.status)) {
            const conv = { id: nextId(state, 'D'), targetType: 'note', targetId: item.targetId, isNew: false, by: prev.by,
              title: `Bản nháp trực tiếp ${item.targetId}.md (chuyển thành đơn)`, reason: `Chuyển tự động khi nhận đơn ${item.id}, để bản nháp không bị ghi đè`,
              ticket: '', baseVersion: state.published.version, baseHash: propEval.headHash, baseText: propEval.headText, afterText: normalizeText(prev.text),
              status: prev.status, review: prev.review, fromDraft: true, at: prev.at || now, updatedAt: now };
            state.proposals.unshift(conv);
            const move = (x) => x.type === 'note' && x.item === item.targetId;
            for (const t of state.tests) if (move(t)) { t.type = 'proposal'; t.item = conv.id; }
            for (const r of state.requests) if (move(r)) { r.type = 'proposal'; r.item = conv.id; }
            for (const c of state.comments) if (move(c)) { c.type = 'proposal'; c.item = conv.id; }
            for (const t of state.tickets) t.links = (t.links || []).map((k) => (k.type === 'note' && k.id === item.targetId ? { type: 'proposal', id: conv.id } : k));
            const text = `Bản nháp trực tiếp của @${NAME[prev.by] || prev.by} được chuyển thành đơn ${conv.id} khi nhận đơn ${item.id}, để không bị ghi đè. Xem tab Trước ↔ Sau; nếu có xung đột thì xử lý ở tab Giải quyết xung đột.`;
            state.comments.push({ id: nextId(state, 'C'), type: 'proposal', item: conv.id, by: b.by, text, at: now, mentions: mentionsIn(text, b.by), read: {} });
            log(state, b.by, `chuyển bản nháp ${item.targetId}.md của ${prev.by} thành đơn ${conv.id} (không ghi đè)`, `#/don/${conv.id}`);
          }
          state.drafts[item.targetId] = {
            text: propEval.merge.merged,
            status: 'da_duyet',
            by: item.by,
            at: now,
            review: b.review ? { ...b.review, by: b.by, at: now } : prev?.review,
            proposals: [...new Set([...(prev?.proposals || []), item.id])],
          };
          item.appliedText = propEval.merge.merged;
        } else {
          const l = state.lessons.find((x) => x.id === item.targetId);
          if (!l) return send(res, 404, { error: 'Bài học gốc không còn tồn tại' });
          if (l.status === 'trong_harness' && !l.live) l.live = lessonSnapshot(l);
          Object.assign(l, propEval.merge.merged);
          l.status = 'da_duyet';
          l.updatedAt = now;
          item.appliedFields = propEval.merge.merged;
        }
        item.appliedAt = now;
        item.autoMerged = propEval.merge.autoMerged;
      }
      item.status = b.status;
      if (b.status === 'cho_duyet') item.sentAt = now; // when it reached Châu's queue (the bell lists it from then)
      if (b.review) item.review = { ...b.review, by: b.by, at: now };
      const title = titleOf(state, b.type, b.id);
      const verb = { dang_thu: 'gửi thử', cho_duyet: 'gửi duyệt', da_duyet: 'nhận', tra_lai: 'trả lại', nhap: 'đưa về nháp' }[b.status] || b.status;
      log(state, b.by, `${verb} ${title}${b.type === 'proposal' && b.status === 'da_duyet' && item.autoMerged ? ' (tự ghép 3 chiều)' : ''}`, hrefOf(b.type, b.id));
      await save(state);
      return send(res, 200, { ok: true, autoMerged: !!item.autoMerged });
    }
    if (path === '/api/request') {
      const usedToday = state.requests.filter((r) => r.by === b.by && isToday(r.at) && r.status !== 'tu_choi').length;
      if (b.by !== 'chau' && usedToday >= 2) return send(res, 429, { error: 'Hôm nay bạn đã gửi đủ 2 yêu cầu chạy thử (mức giới hạn chung của đội)' });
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
      if (r.status !== 'cho_bat') return send(res, 409, { error: 'Yêu cầu này đã xử lý' });
      if (b.decision === 'tu_choi') {
        const reason = String(b.reason || '').trim().slice(0, 400);
        if (!reason) return send(res, 400, { error: 'Ghi lý do từ chối' });
        Object.assign(r, { status: 'tu_choi', reason, doneAt: new Date().toISOString() });
        log(state, b.by, `từ chối chạy thử ${r.tasks.join(', ')} cho ${titleOf(state, r.type, r.item)}: ${reason}`, hrefOf(r.type, r.item));
        await save(state);
        return send(res, 200, { request: r });
      }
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
    if (path === '/api/kanban') {
      const k = b.card || {};
      const now = new Date().toISOString();
      const COLS = ['todo', 'doing', 'review', 'done'];
      const COL_LABEL = { todo: 'Cần làm', doing: 'Đang làm', review: 'Chờ duyệt / Kiểm', done: 'Hoàn thành' };
      const PRIOS = ['cao', 'vua', 'thap'];
      state.kanban ||= [];
      let row = k.id && state.kanban.find((x) => x.id === k.id);
      const isNew = !row;
      if (!row) {
        if (!String(k.title || '').trim()) return send(res, 400, { error: 'Thẻ việc cần tiêu đề' });
        row = { id: nextId(state, 'K'), title: '', note: '', col: 'todo', owner: USERS.includes(k.owner) ? k.owner : b.by,
          disc: DISC_FILE[k.disc] ? k.disc : 'G', prio: 'vua', tag: '', checks: [], by: b.by, at: now, updatedAt: now };
        state.kanban.unshift(row);
      }
      const beforeCol = row.col;
      const beforeOwner = row.owner;
      if (k.title !== undefined) {
        const t = str(k.title, 180).trim();
        if (!t) return send(res, 400, { error: 'Thẻ việc cần tiêu đề' });
        row.title = t;
      }
      if (k.note !== undefined) row.note = str(k.note, 2000);
      if (k.col !== undefined) {
        if (!COLS.includes(k.col)) return send(res, 400, { error: 'Cột Kanban không hợp lệ' });
        row.col = k.col;
      }
      if (k.owner !== undefined) {
        if (!USERS.includes(k.owner)) return send(res, 400, { error: 'Người phụ trách không hợp lệ' });
        row.owner = k.owner;
      }
      if (k.disc !== undefined && DISC_FILE[k.disc]) row.disc = k.disc;
      if (k.prio !== undefined && PRIOS.includes(k.prio)) row.prio = k.prio;
      if (k.tag !== undefined) row.tag = str(k.tag, 60).trim();
      if (Array.isArray(k.checks)) {
        row.checks = k.checks.slice(0, 20).map((c) => ({
          id: /^[\w-]{1,24}$/.test(c?.id || '') ? c.id : `c${randomBytes(3).toString('hex')}`,
          text: str(c?.text, 200).trim(),
          done: !!c?.done,
        })).filter((c) => c.text);
      }
      row.updatedAt = now;
      if (isNew) log(state, b.by, `tạo thẻ việc ${row.id} cho ${NAME[row.owner] || row.owner}: ${row.title}`, `#/kanban?k=${row.id}`);
      else if (beforeCol !== row.col) log(state, b.by, `chuyển thẻ ${row.id} sang "${COL_LABEL[row.col]}"`, `#/kanban?k=${row.id}`);
      else if (beforeOwner !== row.owner) log(state, b.by, `giao thẻ ${row.id} cho ${NAME[row.owner] || row.owner}`, `#/kanban?k=${row.id}`);
      await save(state);
      return send(res, 200, { card: row });
    }
    if (path === '/api/run-upload') {
      if (!USERS.includes(b.by)) return send(res, 400, { error: 'Chọn người ở ô "Xem như" trước' });
      const name = String(b.name || 'goi.zip').replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120);
      const buf = Buffer.from(String(b.data || ''), 'base64');
      if (!buf.length) return send(res, 400, { error: 'Chưa có tệp' });
      if (buf.length > MAX_UPLOAD) return send(res, 413, { error: 'Gói quá 3 MB: bỏ ảnh hay tệp lớn trong thư mục log rồi nén lại' });
      let entries;
      try { entries = zipEntries(buf); } catch (e) { return send(res, 422, { error: `Không đọc được tệp zip: ${e.message}` }); }
      const banned = entries.find((e) => /(^|\/)(grader|artifacts)(\/|$)/i.test(e.name));
      if (banned) return send(res, 422, { error: `Gói có ${banned.name}: không đưa thư mục grader/ hay artifacts/ lên. Bỏ ra rồi nén lại.` });
      // Key files and text that looks like a key or token are refused the same way as a posted tool (toolProblems).
      const secrets = toolProblems(name, 'zip', buf);
      if (secrets.length) return send(res, 422, { error: secrets.slice(0, 3).join('; ') });
      let digest = null; let summary = null;
      for (const e of entries) {
        if (e.name.endsWith('/')) continue;
        const base = e.name.split('/').pop();
        try {
          if (base === 'summary.json') { summary ??= JSON.parse(zipRead(buf, e).toString('utf8').replace(/^\uFEFF/, '')); continue; }
          if (!digest && base.endsWith('.json')) {
            const j = JSON.parse(zipRead(buf, e).toString('utf8').replace(/^\uFEFF/, ''));
            if (j && j.trace && j.task && Array.isArray(j.timeline) && (Array.isArray(j.rounds) || j.format === 'ple-run/1')) digest = normalizeRun(j);
          }
        } catch { /* not JSON or unreadable: skip this entry */ }
      }
      if (!digest) return send(res, 422, { error: 'Không thấy bản tóm tắt log trong gói: cần tệp .json do tools/run_digest.py tạo (có trace, task, timeline, rounds)' });
      const trace = String(digest.trace);
      if (!/^[\w-]{3,80}$/.test(trace)) return send(res, 422, { error: 'Mã lượt (trace) trong bản tóm tắt không hợp lệ' });
      const task = (await briefs()).tasks.find((t) => t.id === digest.task);
      if (!task) return send(res, 422, { error: `Bài ${digest.task} không nằm trong ${(await briefs()).tasks.length} bài dev` });
      // Any member may upload a run of any dev task, their own or a teammate's (Châu, 2026-12-16).
      if (summary && summary.task && summary.task !== digest.task) return send(res, 422, { error: `summary.json là của bài ${summary.task}, không phải ${digest.task}` });
      // The site lists only runs of the team's Hermes harness (Châu, 2026-12-16): the harness named by summary.json, else
      // by the run file. A run of another harness (the Antigravity plan: agy…), or one that names none, is refused.
      const harness = String(summary?.harness || digest.harness || '').trim();
      if (!/hermes/i.test(harness)) {
        return send(res, 422, { error: `Web chỉ nhận lượt chạy bằng harness Hermes của đội. Gói này ${harness ? `ghi harness "${harness.slice(0, 60)}"` : 'không ghi harness'} (trường "harness" của summary.json hay của tệp ple-run/1): chỉ gói lượt chạy bằng Hermes.` });
      }
      digest.harness ||= harness.slice(0, 60);
      // The common format may carry the score itself when the package has no summary.json.
      if (!summary && typeof digest.score === 'number') summary = { task: digest.task, score: digest.score, status: 'ok', harness: digest.harness };
      const taken = (await BE.digestNames()).includes(`${trace}.json`) || (await BE.runNames()).includes(trace);
      if (taken) return send(res, 409, { error: `Lượt ${trace} đã có trên web` });
      const keep = summary ? Object.fromEntries(['score', 'status', 'measured', 'date', 'model', 'harness', 'judge', 'seconds'].filter((k) => summary[k] !== undefined).map((k) => [k, summary[k]])) : null;
      digest.upload = { by: b.by, at: new Date().toISOString(), name, bytes: buf.length, files: entries.length, summary: keep };
      await BE.putRun(trace, buf, JSON.stringify(digest));
      forgetUploaded();
      // The run is in: the uploader's claim on this task has done its job.
      state.claims = liveClaims(state).filter((c) => !(c.task === digest.task && c.by === b.by));
      log(state, b.by, `tải lên lượt chạy ${trace} (${digest.task})`, `#/luot/${trace}`);
      // A save that loses a race runs the step again: drop this attempt's copy so the trace is free for it.
      try { await save(state); } catch (e) { await BE.delRun(trace).catch(() => {}); forgetUploaded(); throw e; }
      return send(res, 200, { trace, task: digest.task, harness: digest.harness, steps: digest.timeline.length, flags: (digest.flags || []).length, score: typeof keep?.score === 'number' ? keep.score : null });
    }
    if (path === '/api/run-upload-delete') {
      const t = String(b.trace || '');
      if (!/^[\w-]{3,80}$/.test(t)) return send(res, 400, { error: 'Mã lượt không hợp lệ' });
      const d = await BE.getRun(t);
      if (!d?.upload) return send(res, 404, { error: 'Không có lượt tải lên này' });
      if (b.by !== d.upload.by && b.by !== 'chau') return send(res, 403, { error: 'Chỉ người tải lên hay Châu xóa được lượt này' });
      log(state, b.by, `xóa lượt tải lên ${t} (${d.task})`, '#/luot');
      await save(state);
      await BE.delRun(t);
      forgetUploaded();
      return send(res, 200, { deleted: true });
    }
    if (path === '/api/kanban-delete') {
      state.kanban ||= [];
      const row = state.kanban.find((x) => x.id === b.id);
      if (!row) return send(res, 404, { error: 'Không có thẻ việc này' });
      if (b.by !== row.by && b.by !== row.owner && b.by !== 'chau') return send(res, 403, { error: 'Chỉ người tạo, người phụ trách hoặc Châu xóa được thẻ này' });
      state.kanban = state.kanban.filter((x) => x.id !== b.id);
      state.comments = state.comments.filter((c) => !(c.type === 'kanban' && c.item === b.id));
      log(state, b.by, `xóa thẻ việc ${row.id}: ${row.title}`, '#/kanban');
      await save(state);
      return send(res, 200, { deleted: true });
    }
    // A member sends the .zip of their harness folder ({ name, data: base64, for? }) or takes it back ({ remove: true,
    // for? }). Always from the page (x-requested-with, here on the machine too); the person is b.by (the login on the
    // web). Châu may send or remove for another member ({ for }). The zip is checked again here with the page's rules
    // (public/hcrules.mjs), then its text is searched for keys like a posted tool (toolProblems); what is stored is the
    // cleaned zip (kept files only) and the record of its hashes.
    if (path === '/api/harness-zip') {
      if (req.headers['x-requested-with'] !== 'ple') return send(res, 403, { error: 'Yêu cầu không đến từ trang của web' });
      const target = b.for === undefined || b.for === '' ? b.by : String(b.for);
      const why = canFile(b.by, target, USERS);
      if (why) return send(res, why.startsWith('Chỉ') ? 403 : 400, { error: why });
      // { about: true, label, note, for? }: the name and description on the card, without sending the zip again.
      if (b.about === true) {
        const buf0 = await BE.getFile(hcMeta(target)).catch(() => null);
        if (!buf0) return send(res, 404, { error: `${NAME[target]} chưa gửi harness: gửi tệp .zip trước rồi mới ghi mô tả` });
        const rec0 = JSON.parse(buf0.toString('utf8'));
        Object.assign(rec0, cleanAbout(b), { about_by: b.by, about_at: new Date().toISOString() });
        await BE.putFile(hcMeta(target), Buffer.from(JSON.stringify(rec0), 'utf8'));
        log(state, b.by, `ghi mô tả harness của ${NAME[target]}${rec0.label ? ` (${rec0.label})` : ''}`, '#/harness');
        await save(state);
        return send(res, 200, { member: target, label: rec0.label, note: rec0.note });
      }
      if (b.remove === true) {
        if (!await BE.getFile(hcMeta(target))) return send(res, 404, { error: `${NAME[target]} chưa gửi harness` });
        await BE.delFile(hcMeta(target));
        await BE.delFile(hcZip(target));
        log(state, b.by, `gỡ harness của ${NAME[target]} khỏi bảng so harness`, '#/harness');
        await save(state);
        return send(res, 200, { removed: target });
      }
      const buf = Buffer.from(String(b.data || ''), 'base64');
      if (buf.length > HC_ZIP_MAX) return send(res, 413, { error: `Gói quá ${HC_ZIP_MAX / 1048576} MB. Bỏ .git, runs, artifacts và tệp lớn rồi nén lại.` });
      const got = readHarnessZip(buf);
      if (got.error) return send(res, 422, { error: got.error });
      const secrets = toolProblems('harness.zip', 'zip', got.value.zip);
      if (secrets.length) return send(res, 422, { error: secrets.slice(0, 3).join('; ') });
      const name = String(b.name || 'harness.zip').replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120);
      // A new zip keeps the card's name and description unless the sender gives new ones.
      const old = await BE.getFile(hcMeta(target)).then((x) => (x ? JSON.parse(x.toString('utf8')) : null)).catch(() => null);
      const about = b.label !== undefined || b.note !== undefined
        ? { ...cleanAbout(b), about_by: b.by, about_at: new Date().toISOString() }
        : old ? { label: old.label || '', note: old.note || '', about_by: old.about_by || '', about_at: old.about_at || '' } : {};
      const rec = { at: new Date().toISOString(), by: b.by, name, bytes: buf.length, ...got.value.record, ...about };
      await BE.putFile(hcZip(target), got.value.zip);
      await BE.putFile(hcMeta(target), Buffer.from(JSON.stringify(rec), 'utf8'));
      log(state, b.by, `gửi harness${target !== b.by ? ` thay ${NAME[target]}` : ''} (${rec.files_count} tệp)`, '#/harness');
      await save(state);
      return send(res, 200, { member: target, overall: rec.overall, files_count: rec.files_count, skipped: rec.skipped, root: rec.root });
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
      // work: the run's work this ticket was opened from (the work panel); harness: the harness that made that run.
      for (const k of ['title', 'code', 'cls', 'sev', 'trace', 'key', 'task', 'disc', 'step', 'excerpt', 'owner', 'status', 'note', 'resolution', 'work', 'harness']) {
        if (t[k] !== undefined) row[k] = typeof t[k] === 'string' ? t[k].slice(0, k === 'excerpt' || k === 'note' || k === 'resolution' ? 1500 : 200) : t[k];
      }
      if (!['mo', 'dang_sua', 'cho_do', 'dong'].includes(row.status)) return send(res, 400, { error: 'Trạng thái phiếu không hợp lệ' });
      if (row.status === 'dong' && !String(row.resolution || '').trim()) return send(res, 400, { error: 'Ghi kết quả trước khi đóng phiếu' });
      row.owner ||= ownerFor(row.cls, row.disc);
      if (t.link && !row.links.some((k) => k.type === t.link.type && k.id === t.link.id)) {
        if (!find(state, t.link.type, t.link.id)) return send(res, 404, { error: 'Không có mục để gắn' });
        row.links.push({ type: t.link.type, id: t.link.id });
        if (row.status === 'mo') row.status = 'dang_sua';
        log(state, b.by, `gắn ${titleOf(state, t.link.type, t.link.id)} vào phiếu ${row.id}`, `#/phieu?p=${row.id}`);
      }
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
    if (path === '/api/harness-todo') {
      const n = Number(b.n);
      if (![1, 2, 3, 4].includes(n)) return send(res, 400, { error: 'Không có việc này' });
      if (!['phuong', 'chau'].includes(b.by)) return send(res, 403, { error: 'Chỉ Phương hay Châu đánh dấu việc harness' });
      state.harnessTodo[n] = { done: !!b.done, by: b.by, at: new Date().toISOString() };
      log(state, b.by, `${b.done ? 'xong' : 'mở lại'} việc harness số ${n}`, '#/ban');
      await save(state);
      return send(res, 200, { harnessTodo: state.harnessTodo });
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
      const target = await commentTarget(state, b.type, b.id);
      if (!target) return send(res, 404, { error: 'Không có mục này' });
      const row = { id: nextId(state, 'C'), type: b.type, item: b.id, by: b.by, text, at: new Date().toISOString(), mentions: mentionsIn(text, b.by), read: {}, ...target };
      state.comments.push(row);
      log(state, b.by, `${b.type === 'work' ? 'nhận xét' : 'bình luận'} ở ${titleOf(state, b.type, b.id, target.ref)}${row.mentions.length ? `, nhắc ${row.mentions.join(', ')}` : ''}`, hrefOf(b.type, b.id, target.task));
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
      for (const l of list) { delete l.mergeInto; delete l.mergeAt; delete l.mergeProposal; }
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
      const head = await noteHeadText(state, note);
      if (!head && !state.drafts[note]) return send(res, 404, { error: 'Không có note này' });
      const list = state.lessons.filter((l) => (b.lessons || []).includes(l.id) && l.disc === disc && l.status === 'trong_harness' && !l.mergeInto && lessonLine(l));
      if (!list.length) return send(res, 400, { error: 'Chọn ít nhất một bài học đang trong harness' });
      const now = new Date().toISOString();
      const base = head.replace(/\s*$/, '');
      const section = `\n\n## Team lessons (merged ${now.slice(0, 10)})\n${list.map((l) => `- ${lessonLine(l)}`).join('\n')}\n`;
      // Create a conflict-free Proposal ("Đơn sửa") carrying the merged lessons instead of overwriting a shared draft.
      const prop = { id: nextId(state, 'D'), targetType: 'note', targetId: note, isNew: false, by: b.by,
        title: `Gộp ${list.length} bài học vào ${note}.md`, reason: `Gộp các bài học đã chạy ổn: ${list.map((l) => l.topic || l.id).join(', ')}`,
        ticket: '', baseVersion: state.published.version, baseHash: textHash(head), baseText: head, afterText: base + section,
        mergeLessons: list.map((l) => l.id), status: 'nhap', at: now, updatedAt: now };
      state.proposals.unshift(prop);
      for (const l of list) { l.mergeInto = note; l.mergeAt = now; l.mergeProposal = prop.id; }
      log(state, b.by, `tạo đơn sửa ${prop.id} gộp ${list.length} bài học vào ${note}.md`, `#/don/${prop.id}`);
      await save(state);
      return send(res, 200, { proposal: prop, note, lessons: list.map((l) => l.id), words: nWords(base + section) });
    }
    if (path === '/api/delete') {
      const item = find(state, b.type, b.id);
      if (!item) return send(res, 404, { error: 'Không có mục này' });
      if (b.by !== ownerOf(item) && b.by !== 'chau') return send(res, 403, { error: 'Chỉ người viết hay Châu xóa được' });
      const title = titleOf(state, b.type, b.id);
      let dropBytes = null; // a deleted file's bytes go only after the state that forgets it is saved
      if (b.type === 'lesson' || b.type === 'note' || b.type === 'proposal') {
        if (!['nhap', 'tra_lai'].includes(item.status)) return send(res, 409, { error: 'Chỉ xóa được mục đang Nháp hay Bị trả lại: rút về nháp trước' });
      } else if (item.target === 'harness' && !['nhap', 'tra_lai'].includes(item.status)) {
        return send(res, 409, { error: 'Tệp đang trong vòng thử, duyệt hay trong harness: không xóa được' });
      }
      if (b.type === 'file') {
        const user = state.lessons.find((l) => l.source?.file === item.id);
        if (user) return send(res, 409, { error: `Tệp đang là nguồn của bài học "${user.topic || user.id}": đổi nguồn trước` });
      }
      let reverted = false;
      if (b.type === 'lesson' && item.live) {
        // Dropping an edit brings back the version that is in harness.
        Object.assign(item, item.live); delete item.live; item.status = 'trong_harness'; item.updatedAt = new Date().toISOString(); reverted = true;
      } else if (b.type === 'lesson') state.lessons = state.lessons.filter((x) => x !== item);
      else if (b.type === 'proposal') {
        // Clear pending merge markers on any lessons attached to this deleted proposal.
        for (const l of state.lessons) if (l.mergeProposal === item.id || (item.mergeLessons || []).includes(l.id)) {
          if (l.status !== 'da_gop') { delete l.mergeInto; delete l.mergeAt; delete l.mergeProposal; }
        }
        state.proposals = state.proposals.filter((x) => x !== item);
      } else if (b.type === 'note' && typeof item.live === 'string') {
        // Dropping an edit of a published note keeps the published text (it is still in harness).
        state.drafts[b.id] = { text: item.live, status: 'trong_harness', by: item.by, at: new Date().toISOString() };
        reverted = true;
      } else if (b.type === 'note') {
        delete state.drafts[b.id];
        // Also clear orphan merge markers pointing to a deleted legacy note draft.
        for (const l of state.lessons) if (l.mergeInto === b.id && !l.mergeProposal && l.status !== 'da_gop') { delete l.mergeInto; delete l.mergeAt; }
      } else { state.files = state.files.filter((x) => x !== item); dropBytes = item.id; }
      state.tests = state.tests.filter((t) => !(t.type === b.type && t.item === b.id));
      state.requests = state.requests.filter((r) => !(r.type === b.type && r.item === b.id && r.status === 'cho_bat'));
      if (!reverted) for (const t of state.tickets) t.links = (t.links || []).filter((k) => !(k.type === b.type && k.id === b.id));
      log(state, b.by, reverted ? `bỏ bản sửa của ${title}, giữ bản trong harness` : `xóa ${title}`, reverted ? hrefOf(b.type, b.id) : '');
      await save(state);
      if (dropBytes) await BE.delFile(dropBytes);
      return send(res, 200, { deleted: !reverted, reverted });
    }
    if (path === '/api/publish') {
      if (b.by !== 'chau') return send(res, 403, { error: 'Chỉ Châu xuất bản' });
      // Last gate before the harness: every approved item must still pass its checks (leaks, budget, format).
      const out = [];
      for (const l of state.lessons.filter((x) => x.status === 'da_duyet')) { const bad = await redIssues(state, 'lesson', l.id); if (bad.length) out.push(`bài học "${l.topic || l.id}": ${bad[0].msg}`); }
      for (const [n, d] of Object.entries(state.drafts)) if (d.status === 'da_duyet') { const bad = await redIssues(state, 'note', n); if (bad.length) out.push(`${n}.md: ${bad[0].msg}`); }
      for (const f of state.files.filter((x) => x.target === 'harness' && x.status === 'da_duyet')) { const bad = await redIssues(state, 'file', f.id); if (bad.length) out.push(`${f.name}: ${bad[0].msg}`); }
      if (out.length) return send(res, 409, { error: `Chưa xuất bản: ${out.length} mục còn lỗi đỏ. ${out.slice(0, 3).join(' · ')}. Trả lại mục đó để sửa.` });
      const p = await publish(state, b.by);
      await save(state);
      return send(res, 200, { published: p });
    }
    return send(res, 404, { error: 'không có' });
    }));
  } catch (e) {
    return send(res, Number.isInteger(e.code) && e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.message });
  }
}
// Listen only when started as `node server.mjs`; api/index.mjs (Vercel) imports handle() instead.
const isMain = !!process.argv[1] && import.meta.url.toLowerCase() === pathToFileURL(resolve(process.argv[1])).href.toLowerCase();
if (isMain && !process.env.VERCEL) {
  createServer(handle).listen(PORT, () => console.log(`workspace prototype on http://localhost:${PORT}${HOSTED ? ' (dữ liệu ở Redis, có đăng nhập)' : ''}`));
}

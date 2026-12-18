// Harness (#/harness): the packs the hackathon project makes for the team (lib/backend.mjs dist(), distZip();
// GET /api/dist, /api/dist/<kind>/<id>, /api/work/<id>) and the tools members post with the people who run them
// (POST /api/tool, /api/tool-runners, /api/tool-delete; GET /api/tool-file/<id>).
// The backend tests use a temporary project; the server tests boot server.mjs on a temporary data folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { fileBackend, distIndex, DIST_KINDS } from '../lib/backend.mjs';

const ROOT = join(import.meta.dirname, '..');
let port = 5290;

// What tools/pack_for_team.py writes, plus things that must not get through.
const SAMPLE = {
  made: '2026-12-09 16:29',
  harness: [{ id: 'hermes-harness-doi-ple__20261209-1629__3fc5c82f', made: '2026-12-09 16:29', hash: 'a'.repeat(64), sha256: 'b'.repeat(64), commit: '216d358', bytes: 833831,
    raw_bytes: 1835004, files: 261, hard_paths: 31, parts: [{ name: 'skills', files: 49, what: 'Note kiến thức', extra: 'no' }], howto: '# Hướng dẫn', grader: 'must not pass' },
  { id: '../../etc/passwd', bytes: 1 }, { id: 'ok', bytes: 1 }, null, 'text'],
  tools: [{ id: 'tool-hermes', name: 'Hermes', what: 'Chạy Hermes', runners: ['phuong', 'chau', 'nguoi-la', 7], paid: 'yes', bytes: '12', sha256: 'c'.repeat(64),
    files: [{ name: 'sync_hermes.sh', what: 'Sync', hard_path: true, body: 'no' }, null] }],
  works: [{ id: 'wc4d000b16305', task: 'fire-test-validation-memo', run: 'run-09__20261209-1209__hermes-harness__gemini-4-neon', date: '2026-12-09 12:09', harness: 'hermes-harness',
    model: 'gemini-4-neon', route: 'api', score: 0.639423, status: 'ok', measured: true, minutes: 68.8, usd: 10.52, usd_is_estimate: false, final_chars: 23834, bytes: 70000,
    sha256: 'd'.repeat(64), files: [{ name: 'memo.docx', bytes: 66000 }], grader_notes: 'must not pass' },
  { id: 'w0000000000aa', task: 'x'.repeat(500), route: 'somewhere', score: Number.NaN, minutes: '12', usd: 'free', measured: false }],
  works_left_out: { 'harness lỗi giữa chừng': 17, 'điểm 0': 2, 'không phải số': 'ba', 'số âm': -1, ['y'.repeat(200)]: 30 },
};

test('distIndex keeps known fields only, drops rows with a bad id, and never lets text stand for a number', () => {
  const d = distIndex(SAMPLE);
  assert.deepEqual(Object.keys(d).sort(), ['agent_tools', 'harness', 'made', 'main', 'tools', 'works', 'works_left_out']);
  assert.equal(d.harness.length, 1, 'only the row with a valid id (at least 3 characters, no slash)');
  assert.equal(d.harness[0].grader, undefined);
  assert.equal(d.harness[0].hash, undefined);
  assert.deepEqual(d.harness[0].parts, [{ name: 'skills', files: 49, what: 'Note kiến thức' }]);
  assert.deepEqual(d.tools[0].runners, ['phuong', 'chau'], 'only people of the team');
  assert.equal(d.tools[0].paid, false);
  assert.equal(d.tools[0].bytes, null);
  assert.deepEqual(d.tools[0].files, [{ name: 'sync_hermes.sh', what: 'Sync', hard_path: true }]);
  assert.equal(d.works[0].grader_notes, undefined);
  assert.equal(d.works[0].usd, 10.52);
  const w = d.works[1];
  assert.equal(w.task.length, 120);
  assert.equal(w.route, 'cu');
  assert.equal(w.score, null);
  assert.equal(w.minutes, null);
  assert.equal(w.usd, null);
  assert.equal(w.measured, false);
  assert.deepEqual(d.works_left_out, [{ why: 'y'.repeat(80), n: 30 }, { why: 'harness lỗi giữa chừng', n: 17 }, { why: 'điểm 0', n: 2 }], 'whole positive counts only, most runs first');
  assert.deepEqual(distIndex(d), d, 'running it again on its own answer changes nothing: the sync stores the answer and the web reads it back through here');
  assert.deepEqual(distIndex({ works_left_out: [{ why: 'điểm 0', n: 2 }, null, 'x', { why: 'sai', n: 0 }] }).works_left_out, [{ why: 'điểm 0', n: 2 }]);
  for (const bad of [null, undefined, 'x', [], 7, { harness: 'no', tools: {}, works: 3 }]) {
    assert.deepEqual(distIndex(bad), { made: null, harness: [], main: null, tools: [], works: [], works_left_out: [], agent_tools: [] });
  }
});

test('distIndex keeps the agent tools of the harness: known kinds, real dates, capped text, no stray field', () => {
  const d = distIndex({ agent_tools: [
    { id: 'calculator', name: 'calculator', kind: 'doi', title: 'Máy tính', what: 'Tính số', when: 'Khi cần số', how: 'calculator(values, steps)', gives: 'từng kết quả',
      limits: 'không chạy code', proof: '732 mục kiểm', added: '2026-12-10', changed: 'hôm qua', source: 'hermes-harness/plugins/calculator/__init__.py', doc: 'd'.repeat(9000),
      key: 'must not pass' },
    { id: 'gate_run.py', name: 'gate_run.py', kind: 'la', what: 'Cổng kiểm', added: 20261209 },
    { id: '../x', name: 'bad id' }, null, 'text'] });
  assert.equal(d.agent_tools.length, 2, 'rows with a bad id are dropped');
  const [a, b] = d.agent_tools;
  assert.deepEqual(Object.keys(a).sort(), ['added', 'changed', 'doc', 'gives', 'how', 'id', 'kind', 'limits', 'name', 'proof', 'source', 'title', 'what', 'when']);
  assert.equal(a.added, '2026-12-10');
  assert.equal(a.changed, '', 'a date that is not a date is left out');
  assert.equal(a.doc.length, 6000, 'the text a tool says about itself is capped');
  assert.equal(b.kind, 'lenh', 'an unknown kind is shown as a command');
  assert.equal(b.added, '');
  assert.equal(b.title, '');
});

test('the Harness page has two sub-pages, Tải harness and Run Insights; the removed ones move on', async () => {
  const { SUBNAV, legacyTarget, subOf } = await import('../public/routes.js');
  assert.deepEqual(SUBNAV.harness, [['', 'Tải harness'], ['run-insights', 'Run Insights']], 'listed in the sidebar, in this order');
  assert.equal(subOf('harness', '', 'tab=run-insights'), 'run-insights');
  assert.equal(subOf('harness', '', 'tab=agent'), '', 'an old tab shows the first sub-page');
  // Old addresses (2026-12-16): the tool pages and the health page go to the page, the monitor to Run Insights.
  for (const tab of ['agent', 'tool', 'suc-khoe']) assert.equal(legacyTarget(`#/harness?tab=${tab}`), '#/harness', tab);
  assert.equal(legacyTarget('#/harness?tab=agent&id=calculator'), '#/harness');
  assert.equal(legacyTarget('#/harness?tab=tool&t=x'), '#/harness');
  assert.equal(legacyTarget('#/harness?tab=theo-doi'), '#/harness?tab=run-insights');
  assert.equal(legacyTarget('#/harness?tab=run-insights'), '', 'the new address stays');
  const js = await readFile(join(ROOT, 'public', 'harness.js'), 'utf8');
  const view = js.slice(js.indexOf('export function viewHarness'), js.indexOf('// ---------- 1 · Tải harness'));
  assert.equal((view.match(/role="tab"/g) || []).length, 2, 'the strip has the two sub-pages');
  assert.match(view, /<h1 tabindex="-1">Harness<\/h1>/);
  // The removed sub-pages left no UI behind (the server endpoints stay).
  for (const gone of ['function tabAgent', 'function tabTools', 'function tabMonitor', 'MONITOR_PROMPT', "data-act=\"hz-tool-new\"", 'tabHealth(', "tab === 'suc-khoe'"]) assert.ok(!js.includes(gone), gone);
  // Run Insights (public/runinsights.js since 2026-12-16): the public repo, what the board shows with pictures of the
  // sample set, the fast way (prompt for an agent), by hand, what stays on the machine, the two links to the next steps.
  assert.match(js, /import \{ tabRunInsights(, riLang)? \} from '\.\/runinsights\.js';/);
  assert.ok(!js.includes('function tabRunInsights') && !js.includes('RUN_INSIGHTS_PROMPT'), 'nothing of it left in harness.js');
  const ri = await readFile(join(ROOT, 'public', 'runinsights.js'), 'utf8');
  assert.ok(!ri.includes('raw('), 'every text through h``');
  assert.match(ri, /RUN_INSIGHTS_REPO = 'https:\/\/github\.com\/chau1912550\/runinsights'/);
  assert.match(ri, /RUN_INSIGHTS_URL = 'http:\/\/localhost:8795'/);
  for (const fact of ['chau1912550 / <b>runinsights</b>', 'Mở trên GitHub', 'Bảng cho bạn thấy gì', 'Từng bước của một lượt', 'Điểm mất ở phần chấm nào',
    'Sự cố máy, tách khỏi lỗi kỹ thuật', 'So các lượt của cùng một bài', 'Cách nhanh: agent cài và lắp lượt của bạn', 'PROMPT-AGENT.md',
    'Tự làm, không qua agent', 'Dữ liệu của bạn ở lại máy bạn', 'run-insights/server.py', 'dữ liệu mẫu']) assert.ok(ri.includes(fact), fact);
  assert.equal((ri.match(/class="btn primary"/g) || []).length, 1, 'one main button');
  assert.match(ri, /<button class="btn primary" data-act="ri-copy">\$\{t\.main\}<\/button>/);
  assert.match(ri, /<a href="#\/bang-diem">\$\{t\.next\[0\]\}<\/a>/);
  assert.match(ri, /<a href="\$\{subHref\('harness'\)\}">\$\{t\.next\[1\]\}<\/a>/);
  for (const w of ['Chép prompt cho agent', 'Đóng gói và tải lượt lên Bảng điểm', 'Kiểm cả đội có trùng harness không']) assert.ok(ri.includes(`'${w}'`), w);
  // Two languages: the switch, the English twin of every Vietnamese line, the English prompt.
  assert.match(ri, /import \{ lang \} from '\.\/i18n\.js';/, 'the web\'s language, from the top bar switch');
  assert.match(ri, /data-no-i18n/, 'the page writes both languages itself');
  const block = (lang) => ri.slice(ri.indexOf(`  ${lang}: {`), ri.indexOf(lang === 'vi' ? '  en: {' : 'const T = ()'));
  const keys = (b) => [...b.matchAll(/^ {4}(\w+):/gm)].map((m) => m[1]).sort();
  assert.deepEqual(keys(block('en')), keys(block('vi')), 'every VI key has its EN twin');
  assert.ok(ri.includes('export const RUN_INSIGHTS_PROMPT_EN = `'), 'the prompt in English');
  // The pictures: the sample set only, each in the kit folder, none twice, words beside them (no figcaption).
  const pics = [...ri.matchAll(/\['(ri-[\w-]+)', \d/g)].map((m) => m[1]);
  assert.deepEqual(pics, ['ri-tong-quan', 'ri-luot', 'ri-cham', 'ri-su-co', 'ri-so-sanh']);
  for (const p of pics) assert.ok((await readFile(join(ROOT, 'public', 'kit', `${p}.webp`))).length > 4000, p);
  for (const key of ['overview', 'run', 'grade', 'incidents', 'compare']) assert.equal(ri.split(`'${key}'`).length - 1, 1, `picture ${key} shown once`);
  assert.ok(!/<figcaption|\/kit\/monitor/.test(ri), 'no caption, no old monitor picture');
  // The work panel starts no lesson any more.
  const code = js.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n'); // a comment may say what left
  assert.ok(!code.includes('#/bai-hoc'), 'no link to Bài học');
  assert.ok(!code.includes('Viết bài học'), 'no "Viết bài học từ lượt này"');
});

test('the file backend reads dist/ of the project and never leaves the dist folders', async () => {
  const project = await mkdtemp(join(tmpdir(), 'ple-ws-dist-'));
  try {
    const be = fileBackend({ project, data: join(project, 'data') });
    assert.deepEqual(await be.dist(), { made: null, harness: [], main: null, tools: [], works: [], works_left_out: [], agent_tools: [] }, 'no dist/ yet');
    await mkdir(join(project, 'dist', 'works'), { recursive: true });
    await writeFile(join(project, 'dist', 'index.json'), `\uFEFF${JSON.stringify(SAMPLE)}`);
    await writeFile(join(project, 'dist', 'works', 'wc4d000b16305.zip'), Buffer.from('zip bytes'));
    await writeFile(join(project, 'secret.zip'), 'outside');
    assert.equal((await be.dist()).works.length, 2);
    assert.equal(String(await be.distZip('works', 'wc4d000b16305')), 'zip bytes');
    assert.equal(await be.distZip('works', 'no-such-pack'), null);
    assert.equal(await be.distZip('works', '../secret'), null);
    assert.equal(await be.distZip('..', 'secret'), null);
    assert.equal(await be.distZip('results', 'wc4d000b16305'), null);
    assert.deepEqual(DIST_KINDS, ['harness', 'tools', 'works']);
    await writeFile(join(project, 'dist', 'index.json'), '{ half written');
    await assert.rejects(be.dist(), /dist\/index\.json/);
  } finally { await rm(project, { recursive: true, force: true }); }
});

async function boot() {
  const p = ++port; const dir = await mkdtemp(join(tmpdir(), 'ple-harness-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(p), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('server did not start')), 9000);
    child.stdout.on('data', (d) => { if (String(d).includes(`:${p}`)) { clearTimeout(t); ok(); } });
    child.on('exit', (c) => no(new Error(`server exited ${c}`)));
  });
  const req = async (path, body, by = 'chau') => {
    const r = await fetch(`http://localhost:${p}${path}`, body !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, by }) } : {});
    const type = r.headers.get('content-type') || '';
    const buf = Buffer.from(await r.arrayBuffer());
    return { status: r.status, type, disp: r.headers.get('content-disposition') || '', buf, json: type.includes('json') ? JSON.parse(buf.toString('utf8') || 'null') : null };
  };
  return { req, stop: async () => { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); } };
}
function makeZip(files) {
  const locals = []; const centrals = []; let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, 'utf8'); const data = deflateRawSync(raw); const nb = Buffer.from(name, 'utf8');
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc32(raw), 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc32(raw), 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nb, data); centrals.push(ch, nb); off += 30 + nb.length + data.length;
  }
  const cd = Buffer.concat(centrals); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length / 2, 8); end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]).toString('base64');
}
const b64 = (text) => Buffer.from(text, 'utf8').toString('base64');
const TOOL = { name: 'Kiểm lớp bản vẽ', purpose: 'Đếm lớp và khối trong một tệp DXF trước khi nộp.', cmd: 'python check_dxf.py <tệp>', runners: ['tuan', 'nguoi-la'] };

test('the packs: the index, a download that matches it, and nothing for an unknown or crafted name', async () => {
  const { req, stop } = await boot();
  try {
    const ix = await req('/api/dist');
    assert.equal(ix.status, 200);
    for (const k of DIST_KINDS) assert.ok(Array.isArray(ix.json[k]), k);
    // /api/state names the tasks that have a work to read: the project map tells "ran, nothing to read" from "waits for review".
    const st = await req('/api/state');
    assert.deepEqual([...st.json.workTasks].sort(), [...new Set(ix.json.works.map((x) => x.task))].sort());
    for (const k of DIST_KINDS) {
      const row = ix.json[k][0];
      if (!row) continue; // the project has not been packed on this machine
      const z = await req(`/api/dist/${k}/${row.id}`);
      assert.equal(z.status, 200, `${k}/${row.id}`);
      assert.match(z.type, /application\/zip/);
      assert.match(z.disp, /^attachment; filename="[\w.-]+\.zip"$/);
      assert.equal(z.buf.length, row.bytes);
      assert.equal(z.buf.readUInt32LE(0), 0x04034b50, 'a zip');
    }
    const w = ix.json.works.find((x) => x.final_chars > 0);
    if (w) {
      const one = await req(`/api/work/${w.id}`);
      assert.equal(one.status, 200);
      assert.equal(one.json.work.id, w.id);
      assert.ok(one.json.final.length > 0);
      assert.ok(Array.isArray(one.json.items), 'every delivered file as data the page lays out');
      for (const it of one.json.items) assert.ok(['doc', 'sheets', 'md', 'text', 'pdf', 'none'].includes(it.view.kind), it.name);
      assert.equal((await req(`/api/work/${w.id}/pdf/999`)).status, 404);
    }
    // Only runs worth opening are packed: valid, finished, with work and a score above 0.
    for (const x of ix.json.works) {
      assert.equal(x.status, 'ok', x.run); assert.equal(x.measured, true, x.run); assert.ok(x.score > 0, x.run);
      assert.notEqual(x.route, 'cu', x.run); assert.ok(x.final_chars >= 500 || x.files.length > 0, x.run);
    }
    const pdfWork = ix.json.works.find((x) => x.files.some((f) => /\.pdf$/i.test(f.name)));
    if (pdfWork) {
      const one = await req(`/api/work/${pdfWork.id}`);
      const n = one.json.items.findIndex((it) => it.view.kind === 'pdf');
      assert.ok(n >= 0);
      const pdf = await req(`/api/work/${pdfWork.id}/pdf/${n}`);
      assert.equal(pdf.status, 200); assert.match(pdf.type, /application\/pdf/); assert.match(pdf.disp, /^inline; filename="[\w.-]+"$/);
      assert.equal(pdf.buf.subarray(0, 5).toString('latin1'), '%PDF-');
      assert.equal((await req(`/api/work/${pdfWork.id}/pdf/${n === 0 ? 1 : 0}`)).status, 404, 'a file that is not a PDF is never sent inline');
    }
    assert.equal((await req('/api/dist/works/khong-co-goi-nay')).status, 404);
    assert.equal((await req('/api/dist/results/abc')).status, 404);
    assert.equal((await req('/api/dist/works/..%2F..%2Fconfig')).status, 404);
    assert.equal((await req('/api/work/khong-co')).status, 404);
  } finally { await stop(); }
});

test('a member posts a tool, it is listed with its runners and downloads as the same bytes', async () => {
  const { req, stop } = await boot();
  try {
    const code = '#!/usr/bin/env python3\n"""Count layers in a DXF file."""\nprint("ok")\n';
    const up = await req('/api/tool', { ...TOOL, fileName: 'C:\\may\\check_dxf.py', data: b64(code) }, 'tuan');
    assert.equal(up.status, 200, JSON.stringify(up.json));
    assert.equal(up.json.tool.fileName, 'check_dxf.py', 'the folder of the sender is dropped');
    assert.deepEqual(up.json.runners, ['tuan'], 'only people of the team');
    const st = (await req('/api/state')).json.state;
    assert.equal(st.tools.length, 1);
    assert.equal(st.tools[0].by, 'tuan');
    assert.deepEqual(st.toolRunners[up.json.tool.id], ['tuan']);
    assert.ok(st.activity[0].what.includes('đăng tool'));
    const got = await req(`/api/tool-file/${up.json.tool.id}`);
    assert.equal(got.status, 200);
    assert.equal(got.buf.toString('utf8'), code);
    assert.equal(got.disp, 'attachment; filename="check_dxf.py"');
    assert.match(got.type, /application\/octet-stream/, 'a download, never shown as a page');
    // who may change the runners and delete: the person who posted it, or Châu
    assert.equal((await req('/api/tool-runners', { id: up.json.tool.id, runners: ['hung'] }, 'hung')).status, 403);
    assert.equal((await req('/api/tool-runners', { id: up.json.tool.id, runners: ['tuan', 'hung', 'hung'] }, 'chau')).status, 200);
    assert.deepEqual((await req('/api/state')).json.state.toolRunners[up.json.tool.id], ['tuan', 'hung']);
    assert.equal((await req('/api/tool-runners', { id: 'khong-co', runners: [] }, 'chau')).status, 404);
    assert.equal((await req('/api/tool-delete', { id: up.json.tool.id }, 'hung')).status, 403);
    assert.equal((await req('/api/tool-delete', { id: up.json.tool.id }, 'tuan')).status, 200);
    const after = (await req('/api/state')).json.state;
    assert.equal(after.tools.length, 0);
    assert.equal(after.toolRunners[up.json.tool.id], undefined);
    assert.equal((await req(`/api/tool-file/${up.json.tool.id}`)).status, 404);
  } finally { await stop(); }
});

test('only Châu assigns the tool groups that came with the pack', async () => {
  const { req, stop } = await boot();
  try {
    const g = (await req('/api/dist')).json.tools[0];
    if (!g) return; // the project has not been packed on this machine
    assert.equal((await req('/api/tool-runners', { id: g.id, runners: ['hoc'] }, 'hoc')).status, 403);
    assert.equal((await req('/api/tool-runners', { id: g.id, runners: ['hoc'] }, 'chau')).status, 200);
    assert.deepEqual((await req('/api/state')).json.state.toolRunners[g.id], ['hoc']);
    assert.equal((await req('/api/tool-delete', { id: g.id }, 'chau')).status, 404, 'a packed group is not a posted tool');
  } finally { await stop(); }
});

test('a tool with a key, a key file, grader/ or a wrong type is refused, and the answer never repeats the secret', async () => {
  const { req, stop } = await boot();
  try {
    const key = `AIza${'Q'.repeat(35)}`;
    const leak = await req('/api/tool', { ...TOOL, fileName: 'run.py', data: b64(`KEY = "${key}"\n`) }, 'hoc');
    assert.equal(leak.status, 422);
    assert.match(leak.json.error, /khóa Google API/);
    assert.ok(!JSON.stringify(leak.json).includes(key), 'the value is not echoed');
    const token = await req('/api/tool', { ...TOOL, fileName: 'run.sh', data: b64(`api_key = "${'z9'.repeat(20)}"\n`) }, 'hoc');
    assert.equal(token.status, 422);
    const inZip = await req('/api/tool', { ...TOOL, fileName: 'goi.zip', data: makeZip({ 'tool/a.py': 'print(1)\n', 'tool/conf.json': `{"k": "sk-ant-${'a'.repeat(30)}"}` }) }, 'hoc');
    assert.equal(inZip.status, 422);
    assert.match(inZip.json.error, /conf\.json/);
    for (const name of ['tool/.env', 'tool/local.env', 'tool/grader/out.json', 'artifacts/x.txt', 'tool/service-credentials.json']) {
      const r = await req('/api/tool', { ...TOOL, fileName: 'goi.zip', data: makeZip({ 'tool/a.py': 'print(1)\n', [name]: 'x' }) }, 'hoc');
      assert.equal(r.status, 422, name);
    }
    assert.equal((await req('/api/tool', { ...TOOL, fileName: 'trang.html', data: b64('<script>1</script>') }, 'hoc')).status, 400);
    assert.equal((await req('/api/tool', { ...TOOL, fileName: 'a.exe', data: b64('MZ') }, 'hoc')).status, 400);
    assert.equal((await req('/api/tool', { ...TOOL, fileName: 'a.py', data: '' }, 'hoc')).status, 400);
    assert.equal((await req('/api/tool', { ...TOOL, name: 'ab', fileName: 'a.py', data: b64('print(1)') }, 'hoc')).status, 400);
    assert.equal((await req('/api/tool', { ...TOOL, purpose: 'ngắn', fileName: 'a.py', data: b64('print(1)') }, 'hoc')).status, 400);
    assert.equal((await req('/api/tool', { ...TOOL, fileName: 'hong.zip', data: b64('not a zip at all') }, 'hoc')).status, 422);
    const ok = await req('/api/tool', { ...TOOL, fileName: 'goi.zip', data: makeZip({ 'tool/a.py': 'print(1)\n', 'tool/README.md': '# Tool\n' }) }, 'hoc');
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal((await req('/api/state')).json.state.tools.length, 1, 'nothing refused was kept');
  } finally { await stop(); }
});

test('the page is wired in: module served, nav entry, view, area colour', async () => {
  const ws = await readFile(join(ROOT, 'public', 'ws.js'), 'utf8');
  assert.match(ws, /\['harness', 'Harness'\]/);
  assert.match(ws, /harness: \(\) => viewHarness\(query\)/);
  assert.match(ws, /harness: 'steel'/);
  assert.match(ws, /href: '#\/harness'/);
  assert.match(ws, /title: 'Run Insights'/, 'the palette offers Run Insights');
  assert.match(await readFile(join(ROOT, 'public', 'base.css'), 'utf8'), /--steel:/);
  assert.match(await readFile(join(ROOT, 'public', 'core.js'), 'utf8'), /\n {2}harness: '<path/);
  const { req, stop } = await boot();
  try {
    const js = await req('/harness.js');
    assert.equal(js.status, 200);
    assert.match(js.type, /javascript/);
    assert.match(js.buf.toString('utf8'), /href="\$\{subHref\('harness', 'run-insights'\)\}"/, 'Run Insights has its own tab');
    const ri = await req('/runinsights.js');
    assert.equal(ri.status, 200, 'the Run Insights page is served');
    const pic = await req('/kit/ri-tong-quan.webp');
    assert.equal(pic.status, 200);
    assert.match(pic.type, /image\/webp/, 'its pictures are served as WebP');
    assert.equal((await req('/kit/..%2Fserver.mjs')).status, 404, 'nothing outside the kit folder');
  } finally { await stop(); }
});

test('the Run Insights prompt keeps the team rules, names no task and holds no key', async () => {
  // runinsights.js needs a page to load, so the prompt is read from its source: one template literal with no ${}.
  const src = await readFile(join(ROOT, 'public', 'runinsights.js'), 'utf8');
  const PROMPT = src.split('export const RUN_INSIGHTS_PROMPT = `')[1].split('`;')[0];
  assert.ok(PROMPT.length > 300 && PROMPT.length < 1500 && !PROMPT.includes('${'), 'short, and plain text');
  for (const rule of [/git clone https:\/\/github\.com\/chau1912550\/runinsights\.git run-insights/, /PROMPT-AGENT\.md/, /localhost:8795/, /khóa hay token/, /Không gọi API trả tiền/, /không chạy bài/]) assert.match(PROMPT, rule);
  const tasks = (await (async () => { const { req, stop } = await boot(); try { return (await req('/api/state')).json.tasks; } finally { await stop(); } })()).map((x) => x.id);
  assert.ok(tasks.length > 0);
  for (const id of tasks) assert.ok(!PROMPT.includes(id), `the prompt names task ${id}`);
  assert.doesNotMatch(PROMPT, /AIza|sk-[A-Za-z0-9]{8}|ya29\.|ghp_|github_pat_/, 'no key-shaped text');
  const EN = src.split('export const RUN_INSIGHTS_PROMPT_EN = `')[1].split('`;')[0];
  assert.ok(EN.length > 300 && EN.length < 1500 && !EN.includes('${'), 'the English prompt: short, plain text');
  for (const rule of [/git clone https:\/\/github\.com\/chau1912550\/runinsights\.git run-insights/, /PROMPT-AGENT\.md/, /localhost:8795/, /key or token/, /paid API/, /run new tasks/]) assert.match(EN, rule);
  for (const id of tasks) assert.ok(!EN.includes(id), `the English prompt names task ${id}`);
  assert.doesNotMatch(EN, /AIza|sk-[A-Za-z0-9]{8}|ya29\.|ghp_|github_pat_/);
});

// A member's own pack (tools/add_member_pack.py of the project): "by" only for a member of the team, a name and a
// description kept as text and capped; the team's packs carry none. The page lists them apart from the team's pack.
test('member packs: who, name and description pass through distIndex; the page lists them apart', async () => {
  const row = (extra) => ({ id: 'harness-demo__20261216-2244__abcd1234', made: '2026-12-16 22:44', sha256: 'f'.repeat(64), parts: [], ...extra });
  const d = distIndex({ harness: [row({}), row({ id: 'harness-hoc__20261216-2244__abcd1234', by: 'hoc', label: 'bản thử', note: 'x'.repeat(5000) }), row({ id: 'harness-ai__x__1', by: 'someone' })] });
  assert.deepEqual(d.harness.map((r) => [r.by, r.label]), [['', ''], ['hoc', 'bản thử'], ['', '']]);
  assert.equal(d.harness[1].note.length, 4000);
  const js = await readFile(join(ROOT, 'public', 'harness.js'), 'utf8');
  const { isCandidate } = { isCandidate: (x) => !x.by || x.source === 'bundle' };
  assert.match(js, /export const isCandidate = \(x\) => !x\.by \|\| x\.source === 'bundle';/, 'a team pack or a bundle pack can be the main one');
  assert.ok(!isCandidate(d.harness[1]), "a member's own pack is never the main one");
  const m = distIndex({ main: 'harness-b__20261217-0419__abcd1234', harness: [row({ source: 'may-chau', changed: '2026-12-16T09:30:00-06:00' }),
    row({ id: 'harness-b__20261217-0419__abcd1234', by: 'hoc', source: 'bundle', changed: '2026-12-16T21:19:19-07:00' })] });
  assert.equal(m.main, 'harness-b__20261217-0419__abcd1234');
  assert.deepEqual(m.harness.map((r) => r.source), ['may-chau', 'bundle']);
  assert.equal(distIndex({ main: '../x' }).main, null, 'a bad id is no main');
  assert.match(js, /Harness của thành viên/);
});

// Every member's harness sent from the web is listed with the packs, newest first, numbered (Châu, 2026-12-18: "mọi người có
// thể tải các bản của mọi người lên chung"): number 1 is the newest of the whole team, whoever sent it.
test('one list of versions: every member\'s upload and the packs, newest first', async () => {
  const js = await readFile(join(ROOT, 'public', 'harness.js'), 'utf8');
  const stamp = (x) => Date.parse(String(x || '').replace(' ', 'T')) || 0;
  const body = js.match(/export function versionFeed\(d\) \{([\s\S]*?)\n\}/)[1];
  const isCandidate = (x) => !x.by || x.source === 'bundle';
  const mainPack = (d) => d.harness.find((x) => x.id === d.main) || d.harness[0] || null;
  const feed = new Function('mainPack', 'isCandidate', 'stamp', `return (d) => {${body}}`)(mainPack, isCandidate, stamp);
  const d = { main: 'b', harness: [{ id: 'a', made: '2026-12-15 09:30' }, { id: 'b', by: 'hoc', source: 'bundle', made: '2026-12-16T22:59:00-06:00', changed: '2026-12-16T21:19:19-07:00' }, { id: 'm', by: 'tuan' }],
    uploads: [{ member: 'tuan', at: '2026-12-18T19:00:00Z' }, { member: 'chau', at: '2026-12-18T18:10:16.937Z' }] };
  const f = feed(d);
  assert.deepEqual(f.map((x) => [x.rank, x.kind === 'up' ? x.u.member : x.p.id]), [[1, 'tuan'], [2, 'chau'], [3, 'b'], [4, 'a']], 'a member\'s own pack (by, no bundle) is not a version');
  assert.equal(f[0].href, '/api/harness-zip?member=tuan');
  assert.equal(f[2].main, true);
  assert.deepEqual(feed({ harness: [], uploads: [] }), []);
  assert.match(js, /href="\$\{top\.href\}" download>Tải bản harness mới nhất/, 'the top button downloads number 1');
  const server = await readFile(join(ROOT, 'server.mjs'), 'utf8');
  assert.match(server, /if \(path === '\/api\/harness-zip'\) \{\n\s+const u = url\.searchParams\.get\('member'\)/, 'GET /api/harness-zip sends a member\'s stored zip');
  assert.match(server, /const uploads = USERS\.filter\(\(u\) => recs\[u\]\?\.at\)/, '/api/dist lists every member\'s upload');
});

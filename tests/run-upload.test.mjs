// Run packages uploaded from a member's machine (Lượt chạy → Bộ chạy bài → bước 5): the server opens the .zip with
// node:zlib, refuses grader/ and artifacts/, checks the task belongs to the uploader's discipline, keeps it under
// .data/runs and lists it with the other runs. Each test boots server.mjs on a temporary data folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';

const ROOT = join(import.meta.dirname, '..');
let port = 5240;

async function boot() {
  const p = ++port; const dir = await mkdtemp(join(tmpdir(), 'ple-upload-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(p), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('server did not start')), 9000);
    child.stdout.on('data', (d) => { if (String(d).includes(`:${p}`)) { clearTimeout(t); ok(); } });
    child.on('exit', (c) => no(new Error(`server exited ${c}`)));
  });
  const req = async (path, body, by = 'chau') => {
    const r = await fetch(`http://localhost:${p}${path}`, body !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, by }) } : {});
    const type = r.headers.get('content-type') || '';
    return { status: r.status, type, json: type.includes('json') ? await r.json() : null, bytes: type.includes('json') ? 0 : (await r.arrayBuffer()).byteLength };
  };
  return { req, dir, stop: async () => { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); } };
}

// A minimal zip writer: deflate (method 8) or stored (method 0), names as given (so a test can use backslashes).
function makeZip(files, method = 8) {
  const locals = []; const centrals = []; let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, 'utf8'); const data = method === 8 ? deflateRawSync(raw) : raw; const nb = Buffer.from(name, 'utf8');
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc32(raw), 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc32(raw), 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nb, data); centrals.push(ch, nb); off += 30 + nb.length + data.length;
  }
  const cd = Buffer.concat(centrals); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length / 2, 8); end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]).toString('base64');
}
const digest = (trace, task) => JSON.stringify({ v: 1, trace, task, started: '2026-12-07 12:00:00', model: 'gemini-4-neon-xhigh', effort: 'high',
  minutes_limit: 359, minutes_used: 3.5, ended: 'answered', notes_pushed: ['general'], tool_calls: 2,
  usage: { input_tokens: 1000, output_tokens: 200, thinking_tokens: 50, cache_read_tokens: 4000, total_tokens: 1250 },
  rounds: [{ n: 0, why: null, status: 'SUCCESS', secs: 210, tools: { mcp_task_shell: 1, mcp_task_read_file: 1 } }],
  flags: [{ key: 'f1', id: 'T2', class: 'cong_cu', sev: 'warn', title: 'Gọi công cụ thiếu tham số', round: 0, step: 3 }],
  timeline: [{ i: 2, round: 0, t: 8, kind: 'lệnh', what: 'mkdir -p /tmp/work', secs: 0.5, state: 'DONE', flags: [] },
    { i: 3, round: 0, t: 12, kind: 'đọc', what: '/tmp/skills/general.md', secs: 1, state: 'DONE', flags: ['T2'] }] });

test('a valid package is stored, listed with its score, readable and downloadable', async () => {
  const { req, dir, stop } = await boot();
  try {
    const zip = makeZip({ 'goi/20261207-120000-task.json': digest('20261207-120000-task', 'lv-cable-sizing'),
      'goi/summary.json': JSON.stringify({ task: 'lv-cable-sizing', score: 0.812, status: 'ok', measured: true, harness: 'agy-harness' }),
      'goi/trace/meta.json': '{}' });
    const up = await req('/api/run-upload', { name: 'goi.zip', data: zip }, 'chau');
    assert.equal(up.status, 200, JSON.stringify(up.json));
    assert.deepEqual([up.json.trace, up.json.steps, up.json.flags, up.json.score], ['20261207-120000-task', 2, 1, 0.812]);
    assert.deepEqual((await readdir(join(dir, 'runs'))).sort(), ['20261207-120000-task.json', '20261207-120000-task.zip']);
    const st = (await req('/api/state')).json;
    const r = st.runs.find((x) => x.trace === '20261207-120000-task');
    assert.ok(r, 'uploaded run is listed');
    assert.equal(r.uploaded.by, 'chau'); assert.equal(r.score, 0.812); assert.equal(r.valid, true); assert.equal(r.tokens, 1250); assert.equal(r.steps, 2);
    const one = await req('/api/run/20261207-120000-task');
    assert.equal(one.status, 200); assert.equal(one.json.score.score, 0.812); assert.equal(one.json.run.upload.by, 'chau');
    const z = await req('/api/run-zip/20261207-120000-task');
    assert.equal(z.status, 200); assert.equal(z.type, 'application/zip'); assert.ok(z.bytes > 100);
    assert.ok(st.state.activity.some((a) => a.what.includes('20261207-120000-task')), 'upload is in the activity log');
  } finally { await stop(); }
});

test('backslash names (PowerShell Compress-Archive) and stored entries are read', async () => {
  const { req, stop } = await boot();
  try {
    const zip = makeZip({ 'goi\\20261207-130000-task.json': digest('20261207-130000-task', 'roof-deck-design') }, 0);
    const up = await req('/api/run-upload', { name: 'goi.zip', data: zip }, 'tuan');
    assert.equal(up.status, 200, JSON.stringify(up.json));
    assert.equal(up.json.score, null);
  } finally { await stop(); }
});

test('grader/ or artifacts/ in the package is refused, and nothing is stored', async () => {
  const { req, dir, stop } = await boot();
  try {
    for (const bad of ['goi/grader/result.json', 'artifacts/manifest.json', 'goi\\grader\\x.txt']) {
      const zip = makeZip({ 'goi/d.json': digest('20261207-140000-task', 'lv-cable-sizing'), [bad]: 'x' });
      const up = await req('/api/run-upload', { name: 'goi.zip', data: zip }, 'chau');
      assert.equal(up.status, 422, bad);
      assert.match(up.json.error, /grader\/ hay artifacts\//);
    }
    assert.deepEqual(await readdir(join(dir, 'runs')).catch(() => []), []);
  } finally { await stop(); }
});

test('engineers upload only their own discipline; duplicates and broken packages are refused', async () => {
  const { req, stop } = await boot();
  try {
    const elec = makeZip({ 'd.json': digest('20261207-150000-task', 'lv-cable-sizing') });
    const no = await req('/api/run-upload', { name: 'a.zip', data: elec }, 'tuan');
    assert.equal(no.status, 403); assert.match(no.json.error, /không thuộc ngành/);
    assert.equal((await req('/api/run-upload', { name: 'a.zip', data: elec }, 'hoc')).status, 200, 'Học (infrastructure) may upload any task');
    const dup = await req('/api/run-upload', { name: 'a.zip', data: elec }, 'chau');
    assert.equal(dup.status, 409);
    assert.equal((await req('/api/run-upload', { name: 'x.zip', data: Buffer.from('not a zip').toString('base64') }, 'chau')).status, 422);
    const noDigest = await req('/api/run-upload', { name: 'x.zip', data: makeZip({ 'readme.txt': 'hi' }) }, 'chau');
    assert.equal(noDigest.status, 422); assert.match(noDigest.json.error, /run_digest\.py/);
    const other = makeZip({ 'd.json': digest('20261207-160000-task', 'lv-cable-sizing'), 'summary.json': JSON.stringify({ task: 'roof-deck-design', score: 1 }) });
    assert.equal((await req('/api/run-upload', { name: 'x.zip', data: other }, 'chau')).status, 422, 'summary of another task');
    assert.equal((await req('/api/run-upload', { name: 'x.zip', data: elec }, 'nobody')).status, 400);
  } finally { await stop(); }
});

test('only the uploader or Châu deletes an uploaded run', async () => {
  const { req, dir, stop } = await boot();
  try {
    await req('/api/run-upload', { name: 'a.zip', data: makeZip({ 'd.json': digest('20261207-170000-task', 'roof-deck-design') }) }, 'tuan');
    assert.equal((await req('/api/run-upload-delete', { trace: '20261207-170000-task' }, 'hung')).status, 403);
    assert.equal((await req('/api/run-upload-delete', { trace: '20261207-170000-task' }, 'tuan')).status, 200);
    assert.deepEqual(await readdir(join(dir, 'runs')), []);
    assert.equal((await req('/api/run/20261207-170000-task')).status, 404);
  } finally { await stop(); }
});

test('tasks carry only two facts from the brief: the input count and the deliverable file types', async () => {
  const { req, stop } = await boot();
  try {
    const st = (await req('/api/state')).json;
    assert.ok(st.tasks.length >= 29);
    const allowed = ['id', 'disc', 'grading', 'hasApps', 'inputs', 'outTypes', 'outFrom'];
    const TYPES = new Set(['pdf', 'xlsx', 'xls', 'csv', 'docx', 'doc', 'md', 'txt', 'json', 'png', 'jpg', 'jpeg', 'svg', 'dxf', 'dwg', 'ifc', 'zip', 'py', 'html', 'pptx']);
    for (const t of st.tasks) {
      assert.deepEqual(Object.keys(t).filter((k) => !allowed.includes(k)), [], `${t.id} sends only the allowed fields`);
      assert.equal(typeof t.inputs, 'number');
      assert.ok(t.outTypes.every((e) => TYPES.has(e)), `${t.id} sends file types only`);
      assert.ok(['deliverable', 'instruction', ''].includes(t.outFrom));
    }
    const roof = st.tasks.find((t) => t.id === 'roof-deck-design');
    assert.ok(roof.inputs > 0 && roof.outTypes.includes('dxf'), 'roof-deck-design: a dossier and a DXF deliverable');
  } finally { await stop(); }
});

test('the common run format (ple-run/1) from any harness is read straight away', async () => {
  const { req, stop } = await boot();
  try {
    const run = { format: 'ple-run/1', trace: '20261208-091500-roof-deck-design', task: 'roof-deck-design', date: '2026-12-08', started: '2026-12-08 09:15:00',
      agent: 'Hermes Agent 0.22.2', harness: 'hermes-opus', model: 'gemini-4-neon', effort: 'high', minutes_used: 58.5, ended: 'answered', cost_usd: 12.4, score: 0.512,
      usage: { total_tokens: 900000 },
      timeline: [{ i: 1, t: 5, kind: 'đọc', tool: 'read_file', what: '/filesystem/project__criteria__A.pdf', secs: 1.2, vi: 'Agent mở tài liệu đề A' },
        { i: 2, t: 9, kind: 'lệnh', tool: 'terminal', what: 'python3 calc.py', secs: 3, exit: 1, vi: 'Agent chạy script tính', think: 'Kiểm tải trọng' },
        { i: 3, t: 20, kind: 'chụp màn hình', tool: 'browser', what: 'sheet S-101', secs: 2, vi: 'Agent chụp màn hình bản vẽ' }],
      flags: [{ id: 'X1', class: 'khong-co', title: 'Lệnh lỗi', step: 2 }] };
    const up = await req('/api/run-upload', { name: 'r.zip', data: makeZip({ 'goi/ple-run.json': JSON.stringify(run), 'goi/bao-cao-log.md': '# Báo cáo' }) }, 'tuan');
    assert.equal(up.status, 200, JSON.stringify(up.json));
    assert.equal(up.json.score, 0.512, 'score taken from the format when there is no summary.json');
    const one = (await req('/api/run/20261208-091500-roof-deck-design')).json;
    const r = one.run;
    assert.equal(r.rounds.length, 1, 'a round is made up when the package has none');
    assert.deepEqual(r.notes_pushed, []); assert.deepEqual(r.notebook, {});
    assert.equal(r.timeline[1].state, 'ERROR', 'exit 1 is an error');
    assert.equal(r.timeline[1].vi, 'Agent chạy script tính'); assert.equal(r.timeline[1].think, 'Kiểm tải trọng');
    assert.deepEqual(r.timeline[0].flags, []);
    assert.equal(r.flags[0].class, 'cong_cu', 'unknown flag class falls back to a known one'); assert.ok(r.flags[0].key);
    assert.equal(r.agent, 'Hermes Agent 0.22.2'); assert.equal(r.cost_usd, 12.4);
    const listed = (await req('/api/state')).json.runs.find((x) => x.trace === '20261208-091500-roof-deck-design');
    assert.equal(listed.score, 0.512); assert.equal(listed.rounds, 1);
  } finally { await stop(); }
});

// Run packages uploaded from a member's machine (the drop zone of Bảng điểm, and step 4 of a task's run kit): the server
// opens the .zip with node:zlib, refuses grader/, artifacts/, key files and runs of any harness but Hermes (Châu,
// 2026-12-16), keeps it under .data/runs, lists it with the other runs and counts its score. Any member may upload a run
// of any dev task. Each test boots server.mjs on a temporary data folder.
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
const digest = (trace, task, harness = 'hermes-harness') => JSON.stringify({ v: 1, trace, task, harness, started: '2026-12-07 12:00:00', model: 'gemini-4-neon-xhigh', effort: 'high',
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
      'goi/summary.json': JSON.stringify({ task: 'lv-cable-sizing', score: 0.812, status: 'ok', measured: true, harness: 'hermes-harness' }),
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

test('any member uploads a run of any discipline; duplicates and broken packages are refused', async () => {
  const { req, stop } = await boot();
  try {
    const elec = makeZip({ 'd.json': digest('20261207-150000-task', 'lv-cable-sizing') });
    // Tuấn keeps Xây dựng and Kết cấu: an electrical task is still his to upload (members upload each other's results).
    const tuan = await req('/api/run-upload', { name: 'a.zip', data: elec }, 'tuan');
    assert.equal(tuan.status, 200, JSON.stringify(tuan.json));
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

test('only Hermes runs are taken: another harness, or none named, is refused and nothing is stored', async () => {
  const { req, dir, stop } = await boot();
  try {
    const cases = [
      ['plan route in summary.json', { 'd.json': digest('20261207-180000-task', 'lv-cable-sizing'), 'summary.json': JSON.stringify({ task: 'lv-cable-sizing', score: 0.7, harness: 'agy-v3' }) }, /agy-v3/],
      ['agy in the run file, no summary', { 'd.json': digest('20261207-180100-task', 'lv-cable-sizing', 'agy-harness') }, /agy-harness/],
      ['no harness anywhere', { 'd.json': digest('20261207-180200-task', 'lv-cable-sizing', '') }, /không ghi harness/],
      ['summary.json wins over the run file', { 'd.json': digest('20261207-180300-task', 'lv-cable-sizing'), 'summary.json': JSON.stringify({ task: 'lv-cable-sizing', score: 0.7, harness: 'agy-local-x' }) }, /agy-local-x/],
    ];
    for (const [what, files, says] of cases) {
      const up = await req('/api/run-upload', { name: 'a.zip', data: makeZip(files) }, 'chau');
      assert.equal(up.status, 422, what);
      assert.match(up.json.error, /chỉ nhận lượt chạy bằng harness Hermes/, what);
      assert.match(up.json.error, says, what);
    }
    assert.deepEqual(await readdir(join(dir, 'runs')).catch(() => []), []);
    // Key files are refused like a posted tool's.
    const env = await req('/api/run-upload', { name: 'a.zip', data: makeZip({ 'd.json': digest('20261207-180400-task', 'lv-cable-sizing'), 'local.env': 'X=1' }) }, 'chau');
    assert.equal(env.status, 422); assert.match(env.json.error, /local\.env/);
  } finally { await stop(); }
});

test('the scoreboard fields of the common format survive when they are numbers ≥ 0, and bad values are dropped', async () => {
  const { req, stop } = await boot();
  try {
    const base = { format: 'ple-run/1', task: 'roof-deck-design', harness: 'hermes-lean', model: 'gemini-4-neon', ended: 'answered',
      timeline: [{ i: 1, t: 1, kind: 'đọc', what: 'a', secs: 1 }, { i: 2, t: 2, kind: 'lệnh', what: 'b', secs: 1 }] };
    const good = { ...base, trace: '20261209-100000-roof-deck-design', started: '2026-12-09 10:00:00', route: 'api', model_calls: 41, tool_calls: 117, cost_usd: 10.5, minutes_used: 64.5, final_message: 'Xong.' };
    assert.equal((await req('/api/run-upload', { name: 'g.zip', data: makeZip({ 'g.json': JSON.stringify(good) }) }, 'hung')).status, 200);
    const g = (await req('/api/run/20261209-100000-roof-deck-design')).json.run;
    assert.deepEqual([g.route, g.model_calls, g.tool_calls, g.cost_usd, g.minutes_used, g.harness], ['api', 41, 117, 10.5, 64.5, 'hermes-lean']);
    const bad = { ...base, trace: '20261209-110000-roof-deck-design', started: '2026-12-09 11:00:00', route: 'plan', model_calls: 'many', tool_calls: -3, cost_usd: '12', minutes_used: null, score: 'high' };
    assert.equal((await req('/api/run-upload', { name: 'b.zip', data: makeZip({ 'b.json': JSON.stringify(bad) }) }, 'hung')).status, 200);
    const b = (await req('/api/run/20261209-110000-roof-deck-design')).json.run;
    for (const k of ['route', 'model_calls', 'cost_usd', 'minutes_used', 'score']) assert.equal(Object.hasOwn(b, k), false, `${k} is dropped`);
    assert.equal(b.tool_calls, 2, 'a bad tool count falls back to the steps of the timeline');
    // The state line the scoreboard reads carries the same facts, null when the package had none.
    const runs = (await req('/api/state')).json.runs;
    const lg = runs.find((x) => x.trace === good.trace); const lb = runs.find((x) => x.trace === bad.trace);
    assert.deepEqual([lg.harness, lg.uploaded.route, lg.uploaded.model_calls, lg.uploaded.tool_calls, lg.uploaded.cost_usd, lg.uploaded.final_chars, lg.minutes], ['hermes-lean', 'api', 41, 117, 10.5, 5, 64.5]);
    assert.deepEqual([lb.uploaded.route, lb.uploaded.model_calls, lb.uploaded.cost_usd, lb.uploaded.final_chars], ['', null, null, null]);
  } finally { await stop(); }
});

test('an uploaded measured Hermes run is a score of its task under its harness; unmeasured or unscored ones do not count', async () => {
  const { req, stop } = await boot();
  try {
    const pack = (trace, started, sm) => makeZip({ [`${trace}.json`]: JSON.stringify({ format: 'ple-run/1', trace, task: 'roof-deck-design', started, harness: 'hermes-web-test', model: 'gemini-4-neon',
      timeline: [{ i: 1, t: 1, kind: 'đọc', what: 'a', secs: 1 }] }), 'summary.json': JSON.stringify({ task: 'roof-deck-design', harness: 'hermes-web-test', ...sm }) });
    assert.equal((await req('/api/run-upload', { name: 'a.zip', data: pack('20261210-080000-roof-deck-design', '2026-12-10 08:00:00', { score: 0.64, measured: true, status: 'ok', date: '2026-12-10 08:00', judge: 'claude-opus-5-5', seconds: 3600 }) }, 'tuan')).status, 200);
    assert.equal((await req('/api/run-upload', { name: 'b.zip', data: pack('20261210-090000-roof-deck-design', '2026-12-10 09:00:00', { score: 0, measured: false, status: 'quota' }) }, 'tuan')).status, 200);
    assert.equal((await req('/api/run-upload', { name: 'c.zip', data: pack('20261210-100000-roof-deck-design', '2026-12-10 10:00:00', { status: 'ok' }) }, 'tuan')).status, 200);
    const st = (await req('/api/state')).json;
    const mine = st.scores.filter((s) => s.harness === 'hermes-web-test');
    assert.deepEqual(mine.map((s) => [s.run, s.score, s.valid]), [['20261210-090000-roof-deck-design', 0, false], ['20261210-080000-roof-deck-design', 0.64, true]]);
    const ok = mine[1];
    assert.deepEqual([ok.task, ok.date, ok.judge, ok.minutes, ok.uploaded], ['roof-deck-design', '2026-12-10 08:00', 'claude-opus-5-5', 60, 'tuan']);
    // Deleting the upload takes its score away at once.
    assert.equal((await req('/api/run-upload-delete', { trace: '20261210-080000-roof-deck-design' }, 'tuan')).status, 200);
    assert.ok(!(await req('/api/state')).json.scores.some((s) => s.run === '20261210-080000-roof-deck-design'));
  } finally { await stop(); }
});

test('an upload of a run results/ already has is not counted twice', async () => {
  const { req, stop } = await boot();
  try {
    const before = (await req('/api/state')).json.scores;
    const real = before.find((s) => /hermes/i.test(s.harness || '') && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(String(s.date)));
    if (!real) return; // the parent project has no Hermes summary on this machine: nothing to compare against
    const stamp = String(real.date).slice(0, 16);
    const trace = `${stamp.replace(/[-: ]/g, '').replace(/^(\d{8})(\d{4})$/, '$1-$200')}-${real.task}`.slice(0, 80);
    const run = { format: 'ple-run/1', trace, task: real.task, started: `${stamp}:00`, harness: real.harness, timeline: [{ i: 1, t: 1, kind: 'đọc', what: 'a', secs: 1 }] };
    const up = await req('/api/run-upload', { name: 'd.zip', data: makeZip({ 'r.json': JSON.stringify(run), 'summary.json': JSON.stringify({ task: real.task, harness: real.harness, score: real.score, measured: true, date: stamp }) }) }, 'chau');
    assert.equal(up.status, 200, JSON.stringify(up.json));
    const after = (await req('/api/state')).json.scores;
    assert.equal(after.length, before.length, 'the same run is one score');
  } finally { await stop(); }
});

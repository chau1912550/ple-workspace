// Bảng điểm (#/bang-diem): the team's run metrics (lib/backend.mjs metrics(), GET /api/metrics) and the public
// leaderboard copy (public/leaderboard.json, made by tools/pull-leaderboard.mjs).
// The backends are tested on a temporary project folder and on a small mock of the Upstash REST API; the server runs on
// a temporary PLE_DATA_DIR. Nothing here touches .data/ or a real store.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileBackend, redisBackend, runMetrics } from '../lib/backend.mjs';
import { newAccount } from '../lib/auth.mjs';
import { isHermes, sameRun, mergeRuns, groupRuns, discCounts, milestones, defaultPair, pickScore, compareSentence } from '../public/teamruns.js';

const ROOT = join(import.meta.dirname, '..');
const RUN_KEYS = ['task', 'run', 'harness', 'route', 'model', 'effort', 'started', 'status', 'minutes', 'model_min', 'model_calls', 'tool_calls',
  'prompt_mtok', 'cache_share', 'out_ktok', 'think_ktok', 'usd', 'final_chars', 'score', 'usd_is_estimate'].sort();
// What the hackathon project writes (the shape agreed for results/_compare/run-metrics.json), plus things that must not
// get through: an unknown field, text where a number belongs, an over-long name, a row that is not an object.
const SAMPLE = {
  updated: '2026-12-08 23:50', price: { input: 3.0, cache: 0.15, output: 15.0 },
  runs: [
    { task: 'older-task', run: 'run-01__20261207-0915__hermes-harness__gemini-4-neon-xhigh', harness: 'hermes-harness', route: 'api', model: 'gemini-4-neon', effort: 'xhigh',
      started: '2026-12-07 09:15', status: 'done', minutes: 88, model_min: 80.5, model_calls: 120, tool_calls: 310, prompt_mtok: 31.4, cache_share: 0.42, out_ktok: 210,
      think_ktok: 99.5, usd: 22.4, usd_is_estimate: false, final_chars: 12345, score: 0.41, grader_notes: 'must not pass', artifacts: ['x'] },
    { task: 'fire-test-validation-memo', run: 'run-07__20261208-2001__agy-harness__gemini-4-neon-xhigh', harness: 'agy-harness', route: 'plan', model: 'gemini-4-neon', effort: 'xhigh',
      started: '2026-12-08 20:01', status: 'done', minutes: 67.1, model_min: 63.3, model_calls: 48, tool_calls: 139, prompt_mtok: 12.07, cache_share: 0.844, out_ktok: 150.9,
      think_ktok: 71.2, usd: 10.52, usd_is_estimate: true, final_chars: 8016, score: 0.635 },
    { task: 'x'.repeat(500), run: 'run-09', started: '2026-12-08 22:10', status: 'running', minutes: '12', usd: null, score: Number.NaN, usd_is_estimate: 'yes' },
    null, 'not a run',
  ],
};
async function tmpProject(text) {
  const project = await mkdtemp(join(tmpdir(), 'ple-ws-metrics-'));
  if (text !== undefined) {
    await mkdir(join(project, 'results', '_compare'), { recursive: true });
    await writeFile(join(project, 'results', '_compare', 'run-metrics.json'), text);
  }
  return { be: fileBackend({ project, data: join(project, 'data') }), drop: () => rm(project, { recursive: true, force: true }) };
}

test('metrics(): no run-metrics.json in the project is an empty list, not an error', async () => {
  const { be, drop } = await tmpProject();
  try {
    assert.deepEqual(await be.metrics(), { updated: null, price: null, runs: [] });
  } finally { await drop(); }
});

test('metrics(): known fields only, numbers or null, text capped, newest run first', async () => {
  // A leading byte-order mark (a file saved by a Windows tool) must not break the read.
  const { be, drop } = await tmpProject(String.fromCharCode(0xFEFF) + JSON.stringify(SAMPLE));
  try {
    const m = await be.metrics();
    assert.equal(m.updated, '2026-12-08 23:50');
    assert.deepEqual(m.price, { input: 3, cache: 0.15, output: 15 });
    assert.deepEqual(m.runs.map((r) => r.started), ['2026-12-08 22:10', '2026-12-08 20:01', '2026-12-07 09:15']);
    for (const r of m.runs) assert.deepEqual(Object.keys(r).sort(), RUN_KEYS);
    const [running, memo, older] = m.runs;
    assert.equal(memo.task, 'fire-test-validation-memo');
    assert.deepEqual([memo.route, memo.minutes, memo.model_min, memo.cache_share, memo.usd, memo.usd_is_estimate, memo.final_chars, memo.score],
      ['plan', 67.1, 63.3, 0.844, 10.52, true, 8016, 0.635]);
    assert.equal(older.grader_notes, undefined);
    assert.equal(older.artifacts, undefined);
    assert.equal(running.task.length, 120);
    assert.deepEqual([running.minutes, running.usd, running.score, running.usd_is_estimate, running.harness], [null, null, null, false, '']);
  } finally { await drop(); }
});

test('metrics(): a file that does not parse is reported, never shown as "no runs"', async () => {
  const { be, drop } = await tmpProject('{"updated": "2026-12-08 23:50", "runs": [');
  try {
    await assert.rejects(() => be.metrics(), (e) => e.code === 503 && /run-metrics\.json/.test(e.message));
  } finally { await drop(); }
});

test('runMetrics(): anything that is not the agreed shape becomes the empty default', () => {
  for (const bad of [undefined, null, 'text', 42, [], { runs: 'none' }, { runs: null }]) assert.deepEqual(runMetrics(bad), { updated: null, price: null, runs: [] });
});

// ---------- the web: the same data through the store, behind the login ----------
// The Upstash commands lib/backend.mjs and lib/auth.mjs use on this path.
function mockUpstash(token) {
  const kv = new Map();
  const run = ([c, ...a]) => {
    switch (String(c).toUpperCase()) {
      case 'GET': return kv.has(a[0]) ? kv.get(a[0]) : null;
      case 'SET': if (a.slice(2).map((x) => String(x).toUpperCase()).includes('NX') && kv.has(a[0])) return null; kv.set(a[0], String(a[1])); return 'OK';
      case 'DEL': return a.filter((k) => kv.delete(k)).length;
      case 'EXPIRE': return kv.has(a[0]) ? 1 : 0;
      case 'INCR': { const v = Number(kv.get(a[0]) || 0) + 1; kv.set(a[0], String(v)); return v; }
      default: throw new Error(`mock: unknown command ${c}`);
    }
  };
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.headers.authorization !== `Bearer ${token}`) return send(401, { error: 'Unauthorized' });
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      return send(200, req.url === '/pipeline' ? body.map((c) => ({ result: run(c) })) : { result: run(body) });
    } catch (e) { return send(400, { error: e.message }); }
  });
  return server;
}
async function startServer(port, env) {
  const dir = await mkdtemp(join(tmpdir(), 'ple-ws-board-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, ...env, PORT: String(port), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server start timeout')), 9000);
    child.stdout.on('data', (d) => { if (String(d).includes(`http://localhost:${port}`)) { clearTimeout(t); resolve(); } });
    child.stderr.on('data', (d) => process.stderr.write(d));
    child.on('exit', (code) => { clearTimeout(t); reject(new Error(`server exited ${code}`)); });
  });
  return async () => { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); };
}

test('the web: metrics come from the source bundle, an older bundle has none, and /api/metrics needs a login', async () => {
  const token = 'mock-token-board';
  const mock = mockUpstash(token);
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  const creds = { url: `http://127.0.0.1:${mock.address().port}`, token };
  const web = redisBackend(creds);
  let stop = async () => {};
  try {
    // A bundle pushed before this page existed: no "metrics" key.
    await web.putBig('plews:src', Buffer.from(JSON.stringify({ at: 'old', skills: {} }), 'utf8'));
    assert.deepEqual(await web.metrics(), { updated: null, price: null, runs: [] });
    // The bundle as tools/sync-vercel.mjs builds it now: metrics is what the file backend read.
    const { be, drop } = await tmpProject(JSON.stringify(SAMPLE));
    const metrics = await be.metrics();
    await drop();
    await web.putBig('plews:src', Buffer.from(JSON.stringify({ at: 'new', skills: {}, metrics }), 'utf8'));
    assert.deepEqual(await web.metrics(), metrics);

    const { temp, rec } = await newAccount();
    await web.kv.set('plews:users', { chau: { ...rec, mustChange: false } });
    const env = { KV_REST_API_URL: creds.url, KV_REST_API_TOKEN: token, VERCEL: '' };
    stop = await startServer(5401, env);
    const anon = await fetch('http://localhost:5401/api/metrics');
    assert.equal(anon.status, 401);
    assert.equal((await anon.json()).login, true);
    const login = await fetch('http://localhost:5401/api/auth', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'ple' },
      body: JSON.stringify({ action: 'login', user: 'chau', password: temp }) });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const r = await fetch('http://localhost:5401/api/metrics', { headers: { cookie } });
    assert.equal(r.status, 200);
    // The page gets Hermes runs only (server.mjs, isHermesHarness): runs of another harness never leave the server.
    assert.deepEqual(await r.json(), { ...metrics, runs: metrics.runs.filter((x) => /hermes/i.test(x.harness)) });
  } finally { await stop(); mock.close(); }
});

// ---------- the machine: the route and the static files of the page ----------
test('GET /api/metrics on the machine: updated, price, runs with the agreed fields; the page files are served', async () => {
  const stop = await startServer(5402, {});
  try {
    const r = await fetch('http://localhost:5402/api/metrics');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /application\/json/);
    const m = await r.json();
    assert.deepEqual(Object.keys(m).sort(), ['price', 'runs', 'updated']);
    assert.ok(m.updated === null || typeof m.updated === 'string');
    assert.ok(Array.isArray(m.runs));
    // The project may or may not have written run-metrics.json yet: whatever is there has exactly the agreed fields.
    for (const run of m.runs) {
      assert.deepEqual(Object.keys(run).sort(), RUN_KEYS);
      for (const k of ['minutes', 'cache_share', 'usd', 'score']) assert.ok(run[k] === null || Number.isFinite(run[k]), `${k} is a number or null`);
    }
    assert.deepEqual(m.runs.map((x) => x.started), m.runs.map((x) => x.started).sort().reverse());

    const lb = await fetch('http://localhost:5402/leaderboard.json');
    assert.equal(lb.status, 200);
    assert.match(lb.headers.get('content-type'), /application\/json/);
    assert.deepEqual(Object.keys((await lb.json()).sets).sort(), ['all', 'dev', 'test']);
    const js = await fetch('http://localhost:5402/scoreboard.js');
    assert.equal(js.status, 200);
    assert.match(js.headers.get('content-type'), /javascript/);
    // The page is wired into the shell: route, nav and command palette.
    const ws = await (await fetch('http://localhost:5402/ws.js')).text();
    // Since the 4-stage nav (2026-12-10) the page also holds "So sánh phiên bản" as a tab, chosen by its query.
    assert.match(ws, /\['bang-diem', 'Bảng điểm & So sánh'\]/);
    assert.match(ws, /'bang-diem': \(\) => viewScoreboard\(query\)/);
    assert.match(ws, /href: '#\/bang-diem'/);
    // No other json is served from the root: uploaded files and the state stay behind /api.
    assert.equal((await fetch('http://localhost:5402/config.json')).status, 404);
    assert.equal((await fetch('http://localhost:5402/state.json')).status, 404);
  } finally { await stop(); }
});

test('public/leaderboard.json: parses, has the three sets, and every table has the team\'s model on hermes and agy', async () => {
  const text = await readFile(join(ROOT, 'public', 'leaderboard.json'), 'utf8');
  const lb = JSON.parse(text);
  assert.ok(!/\n/.test(text.trim()), 'minified: one line');
  assert.match(lb.source, /^https:\/\/ple-bench\.com\//);
  assert.match(lb.fetched, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.deepEqual(Object.keys(lb.sets).sort(), ['all', 'dev', 'test']);
  assert.deepEqual([lb.sets.dev.domains.overall.tasks, lb.sets.test.domains.overall.tasks, lb.sets.all.domains.overall.tasks], [29, 56, 85]);
  for (const [name, set] of Object.entries(lb.sets)) {
    assert.match(set.url, /^https:\/\/ple-bench\.com\/leaderboard/, `${name}: source link`);
    assert.ok(Array.isArray(set.harnesses) && set.harnesses.includes('hermes') && set.harnesses.includes('agy'), `${name}: harness columns`);
    assert.deepEqual(Object.keys(set.domains).sort(), ['civil', 'electrical', 'mechanical', 'overall', 'structural'], `${name}: disciplines`);
    for (const [d, dom] of Object.entries(set.domains)) {
      assert.ok(Number.isInteger(dom.tasks) && dom.tasks > 0, `${name}/${d}: task count`);
      assert.ok(Array.isArray(dom.rows) && dom.rows.length > 0, `${name}/${d}: rows`);
      const neon = dom.rows.find((r) => r.model === 'Gemini 4 Neon');
      assert.ok(neon, `${name}/${d}: Gemini 4 Neon row`);
      for (const h of ['hermes', 'agy']) {
        assert.ok(Number.isFinite(neon.cells[h]?.score) && neon.cells[h].score >= 0 && neon.cells[h].score <= 1, `${name}/${d}: ${h} score`);
        for (const k of ['cost', 'min']) assert.ok(neon.cells[h][k] === null || Number.isFinite(neon.cells[h][k]), `${name}/${d}: ${h} ${k} is a number or null`);
      }
    }
  }
});

// ---------- the team's runs: Hermes only, two sources merged, one block per task (public/teamruns.js, no DOM) ----------
const M = (o) => ({ task: 'task-a', run: 'run-01__x', harness: 'hermes-harness', route: 'api', model: 'gemini-4-neon', effort: 'xhigh', started: '2026-12-09 12:09', status: 'done',
  minutes: 60, model_min: null, model_calls: 40, tool_calls: 100, prompt_mtok: 10, cache_share: 0.8, out_ktok: 1, think_ktok: 1, usd: 10, final_chars: 100, score: 0.5, usd_is_estimate: false, ...o });
const U = (o, up = {}) => ({ trace: '20261210-080000-task-a', task: 'task-a', started: '2026-12-10 08:00:00', model: 'gemini-4-neon', effort: 'high', minutes: 30, steps: 12, score: 0.7, valid: true,
  harness: 'hermes-lean', ...o, uploaded: { by: 'tuan', at: '2026-12-16T09:00:00Z', harness: 'hermes-lean', route: 'api', model_calls: 9, tool_calls: 12, cost_usd: 1.5, measured: true, final_chars: 50, ...up } });
const TASKS = [{ id: 'task-a', disc: 'E' }, { id: 'task-b', disc: 'M' }, { id: 'task-c', disc: 'E' }];

test('the site keeps Hermes runs only: one rule on the harness name', () => {
  for (const x of ['hermes-harness', 'hermes-lean', 'Hermes-opus', 'hermes-web-test']) assert.ok(isHermes(x), x);
  for (const x of ['agy-v3', 'agy-harness', 'agy-local-neon', 'agy', '', null, undefined]) assert.ok(!isHermes(x), String(x));
  const rows = mergeRuns([M({ harness: 'agy-v3', route: 'plan' }), M({ run: 'run-02', started: '2026-12-08 10:00' })], [U({}, {}), U({ trace: 't-agy', harness: '', started: '2026-12-11 08:00:00' }, { harness: 'agy-harness' })]);
  assert.deepEqual(rows.map((r) => [r.run, r.src]), [['20261210-080000-task-a', 'upload'], ['run-02', 'metrics']]);
  assert.ok(rows.every((r) => isHermes(r.harness)));
});

test('a run in both sources is listed once, keeps the metrics numbers, gains what only the package had and its uploader', () => {
  // Same task, started two minutes apart: the same run.
  const both = mergeRuns([M({ model_calls: null, final_chars: null })], [U({ started: '2026-12-09 12:11:30', trace: 'tr-1' }, { model_calls: 41 })]);
  assert.equal(both.length, 1);
  const [r] = both;
  assert.deepEqual([r.src, r.usd, r.minutes, r.model_calls, r.final_chars, r.upload.by, r.trace], ['both', 10, 60, 41, 50, 'tuan', 'tr-1']);
  // The same trace named by both is the same run whatever the times say.
  assert.equal(mergeRuns([M({ run: 'tr-2', started: '' })], [U({ trace: 'tr-2', started: '2026-12-01 01:00:00' })]).length, 1);
  // Another task, or ten minutes apart: two runs.
  assert.equal(mergeRuns([M()], [U({ task: 'task-b', started: '2026-12-09 12:09:00' })]).length, 2);
  assert.equal(mergeRuns([M()], [U({ started: '2026-12-09 12:19:00' })]).length, 2);
  assert.ok(!sameRun({ task: 'task-a', started: 'chưa rõ' }, { task: 'task-a', started: 'chưa rõ' }), 'no time and no trace is not a match');
  // An uploaded run has the metrics shape, a missing number is null (the page shows a dash that says so).
  const [u] = mergeRuns([], [U({}, { model_calls: undefined, cost_usd: null })]);
  assert.deepEqual([u.route, u.model_calls, u.tool_calls, u.usd, u.prompt_mtok, u.cache_share, u.score, u.upload.trace], ['api', null, 12, null, null, null, 0.7, '20261210-080000-task-a']);
});

test('runs are grouped by task, newest first, filtered by discipline and task name', () => {
  const rows = mergeRuns([M({ run: 'a1', started: '2026-12-09 12:09', score: 0.5 }), M({ run: 'b1', task: 'task-b', started: '2026-12-12 09:00', score: 0.2 }),
    M({ run: 'c1', task: 'task-c', started: '2026-12-01 09:00', score: null })],
  [U({ started: '2026-12-10 08:00:00', score: 0.9 }, { measured: false }), U({ trace: 'a3', started: '2026-12-11 08:00:00', score: 0.6 })]);
  const g = groupRuns(rows, TASKS);
  assert.deepEqual(g.map((x) => [x.task, x.disc, x.n]), [['task-b', 'M', 1], ['task-a', 'E', 3], ['task-c', 'E', 1]]);
  assert.deepEqual(g[1].runs.map((r) => r.run), ['a3', '20261210-080000-task-a', 'a1'], 'newest first in a block');
  assert.equal(g[1].best, 0.6, 'a score the package marks unmeasured is not the best');
  assert.equal(g[2].best, null);
  assert.deepEqual(groupRuns(rows, TASKS, { disc: 'E' }).map((x) => x.task), ['task-a', 'task-c']);
  assert.deepEqual(groupRuns(rows, TASKS, { q: ' TASK-C ' }).map((x) => x.task), ['task-c']);
  assert.deepEqual(groupRuns(rows, TASKS, { disc: 'M', q: 'zz' }).map((x) => x.task), []);
  assert.deepEqual(groupRuns(rows, TASKS, { disc: 'M', q: 'B' }).map((x) => x.task), ['task-b']);
  assert.deepEqual(discCounts(rows, TASKS), { all: 3, E: 2, M: 1, C: 0, S: 0 });
});

test('So sánh phiên bản offers Hermes milestones only and says the result in one sentence', () => {
  const sc = [
    { task: 'task-a', harness: 'hermes-harness', date: '2026-12-09 10:00', score: 0.5, valid: true, judge: 'j' },
    { task: 'task-b', harness: 'hermes-harness', date: '2026-12-09 11:00', score: 0.4, valid: true, judge: 'j' },
    { task: 'task-a', harness: 'hermes-lean', date: '2026-12-14 10:00', score: 0.7, valid: true, judge: 'j' },
    { task: 'task-b', harness: 'hermes-lean', date: '2026-12-14 11:00', score: 0.3, status: 'harness: crash', valid: true, judge: 'j' },
    { task: 'task-a', harness: 'agy-v3', date: '2026-12-15 10:00', score: 0.9, valid: true, judge: 'j' },
    { task: 'task-c', harness: 'hermes-new', date: '2026-12-16 10:00', score: 0.9, valid: false, judge: 'j' },
  ].sort((a, b) => b.date.localeCompare(a.date));
  const ms = milestones(sc);
  assert.deepEqual(ms.map((m) => m.key), ['hermes-lean', 'hermes-harness'], 'no plan-route label, no label without a measured run');
  assert.deepEqual(defaultPair(ms), { left: 'hermes-harness', right: 'hermes-lean' });
  const rows = TASKS.map((t) => ({ disc: t.disc, L: pickScore(sc, t.id, 'hermes-harness', 'latest', false), R: pickScore(sc, t.id, 'hermes-lean', 'latest', false) }));
  assert.equal(compareSentence(rows, { E: 'Điện', M: 'Cơ khí' }), 'Trung bình 2 bài có cả hai mốc: 0,450 → 0,500 (+0,050) · tăng 1 · tụt 1 · giữ 0 · Điện 1 bài +0,200 · Cơ khí 1 bài −0,100');
  assert.equal(compareSentence(rows.filter((r) => r.disc === 'E'), { E: 'Điện' }, false), 'Trung bình 1 bài có cả hai mốc: 0,500 → 0,700 (+0,200) · tăng 1 · tụt 0 · giữ 0');
  assert.equal(pickScore(sc, 'task-b', 'hermes-lean', 'latest', true), null, 'a harness crash can be left out');
  assert.match(compareSentence([{ disc: 'E', L: null, R: { score: 1 } }]), /Chưa có bài nào/);
});

test('the upload prompt asks for one Hermes run in the common format, keeps the rules, names no task and holds no key', async () => {
  // scoreboard.js needs a page to load, so the prompt is read from the source and the shared schema put in its place.
  const board = await readFile(join(ROOT, 'public', 'scoreboard.js'), 'utf8');
  const runs = await readFile(join(ROOT, 'public', 'runs.js'), 'utf8');
  const schema = runs.split('export const RUN_SCHEMA = `')[1].split('`;')[0];
  const body = board.split('export const RUN_PACK_PROMPT = `')[1].split('`;')[0];
  assert.equal(body.split('${').length - 1, 1, 'the only placeholder is the shared schema');
  assert.ok(body.includes('${RUN_SCHEMA}'));
  assert.match(board, /import \{ RUN_SCHEMA \} from '\.\/runs\.js'/, 'the schema is imported, not copied');
  const prompt = body.replace('${RUN_SCHEMA}', schema).replace(/\\\\/g, '\\');
  for (const field of ['"format": "ple-run/1"', '"route": "api"', '"model_calls"', '"tool_calls"', '"minutes_used"', '"cost_usd"']) assert.ok(prompt.includes(field), field);
  for (const rule of [/harness Hermes/, /agy/, /Không chạy bài mới, không gọi model, không gọi API trả tiền/, /grader\/, artifacts\//, /\.env/, /khóa hay token/, /3 MB/,
    /summary\.json/, /task, score, status, measured, date, model, harness, judge, seconds/, /skills\//, /<trace>\.json/, /MỘT lượt/]) assert.match(prompt, rule);
  const stop = await startServer(5403, {});
  let tasks;
  try { tasks = (await (await fetch('http://localhost:5403/api/state')).json()).tasks.map((x) => x.id); } finally { await stop(); }
  assert.ok(tasks.length >= 29);
  for (const id of tasks) assert.ok(!prompt.includes(id), `the prompt names task ${id}`);
  assert.doesNotMatch(prompt, /AIza|sk-[A-Za-z0-9]{8}|ya29\.|gh[pousr]_[A-Za-z0-9]{10}/, 'no key-shaped text');
});

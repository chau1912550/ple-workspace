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
    assert.deepEqual(await r.json(), metrics);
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

// The web on Vercel: server.mjs with Upstash Redis env runs the login and keeps everything in the store. A mock of the
// Upstash REST API (the commands lib/backend.mjs uses, and its request size limit) stands in for the real store;
// tools/sync-vercel.mjs pushes the project's data and makes the accounts exactly as Châu will run it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { fileBackend } from '../lib/backend.mjs';

const ROOT = join(import.meta.dirname, '..');
// The sync reports as many notes as the parent project has; count them the way tools/sync-vercel.mjs does, so a new
// note in hackathon/skills/ does not break this test.
const CONFIG = JSON.parse(await readFile(join(ROOT, 'config.json'), 'utf8').catch(() => readFile(join(ROOT, 'config.example.json'), 'utf8')));
const NOTES = (await fileBackend({ project: CONFIG.project, digests: CONFIG.digests, data: join(ROOT, '.data') }).skills()).size;
const TOKEN = 'mock-token-' + randomBytes(4).toString('hex');
const MAX_REQUEST = 1024 * 1024; // the mock refuses bigger requests, like a store with a 1 MB request limit

function mockUpstash() {
  const kv = new Map(); const exp = new Map(); const sets = new Map(); let biggest = 0; let conflicts = 0;
  const alive = (k) => { const e = exp.get(k); if (e && e < Date.now()) { kv.delete(k); exp.delete(k); } return kv.has(k); };
  const run = ([c, ...a]) => {
    switch (String(c).toUpperCase()) {
      case 'GET': return alive(a[0]) ? kv.get(a[0]) : null;
      case 'SET': {
        const [k, v, ...o] = a; const up = o.map((x) => String(x).toUpperCase());
        if (up.includes('NX') && alive(k)) return null;
        kv.set(k, String(v)); exp.delete(k);
        const ex = up.indexOf('EX'); if (ex >= 0) exp.set(k, Date.now() + Number(o[ex + 1]) * 1000);
        return 'OK';
      }
      case 'DEL': { let n = 0; for (const k of a) { if (kv.delete(k)) n++; if (sets.delete(k)) n++; exp.delete(k); } return n; }
      case 'EXPIRE': if (!alive(a[0])) return 0; exp.set(a[0], Date.now() + Number(a[1]) * 1000); return 1;
      case 'INCR': { const v = Number(alive(a[0]) ? kv.get(a[0]) : 0) + 1; kv.set(a[0], String(v)); return v; }
      case 'SADD': { const s = sets.get(a[0]) || new Set(); sets.set(a[0], s); let n = 0; for (const x of a.slice(1)) if (!s.has(x)) { s.add(x); n++; } return n; }
      case 'SREM': { const s = sets.get(a[0]); let n = 0; for (const x of a.slice(1)) if (s?.delete(x)) n++; return n; }
      case 'SMEMBERS': return [...(sets.get(a[0]) || [])];
      case 'EVAL': { // only the compare-and-set script of lib/backend.mjs
        const [, , key, want, next] = a; const cur = alive(key) ? kv.get(key) : '';
        if (cur === want) { kv.set(key, next); return 1; }
        conflicts++;
        return 0;
      }
      default: throw new Error(`mock: unknown command ${c}`);
    }
  };
  const server = createServer(async (req, res) => {
    const chunks = []; let n = 0;
    for await (const c of req) { n += c.length; chunks.push(c); }
    biggest = Math.max(biggest, n);
    const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { error: 'Unauthorized' });
    if (n > MAX_REQUEST) return send(413, { error: 'ERR max request size exceeded' });
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    try {
      if (req.url === '/pipeline') return send(200, body.map((c) => ({ result: run(c) })));
      return send(200, { result: run(body) });
    } catch (e) { return send(400, { error: e.message }); }
  });
  return { server, kv, sets, biggest: () => biggest, conflicts: () => conflicts };
}

let port = 5300;
async function boot() {
  const mock = mockUpstash();
  await new Promise((r) => mock.server.listen(0, '127.0.0.1', r));
  const env = { ...process.env, KV_REST_API_URL: `http://127.0.0.1:${mock.server.address().port}`, KV_REST_API_TOKEN: TOKEN };
  delete env.VERCEL;
  const dir = await mkdtemp(join(tmpdir(), 'ple-hosted-'));
  // The sync script, as Châu runs it: the project's data and the five accounts.
  const sync = async (...args) => {
    const c = spawn(process.execPath, ['tools/sync-vercel.mjs', ...args], { cwd: ROOT, env: { ...env, PLE_DATA_DIR: dir } });
    let out = ''; let err = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; });
    const code = await new Promise((r) => c.on('exit', r));
    assert.equal(code, 0, err);
    const temps = Object.fromEntries([...out.matchAll(/^\s+\S+\s+(chau|phuong|hoc|tuan|hung)\s+(\S+)$/gm)].map((m) => [m[1], m[2]]));
    return { out, temps };
  };
  // Two server processes on one store, like two Vercel function instances: their saves really race.
  const children = [];
  const start = async () => {
    const q = ++port;
    const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...env, PORT: String(q), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(child);
    await new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error('server did not start')), 9000);
      child.stdout.on('data', (d) => { if (String(d).includes(`:${q}`)) { clearTimeout(t); ok(); } });
      child.on('exit', (c) => no(new Error(`server exited ${c}`)));
    });
    return q;
  };
  const p = await start();
  const p2 = await start();
  // One browser per person: keeps its cookie like a real one. instance 2 talks to the second server process.
  const browser = (instance = 1) => {
    let cookie = '';
    return async (path, body, { mark = true } = {}) => {
      const headers = { ...(cookie ? { cookie } : {}), ...(mark ? { 'x-requested-with': 'ple' } : {}) };
      const r = await fetch(`http://localhost:${instance === 2 ? p2 : p}${path}`, body !== undefined
        ? { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) } : { headers });
      const set = r.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
      const type = r.headers.get('content-type') || '';
      return { status: r.status, json: type.includes('json') ? await r.json() : null, buf: type.includes('json') ? null : Buffer.from(await r.arrayBuffer()), cookie: set };
    };
  };
  const stop = async () => { for (const c of children) c.kill(); mock.server.close(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); };
  return { sync, browser, mock, stop };
}
// Log in with the temporary password, then set a real one (what every member does the first time).
async function firstLogin(browser, id, temp) {
  const b = browser();
  const l = await b('/api/auth', { action: 'login', user: id, password: temp });
  assert.equal(l.status, 200); assert.equal(l.json.mustChange, true);
  const blocked = await b('/api/state');
  assert.equal(blocked.status, 403); assert.equal(blocked.json.mustChange, true);
  const pw = `matkhau-${id}-2026`;
  const c = await b('/api/auth', { action: 'password', current: temp, next: pw });
  assert.equal(c.status, 200, JSON.stringify(c.json));
  return { b, pw };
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
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length / 2, 8); end.writeUInt16LE(centrals.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

test('the web asks for a login, needs the sync first, and the temporary password must be changed', async () => {
  const w = await boot();
  try {
    const anon = w.browser();
    const s0 = await anon('/api/state');
    assert.equal(s0.status, 401); assert.equal(s0.json.login, true);
    const early = await anon('/api/auth', { action: 'login', user: 'chau', password: 'x' });
    assert.equal(early.status, 503); assert.equal(early.json.setupNeeded, true);
    const { out, temps } = await w.sync();
    assert.match(out, new RegExp(`: ${NOTES} note, 29 đề`));
    assert.deepEqual(Object.keys(temps).sort(), ['chau', 'hoc', 'hung', 'phuong', 'tuan']);
    assert.doesNotMatch(out, new RegExp(TOKEN));
    // A second run keeps the accounts.
    assert.match((await w.sync()).out, /đủ 5 người, không đổi gì/);
    const noMark = await anon('/api/auth', { action: 'login', user: 'chau', password: temps.chau }, { mark: false });
    assert.equal(noMark.status, 403);
    const { b } = await firstLogin(w.browser, 'chau', temps.chau);
    const st = await b('/api/state');
    assert.equal(st.status, 200);
    assert.deepEqual(st.json.host, { hosted: true, me: 'chau' });
    assert.equal(st.json.tasks.length, 29);
    assert.equal(st.json.notes.length, NOTES);
    // Run digests come from the bundle; the page gets those of Hermes runs only (server.mjs, isHermesHarness).
    assert.ok(st.json.runs.every((r) => /hermes/i.test(r.harness || '')), 'Hermes runs only');
    assert.ok(st.json.scores.every((r) => /hermes/i.test(r.harness || '')), 'Hermes scores only');
    const t = st.json.tasks.find((x) => x.id === 'roof-deck-design');
    assert.deepEqual(Object.keys(t).sort(), ['disc', 'grading', 'hasApps', 'id', 'inputs', 'outFrom', 'outTypes']);
    // The cookie is HttpOnly and SameSite.
    const again = await w.browser()('/api/auth', { action: 'login', user: 'chau', password: 'matkhau-chau-2026' });
    assert.match(again.cookie, /HttpOnly; SameSite=Lax/);
    // The run machine button says it works only on the machine.
    const m = await b('/api/machine', {});
    assert.equal(m.json.machine.ok, false); assert.match(m.json.machine.error, /chỉ chạy khi web chạy ở máy/);
  } finally { await w.stop(); }
});

test('wrong passwords lock a name, Châu gives a new temporary password and old cookies stop working', async () => {
  const w = await boot();
  try {
    const { temps } = await w.sync();
    const { b: chau } = await firstLogin(w.browser, 'chau', temps.chau);
    const { b: tuan } = await firstLogin(w.browser, 'tuan', temps.tuan);
    const x = w.browser();
    for (let i = 1; i <= 5; i++) assert.equal((await x('/api/auth', { action: 'login', user: 'hung', password: 'sai-mat-khau' })).status, 401);
    const locked = await x('/api/auth', { action: 'login', user: 'hung', password: temps.hung });
    assert.equal(locked.status, 429);
    assert.equal((await tuan('/api/users', { action: 'reset', id: 'hung' })).status, 403);
    const r = await chau('/api/users', { action: 'reset', id: 'tuan' });
    assert.equal(r.status, 200); assert.match(r.json.tempPassword, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    assert.equal((await tuan('/api/state')).status, 401, 'the old cookie is out');
    const h2 = await chau('/api/users', { action: 'reset', id: 'hung' });
    const hung = w.browser();
    assert.equal((await hung('/api/auth', { action: 'login', user: 'hung', password: h2.json.tempPassword })).status, 200, 'the reset also lifts the lock');
  } finally { await w.stop(); }
});

test('the person is the account, parallel saves all land, files and runs go through the store in chunks', async (t) => {
  const w = await boot();
  try {
    const { temps } = await w.sync();
    const { b: tuan } = await firstLogin(w.browser, 'tuan', temps.tuan);
    const { b: chau } = await firstLogin(w.browser, 'chau', temps.chau);
    // The page sends by: 'chau', the server keeps the account: Tuấn.
    const l = await tuan('/api/lesson', { by: 'chau', lesson: { disc: 'C', topic: 'Thử đăng nhập', khi: 'a', lam: 'b', kiem: 'c' } });
    assert.equal(l.status, 200, JSON.stringify(l.json));
    const st = await chau('/api/state');
    const mine = st.json.state.lessons.find((x) => x.topic === 'Thử đăng nhập');
    assert.equal(mine.by, 'tuan');
    // Twelve saves at once through two server processes on one store: each one lands (compare-and-set, then the step
    // runs again on the fresh state). Without it, one process's save would overwrite the other's.
    const chau2 = w.browser(2);
    assert.equal((await chau2('/api/auth', { action: 'login', user: 'chau', password: 'matkhau-chau-2026' })).status, 200);
    const many = await Promise.all(Array.from({ length: 12 }, (_, i) => [tuan, chau, chau2][i % 3]('/api/lesson', { lesson: { disc: 'C', topic: `Song song ${i}`, khi: 'a', lam: 'b', kiem: 'c' } })));
    assert.deepEqual(many.map((r) => r.status), Array(12).fill(200), JSON.stringify(many.map((r) => r.json?.error).filter(Boolean)));
    const after = await chau2('/api/state');
    assert.equal(after.json.state.lessons.filter((x) => x.topic.startsWith('Song song ')).length, 12);
    t.diagnostic(`saves that lost a race and ran again: ${w.mock.conflicts()}`);
    // A 2,5 MB file: about 3,4 MB of base64, kept in 7 chunks, each request under the 1 MB limit.
    const big = randomBytes(2.5 * 1024 * 1024);
    const up = await tuan('/api/file', { name: 'bang-tra.csv', data: big.toString('base64'), meta: { disc: 'C' } });
    assert.equal(up.status, 200, JSON.stringify(up.json));
    const down = await chau(`/api/file/${up.json.file.id}`);
    assert.equal(down.status, 200); assert.ok(down.buf.equals(big), 'the same bytes come back');
    assert.ok(w.mock.biggest() < 1024 * 1024, `largest request ${w.mock.biggest()} bytes`);
    // A run package: upload, listed with the others, the zip comes back, only the uploader or Châu deletes it.
    const run = { format: 'ple-run/1', trace: '20261208-120000-roof-deck-design', task: 'roof-deck-design', agent: 'Hermes Agent', harness: 'hermes-harness', score: 0.5,
      timeline: [{ t: '0:01', kind: 'đọc', what: '/filesystem/a.pdf', vi: 'Agent đọc a.pdf' }] };
    const zip = makeZip({ 'goi/ple-run.json': JSON.stringify(run) });
    const ru = await tuan('/api/run-upload', { name: 'goi.zip', data: zip.toString('base64') });
    assert.equal(ru.status, 200, JSON.stringify(ru.json));
    assert.ok((await chau('/api/state')).json.runs.some((r) => r.trace === run.trace));
    const rz = await chau(`/api/run-zip/${run.trace}`);
    assert.ok(rz.buf.equals(zip));
    assert.equal((await tuan('/api/run-upload', { name: 'goi.zip', data: zip.toString('base64') })).status, 409);
    const { b: hung } = await firstLogin(w.browser, 'hung', temps.hung);
    assert.equal((await hung('/api/run-upload-delete', { trace: run.trace })).status, 403);
    assert.equal((await chau('/api/run-upload-delete', { trace: run.trace })).status, 200);
    assert.ok(!(await chau('/api/state')).json.runs.some((r) => r.trace === run.trace));
    assert.equal((await chau(`/api/run-zip/${run.trace}`)).status, 404);
    // Delete the file: gone from the list and from the store.
    assert.equal((await tuan('/api/delete', { type: 'file', id: up.json.file.id })).status, 200);
    assert.equal((await chau(`/api/file/${up.json.file.id}`)).status, 404);
  } finally { await w.stop(); }
});

test('a store connected with a custom prefix is found; the read-only token is never used', async () => {
  const { redisEnv } = await import('../lib/backend.mjs');
  assert.deepEqual(redisEnv({ STORAGE_REST_API_URL: 'https://store-x.example', STORAGE_REST_API_TOKEN: 't', STORAGE_REST_API_READ_ONLY_TOKEN: 'ro' }), { url: 'https://store-x.example', token: 't' });
  assert.deepEqual(redisEnv({ KV_REST_API_URL: 'https://store-k.example', KV_REST_API_TOKEN: 'k' }), { url: 'https://store-k.example', token: 'k' });
  assert.equal(redisEnv({ KV_REST_API_URL: 'https://store-k.example', KV_REST_API_READ_ONLY_TOKEN: 'ro' }), null);
  assert.equal(redisEnv({ REDIS_URL: 'rediss://default:p@store-x.example:6379' }), null);
});

test('the Vercel entry imports the handler without listening, and answers 503 with what to connect', async () => {
  const saved = { ...process.env };
  process.env.VERCEL = '1';
  for (const k of ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']) delete process.env[k];
  try {
    const { default: handler } = await import('../api/index.mjs');
    const srv = createServer(handler);
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${srv.address().port}`;
    // The rewrite in vercel.json: /api/state arrives as /api/index?__path=state.
    const r = await fetch(`${base}/api/index?__path=state`);
    assert.equal(r.status, 503);
    const j = await r.json();
    assert.equal(j.setup, true); assert.match(j.error, /Upstash/);
    // Names only: the page says which store variables this deployment sees, never a value.
    assert.equal(j.stage, 'store'); assert.ok(Array.isArray(j.envNames));
    srv.close();
  } finally { process.env = saved; }
});

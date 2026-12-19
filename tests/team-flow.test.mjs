// How five people work together without running into each other (Châu's list of 2026-12-10):
//   claims on a task run, the pinned notice, the bell's seen mark and the light check, a tool's versions and remarks,
//   remarks and tickets on a run's work, the task brief next to the work, and the export of a published version (the
//   web's half of "viết trên web → vào harness thật"; the project's half is its tools/pull_knowledge_web.py).
// Each test boots server.mjs on a temporary data folder; none touches .data/ or the web's store.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm, readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = join(import.meta.dirname, '..');
// The web's store is never used here, whatever the shell has set.
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/REDIS|UPSTASH|KV|STORAGE|REST_API|^VERCEL/i.test(k)));
let port = 5340;

async function boot() {
  const p = ++port; const dir = await mkdtemp(join(tmpdir(), 'ple-team-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...ENV, PORT: String(p), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('server did not start')), 9000);
    child.stdout.on('data', (d) => { if (String(d).includes(`:${p}`)) { clearTimeout(t); ok(); } });
    child.on('exit', (c) => { clearTimeout(t); no(new Error(`server exited ${c}`)); });
  });
  const req = async (path, body, by = 'chau') => {
    const r = await fetch(`http://localhost:${p}${path}`, body !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, by }) } : {});
    const type = r.headers.get('content-type') || '';
    return type.includes('json') ? { status: r.status, json: await r.json() } : { status: r.status, json: {}, text: Buffer.from(await r.arrayBuffer()).toString('utf8') };
  };
  return { req, dir, stop: async () => { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); } };
}
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');

test('claims: one live claim per task, the holder or Châu lets it go, an expired one is not listed', async (t) => {
  const { req, dir, stop } = await boot();
  try {
    const st = (await req('/api/state')).json;
    assert.equal(st.limits.claimHours, 24);
    const task = st.tasks[0];
    if (!task) return t.skip('the project has no task list on this machine');
    const before = Date.now();
    const a = await req('/api/claim', { task: task.id }, 'chau');
    assert.equal(a.status, 200, a.json.error);
    const mine = a.json.claims.find((c) => c.task === task.id);
    assert.equal(mine.by, 'chau');
    const hours = (Date.parse(mine.until) - before) / 3600e3;
    assert.ok(hours > 23.9 && hours < 24.1, `held for about 24 hours, got ${hours}`);
    // Someone else: told who holds it, and cannot take it away on the web.
    const b = await req('/api/claim', { task: task.id }, 'phuong');
    assert.equal(b.status, 409);
    assert.equal(b.json.claim.by, 'chau');
    assert.equal((await req('/api/claim', { task: task.id, action: 'release' }, 'phuong')).status, 403);
    // Taking it again renews the hours without a second row.
    const again = await req('/api/claim', { task: task.id }, 'chau');
    assert.equal(again.json.claims.filter((c) => c.task === task.id).length, 1);
    assert.equal((await req('/api/claim', { task: 'no-such-task' }, 'chau')).status, 404);
    // Parallel co-claim (e.g. from CLI --force-claim): each runner can renew/release only their own claim without touching the teammate's.
    const file = join(dir, 'state.json');
    const seeded = JSON.parse(await readFile(file, 'utf8'));
    seeded.claims.push({ task: task.id, by: 'phuong', at: new Date().toISOString(), until: new Date(Date.now() + 24 * 3600e3).toISOString() });
    await writeFile(file, JSON.stringify(seeded));
    const renewCo = await req('/api/claim', { task: task.id }, 'phuong');
    assert.equal(renewCo.status, 200);
    assert.equal(renewCo.json.claims.filter((c) => c.task === task.id).length, 2, 'renewing own co-claim keeps teammate claim');
    const dropOwn = await req('/api/claim', { task: task.id, action: 'release' }, 'phuong');
    assert.equal(dropOwn.status, 200);
    assert.equal(dropOwn.json.claims.filter((c) => c.task === task.id).length, 1, 'releasing own co-claim leaves teammate intact');
    assert.equal(dropOwn.json.claims.find((c) => c.task === task.id).by, 'chau');
    // A member takes only a task of a discipline they hold.
    const other = st.tasks.find((x) => x.disc === 'E');
    if (other) assert.equal((await req('/api/claim', { task: other.id }, 'hung')).status, 403);
    assert.ok((await req('/api/state')).json.state.claims.some((c) => c.task === task.id), 'the page gets the live claim');
    // Past its hours the claim is gone from the page without anyone releasing it.
    const raw = JSON.parse(await readFile(file, 'utf8'));
    for (const c of raw.claims) c.until = new Date(Date.now() - 1000).toISOString();
    await writeFile(file, JSON.stringify(raw));
    assert.deepEqual((await req('/api/state')).json.state.claims, []);
    const next = await req('/api/claim', { task: task.id }, 'phuong');
    assert.equal(next.status, 200, next.json.error);
    assert.equal(next.json.claims.find((c) => c.task === task.id).by, 'phuong');
    // Châu can release a claim that is not his.
    const rel = await req('/api/claim', { task: task.id, action: 'release' }, 'chau');
    assert.equal(rel.status, 200);
    assert.equal(rel.json.claims.length, 0);
  } finally { await stop(); }
});

test('pin: only Châu, at most 3 lines and 400 characters, empty text takes it down', async () => {
  const { req, stop } = await boot();
  try {
    assert.equal((await req('/api/pin', { text: 'x' }, 'phuong')).status, 403);
    assert.equal((await req('/api/pin', { text: 'a\nb\nc\nd' })).status, 400);
    assert.equal((await req('/api/pin', { text: 'x'.repeat(401) })).status, 400);
    const ok = await req('/api/pin', { text: '  Line one  \n\n Line two ' });
    assert.equal(ok.status, 200, ok.json.error);
    assert.equal(ok.json.pin.text, 'Line one\nLine two');
    assert.equal(ok.json.pin.by, 'chau');
    assert.equal((await req('/api/state')).json.state.pin.text, 'Line one\nLine two');
    assert.equal((await req('/api/pin', { text: '' })).json.pin, null);
    assert.equal((await req('/api/state')).json.state.pin, null);
  } finally { await stop(); }
});

test('bell: the light check tag moves when the data moves, and the seen mark is per person', async () => {
  const { req, stop } = await boot();
  try {
    const t0 = (await req('/api/pulse')).json.tag;
    assert.ok(typeof t0 === 'string' && t0.length > 3);
    assert.equal((await req('/api/pulse')).json.tag, t0, 'nothing changed: same tag');
    assert.equal((await req('/api/state')).json.tag, t0, 'the page data carries the tag it was read at');
    await new Promise((r) => setTimeout(r, 20));
    await req('/api/pin', { text: 'A new line for the team' });
    const t1 = (await req('/api/pulse')).json.tag;
    assert.notEqual(t1, t0, 'a save moves the tag');
    // Seen: the time, and the pack shown; an id that is not a pack id is not kept.
    const s1 = (await req('/api/bell-seen', { harness: 'hermes-harness-doi-ple__20260101-0000__abcdef12' }, 'phuong')).json.seen;
    assert.equal(s1.harness, 'hermes-harness-doi-ple__20260101-0000__abcdef12');
    assert.ok(Date.parse(s1.at) > 0 && s1.harnessAt === s1.at);
    await new Promise((r) => setTimeout(r, 15));
    const s2 = (await req('/api/bell-seen', { harness: 'hermes-harness-doi-ple__20260101-0000__abcdef12' }, 'phuong')).json.seen;
    assert.equal(s2.harnessAt, s1.harnessAt, 'the same pack keeps the time it was first seen');
    assert.ok(Date.parse(s2.at) >= Date.parse(s1.at));
    const s3 = (await req('/api/bell-seen', { harness: '../../etc' }, 'phuong')).json.seen;
    assert.equal(s3.harness, s1.harness, 'a strange id leaves the mark as it was');
    const seen = (await req('/api/state')).json.state.bellSeen;
    assert.ok(seen.phuong && !seen.hung, "one person's mark is not another's");
    assert.equal((await req('/api/bell-seen', { harness: '' }, 'nobody')).status, 400);
  } finally { await stop(); }
});

test('task brief: one task at a time for the work panel, never inside the page data', async (t) => {
  const { req, stop } = await boot();
  try {
    const st = await req('/api/state');
    const task = st.json.tasks[0];
    if (!task) return t.skip('the project has no task list on this machine');
    const b = await req(`/api/task-brief/${task.id}`);
    assert.equal(b.status, 200);
    assert.equal(b.json.task, task.id);
    for (const k of ['title', 'summary', 'limits', 'deliver', 'instruction']) assert.equal(typeof b.json[k], 'string', k);
    assert.ok(Array.isArray(b.json.inputs));
    for (const f of b.json.inputs) assert.deepEqual(Object.keys(f).sort(), ['bytes', 'format', 'path']);
    assert.equal((await req('/api/task-brief/no-such-task')).status, 404);
    assert.equal((await req('/api/task-brief/..%2F..%2Fx')).status, 404);
    // The page data still carries no task text: only the brief endpoint does, on request.
    if (b.json.instruction.length > 80) assert.ok(!JSON.stringify(st.json).includes(JSON.stringify(b.json.instruction.slice(0, 80)).slice(1, -1)));
  } finally { await stop(); }
});

test('tool: a new version keeps the earlier ones, the runners and the remarks', async () => {
  const { req, stop } = await boot();
  try {
    const made = await req('/api/tool', { name: 'Unit check', purpose: 'Checks the unit of each column before a file is sent.', cmd: 'python unit_check.py <file>',
      runners: ['phuong', 'hung'], fileName: 'unit_check.py', data: b64('print("one")\n') }, 'phuong');
    assert.equal(made.status, 200, made.json.error);
    const id = made.json.tool.id;
    const said = await req('/api/comment', { type: 'tool', id, text: '@Hưng run it on a file with a long sheet name.' }, 'phuong');
    assert.equal(said.status, 200, said.json.error);
    assert.equal(said.json.comment.ref, 'Unit check');
    assert.deepEqual(said.json.comment.mentions, ['hung']);
    assert.equal((await req('/api/comment', { type: 'tool', id: 'tnope', text: 'x' }, 'phuong')).status, 404);
    // Only the poster or Châu, with a file and a sentence on what changed.
    const up = { id, fileName: 'unit_check.py', data: b64('print("two")\n'), note: 'Reads sheet names with spaces.' };
    assert.equal((await req('/api/tool-update', up, 'hung')).status, 403);
    assert.equal((await req('/api/tool-update', { ...up, note: 'x' }, 'phuong')).status, 400);
    assert.equal((await req('/api/tool-update', { ...up, data: '' }, 'phuong')).status, 400);
    assert.equal((await req('/api/tool-update', { ...up, fileName: 'unit_check.exe' }, 'phuong')).status, 400);
    const v2 = await req('/api/tool-update', up, 'phuong');
    assert.equal(v2.status, 200, v2.json.error);
    assert.equal(v2.json.tool.v, 2);
    assert.equal(v2.json.tool.note, 'Reads sheet names with spaces.');
    assert.equal(v2.json.tool.purpose, 'Checks the unit of each column before a file is sent.', 'purpose stays when it is not sent');
    assert.equal(v2.json.tool.history.length, 1);
    assert.equal(v2.json.tool.history[0].v, 1);
    const v3 = await req('/api/tool-update', { ...up, data: b64('print("three")\n'), note: 'Adds a unit column.', purpose: 'Checks and lists the unit of each column.' }, 'chau');
    assert.equal(v3.json.tool.v, 3);
    assert.equal(v3.json.tool.updatedBy, 'chau');
    assert.deepEqual(v3.json.tool.history.map((x) => x.v), [2, 1]);
    assert.equal((await req(`/api/tool-file/${id}`)).text, 'print("three")\n');
    assert.equal((await req(`/api/tool-file/${id}?v=3`)).text, 'print("three")\n');
    assert.equal((await req(`/api/tool-file/${id}?v=2`)).text, 'print("two")\n');
    assert.equal((await req(`/api/tool-file/${id}?v=1`)).text, 'print("one")\n');
    assert.equal((await req(`/api/tool-file/${id}?v=9`)).status, 404);
    const st = (await req('/api/state')).json.state;
    assert.deepEqual(st.toolRunners[id] ?? made.json.runners, ['phuong', 'hung'], 'runners are kept');
    assert.equal(st.comments.filter((c) => c.type === 'tool' && c.item === id).length, 1, 'remarks are kept');
    // A file with a key in it is refused for a new version too.
    const bad = await req('/api/tool-update', { ...up, data: b64(`KEY = "${'sk-ant-'}${'a'.repeat(40)}"\n`), note: 'Has a key in it.' }, 'phuong');
    assert.equal(bad.status, 422);
    // Deleting the tool takes its versions and its remarks with it.
    assert.equal((await req('/api/tool-delete', { id }, 'phuong')).status, 200);
    assert.equal((await req(`/api/tool-file/${id}?v=1`)).status, 404);
    assert.equal((await req('/api/state')).json.state.comments.filter((c) => c.type === 'tool' && c.item === id).length, 0);
  } finally { await stop(); }
});

test("work: an engineer's remark and a ticket are tied to the run's work", async (t) => {
  const { req, stop } = await boot();
  try {
    const packs = await req('/api/dist');
    const w = packs.status === 200 ? packs.json.works?.[0] : null;
    if (!w) return t.skip('no packed work on this machine (dist/ of the project)');
    const said = await req('/api/comment', { type: 'work', id: w.id, text: '@Châu the table is missing a unit row.' }, 'hung');
    assert.equal(said.status, 200, said.json.error);
    assert.equal(said.json.comment.ref, w.task);
    assert.equal(said.json.comment.task, w.task);
    assert.deepEqual(said.json.comment.mentions, ['chau']);
    assert.equal((await req('/api/comment', { type: 'work', id: 'w000000000000', text: 'x' }, 'hung')).status, 404);
    assert.equal((await req('/api/comment', { type: 'work', id: '../x', text: 'x' }, 'hung')).status, 404);
    const tk = await req('/api/ticket', { ticket: { title: 'Missing unit row', task: w.task, work: w.id, harness: 'hermes-harness · model', note: 'From the work panel.' } }, 'hung');
    assert.equal(tk.status, 200, tk.json.error);
    const row = (await req('/api/state')).json.state.tickets.find((x) => x.title === 'Missing unit row');
    assert.equal(row.work, w.id);
    assert.equal(row.harness, 'hermes-harness · model');
    assert.equal(row.task, w.task);
  } finally { await stop(); }
});

// Writer sends to test, records one piece of evidence, sends to review; Châu approves (as in regressions.test.mjs).
async function approve(req, type, id, by) {
  const a = await req('/api/status', { type, id, status: 'dang_thu' }, by);
  if (a.status !== 200 && !/dang_thu/.test(a.json.error || '')) assert.fail(`dang_thu: ${a.json.error}`);
  await req('/api/test', { type, id, kind: 'xem_prompt', task: 'roof-deck-design', verdict: 'prompt', summary: 'test' }, by);
  const b = await req('/api/status', { type, id, status: 'cho_duyet' }, by);
  assert.equal(b.status, 200, `cho_duyet: ${b.json.error}`);
  const c = await req('/api/status', { type, id, status: 'da_duyet', review: { comment: '', checks: [1, 1, 1, 1, 1] } }, 'chau');
  assert.equal(c.status, 200, `da_duyet: ${c.json.error}`);
}
const exportTo = (dir, out, ...more) => spawnSync(process.execPath, ['tools/export-published.mjs', '--out', out, '--local', ...more],
  { cwd: ROOT, env: { ...ENV, PLE_DATA_DIR: dir }, encoding: 'utf8' });

test('export-published: a published version leaves the web as plain files with a manifest', async () => {
  const { req, dir, stop } = await boot();
  const outs = await mkdtemp(join(tmpdir(), 'ple-export-'));
  try {
    // Nothing published yet: version 0, no file, not an error.
    let r = exportTo(dir, join(outs, 'v0'));
    assert.equal(r.status, 0, r.stderr);
    let m = JSON.parse(await readFile(join(outs, 'v0', 'manifest.json'), 'utf8'));
    assert.equal(m.version, 0);
    assert.deepEqual(m.files, []);
    assert.equal(m.source, 'local');

    await approve(req, 'lesson', 'L3', 'hung');
    const pub = (await req('/api/publish', {}, 'chau')).json.published;
    assert.equal(pub.version, 1);
    assert.equal((await req('/api/state')).json.state.lessons.find((l) => l.id === 'L3').sentAt !== undefined, true, 'sending for review is timed (the bell sorts by it)');
    r = exportTo(dir, join(outs, 'v1'));
    assert.equal(r.status, 0, r.stderr);
    m = JSON.parse(await readFile(join(outs, 'v1', 'manifest.json'), 'utf8'));
    assert.equal(m.version, 1);
    assert.equal(m.by, 'chau');
    assert.ok(m.files.length >= 1 && m.files.every((f) => /^(skills|resources)\//.test(f.path)));
    const lessons = m.files.find((f) => f.path === 'skills/lessons-mechanical.md');
    assert.ok(lessons, 'the lessons file of the published lesson is in the version');
    const buf = await readFile(join(outs, 'v1', 'skills', 'lessons-mechanical.md'));
    assert.equal(createHash('sha256').update(buf).digest('hex'), lessons.sha256);
    assert.equal(buf.length, lessons.bytes);
    assert.match(buf.toString('utf8'), /^# Team lessons: Mechanical\nUse when: /);
    assert.deepEqual((await readdir(join(outs, 'v1'))).sort(), ['manifest.json', 'skills']);
    // What it prints is a count, and it never writes over a folder that has files or into the project.
    assert.match(r.stdout, /phiên bản kiến thức 1/);
    r = exportTo(dir, join(outs, 'v1'));
    assert.notEqual(r.status, 0, 'a folder with files is refused');
    r = exportTo(dir, join(outs, 'v9'), '--version', '9');
    assert.notEqual(r.status, 0, 'a version that does not exist is refused');
    const cfg = JSON.parse(await readFile(join(ROOT, 'config.json'), 'utf8').catch(() => '{}'));
    if (cfg.project) {
      r = exportTo(dir, join(cfg.project, 'skills', '_never'));
      assert.notEqual(r.status, 0, "the web's tool does not write into the project's skills/");
      assert.match(r.stderr, /pull_knowledge_web\.py/);
    }
    // An earlier version stays readable after the next one.
    await mkdir(join(outs, 'again'), { recursive: true });
    r = exportTo(dir, join(outs, 'again'), '--version', '1');
    assert.equal(r.status, 0, r.stderr);
  } finally { await stop(); await rm(outs, { recursive: true, force: true }).catch(() => {}); }
});

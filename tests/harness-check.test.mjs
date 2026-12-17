// "Harness của cả đội có giống nhau không": the zip rules (public/hcrules.mjs), the server side (lib/harnesscheck.mjs) and
// the routes POST /api/harness-zip, GET /api/harness-check, GET /api/harness-file. File names and contents here are
// invented. The end-to-end test boots server.mjs on a temporary data folder (ports 5721–5730).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { entryRule, sortEntries, refusal, secretName, badPath, HC_ZIP_MAX } from '../public/hcrules.mjs';
import { readHarnessZip, compareHarness, harnessFile, canFile, fileHash, HC_CAP } from '../lib/harnesscheck.mjs';
import { zipBuild, zipEntries } from '../lib/zip.mjs';

const USERS = ['chau', 'phuong', 'hoc', 'tuan', 'hung'];
const NAMES = { chau: 'Châu', phuong: 'Phương', hoc: 'Học', tuan: 'Tuấn', hung: 'Hưng' };
const hx = (s) => createHash('sha256').update(s).digest('hex');
const zip = (files) => zipBuild(Object.entries(files).map(([name, data]) => ({ name, data: Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8') })));
const BASE = { 'demo-harness/prompts/task.md': '# Task\nDo the work.\n', 'demo-harness/core/main.py': 'print(1)\nprint(2)\n', 'demo-harness/skills/alpha.md': 'alpha\n' };
const rec = (files, at = '2026-12-16T00:00:00.000Z') => ({ at, by: '', name: 'x.zip', bytes: 1, ...readHarnessZip(zip(files)).value.record });

// ---------- rules ----------
test('entry rules: skip caches, runs and hidden files; refuse key files and unsafe paths; keep the rest', () => {
  for (const n of ['h/.git/config', 'h/core/__pycache__/m.cpython-312.pyc', 'h/runs/2026/log.json', 'h/artifacts/x.json', 'h/node_modules/a/b.js', '__MACOSX/h/._a', 'h/core/m.pyc', 'h/.vscode/settings.json', 'h/.DS_Store']) {
    assert.equal(entryRule(n).act, 'skip', n);
  }
  for (const n of ['h/.env', 'h/.env.local', 'h/local.env', 'h/vertex.env', 'h/config.json', 'h/CONFIG.JSON', 'h/certs/server.pem', 'h/k.key', 'h/tools/my_secret.txt', 'h/gh_token.txt', 'h/credentials.yaml', 'h/.hidden/api_token']) {
    assert.equal(entryRule(n).act, 'secret', n);
  }
  for (const n of ['../x.py', 'h/../x.py', '/etc/passwd', 'C:/x.py', 'h//x', './a', 'h/\u0001x']) assert.equal(entryRule(n).act, 'bad', n);
  for (const n of ['h/core/main.py', 'h/skills/a..b.md', 'h/configs/model.json', 'h/submission.yaml']) assert.equal(entryRule(n).act, 'keep', n);
  assert.equal(entryRule('h/core/').act, 'dir');
  assert.equal(entryRule('h/runs/.env').act, 'skip', 'a key inside a skipped folder is never stored, so it does not refuse the zip');
  assert.equal(secretName('tokenizer_notes.md'), 'tên có secret, token hay credential', 'the rule asked for: any name with token');
  assert.equal(badPath('demo/a..b.py'), '');
});

test('sortEntries takes off the one folder every kept file sits in; refusal names the key files', () => {
  let s = sortEntries([{ name: 'harness-a/x.py', size: 1 }, { name: 'harness-a/s/y.md', size: 1 }, { name: 'harness-a/.git/HEAD', size: 1 }]);
  assert.equal(s.root, 'harness-a/');
  assert.deepEqual(s.keep.map((e) => e.path), ['x.py', 's/y.md']);
  assert.equal(s.skipped.length, 1);
  s = sortEntries([{ name: 'x.py', size: 1 }, { name: 's/y.md', size: 1 }]);
  assert.equal(s.root, '');
  assert.deepEqual(s.keep.map((e) => e.path), ['x.py', 's/y.md']);
  s = sortEntries([{ name: 'h/x.py', size: 1 }, { name: 'h/local.env', size: 1 }, { name: 'h/vertex.env', size: 1 }]);
  assert.match(refusal(s), /h\/local\.env, h\/vertex\.env/);
  assert.match(refusal(sortEntries([{ name: 'h/.git/HEAD', size: 1 }])), /không còn tệp/);
  assert.equal(refusal(sortEntries([{ name: 'h/x.py', size: 1 }])), '');
});

// ---------- reading a zip ----------
test('readHarnessZip: hashes every kept file, CRLF counts as LF, the stored zip holds only kept files', () => {
  const crlf = { ...BASE, 'demo-harness/core/main.py': 'print(1)\r\nprint(2)\r\n', 'demo-harness/.git/HEAD': 'ref', 'demo-harness/core/__pycache__/m.pyc': Buffer.from([0, 1, 2]),
    'demo-harness/runs/r1.json': '{}', 'demo-harness/img.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 1]) };
  const got = readHarnessZip(zip(crlf));
  assert.equal(got.error, undefined, got.error);
  const r = got.value.record;
  assert.equal(r.files_count, 4);
  assert.equal(r.skipped, 3);
  assert.equal(r.root, 'demo-harness');
  assert.deepEqual(Object.keys(r.files).sort(), ['core/main.py', 'img.png', 'prompts/task.md', 'skills/alpha.md']);
  assert.equal(r.files['core/main.py'][0], hx('print(1)\nprint(2)\n'), 'text is hashed with LF line endings');
  assert.equal(r.files['core/main.py'][2], 1);
  assert.equal(r.files['img.png'][2], 0, 'binary');
  assert.equal(r.files['img.png'][0], hx(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 1])));
  const lf = readHarnessZip(zip(BASE)).value.record;
  assert.equal(lf.files['core/main.py'][0], r.files['core/main.py'][0], 'a Windows checkout and a Linux one hash the same');
  // The same folder zipped without its top folder compares the same.
  const flat = readHarnessZip(zip(Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k.replace('demo-harness/', ''), v])))).value.record;
  assert.equal(flat.overall, lf.overall);
  assert.deepEqual(zipEntries(got.value.zip).map((e) => e.name), ['core/main.py', 'img.png', 'prompts/task.md', 'skills/alpha.md']);
  assert.equal(fileHash(Buffer.from('a\r\nb')).sha256, fileHash(Buffer.from('a\nb')).sha256);
  assert.notEqual(fileHash(Buffer.from('\ufeffa')).sha256, fileHash(Buffer.from('a')).sha256, 'a BOM is a difference');
});

test('readHarnessZip refuses key files (naming them), unsafe paths, empty, oversized and broken zips', () => {
  let r = readHarnessZip(zip({ ...BASE, 'demo-harness/local.env': 'X=1', 'demo-harness/plugins/config.json': '{}' }));
  assert.match(r.error, /khóa hay bí mật/);
  assert.match(r.error, /demo-harness\/local\.env/);
  assert.match(r.error, /demo-harness\/plugins\/config\.json/);
  r = readHarnessZip(zip({ ...BASE, '../escape.py': 'x' }));
  assert.match(r.error, /không an toàn.*\.\.\/escape\.py/);
  r = readHarnessZip(zip({ 'h\\..\\x.py': 'x' }));
  assert.match(r.error, /không an toàn/, 'backslashes become slashes before the check');
  assert.match(readHarnessZip(zip({ 'h/.git/HEAD': 'x', 'h/runs/a': 'y' })).error, /không còn tệp/);
  assert.match(readHarnessZip(Buffer.alloc(HC_ZIP_MAX + 1)).error, /quá 3 MB/);
  assert.match(readHarnessZip(Buffer.from('not a zip')).error, /Không đọc được/);
  assert.match(readHarnessZip(Buffer.alloc(0)).error, /Chưa có/);
  r = readHarnessZip(zip({ 'a/x.py': '1', 'b/x.py': '2', 'x.py': '3' }));
  assert.equal(r.error, undefined, 'no shared top folder: paths kept as they are');
});

// ---------- comparing ----------
test('compare with Châu: same, differs (changed, only one side), missing, and the sentence', () => {
  const tuanFiles = { ...BASE, 'demo-harness/core/main.py': 'print(1)\nprint(3)\n', 'demo-harness/skills/extra.md': 'x\n' };
  delete tuanFiles['demo-harness/prompts/task.md'];
  const c = compareHarness({ chau: rec(BASE), phuong: rec(BASE), tuan: rec(tuanFiles) }, { users: USERS, names: NAMES });
  assert.equal(c.base.member, 'chau');
  assert.equal(c.rows.find((r) => r.member === 'chau').status, 'base');
  assert.equal(c.rows.find((r) => r.member === 'phuong').status, 'same');
  const t = c.rows.find((r) => r.member === 'tuan');
  assert.equal(t.status, 'differs');
  assert.equal(t.diff.total, 3);
  assert.deepEqual(t.diff.items.map((i) => [i.path, i.kind]), [['core/main.py', 'changed'], ['prompts/task.md', 'only_base'], ['skills/extra.md', 'only_member']]);
  assert.equal(t.diff.items[0].diffable, true);
  assert.equal(c.rows.find((r) => r.member === 'hung').status, 'missing');
  assert.equal(c.verdict.text, '1/2 người đã gửi trùng với bản của Châu. Tuấn lệch 3 tệp; Học và Hưng chưa gửi.');
  assert.equal(c.verdict.all_same, false);
});

test('all five the same; another base; a base who sent nothing; nobody sent', () => {
  const all = Object.fromEntries(USERS.map((u) => [u, rec(BASE)]));
  let c = compareHarness(all, { users: USERS, names: NAMES });
  assert.equal(c.verdict.all_same, true);
  assert.equal(c.verdict.text, 'Cả 5 người trùng với bản của Châu.');
  const B = { ...BASE, 'demo-harness/core/b.py': 'b\n' };
  c = compareHarness({ chau: rec(BASE), tuan: rec(B) }, { users: USERS, names: NAMES, base: 'tuan' });
  assert.equal(c.base.member, 'tuan');
  assert.equal(c.rows.find((r) => r.member === 'chau').diff.items[0].kind, 'only_base');
  c = compareHarness({ tuan: rec(B) }, { users: USERS, names: NAMES });
  assert.equal(c.base.filed, false);
  assert.equal(c.rows.find((r) => r.member === 'tuan').status, 'nobase');
  assert.match(c.verdict.text, /Châu \(bản gốc\) chưa gửi/);
  c = compareHarness({}, { users: USERS, names: NAMES, base: 'stranger' });
  assert.equal(c.base.member, 'chau');
  assert.match(c.verdict.text, /Chưa ai gửi/);
});

test('a big difference is listed up to HC_CAP files with the full total; a binary change is hash only', () => {
  const many = Object.fromEntries(Array.from({ length: HC_CAP + 20 }, (_, i) => [`demo-harness/skills/n${i}.md`, `n${i}\n`]));
  const c = compareHarness({ chau: rec(BASE), hung: rec({ ...BASE, ...many }) }, { users: USERS, names: NAMES });
  const d = c.rows.find((r) => r.member === 'hung').diff;
  assert.equal(d.total, HC_CAP + 20);
  assert.equal(d.items.length, HC_CAP);
  assert.equal(d.truncated, true);
  const bin = compareHarness({ chau: rec({ ...BASE, 'demo-harness/a.bin': Buffer.from([0, 1]) }), hung: rec({ ...BASE, 'demo-harness/a.bin': Buffer.from([0, 2]) }) }, { users: USERS, names: NAMES });
  const it = bin.rows.find((r) => r.member === 'hung').diff.items[0];
  assert.deepEqual([it.path, it.text, it.diffable], ['a.bin', false, false]);
});

test('harnessFile: text for the diff, hash only for binary, bad paths refused', () => {
  const z = readHarnessZip(zip({ ...BASE, 'demo-harness/a.bin': Buffer.from([0, 1, 2]) })).value.zip;
  const t = harnessFile(z, 'core/main.py');
  assert.equal(t.value.text, 'print(1)\nprint(2)\n');
  assert.equal(t.value.sha256, hx('print(1)\nprint(2)\n'));
  const b = harnessFile(z, 'a.bin');
  assert.equal(b.value.text, null);
  assert.match(b.value.why, /nhị phân/);
  for (const p of ['../core/main.py', '/core/main.py', 'core/../core/main.py', 'C:/x', 'core\\main.py', '', undefined]) assert.equal(harnessFile(z, p).code, 400, String(p));
  assert.equal(harnessFile(z, 'nope.py').code, 404);
});

test('anyone sends their own; only chau sends or removes for someone else', () => {
  assert.equal(canFile('tuan', 'tuan', USERS), '');
  assert.equal(canFile('chau', 'hung', USERS), '');
  assert.match(canFile('tuan', 'hung', USERS), /Chỉ Châu/);
  assert.match(canFile('nobody', 'nobody', USERS), /Xem như/);
  assert.match(canFile('chau', 'stranger', USERS), /Không có/);
});

test('the page offers a copyable prompt that is general (no task, no machine path) and names the rules', async () => {
  const src = await readFile(join(import.meta.dirname, '..', 'public', 'harnesscheck.js'), 'utf8');
  const prompt = src.slice(src.indexOf('export const HC_PROMPT = `'), src.indexOf('`;', src.indexOf('export const HC_PROMPT')));
  for (const w of ['harness-<tên thư mục>.zip', '.git/', '__pycache__/', 'runs/', 'artifacts/', 'config.json', '.env', '3 MB', 'hỏi tôi', 'kéo tệp zip vào thẻ']) assert.ok(prompt.includes(w), w);
  assert.ok(!/[A-Z]:\\|\/mnt\/|\/root\/|choit|hackathon/i.test(prompt), 'no path of anyone\'s machine');
  assert.ok(!src.includes('harness-manifest') && !src.includes('majority'), 'the manifest upload and the majority mode are gone');
});

// ---------- end to end ----------
let port = 5720; // 5721–5730: clear of the ports other test files use
async function boot() {
  const p = ++port; const dir = await mkdtemp(join(tmpdir(), 'ple-hc-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: join(import.meta.dirname, '..'), env: { ...process.env, PORT: String(p), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('server did not start')), 9000);
    child.stdout.on('data', (d) => { if (String(d).includes(`:${p}`)) { clearTimeout(t); ok(); } });
    child.on('exit', (c) => no(new Error(`server exited ${c}`)));
  });
  const req = async (path, body, by = 'chau', page = true) => {
    const headers = { 'content-type': 'application/json', ...(page ? { 'x-requested-with': 'ple' } : {}) };
    const r = await fetch(`http://localhost:${p}${path}`, body !== undefined ? { method: 'POST', headers, body: JSON.stringify({ ...body, by }) } : {});
    const text = await r.text();
    return { status: r.status, json: JSON.parse(text || 'null'), bytes: text.length };
  };
  return { req, stop: async () => { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); } };
}

test('server: send two zips, compare with Châu, read a file of each, permissions, refusals, removal', async () => {
  const { req, stop } = await boot();
  try {
    const before = await req('/api/state');
    assert.equal(before.status, 200);
    const mine = zip({ ...BASE, 'demo-harness/.git/HEAD': 'ref: x', 'demo-harness/runs/r.json': '{}' }).toString('base64');
    assert.equal((await req('/api/harness-zip', { name: 'harness-demo.zip', data: mine }, 'chau', false)).status, 403, 'the page header is required');
    const a = await req('/api/harness-zip', { name: 'harness-demo.zip', data: mine }, 'chau');
    assert.equal(a.status, 200, JSON.stringify(a.json));
    assert.deepEqual([a.json.member, a.json.files_count, a.json.skipped, a.json.root], ['chau', 3, 2, 'demo-harness']);
    const other = zip({ ...BASE, 'demo-harness/core/main.py': 'print(1)\r\nprint(20)\r\n' }).toString('base64');
    assert.equal((await req('/api/harness-zip', { data: other, for: 'hung' }, 'tuan')).status, 403, 'only chau sends for another member');
    assert.equal((await req('/api/harness-zip', { data: other }, 'tuan')).status, 200);
    const secret = await req('/api/harness-zip', { data: zip({ ...BASE, 'demo-harness/vertex.env': 'K=1' }).toString('base64') }, 'hoc');
    assert.equal(secret.status, 422);
    assert.match(secret.json.error, /demo-harness\/vertex\.env/);
    const keyText = await req('/api/harness-zip', { data: zip({ ...BASE, 'demo-harness/core/k.py': `KEY = "sk-ant-${'a'.repeat(30)}"\n` }).toString('base64') }, 'hoc');
    assert.equal(keyText.status, 422, 'a key written inside a file is refused too');
    assert.equal((await req('/api/harness-zip', { data: zip({ '../x.py': '1' }).toString('base64') }, 'hoc')).status, 422);
    assert.equal((await req('/api/harness-zip', { data: Buffer.alloc(HC_ZIP_MAX + 10).toString('base64') }, 'hoc')).status, 413);

    const c = await req('/api/harness-check');
    assert.equal(c.status, 200);
    assert.equal(c.json.base.member, 'chau');
    assert.equal(c.json.verdict.filed, 2);
    const t = c.json.rows.find((r) => r.member === 'tuan');
    assert.equal(t.status, 'differs');
    assert.deepEqual(t.diff.items.map((i) => [i.path, i.kind, i.diffable]), [['core/main.py', 'changed', true]]);
    assert.equal(c.json.rows.find((r) => r.member === 'hoc').status, 'missing');
    assert.equal((await req('/api/harness-check?base=tuan')).json.base.member, 'tuan');
    assert.equal((await req('/api/harness-check?base=<x>')).json.base.member, 'chau');

    const fa = await req('/api/harness-file?member=chau&path=core%2Fmain.py');
    const fb = await req('/api/harness-file?member=tuan&path=core%2Fmain.py');
    assert.equal(fa.json.text, 'print(1)\nprint(2)\n');
    assert.equal(fb.json.text, 'print(1)\nprint(20)\n', 'CRLF comes back as LF');
    for (const bad of ['..%2Fserver.mjs', '%2Fetc%2Fpasswd', 'core%2F..%2F..%2Fx', 'C%3A%2Fx', 'core%5Cmain.py', '']) {
      assert.equal((await req(`/api/harness-file?member=chau&path=${bad}`)).status, 400, bad);
    }
    assert.equal((await req('/api/harness-file?member=chau&path=nope.py')).status, 404);
    assert.equal((await req('/api/harness-file?member=hoc&path=core%2Fmain.py')).status, 404, 'hoc sent nothing');
    assert.equal((await req('/api/harness-file?member=..&path=core%2Fmain.py')).status, 400);
    assert.equal((await req('/api/harness-file?member=chau&path=.git%2FHEAD')).status, 404, 'skipped files are not stored');

    const after = await req('/api/state');
    assert.ok(after.bytes - before.bytes < 2000, `state grew by ${after.bytes - before.bytes} bytes`);
    assert.ok(!JSON.stringify(after.json).includes('core/main.py'), 'no harness path in /api/state');

    // The name and description on a card: its member or chau writes them; a new zip keeps them; nothing sent, nothing to describe.
    assert.equal((await req('/api/harness-zip', { about: true, label: 'x', note: 'y' }, 'phuong')).status, 404, 'phuong sent no zip');
    assert.equal((await req('/api/harness-zip', { about: true, for: 'chau', label: 'x' }, 'tuan')).status, 403, 'tuan cannot describe chau');
    const ab = await req('/api/harness-zip', { about: true, for: 'tuan', label: '  Bản <b>thử</b>\n', note: `dòng 1\r\n\r\n\r\ndòng 2${'z'.repeat(5000)}` }, 'chau');
    assert.equal(ab.status, 200, JSON.stringify(ab.json));
    assert.equal(ab.json.label, 'Bản <b>thử</b>', 'trimmed; markup is kept as text, the page escapes it');
    assert.ok(ab.json.note.startsWith('dòng 1\n\ndòng 2') && ab.json.note.length === 4000, 'blank lines cut to one, capped at 4000');
    assert.equal((await req('/api/harness-zip', { data: other }, 'tuan')).status, 200, 'tuan sends again');
    const tr = (await req('/api/harness-check')).json.rows.find((r) => r.member === 'tuan');
    assert.deepEqual([tr.label, tr.about_by], ['Bản <b>thử</b>', 'chau'], 'a new zip keeps the name and description');
    assert.equal((await req('/api/harness-zip', { remove: true, for: 'chau' }, 'tuan')).status, 403, 'tuan cannot remove chau');
    assert.equal((await req('/api/harness-zip', { remove: true, for: 'tuan' }, 'chau')).status, 200, 'chau removes anyone');
    assert.equal((await req('/api/harness-zip', { remove: true }, 'tuan')).status, 404);
    assert.equal((await req('/api/harness-file?member=tuan&path=core%2Fmain.py')).status, 404, 'the zip is gone too');
    assert.equal((await req('/api/harness-check')).json.verdict.filed, 1);
  } finally { await stop(); }
});

// The page loads every module it imports from the files server.mjs serves (STATIC): a name the server does not list,
// like a .mjs before 2026-12-16, leaves the whole page on "Đang tải…" while every other test still passes.
test('every module a page file imports is one the server serves', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const pub = join(import.meta.dirname, '..', 'public');
  const server = await readFile(join(import.meta.dirname, '..', 'server.mjs'), 'utf8');
  const served = new RegExp(server.match(/if \((\/\^\[\\w-\]\+\\\.\(\?:[^/]+\)\$\/)\.test\(f\)\)/)[1].slice(1, -1));
  const files = (await readdir(pub)).filter((f) => /\.m?js$/.test(f));
  for (const f of files) {
    const src = await readFile(join(pub, f), 'utf8');
    for (const m of src.matchAll(/from ['"]\.\/([^'"]+)['"]/g)) {
      assert.ok(files.includes(m[1]), `${f} imports ${m[1]}, which is not in public/`);
      assert.ok(served.test(m[1]), `${f} imports ${m[1]}, which server.mjs does not serve`);
    }
  }
});

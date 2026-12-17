// Project packs (the box on the desk, public/packs.js): a member's AI lays the member's project out in one fixed shape
// ("ple-pack/1") and zips it; POST /api/pack checks and keeps the zip, the whole team reads its summary and downloads
// it (GET /api/pack-doc/<id>, /api/pack-file/<id>), POST /api/pack-delete removes it.
// The server tests boot server.mjs on a temporary data folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';

const ROOT = join(import.meta.dirname, '..');
let port = 5390;

async function boot() {
  const p = ++port; const dir = await mkdtemp(join(tmpdir(), 'ple-packs-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(p), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('server did not start')), 9000);
    child.stdout.on('data', (d) => { if (String(d).includes(`:${p}`)) { clearTimeout(t); ok(); } });
    child.on('exit', (c) => no(new Error(`server exited ${c}`)));
  });
  const req = async (path, body, by = 'tuan') => {
    const r = await fetch(`http://localhost:${p}${path}`, body !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'ple' }, body: JSON.stringify({ ...body, by }) } : {});
    const type = r.headers.get('content-type') || '';
    const buf = Buffer.from(await r.arrayBuffer());
    return { status: r.status, type, disp: r.headers.get('content-disposition') || '', buf, json: type.includes('json') ? JSON.parse(buf.toString('utf8') || 'null') : null };
  };
  return { req, stop: async () => { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); } };
}
function makeZip(files) {
  const locals = []; const centrals = []; let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const rawBytes = Buffer.from(text, 'utf8'); const data = deflateRawSync(rawBytes); const nb = Buffer.from(name, 'utf8');
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc32(rawBytes), 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(rawBytes.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc32(rawBytes), 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(rawBytes.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nb, data); centrals.push(ch, nb); off += 30 + nb.length + data.length;
  }
  const cd = Buffer.concat(centrals); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length / 2, 8); end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]).toString('base64');
}

// A made-up project, in the shape the pack prompt asks for.
const DOC = `# Tóm tắt dự án\n\n## Dự án này là gì\nBộ tool kiểm bảng cáp cho các bài điện.\n\n## Trong gói có gì\n| Tệp | Loại | Làm gì |\n|---|---|---|\n| tools/kiem_cap.py | tool | Kiểm sụt áp |\n\n## Cách chạy\npython tools/kiem_cap.py bang.csv\n\n## Đã đo được gì\nChưa đo trên bài thật: chưa kiểm.\n\n## Việc còn dở\nThêm kiểm dòng ngắn mạch.\n`;
const manifest = (over = {}) => JSON.stringify({ format: 'ple-pack/1', project: 'Kiểm bảng cáp', owner: 'Tuấn', made: '2026-12-13',
  summary: 'Bộ tool kiểm bảng cáp hạ thế: sụt áp, dòng cho phép và cỡ ống.', status: 'Chạy được trên bảng mẫu.', next: ['Thêm kiểm dòng ngắn mạch', '', 7],
  items: [{ path: 'tools/kiem_cap.py', kind: 'tool', what: 'Kiểm sụt áp từng mạch.', run: 'python tools/kiem_cap.py bang.csv' },
    { path: 'skills\\sut-ap.md', kind: 'skill', what: 'Cách tính sụt áp.' }, { path: 'ket-qua/diem.csv', kind: 'bang', what: '' }], ...over });
const pack = (over = {}, files = {}) => makeZip({ 'manifest.json': manifest(over), 'TOM-TAT.md': DOC, 'tools/kiem_cap.py': 'print("ok")\n', 'skills/sut-ap.md': '# Sụt áp\n',
  'ket-qua/diem.csv': 'bai,diem\n', ...files });

test('a pack in the team shape is kept, listed for the team with what it holds, and given back byte for byte', async () => {
  const { req, stop } = await boot();
  try {
    const data = pack({}, { 'ghi-chu.txt': 'tệp ngoài cấu trúc', 'tools/phu.py': 'x = 1\n' });
    const up = await req('/api/pack', { fileName: 'C:\\du-an\\ple-pack-tuan-20261213.zip', data });
    assert.equal(up.status, 200, up.buf.toString('utf8').slice(0, 300));
    const p = up.json.pack;
    assert.equal(p.project, 'Kiểm bảng cáp');
    assert.equal(p.by, 'tuan');
    assert.equal(p.v, 1);
    assert.equal(p.fileName, 'ple-pack-tuan-20261213.zip', 'only the file name is kept, not the path on the member\'s disk');
    assert.equal(p.files, 7);
    assert.deepEqual(p.counts, { tool: 1, skill: 1, khac: 1 }, 'an unknown kind counts as "khac"');
    assert.deepEqual(p.next, ['Thêm kiểm dòng ngắn mạch'], 'only lines of text');
    assert.equal(p.items[1].path, 'skills/sut-ap.md', 'a path written with a backslash is read as written with a slash');
    assert.equal(p.warnings.length, 3);
    assert.match(p.warnings[0], /1 tệp nằm ngoài tools\/, skills\/, tai-lieu\/, ket-qua\/ \(ví dụ ghi-chu\.txt\)/);
    assert.match(p.warnings[1], /2 tệp chưa có dòng trong "items"/);
    assert.match(p.warnings[2], /1 dòng của "items" chưa ghi tệp đó làm gì/);
    // Anyone of the team sees it in the page's data and can download it.
    const state = (await req('/api/state')).json.state;
    assert.equal(state.packs.length, 1);
    assert.equal(state.packs[0].summary, 'Bộ tool kiểm bảng cáp hạ thế: sụt áp, dòng cho phép và cỡ ống.');
    assert.match(state.activity[0].what, /gửi gói dự án Kiểm bảng cáp/);
    const file = await req(`/api/pack-file/${p.id}`);
    assert.equal(file.status, 200);
    assert.match(file.disp, /attachment; filename="ple-pack-tuan-20261213\.zip"/);
    assert.equal(file.buf.toString('base64'), data, 'the zip as it was sent');
    const doc = await req(`/api/pack-doc/${p.id}`);
    assert.equal(doc.json.text, DOC);
    assert.equal((await req('/api/pack-file/p000000000')).status, 404);
  } finally { await stop(); }
});

test('a pack that is not in the shape is refused, and the answer says what to fix', async () => {
  const { req, stop } = await boot();
  try {
    const bad = async (data, fileName = 'goi.zip') => { const r = await req('/api/pack', { fileName, data }); return [r.status, (r.json.problems || [r.json.error]).join(' | ')]; };
    let [status, why] = await bad(makeZip({ 'tools/a.py': 'x = 1\n' }));
    assert.equal(status, 422);
    assert.match(why, /thiếu manifest\.json/);
    assert.match(why, /thiếu TOM-TAT\.md/);
    [status, why] = await bad(makeZip({ 'manifest.json': '{ not json', 'TOM-TAT.md': 'ngắn' }));
    assert.equal(status, 422);
    assert.match(why, /manifest\.json không đọc được như JSON/);
    assert.match(why, /TOM-TAT\.md quá ngắn/);
    [status, why] = await bad(pack({ format: 'khac/2', project: 'ab', summary: 'ngắn', items: 'không phải danh sách' }));
    assert.equal(status, 422);
    for (const rx of [/"format": "ple-pack\/1"/, /thiếu "project"/, /thiếu "summary"/, /thiếu danh sách "items"/]) assert.match(why, rx);
    [status, why] = await bad(pack({ items: [{ path: 'tools/khong-co.py', kind: 'tool', what: 'x' }] }));
    assert.equal(status, 422);
    assert.match(why, /kể 1 tệp không có trong gói: tools\/khong-co\.py/);
    // What must never go on the web: key files, grader output, text that looks like a key. The value is never repeated.
    [status, why] = await bad(pack({}, { '.env': 'A=1', 'grader/diem.json': '{}', 'tools/goi.py': `KEY = "AIza${'B'.repeat(35)}"\n` }));
    assert.equal(status, 422);
    assert.match(why, /Gói có \.env/);
    assert.match(why, /Gói có grader\/diem\.json/);
    assert.match(why, /tools\/goi\.py có đoạn giống khóa Google API/);
    assert.ok(!why.includes('AIzaBBBB'), 'the key itself is not in the answer');
    assert.deepEqual(await bad(Buffer.from('not a zip').toString('base64')).then(([s]) => s), 422);
    assert.equal((await bad(pack(), 'goi.rar'))[0], 400, 'only a .zip is taken');
    assert.equal((await bad('', 'goi.zip'))[0], 400);
    assert.equal((await bad(Buffer.alloc(3 * 1024 * 1024 + 1).toString('base64')))[0], 413);
    assert.equal((await req('/api/pack', { fileName: 'goi.zip', data: pack() }, 'nguoi-la')).status, 400, 'only a member of the team');
    assert.equal((await req('/api/state')).json.state.packs.length, 0, 'nothing refused is kept');
  } finally { await stop(); }
});

test('sending the same project again makes the next version; a folder zipped whole is read too; the sender or Châu deletes', async () => {
  const { req, stop } = await boot();
  try {
    const first = pack();
    const a = (await req('/api/pack', { fileName: 'goi-1.zip', data: first })).json.pack;
    // The second time the member zipped the folder itself, and wrote the project's name in another case.
    const inFolder = makeZip(Object.fromEntries(Object.entries({ 'manifest.json': manifest({ project: 'kiểm  BẢNG cáp', status: 'Đã thêm kiểm ngắn mạch.' }), 'TOM-TAT.md': DOC,
      'tools/kiem_cap.py': 'print("v2")\n', 'skills/sut-ap.md': '# Sụt áp\n', 'ket-qua/diem.csv': 'bai,diem\n' }).map(([k, v]) => [`ple-pack/${k}`, v])));
    const b = await req('/api/pack', { fileName: 'goi-2.zip', data: inFolder });
    assert.equal(b.status, 200, b.buf.toString('utf8').slice(0, 300));
    assert.equal(b.json.pack.id, a.id, 'the same pack');
    assert.equal(b.json.pack.v, 2);
    assert.equal(b.json.pack.status, 'Đã thêm kiểm ngắn mạch.');
    assert.equal(b.json.pack.warnings.length, 1, 'the folder name is not part of the paths: no file counts as outside the shape or unlisted');
    assert.match(b.json.pack.warnings[0], /chưa ghi tệp đó làm gì/);
    assert.deepEqual(b.json.pack.history.map((x) => [x.v, x.fileName]), [[1, 'goi-1.zip']]);
    assert.equal((await req(`/api/pack-file/${a.id}?v=1`)).buf.toString('base64'), first, 'the earlier version can still be downloaded');
    assert.equal((await req(`/api/pack-file/${a.id}`)).buf.toString('base64'), inFolder);
    assert.equal((await req(`/api/pack-doc/${a.id}`)).json.text, DOC);
    assert.equal((await req(`/api/pack-file/${a.id}?v=7`)).status, 404);
    // Another member's project of the same name is that member's own pack.
    const other = (await req('/api/pack', { fileName: 'goi.zip', data: pack() }, 'hung')).json.pack;
    assert.notEqual(other.id, a.id);
    const list = (await req('/api/state')).json.state.packs;
    assert.deepEqual(list.map((p) => [p.by, p.v]), [['hung', 1], ['tuan', 2]], 'newest first');
    assert.equal((await req('/api/pack-delete', { id: a.id }, 'hung')).status, 403);
    assert.equal((await req('/api/pack-delete', { id: a.id }, 'tuan')).status, 200);
    assert.equal((await req(`/api/pack-file/${a.id}`)).status, 404);
    assert.equal((await req(`/api/pack-file/${a.id}?v=1`)).status, 404, 'its earlier versions go with it');
    assert.equal((await req('/api/pack-delete', { id: other.id }, 'chau')).status, 200, 'Châu deletes any pack');
    assert.equal((await req('/api/state')).json.state.packs.length, 0);
  } finally { await stop(); }
});

test('the pack prompt asks for the shape the server checks, a .zip, and nothing that must not leave a member\'s machine', async () => {
  const { PACK_PROMPT } = await import('../public/packs.js').catch(() => ({}));
  const js = await readFile(join(ROOT, 'public', 'packs.js'), 'utf8');
  const prompt = PACK_PROMPT || js.slice(js.indexOf('export const PACK_PROMPT = `') + 28, js.indexOf('`;', js.indexOf('export const PACK_PROMPT = `')));
  for (const word of ['"format": "ple-pack/1"', 'manifest.json', 'TOM-TAT.md', 'tools/', 'skills/', 'tai-lieu/', 'ket-qua/', '"items"', '"path"', '"kind"', '"what"', '.zip', 'Compress-Archive', 'zip -r', '3 MB',
    '.env', 'grader/', 'artifacts/', 'Chỉ đọc và chép']) assert.ok(prompt.includes(word), `the prompt names ${word}`);
  for (const kind of ['tool', 'skill', 'tai-lieu', 'ket-qua', 'khac']) assert.ok(prompt.includes(kind), kind);
  const server = await readFile(join(ROOT, 'server.mjs'), 'utf8');
  assert.match(server, /const PACK_FORMAT = 'ple-pack\/1';/);
  assert.match(server, /const PACK_KINDS = \['tool', 'skill', 'tai-lieu', 'ket-qua', 'khac'\];/);
  // The prompt is the same for every member and every project: it names no task of the dataset.
  const tasks = JSON.parse(await readFile(join(ROOT, 'public', 'leaderboard.json'), 'utf8').catch(() => '{}'));
  assert.ok(!/fire-test|landscape-sheet|wind-diaphragm|lv-cable/.test(prompt) && typeof tasks === 'object');
  // The page: on the desk, with a button that copies the prompt; texts of a pack are escaped (h``), the summary through md().
  const desk = await readFile(join(ROOT, 'public', 'desks.js'), 'utf8');
  assert.match(desk, /\$\{packBox\(\)\}\$\{projectMap\(\)\}/, 'the box opens the desk, above the project map (Châu, 2026-12-17)');
  assert.match(js, /data-act="pk-copy">Chép prompt đóng gói/);
  assert.match(js, /id="pk-drop" tabindex="0" role="button"/, 'the drop zone works from the keyboard');
  assert.equal((js.match(/raw\(/g) || []).length, 2, 'two raw(): the drop zone icon (our own SVG) and the summary page, already escaped by md()');
  assert.match(js, /raw\(md\(text\)\)/);
});

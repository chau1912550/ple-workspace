// "Trao đổi chung" (public/chat.js on Bàn của tôi): the rules of lib/chat.mjs, then the routes on a server booted on a
// temporary data folder: POST /api/chat, POST /api/chat-delete, GET /api/chat-file/<id>, and the @Tên mention reaching
// the bell through the comments list (POST /api/comment-read).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { cleanText, cleanLink, fileProblem, safeFileName, threads, replyRoot, deletePlan, overflow, canDelete, CHAT_TEXT_MAX } from '../lib/chat.mjs';

const ROOT = join(import.meta.dirname, '..');

// ---------- the rules ----------
test('rules: text, link and file name are cleaned; secret and program files are refused', () => {
  assert.equal(cleanText('  a\r\nb\u0007  '), 'a\nb');
  assert.equal(cleanText('x'.repeat(CHAT_TEXT_MAX + 50)).length, CHAT_TEXT_MAX);
  assert.deepEqual(cleanLink(''), { link: '' });
  assert.equal(cleanLink('https://example.com/a b').link, 'https://example.com/a%20b');
  for (const bad of ['javascript:alert(1)', 'ftp://x.org/f', 'example.com', 'data:text/html,hi', 'https://u:p@example.com/']) assert.ok(cleanLink(bad).error, bad);
  assert.equal(safeFileName('C:\\Users\\a\\Bản vẽ <1>.pdf'), 'Bản vẽ _1_.pdf');
  for (const name of ['.env', '.env.local', 'prod.env', 'config.json', 'local.env', 'server.pem', 'my.key', 'id_rsa', 'id_ed25519.pub', 'credentials.json', '.npmrc', 'svc.p12']) {
    assert.match(fileProblem(name, 10), /khóa hay mật khẩu/, name);
  }
  assert.match(fileProblem('setup.exe', 10), /chạy được khi mở/);
  assert.match(fileProblem('a.pdf', 3 * 1024 * 1024 + 1), /quá 3 MB/);
  assert.match(fileProblem('a.pdf', 0), /trống/);
  for (const ok of ['bang-tinh.xlsx', 'ban-ve.pdf', 'tool.py', 'goi.zip', 'config.yaml', 'notes.md']) assert.equal(fileProblem(ok, 100), '', ok);
  assert.ok(canDelete('chau', { by: 'tuan' }) && canDelete('tuan', { by: 'tuan' }) && !canDelete('hung', { by: 'tuan' }));
});

test('rules: threads one level deep, newest activity first; deleting keeps a thread that has answers', () => {
  const m = (id, at, extra = {}) => ({ id, type: 'team', item: 'team', by: 'tuan', text: id, at, ...extra });
  const list = [m('C1', '2026-12-16T01:00:00Z'), m('C2', '2026-12-16T02:00:00Z'), m('C3', '2026-12-16T03:00:00Z', { reply: 'C1' }),
    { id: 'C9', type: 'ticket', item: 'T1', at: '2026-12-16T09:00:00Z' }];
  const t = threads(list);
  assert.deepEqual(t.map((x) => x.root.id), ['C1', 'C2'], 'the answer at 03:00 lifts its thread above C2');
  assert.deepEqual(t[0].replies.map((x) => x.id), ['C3']);
  assert.equal(replyRoot(list, 'C3').id, 'C1', 'an answer to an answer hangs on the first message');
  assert.equal(replyRoot(list, 'C404'), null);
  assert.deepEqual(deletePlan(list, 'C1'), { msg: list[0], remove: false, files: [] }, 'answered: stays as "Tin đã xóa"');
  assert.equal(deletePlan(list, 'C2').remove, true);
  assert.equal(deletePlan(list, 'C3').remove, true);
  assert.equal(deletePlan(list, 'C9'), null, 'not a chat message');
  const many = Array.from({ length: 5 }, (_, i) => m(`M${i}`, `2026-12-16T0${i}:00:00Z`, i === 0 ? { file: { key: 'k0' } } : {}));
  const o = overflow(many, 3);
  assert.deepEqual([...o.ids].sort(), ['M0', 'M1']);
  assert.deepEqual(o.files, ['k0']);
});

test('the chat module: every value through h``, no secret in the page, CSS kept to the design rules', async () => {
  const js = await readFile(join(ROOT, 'public', 'chat.js'), 'utf8');
  assert.match(js, /export function teamChatSection\(\)/);
  assert.ok(!/innerHTML\s*=/.test(js), 'no innerHTML: the section is painted from h`` only');
  assert.match(js, /rel="noopener noreferrer nofollow"/);
  const css = await readFile(join(ROOT, 'public', 'ws.css'), 'utf8');
  const part = css.slice(css.indexOf('"Trao đổi chung"'));
  assert.ok(part.length > 100, 'the chat CSS sits under its own comment line');
  assert.ok(!/border-left|box-shadow|text-shadow|filter:\s*drop-shadow/.test(part), 'no side stripe, no glow');
  assert.match(part, /font-size: 16px/, 'fields at 16px on a phone');
  assert.match(part, /min-height: 44px/, 'touch targets at 44px');
});

// ---------- the routes ----------
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/REDIS|UPSTASH|KV|STORAGE|REST_API|^VERCEL/i.test(k)));
let port = 5730; // 5731–5740 belong to this file
async function boot() {
  const p = ++port; const dir = await mkdtemp(join(tmpdir(), 'ple-chat-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...ENV, PORT: String(p), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('server did not start')), 9000);
    child.stdout.on('data', (d) => { if (String(d).includes(`:${p}`)) { clearTimeout(t); ok(); } });
    child.on('exit', (c) => { clearTimeout(t); no(new Error(`server exited ${c}`)); });
  });
  const req = async (path, body, { by = 'tuan', page = true } = {}) => {
    const headers = { 'content-type': 'application/json', ...(page ? { 'x-requested-with': 'ple' } : {}) };
    const r = await fetch(`http://localhost:${p}${path}`, body !== undefined ? { method: 'POST', headers, body: JSON.stringify({ ...body, by }) } : {});
    const type = r.headers.get('content-type') || '';
    const buf = Buffer.from(await r.arrayBuffer());
    return { status: r.status, disp: r.headers.get('content-disposition') || '', buf, json: type.includes('json') ? JSON.parse(buf.toString('utf8') || 'null') : null };
  };
  const chat = async () => (await req('/api/state')).json.state.comments.filter((c) => c.type === 'team');
  return { req, chat, dir, stop: async () => { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); } };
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
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');

test('a message with @Tên reaches that person\'s bell, is logged, and is read once that person opens the chat', async () => {
  const { req, chat, stop } = await boot();
  try {
    const r = await req('/api/chat', { text: '  Ai rảnh xem giúp bảng tải @Hưng @Châu @tuan? ', link: 'https://example.com/bang-tai' });
    assert.equal(r.status, 200, r.buf.toString('utf8').slice(0, 300));
    const m = r.json.message;
    assert.equal(m.type, 'team'); assert.equal(m.item, 'team'); assert.equal(m.by, 'tuan');
    assert.equal(m.text, 'Ai rảnh xem giúp bảng tải @Hưng @Châu @tuan?');
    assert.deepEqual(m.mentions.sort(), ['chau', 'hung'], 'names without accents too, never the writer');
    assert.equal(m.link, 'https://example.com/bang-tai');
    const s = (await req('/api/state')).json.state;
    // The bell (public/bell.js) lists comments whose mentions hold the person and that the person has not read.
    const bellOf = (u) => s.comments.filter((c) => c.mentions.includes(u) && !c.read?.[u]);
    assert.equal(bellOf('hung').length, 1); assert.equal(bellOf('chau').length, 1); assert.equal(bellOf('phuong').length, 0);
    assert.match(s.activity[0].what, /viết ở Trao đổi chung: "Ai rảnh xem giúp bảng tải/);
    assert.match(s.activity[0].what, /nhắc (Hưng, Châu|Châu, Hưng)/);
    assert.equal(s.activity[0].by, 'tuan');
    // Hưng opens the chat: the same read call as any comment thread.
    const read = await req('/api/comment-read', { type: 'team', id: 'team' }, { by: 'hung' });
    assert.equal(read.json.read, 1);
    const after = (await chat())[0];
    assert.ok(after.read.hung); assert.ok(!after.read.chau, 'Châu has not opened it yet');
    // Nothing to send, a bad link, a call not from the page, the generic comment route: refused.
    assert.equal((await req('/api/chat', { text: '   ' })).status, 400);
    assert.equal((await req('/api/chat', { text: 'xem', link: 'javascript:alert(1)' })).status, 400);
    assert.equal((await req('/api/chat', { text: 'xem' }, { page: false })).status, 403);
    assert.equal((await req('/api/chat', { text: 'xem' }, { by: 'ai-do' })).status, 400);
    assert.equal((await req('/api/comment', { type: 'team', id: 'team', text: 'lách' })).status, 404, 'chat messages only come through /api/chat');
    const long = await req('/api/chat', { text: 'x'.repeat(2600) });
    assert.equal(long.json.message.text.length, 2000);
  } finally { await stop(); }
});

test('a file goes with a message, comes back byte for byte as a download; key files and keys in text are refused', async () => {
  const { req, chat, dir, stop } = await boot();
  try {
    const text = 'cot,gia tri\nI,12.5\n';
    const r = await req('/api/chat', { text: '', fileName: 'C:\\may\\Bảng tải.csv', data: b64(text) }, { by: 'phuong' });
    assert.equal(r.status, 200, r.buf.toString('utf8').slice(0, 300));
    const f = r.json.message.file;
    assert.equal(f.name, 'Bảng tải.csv', 'only the name, not the folder on the sender\'s disk');
    assert.equal(f.size, Buffer.byteLength(text));
    const s = (await req('/api/state')).json.state;
    assert.match(s.activity[0].what, /tệp Bảng tải\.csv/);
    const dl = await req(`/api/chat-file/${r.json.message.id}`);
    assert.equal(dl.status, 200);
    assert.match(dl.disp, /^attachment; filename="/);
    assert.equal(dl.buf.toString('utf8'), text);
    // The bytes sit in the file store, not in the state.
    assert.ok(!JSON.stringify(s).includes(b64(text)));
    assert.ok((await readdir(join(dir, 'files'))).includes(f.key));
    // Refused by name.
    for (const name of ['.env', 'config.json', 'server.pem', 'deploy.key']) {
      const bad = await req('/api/chat', { text: 'gửi', fileName: name, data: b64('A=1\n') });
      assert.equal(bad.status, 400, name); assert.match(bad.json.error, /khóa hay mật khẩu/, name);
    }
    assert.equal((await req('/api/chat', { text: 'gửi', fileName: 'x.exe', data: b64('MZ') })).status, 400);
    // Refused by what is inside: a key file in a zip, a key in a text file (made at run time, so no key sits in this file).
    const inZip = await req('/api/chat', { text: 'gói', fileName: 'goi.zip', data: makeZip({ 'tool/run.py': 'print(1)\n', 'tool/.env': 'X=1\n' }) });
    assert.equal(inZip.status, 422); assert.match(inZip.json.error, /\.env/);
    const fake = `api_key = "${'k'.repeat(4)}${'Q7'.repeat(16)}"\n`;
    const inText = await req('/api/chat', { text: 'tool', fileName: 'tool.py', data: b64(fake) });
    assert.equal(inText.status, 422); assert.match(inText.json.error, /token ghi thẳng trong tệp/);
    const big = await req('/api/chat', { text: 'lớn', fileName: 'a.pdf', data: Buffer.alloc(3 * 1024 * 1024 + 10).toString('base64') });
    assert.equal(big.status, 413);
    assert.equal((await chat()).length, 1, 'nothing refused was kept');
    assert.equal((await readdir(join(dir, 'files'))).length, 1, 'no bytes of a refused file were kept');
  } finally { await stop(); }
});

test('answers stay one level deep; the writer or Châu takes a message back, nobody else', async () => {
  const { req, chat, dir, stop } = await boot();
  try {
    const root = (await req('/api/chat', { text: 'Ai nhận bài cơ khí tuần này?', fileName: 'ds.txt', data: b64('danh sach\n') }, { by: 'phuong' })).json.message;
    const a1 = (await req('/api/chat', { text: 'Tôi nhận @Phương', reply: root.id }, { by: 'hung' })).json.message;
    assert.equal(a1.reply, root.id); assert.deepEqual(a1.mentions, ['phuong']);
    const a2 = (await req('/api/chat', { text: 'Tôi phụ', reply: a1.id }, { by: 'tuan' })).json.message;
    assert.equal(a2.reply, root.id, 'an answer to an answer hangs on the first message');
    assert.equal((await req('/api/chat', { text: 'x', reply: 'C999' })).status, 404);
    assert.match((await req('/api/state')).json.state.activity[0].what, /^trả lời ở Trao đổi chung/);
    // Not the writer, not Châu: refused.
    const no = await req('/api/chat-delete', { id: root.id }, { by: 'hoc' });
    assert.equal(no.status, 403);
    // The writer takes back a first message that has answers: it stays as "Tin đã xóa", its file leaves.
    const del = await req('/api/chat-delete', { id: root.id }, { by: 'phuong' });
    assert.equal(del.status, 200); assert.equal(del.json.kept, true);
    let list = await chat();
    const tomb = list.find((c) => c.id === root.id);
    assert.equal(tomb.deleted, true); assert.equal(tomb.text, ''); assert.equal(tomb.file, undefined);
    assert.equal((await req(`/api/chat-file/${root.id}`)).status, 404);
    assert.deepEqual(await readdir(join(dir, 'files')), [], 'the file\'s bytes are deleted');
    assert.equal((await req('/api/chat', { text: 'muộn', reply: root.id })).status, 404, 'no answer to a message taken back');
    assert.equal((await req('/api/chat-delete', { id: root.id }, { by: 'phuong' })).status, 404);
    // Châu takes back anyone's answer; the writer their own. The last answer gone, the "Tin đã xóa" line goes too.
    assert.equal((await req('/api/chat-delete', { id: a1.id }, { by: 'chau' })).status, 200);
    assert.match((await req('/api/state')).json.state.activity[0].what, /xóa một tin của Hưng ở Trao đổi chung/);
    assert.equal((await req('/api/chat-delete', { id: a2.id }, { by: 'tuan' })).status, 200);
    list = await chat();
    assert.deepEqual(list, []);
  } finally { await stop(); }
});

// Put one file on the web's "Tài liệu" page from Châu's machine, without the browser: the same row and activity line
// as an upload through the page (/api/file in server.mjs), written straight to the store. For files Claude or a
// script made on the machine (a prompt, a report) that the team should see on the web.
//   node --env-file=.env.vercel tools/post-file.mjs <file> [--by chau] [--name x.md] [--disc G] [--kind ghi_chu]
//        [--topic "..."] [--use "..."] [--license tu_lam] [--target tham_khao] [--again]
//   node tools/post-file.mjs <file> --local      the machine's copy (.data/) instead of the web
// Needs the store's REST address and token in env (KV_REST_API_URL + KV_REST_API_TOKEN) or config.json "redis", as
// tools/sync-vercel.mjs does. Prints the new row and its link, never the token. Refuses a second copy of the same name by
// the same person unless --again. Same limits as the page: at most 3 MB, no .html/.js/.zip and the like.
import { readFile } from 'node:fs/promises';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { fileBackend, redisBackend, redisEnv } from '../lib/backend.mjs';

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..');
const VALUED = ['by', 'name', 'disc', 'kind', 'topic', 'use', 'license', 'target'];
const opts = {}, flags = new Set(), rest = [];
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i], k = a.startsWith('--') ? a.slice(2) : null;
  if (k && VALUED.includes(k)) opts[k] = process.argv[++i] ?? '';
  else if (k) flags.add(k);
  else rest.push(a);
}
const opt = (name, dflt) => opts[name] ?? dflt;
const flag = (name) => flags.has(name);
const path = rest[0];
if (!path) { console.error('Cách dùng: node --env-file=.env.vercel tools/post-file.mjs <tệp> [--by chau] [--topic "..."] [--kind ghi_chu]'); process.exit(1); }

const USERS = ['chau', 'phuong', 'hoc', 'tuan', 'hung'];
const KIND = ['tieu_chuan', 'sach', 'catalogue', 'bang_tra', 'script', 'mau', 'vi_du', 'ghi_chu'];
const DISC = ['E', 'M', 'F', 'C', 'S', 'G'];
const BLOCKED = ['html', 'htm', 'svg', 'js', 'exe', 'bat', 'cmd', 'ps1', 'sh', 'zip'];
const MAX_UPLOAD = 3 * 1024 * 1024;
const EXTRA = () => ({ tickets: [], verdicts: {}, tests: [], activity: [], harnessTodo: {}, versions: [], engChecks: {}, comments: [], proposals: [], kanban: [] });

const by = opt('by', 'chau');
const name = String(opt('name', basename(path))).replace(/\\/g, '/').split('/').filter((p) => p && p !== '..').join('/').slice(0, 200);
const ext = (name.split('.').pop() || '').toLowerCase();
const meta = { disc: opt('disc', 'G'), topic: opt('topic', ''), kind: opt('kind', 'ghi_chu'), license: opt('license', 'tu_lam'),
  target: opt('target', 'tham_khao'), use: opt('use', ''), link: '', fromZip: '' };
const bad = [!USERS.includes(by) && `--by phải là một trong ${USERS.join(', ')}`, !KIND.includes(meta.kind) && `--kind phải là một trong ${KIND.join(', ')}`,
  !DISC.includes(meta.disc) && `--disc phải là một trong ${DISC.join(', ')}`, BLOCKED.includes(ext) && `web không nhận tệp .${ext}`,
  !['tu_lam', 'cong_khai', 'ban_quyen'].includes(meta.license) && '--license sai', !['tham_khao', 'harness'].includes(meta.target) && '--target sai'].filter(Boolean);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
const data = await readFile(path);
if (data.length > MAX_UPLOAD) { console.error('Tệp quá 3 MB: web không nhận'); process.exit(1); }

let BE;
if (flag('local')) {
  const CONFIG = JSON.parse(await readFile(join(HERE, 'config.json'), 'utf8').catch(() => readFile(join(HERE, 'config.example.json'), 'utf8')));
  BE = fileBackend({ project: CONFIG.project, digests: CONFIG.digests, data: process.env.PLE_DATA_DIR || join(HERE, '.data') });
} else {
  const CONFIG = JSON.parse(await readFile(join(HERE, 'config.json'), 'utf8').catch(() => '{}'));
  const creds = redisEnv() || (CONFIG.redis?.url && CONFIG.redis?.token ? { url: CONFIG.redis.url, token: CONFIG.redis.token } : null);
  if (!creds) { console.error('Chưa có địa chỉ và khóa của kho: chạy với --env-file=.env.vercel (xem docs/DEPLOY.md).'); process.exit(1); }
  BE = redisBackend(creds);
}

// Same steps as /api/file: store the bytes under a new id, add the row on top, one activity line, save only if nobody
// saved since the state was read (on a clash, read again and redo, as retrying() does in server.mjs).
for (let attempt = 0; ; attempt++) {
  const got = await BE.loadState();
  if (!got) { console.error('Kho chưa có state: mở web một lần để tạo, rồi chạy lại.'); process.exit(1); }
  const state = JSON.parse(got.raw);
  for (const [k, v] of Object.entries(EXTRA())) if (state[k] === undefined) state[k] = v;
  state.files = state.files || [];
  const same = state.files.find((f) => f.name === name && f.by === by);
  if (same && !flag('again')) { console.error(`Đã có ${name} của ${by} (id ${same.id}, ${same.at}). Thêm --again nếu muốn đăng bản nữa.`); process.exit(2); }
  const id = `f${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
  await BE.putFile(id, data);
  const row = { id, name, ext, size: data.length, ...meta, by, at: new Date().toISOString(), status: 'nhap' };
  state.files.unshift(row);
  state.activity.unshift({ at: row.at, by, what: `tải lên ${name}`.slice(0, 240), href: `#/tai-lieu?f=${id}` });
  state.activity.length = Math.min(state.activity.length, 200);
  try {
    await BE.saveState(JSON.stringify(state, null, 1), got.tag);
    console.log(`Đã đăng ${name} (${data.length.toLocaleString('vi-VN')} byte) lên ${BE.kind === 'redis' ? 'web' : 'bản ở máy'}, người đăng ${by}.`);
    console.log(`id ${id} · ${BE.kind === 'redis' ? 'https://ple-workspace.vercel.app/' : 'http://localhost:5182/'}#/tai-lieu?f=${id}`);
    break;
  } catch (e) {
    await BE.delFile(id).catch(() => {});
    if (e.code !== 'CONFLICT' || attempt >= 5) throw e;
    await new Promise((r) => setTimeout(r, 60 * (attempt + 1)));
  }
}

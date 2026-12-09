// Push the hackathon project's data to the web on Vercel (its Upstash Redis store), and make the five accounts the
// first time. Run from the ple-workspace folder, on Châu's machine (or the run machine):
//   node tools/sync-vercel.mjs                  notes, task briefs, scores, run digests, run metrics; missing accounts
//   node tools/sync-vercel.mjs --reset tuan     a new temporary password (several: --reset phuong,hoc,tuan,hung)
//   node tools/sync-vercel.mjs --accounts-only --reset tuan   only the accounts, without pushing the project's data again
//   node tools/sync-vercel.mjs --import-state   also copy .data/ (state, files, uploaded runs) once, if the web has none
// Needs the store's REST address and token: env KV_REST_API_URL + KV_REST_API_TOKEN, or "redis": { "url", "token" } in
// config.json (that file stays out of git). Prints counts and temporary passwords only, never the token.
// Sends: skills/*.md, docs/tasks/_briefs/*.md + INDEX.tsv, the score fields of results/*/run-*/summary.json, the run
// digests and catalog.json from team-web/prototype/data, and the team's run metrics (results/_compare/run-metrics.json,
// known fields only: the Bảng điểm page). Never grader/, artifacts/ or anything else under results/.
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileBackend, redisBackend, redisEnv } from '../lib/backend.mjs';
import { USERS, newAccount } from '../lib/auth.mjs';

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const CONFIG = JSON.parse(await readFile(join(HERE, 'config.json'), 'utf8').catch(() => readFile(join(HERE, 'config.example.json'), 'utf8')));
const creds = redisEnv() || (CONFIG.redis?.url && CONFIG.redis?.token ? { url: CONFIG.redis.url, token: CONFIG.redis.token } : null);
if (!creds) {
  console.error(`Chưa có địa chỉ và khóa của kho dữ liệu.
Lấy ở Vercel → dự án ple-workspace → Storage → kho Upstash → .env.local (hai dòng KV_REST_API_URL và KV_REST_API_TOKEN),
rồi đặt vào config.json thành "redis": { "url": "...", "token": "..." }, hoặc đặt hai biến môi trường đó, rồi chạy lại.`);
  process.exit(1);
}
const NAME = { chau: 'Châu', phuong: 'Phương', hoc: 'Học', tuan: 'Tuấn', hung: 'Hưng' };
const web = redisBackend(creds);
const local = fileBackend({ project: CONFIG.project, digests: CONFIG.digests, data: process.env.PLE_DATA_DIR || join(HERE, '.data') });

// 1. The project's data, as one bundle (skipped with --accounts-only).
if (!flag('--accounts-only')) {
const { files, tsv } = await local.briefs();
const KEEP = ['task', 'run', 'date', 'score', 'status', 'harness', 'model', 'judge', 'seconds', 'measured'];
const summaries = (await local.summaries()).map((s) => Object.fromEntries(KEEP.filter((k) => s[k] !== undefined).map((k) => [k, s[k]])));
const digests = {};
for (const name of await local.digestNames()) if (name !== 'catalog.json') digests[name] = await local.digest(name);
const bundle = { at: new Date().toISOString(), skills: Object.fromEntries(await local.skills()), briefs: Object.fromEntries(files), tsv,
  summaries, digests, catalog: await local.catalog(), metrics: await local.metrics() };
const raw = Buffer.from(JSON.stringify(bundle), 'utf8');
await web.putBig('plews:src', raw);
console.log(`Đã đẩy dữ liệu dự án lên web: ${Object.keys(bundle.skills).length} note, ${files.length} đề, ${summaries.length} điểm, ${Object.keys(digests).length} bản tóm tắt log, ${bundle.metrics.runs.length} lượt có số liệu chi phí (${Math.round(raw.length / 1024)} KB).`);
}

// 2. Accounts: make the missing ones; --reset <name> gives one person a new temporary password.
const users = (await web.kv.get('plews:users')) || {};
const temps = [];
for (const id of USERS) {
  if (users[id]) continue;
  const { temp, rec } = await newAccount();
  users[id] = rec; temps.push([id, temp]);
}
const ri = args.indexOf('--reset');
if (ri >= 0) {
  const ids = String(args[ri + 1] || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (!ids.length || ids.some((id) => !USERS.includes(id))) { console.error(`--reset cần tên, cách nhau bằng dấu phẩy: ${USERS.join(', ')}`); process.exit(1); }
  for (const id of ids) {
    const { temp, rec } = await newAccount();
    users[id] = { ...rec, tv: (users[id]?.tv || 0) + 1 }; temps.push([id, temp]);
    await web.kv.del(`plews:fail:${id}`);
  }
}
if (temps.length) {
  await web.kv.set('plews:users', users);
  console.log('\nMật khẩu tạm (chỉ hiện lần này; mỗi người đăng nhập rồi đổi sang mật khẩu của mình):');
  for (const [id, temp] of temps) console.log(`  ${NAME[id].padEnd(7)} ${id.padEnd(7)} ${temp}`);
} else console.log('Tài khoản: đủ 5 người, không đổi gì.');

// 3. Once: the team's data from this machine (.data/) when the web has none yet.
if (flag('--import-state')) {
  const there = await web.redis.cmd('GET', 'plews:state');
  const st = await local.loadState();
  if (there) console.log('\nBỏ qua --import-state: web đã có dữ liệu của đội, không ghi đè.');
  else if (!st) console.log('\nBỏ qua --import-state: máy này chưa có .data/state.json.');
  else {
    const state = JSON.parse(st.raw);
    let nf = 0; let nr = 0;
    for (const f of state.files || []) { const b = await local.getFile(f.id); if (b) { await web.putFile(f.id, b); nf++; } }
    for (const t of await local.runNames()) {
      const zip = await local.getRunZip(t); const d = await local.getRun(t);
      if (zip && d) { await web.putRun(t, zip, JSON.stringify(d)); nr++; }
    }
    await web.saveState(st.raw, '');
    console.log(`\nĐã chép dữ liệu của đội lên web: ${(state.lessons || []).length} bài học, ${nf} tệp, ${nr} lượt chạy tải lên.`);
  }
}

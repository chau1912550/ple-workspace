// Put a member's harness on the Harness page of the web on Vercel (Redis), with the same checks as the drop zone
// (POST /api/harness-zip): the zip rules of public/hcrules.mjs (key files refuse it), text that looks like a key, the
// 3 MB cap. Writes the cleaned zip (hc-zip-<member>.zip) and its record (hc-meta-<member>.json), and, when given, the
// card's name and description. For Châu, who may send for anyone on the page; a member sends their own from the page.
//
//   node --env-file=.env.vercel tools/put-harness.mjs <member> <harness.zip> [--label "<tên>"] [--note-file <tệp.txt>] [--by chau] [--keep-about]
//
// Prints what it stored, never a key. Nothing is written when a check fails.
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { redisBackend, redisEnv } from '../lib/backend.mjs';
import { readHarnessZip, cleanAbout } from '../lib/harnesscheck.mjs';

const USERS = ['chau', 'phuong', 'hoc', 'tuan', 'hung'];
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const label = opt('--label'); const noteFile = opt('--note-file'); const by = opt('--by') || 'chau';
// --keep-about: a name and description already on the card stay (tools/publish_harness.py: never over what Châu wrote).
const keepAbout = args.includes('--keep-about'); if (keepAbout) args.splice(args.indexOf('--keep-about'), 1);
const [member, zipPath] = args;
const die = (m) => { console.error(m); process.exit(1); };
if (!USERS.includes(member) || !zipPath) die('Cách dùng: node --env-file=.env.vercel tools/put-harness.mjs <chau|phuong|hoc|tuan|hung> <harness.zip> [--label …] [--note-file …] [--by chau]');
if (!USERS.includes(by)) die(`--by phải là một trong ${USERS.join(', ')}`);
const creds = redisEnv();
if (!creds) die('Chưa có biến kết nối Redis: chạy với --env-file=.env.vercel');
// toolProblems lives in server.mjs (the route uses it); importing it there starts no server.
const { toolProblems } = await import('../server.mjs');

const buf = await readFile(zipPath);
const got = readHarnessZip(buf);
if (got.error) die(`Không nhận: ${got.error}`);
const secrets = toolProblems('harness.zip', 'zip', got.value.zip);
if (secrets.length) die(`Không nhận: ${secrets.slice(0, 3).join('; ')}`);
const be = redisBackend(creds);
const old = await be.getFile(`hc-meta-${member}.json`).then((b) => (b ? JSON.parse(b.toString('utf8')) : null)).catch(() => null);
const kept = old && (old.label || old.note) ? { label: old.label || '', note: old.note || '', about_by: old.about_by || '', about_at: old.about_at || '' } : null;
const about = keepAbout && kept ? kept
  : label !== undefined || noteFile !== undefined
    ? { ...cleanAbout({ label, note: noteFile ? await readFile(noteFile, 'utf8') : '' }), about_by: by, about_at: new Date().toISOString() } : kept || {};
const rec = { at: new Date().toISOString(), by, name: basename(zipPath).replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120), bytes: buf.length, ...got.value.record, ...about };
await be.putFile(`hc-zip-${member}.zip`, got.value.zip);
await be.putFile(`hc-meta-${member}.json`, Buffer.from(JSON.stringify(rec), 'utf8'));
console.log(`Đã đưa harness của ${member} lên web: ${rec.files_count} tệp giữ, ${rec.skipped} bỏ qua, gốc "${rec.root}", mã ${rec.overall.slice(0, 12)}…${rec.label ? `, tên "${rec.label}"` : ''}${rec.note ? `, mô tả ${rec.note.length} ký tự` : ''}.`);

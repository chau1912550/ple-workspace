// Copy the public leaderboard into the web: node tools/pull-leaderboard.mjs
// Reads <project>/results/_public/leaderboard.json (made by the hackathon project's tools/fetch_leaderboard.py from
// https://ple-bench.com/leaderboard; public data, safe to commit) and writes public/leaderboard.json minified. The
// Bảng điểm page (public/scoreboard.js) reads that copy as a static file, on the machine and on Vercel alike.
// <project> is "project" in config.json (config.example.json when there is no config.json). Run it again after the
// project fetches a newer leaderboard, then commit public/leaderboard.json. Touches nothing else: no store, no network.
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = JSON.parse(await readFile(join(HERE, 'config.json'), 'utf8').catch(() => readFile(join(HERE, 'config.example.json'), 'utf8')));
const SRC = join(CONFIG.project, 'results', '_public', 'leaderboard.json');
const OUT = join(HERE, 'public', 'leaderboard.json');

let data;
try { data = JSON.parse((await readFile(SRC, 'utf8')).replace(/^\uFEFF/, '')); } catch (e) {
  console.error(`Không đọc được ${SRC} (${e.code || e.message}). Chạy tools/fetch_leaderboard.py ở dự án mẹ trước.`);
  process.exit(1);
}
// The page needs the three sets, each with the overall table: refuse a file that would leave it empty.
const missing = ['dev', 'test', 'all'].filter((k) => !Array.isArray(data?.sets?.[k]?.domains?.overall?.rows) || !data.sets[k].domains.overall.rows.length);
if (missing.length) {
  console.error(`Tệp nguồn thiếu bộ ${missing.join(', ')} (cần sets.dev, sets.test, sets.all, mỗi bộ có domains.overall.rows): không ghi gì.`);
  process.exit(1);
}
const text = JSON.stringify(data);
await writeFile(OUT, text);
const rows = Object.values(data.sets).reduce((n, s) => n + Object.values(s.domains).reduce((m, d) => m + (d.rows || []).length, 0), 0);
console.log(`Đã chép bảng công khai vào public/leaderboard.json: lấy lúc ${data.fetched || 'không rõ'}, ${Math.round(Buffer.byteLength(text) / 1024)} KB (${Object.keys(data.sets).length} bộ, ${rows} hàng).`);

// Run before every push (the GitHub repo is public): node tools/leak-scan.mjs
// 1. Does any file to publish, or any line ever committed, share 9 consecutive words with a task brief
//    (hackathon/docs/tasks/_briefs, whole text)? Prints file names and counts only, never the matched text.
// 2. Does any file to publish look like it holds a key or token (common key patterns)? Prints file and line only.
// 3. Is any private file tracked (.data/, config.json, .env*)?
// 4. Does any file to publish name an account: a billing account id, a support case number, a personal e-mail, or one
//    of the terms in private-terms.txt (kept out of git, one per line: project ids, account ids, names not to publish)?
//    Prints file and line only.
// Exit code 1 when anything is found.
import { readFile, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = JSON.parse(await readFile(join(REPO, 'config.json'), 'utf8').catch(() => readFile(join(REPO, 'config.example.json'), 'utf8')));
const BRIEFS = join(CONFIG.project, 'docs', 'tasks', '_briefs');
const words = (t) => String(t).toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+/gu) || [];
const grams = (w, n = 9) => { const out = []; for (let i = 0; i + n <= w.length; i++) out.push(w.slice(i, i + n).join(' ')); return out; };
const git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
let hits = 0;

const g = new Map();
for (const f of (await readdir(BRIEFS)).filter((x) => x.endsWith('.md') && x !== 'README.md')) {
  for (const x of grams(words(await readFile(join(BRIEFS, f), 'utf8')))) if (!g.has(x)) g.set(x, f);
}
const files = [...git('ls-files').split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean);
const text = (f) => (/\.(png|jpg|jpeg|gif|zip|ico|webp|pdf)$/i.test(f) ? Promise.resolve('') : readFile(join(REPO, f), 'utf8').catch(() => ''));
for (const f of files) {
  const found = new Set(grams(words(await text(f))).filter((x) => g.has(x)).map((x) => g.get(x)));
  if (found.size) { hits++; console.log(`ĐỀ   ${f}: trùng 9 chữ liên tiếp với ${found.size} đề`); }
}
const added = {}; let commit = '';
for (const line of git('log', '-p', '--all', '--no-color', '--format=@@commit %h').split('\n')) {
  if (line.startsWith('@@commit ')) { commit = line.slice(9); continue; }
  if (line.startsWith('+') && !line.startsWith('+++')) (added[commit] ||= []).push(line.slice(1));
}
for (const [c, lines] of Object.entries(added)) {
  const found = new Set(grams(words(lines.join('\n'))).filter((x) => g.has(x)).map((x) => g.get(x)));
  if (found.size) { hits++; console.log(`ĐỀ   commit ${c}: dòng thêm vào trùng 9 chữ với ${found.size} đề`); }
}

const SECRET = /AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|ghp_[0-9A-Za-z]{36}|github_pat_[0-9A-Za-z_]{20,}|hf_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9]{20,}|xox[bp]-[0-9A-Za-z-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY|rediss?:\/\/[^\s'"]*:[^\s'"@]{12,}@|[A-Za-z0-9-]+\.upstash\.io/;
for (const f of files) {
  (await text(f)).split('\n').forEach((l, i) => { if (SECRET.test(l)) { hits++; console.log(`KHÓA ${f}:${i + 1}: giống key hay token`); } });
}
const ACCOUNT = /\b[0-9A-F]{6}-[0-9A-F]{6}-[0-9A-F]{6}\b|\bcase \d{6,}\b|[\w.+-]+@(?!users\.noreply\.github\.com|anthropic\.com|[\w.-]*example)[\w-]+(?:\.[\w-]+)*\.(?:com|vn|org|net|io|edu)\b/i;
const terms = (await readFile(join(REPO, 'private-terms.txt'), 'utf8').catch(() => '')).split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#'));
for (const f of files) {
  if (f === 'tools/leak-scan.mjs') continue; // the patterns themselves
  (await text(f)).split('\n').forEach((l, i) => {
    if (ACCOUNT.test(l)) { hits++; console.log(`TÀI KHOẢN ${f}:${i + 1}: giống mã tài khoản, số hồ sơ hay email cá nhân`); }
    else if (terms.some((t) => l.toLowerCase().includes(t.toLowerCase()))) { hits++; console.log(`TÀI KHOẢN ${f}:${i + 1}: có một cụm trong private-terms.txt`); }
  });
}
const priv = files.filter((f) => /^\.data\/|(^|\/)config\.json$|(^|\/)\.env/.test(f));
for (const f of priv) { hits++; console.log(`RIÊNG ${f}: tệp riêng đang nằm trong git`); }

console.log(`Đã quét ${files.length} tệp, ${Object.keys(added).length} commit, ${g.size} cụm 9 chữ của đề: ${hits ? `${hits} chỗ cần xem` : 'sạch'}.`);
process.exit(hits ? 1 : 0);

// Write one published knowledge version out as plain files, for the hackathon project's tools/pull_knowledge_web.py
// (the bridge "viết trên web → vào harness thật"). This tool only reads the store and writes into the folder it is
// given; it never touches the project's skills/ or resources/ (the pull script on the project's side does that).
//   node tools/export-published.mjs --out <thư mục>                          the version in .data/ of this machine
//   node --env-file=.env.vercel tools/export-published.mjs --out <thư mục>   the version on the web (Upstash Redis)
//   ... --version 3                                                          an earlier version (default: the newest)
// Writes <out>/skills/*.md, <out>/resources/**, and <out>/manifest.json:
//   { version, at, by, source: "web" | "local", files: [{ path, bytes, sha256 }] }
// Prints counts only, never a key. Exit 0 with version 0 and no files when nothing has been published yet.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { fileBackend, redisBackend, redisEnv, pubPath } from '../lib/backend.mjs';

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const val = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const die = (msg) => { console.error(msg); process.exit(1); };

const CONFIG = JSON.parse(await readFile(join(HERE, 'config.json'), 'utf8').catch(() => readFile(join(HERE, 'config.example.json'), 'utf8')).catch(() => '{}'));
const out = val('--out');
if (!out) die('Thiếu --out <thư mục>: nơi ghi bản kiến thức đã xuất bản.');
const outDir = resolve(out);
// The web side never writes into the project's knowledge folders, not even through this tool.
if (CONFIG.project) {
  for (const sub of ['skills', 'resources']) {
    const guard = resolve(CONFIG.project, sub);
    if (outDir === guard || outDir.startsWith(guard + sep)) die(`Không ghi vào ${guard}: chỉ tools/pull_knowledge_web.py của dự án mẹ ghi vào đó. Chọn thư mục khác cho --out.`);
  }
}
if ((await readdir(outDir).catch(() => [])).length) die(`Thư mục ${outDir} đã có tệp: chọn một thư mục trống.`);

const creds = redisEnv() || (CONFIG.redis?.url && CONFIG.redis?.token ? { url: CONFIG.redis.url, token: CONFIG.redis.token } : null);
const useWeb = !!creds && !args.includes('--local');
if (!useWeb && !CONFIG.project) die('Chưa có config.json (đường dẫn dự án) và cũng không có khóa kho của web.');
const be = useWeb ? redisBackend(creds) : fileBackend({ project: CONFIG.project, digests: CONFIG.digests, data: process.env.PLE_DATA_DIR || join(HERE, '.data') });

const got = await be.loadState();
const state = got ? JSON.parse(got.raw) : { published: { version: 0 }, versions: [] };
const newest = Number(state.published?.version || 0);
const version = val('--version') === undefined ? newest : Number(val('--version'));
if (!Number.isInteger(version) || version < 0 || version > newest) die(`Không có phiên bản ${val('--version')}: bản mới nhất là ${newest}.`);
const meta = (state.versions || []).find((v) => v.version === version) || {};

const files = [];
for (const path of version ? await be.listPublished(version) : []) {
  const parts = pubPath(path);
  const buf = parts ? await be.getPublished(version, path) : null;
  if (!buf) die(`Không đọc được ${path} của phiên bản ${version}: bản này đang được ghi hay đã bị xóa. Thử lại sau.`);
  const full = join(outDir, ...parts);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, buf);
  files.push({ path, bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex') });
}
// A version the store says exists must have files: an empty list here means the wrong store, not "nothing to pull".
if (version && !files.length) die(`Phiên bản ${version} không có tệp nào ở ${useWeb ? 'kho của web' : '.data/published'}: kiểm lại nguồn (thêm hay bỏ --env-file).`);
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'manifest.json'), JSON.stringify({ version, at: meta.at || state.published?.at || null, by: meta.by || state.published?.by || null,
  source: useWeb ? 'web' : 'local', files }, null, 1));
console.log(version ? `Đã ghi phiên bản kiến thức ${version} (${useWeb ? 'từ web' : 'từ .data của máy này'}): ${files.length} tệp vào ${outDir}`
  : `Chưa có phiên bản kiến thức nào được xuất bản (${useWeb ? 'web' : '.data của máy này'}): không có gì để kéo.`);

// Where the workspace keeps its data. Two backends with the same functions, chosen in server.mjs:
// - files (the machine): reads the hackathon project (skills/, task briefs, results summaries, run digests, run
//   metrics) and writes only under .data/ of this folder.
// - Redis (the web on Vercel): Upstash REST, env KV_REST_API_URL + KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL +
//   UPSTASH_REDIS_REST_TOKEN). The hackathon data arrives as one "source bundle" that tools/sync-vercel.mjs pushes from
//   Châu's machine; the team's own data (state, files, uploaded runs, published versions) lives only there.
// Big values (state, files, zips, the bundle) are split into chunks of at most CHUNK base64 characters, one key each,
// so no Upstash request comes near its size limit. A small "head" key says which chunks make the current value.
// Every key starts with "plews:": the team's older web (team-web) keeps "ple:" keys, and a store may serve both.
import { readFile, writeFile, readdir, mkdir, rm, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg, code) => Object.assign(new Error(msg), { code });
const EMPTY_CATALOG = { classes: {}, flags: {} };

// The team's own runs with their cost metrics: results/_compare/run-metrics.json, written by the hackathon project.
// One shape for both backends and for the page: known fields only, text capped, a number or null (never NaN or text),
// newest run first. Nothing here yet (no file, an older source bundle): an empty list.
const METRIC_TEXT = { task: 120, run: 160, harness: 60, route: 12, model: 80, effort: 20, started: 30, status: 20 };
const METRIC_NUM = ['minutes', 'model_min', 'model_calls', 'tool_calls', 'prompt_mtok', 'cache_share', 'out_ktok', 'think_ktok', 'usd', 'final_chars', 'score'];
export function runMetrics(m) {
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const src = m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  const runs = (Array.isArray(src.runs) ? src.runs : []).filter((r) => r && typeof r === 'object' && !Array.isArray(r)).slice(0, 2000).map((r) => ({
    ...Object.fromEntries(Object.entries(METRIC_TEXT).map(([k, n]) => [k, String(r[k] ?? '').slice(0, n)])),
    ...Object.fromEntries(METRIC_NUM.map((k) => [k, num(r[k])])),
    usd_is_estimate: r.usd_is_estimate === true,
  })).sort((a, b) => b.started.localeCompare(a.started) || b.run.localeCompare(a.run));
  const price = src.price && typeof src.price === 'object' ? Object.fromEntries(['input', 'cache', 'output'].map((k) => [k, num(src.price[k])])) : null;
  return { updated: src.updated ? String(src.updated).slice(0, 30) : null, price, runs };
}

// What the hackathon project packs for the team (its tools/pack_for_team.py writes dist/index.json and the zips):
// versions of the team's harness, the tool groups, and the work of each run (final message, delivered files; never
// grader output). One shape for both backends and for the page: known fields only, text capped, a number or null,
// people only from the team. Nothing packed yet (no file, an older source bundle): empty lists.
export const DIST_KINDS = ['harness', 'tools', 'works'];
export const DIST_ID = /^\w[\w.-]{2,119}$/;
const TEAM = ['chau', 'phuong', 'hoc', 'tuan', 'hung'];
export function distIndex(d) {
  const src = d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  const txt = (v, n) => String(v ?? '').slice(0, n);
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const rows = (v, max) => (Array.isArray(v) ? v : []).filter((r) => r && typeof r === 'object' && !Array.isArray(r) && DIST_ID.test(String(r.id ?? ''))).slice(0, max);
  const inner = (v, max) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object').slice(0, max);
  const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : '');
  return {
    made: src.made ? txt(src.made, 30) : null,
    harness: rows(src.harness, 10).map((r) => ({ id: String(r.id), made: txt(r.made, 30), commit: txt(r.commit, 16), sha256: txt(r.sha256, 64), bytes: num(r.bytes),
      raw_bytes: num(r.raw_bytes), files: num(r.files), hard_paths: num(r.hard_paths),
      // Which knowledge version of the web was in skills/ when this pack was built (tools/pull_knowledge_web.py of the
      // project writes the marker the pack reads); null: none pulled yet.
      knowledge_version: num(r.knowledge_version), knowledge_pulled: txt(r.knowledge_pulled, 30),
      parts: inner(r.parts, 12).map((p) => ({ name: txt(p.name, 60), files: num(p.files), what: txt(p.what, 300) })), howto: txt(r.howto, 20000),
      // A member's own pack (tools/add_member_pack.py of the project): who, its name and a description; the team's packs
      // have none of these.
      by: TEAM.includes(r.by) ? r.by : '', label: txt(r.label, 80), note: txt(r.note, 4000),
      // Where the pack comes from (may-chau: Châu's machine; bundle: the team's bundle repo) and when its content changed
      // last; the newer of the two is the main harness (tools/publish_harness.py of the project).
      source: ['may-chau', 'bundle'].includes(r.source) ? r.source : '', changed: txt(r.changed, 40) })),
    // The id of the main harness, the one "Bản mới nhất" shows; null: the newest of the team's own packs.
    main: DIST_ID.test(String(src.main ?? '')) ? String(src.main) : null,
    tools: rows(src.tools, 40).map((r) => ({ id: String(r.id), name: txt(r.name, 80), what: txt(r.what, 300), paid: r.paid === true, bytes: num(r.bytes), sha256: txt(r.sha256, 64),
      runners: (Array.isArray(r.runners) ? r.runners : []).filter((u) => TEAM.includes(u)),
      files: inner(r.files, 80).map((f) => ({ name: txt(f.name, 80), what: txt(f.what, 220), hard_path: f.hard_path === true })) })),
    works: rows(src.works, 2000).map((r) => ({ id: String(r.id), task: txt(r.task, 120), run: txt(r.run, 160), date: txt(r.date, 30), harness: txt(r.harness, 60), model: txt(r.model, 80),
      route: ['api', 'plan', 'cu'].includes(r.route) ? r.route : 'cu', score: num(r.score), status: txt(r.status, 60), measured: r.measured !== false, minutes: num(r.minutes),
      usd: num(r.usd), usd_is_estimate: r.usd_is_estimate === true, final_chars: num(r.final_chars), bytes: num(r.bytes), sha256: txt(r.sha256, 64),
      files: inner(r.files, 60).map((f) => ({ name: txt(f.name, 200), bytes: num(f.bytes) })) })),
    // Runs the pack left out (dead, cut, old harness, no work, score 0), counted by reason, so the page can say so.
    // Two shapes come in: { reason: count } as the pack writes it, and [{ why, n }] as this function gives it (the
    // sync stores this function's answer, and the web runs it again on what it reads back).
    works_left_out: (Array.isArray(src.works_left_out) ? src.works_left_out.filter((x) => x && typeof x === 'object').map((x) => [x.why, x.n])
      : Object.entries(src.works_left_out && typeof src.works_left_out === 'object' ? src.works_left_out : {}))
      .filter(([, n]) => Number.isInteger(n) && n > 0).slice(0, 12).map(([why, n]) => ({ why: txt(why, 80), n })).sort((a, b) => b.n - a.n),
    // The tools the agent has in the harness (the pack reads docs/harness-tools.json of the project and adds what each
    // team tool says about itself in its code): the table and the page of each tool on Harness & Tool. kind: doi, a
    // team tool the model calls; lenh, a team command run in the task container; hermes, a tool Hermes brings.
    agent_tools: rows(src.agent_tools, 60).map((r) => ({ id: String(r.id), name: txt(r.name, 60), kind: ['doi', 'lenh', 'hermes'].includes(r.kind) ? r.kind : 'lenh',
      title: txt(r.title, 120), what: txt(r.what, 500), when: txt(r.when, 700), how: txt(r.how, 1500), gives: txt(r.gives, 800), limits: txt(r.limits, 700), proof: txt(r.proof, 900),
      added: day(r.added), changed: day(r.changed), source: txt(r.source, 160), doc: txt(r.doc, 6000) })),
  };
}
const distKey = (kind, id) => (DIST_KINDS.includes(kind) && DIST_ID.test(String(id)) ? `plews:dist:${kind}:${id}` : null);
// A file of a published knowledge version: skills/<name>.md or resources/<folder>/<file>, never a path that climbs out.
export const pubPath = (p) => {
  const parts = String(p ?? '').split('/');
  return ['skills', 'resources'].includes(parts[0]) && parts.length >= 2 && parts.length <= 4 && String(p).length <= 240
    && parts.every((x) => x && x !== '.' && x !== '..' && !/[\\:]/.test(x) && !x.includes(String.fromCharCode(0))) ? parts : null;
};

// The names Vercel gives when a store is connected: KV_REST_API_URL + KV_REST_API_TOKEN, UPSTASH_REDIS_REST_URL +
// UPSTASH_REDIS_REST_TOKEN, or the same with the custom prefix chosen in the Connect dialog (<PREFIX>_REST_API_URL...).
// The read-only token never matches: its name ends in READ_ONLY_TOKEN.
export function redisEnv(env = process.env) {
  for (const [u, t] of [['KV_REST_API_URL', 'KV_REST_API_TOKEN'], ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']]) {
    if (env[u] && env[t]) return { url: env[u], token: env[t] };
  }
  for (const k of Object.keys(env).sort()) {
    const m = k.match(/^(.*)(REST_API|REDIS_REST)_URL$/);
    if (!m) continue;
    const token = env[`${m[1]}${m[2]}_TOKEN`];
    if (/^https:\/\//.test(env[k] || '') && token) return { url: env[k], token };
  }
  return null;
}
// Names only (never values) of the env vars that look like a store, to say on the page what this deployment sees.
export const storeEnvNames = (env = process.env) => Object.keys(env).filter((k) => /KV|REDIS|UPSTASH|STORAGE/i.test(k)).sort();

// ---------- files ----------
export function fileBackend({ project, digests, data }) {
  const SKILLS = join(project, 'skills');
  const BRIEFS = join(project, 'docs', 'tasks', '_briefs');
  const DIGESTS = digests || join(project, 'team-web', 'prototype', 'data');
  const FILES = join(data, 'files');
  const UPRUNS = join(data, 'runs');
  const PUBLISHED = join(data, 'published');
  const STATE = join(data, 'state.json');
  // On Windows a read or rename can hit the moment another handle has the file open (EPERM, EBUSY): wait and retry.
  const busy = (e) => ['EPERM', 'EBUSY', 'EACCES'].includes(e.code);
  let saveSeq = 0;
  return {
    kind: 'files',
    hosted: false,
    // The machine reads the project live; the briefs and flag catalog are read once per server start (as before).
    sourceTag: async () => 'files',
    async skills() {
      const map = new Map();
      for (const f of (await readdir(SKILLS)).filter((x) => x.endsWith('.md'))) map.set(f.slice(0, -3), await readFile(join(SKILLS, f), 'utf8'));
      return map;
    },
    async briefs() {
      const files = [];
      const entries = await readdir(BRIEFS).catch(() => null);
      if (entries) {
        for (const f of entries.filter((x) => x.endsWith('.md') && x !== 'README.md')) files.push([f.slice(0, -3), await readFile(join(BRIEFS, f), 'utf8')]);
        return { files, tsv: await readFile(join(BRIEFS, 'INDEX.tsv'), 'utf8').catch(() => '') };
      }
      // Fallback for local engineer setups: read ~/ple-de/{dien,co-khi,xay-dung,ket-cau}/<task>/de.md if present.
      const pleDe = process.env.PLE_DE_DIR || join(process.env.HOME || '', 'ple-de');
      const DISC_MAP = [['dien', 'Electrical'], ['co-khi', 'Mechanical'], ['xay-dung', 'Civil'], ['ket-cau', 'Structural']];
      const tsvRows = ['id\tdiscipline\tgrading'];
      for (const [dir, disc] of DISC_MAP) {
        for (const task of await readdir(join(pleDe, dir)).catch(() => [])) {
          const text = await readFile(join(pleDe, dir, task, 'de.md'), 'utf8').catch(() => null);
          if (text) { files.push([task, text]); tsvRows.push(`${task}\t${disc}\t`); }
        }
      }
      return { files, tsv: tsvRows.length > 1 ? tsvRows.join('\n') : '' };
    },
    // Scores only: results/<task>/run-*/summary.json. Never grader/ or artifacts/.
    async summaries() {
      const out = [];
      for (const task of await readdir(join(project, 'results')).catch(() => [])) {
        for (const run of await readdir(join(project, 'results', task)).catch(() => [])) {
          if (!run.startsWith('run-')) continue;
          const s = JSON.parse(await readFile(join(project, 'results', task, run, 'summary.json'), 'utf8').catch(() => 'null'));
          if (s) out.push(s);
        }
      }
      return out;
    },
    digestNames: async () => (await readdir(DIGESTS).catch(() => [])).filter((x) => x.endsWith('.json')),
    digest: async (name) => JSON.parse(await readFile(join(DIGESTS, name), 'utf8')),
    catalog: async () => JSON.parse(await readFile(join(DIGESTS, 'catalog.json'), 'utf8').catch(() => JSON.stringify(EMPTY_CATALOG))),
    // Read at every call: the project rewrites the file after each run. No file yet is an empty list; a file that does
    // not parse (caught half-written, or broken) is said as it is, never shown as "no runs".
    async metrics() {
      const text = await readFile(join(project, 'results', '_compare', 'run-metrics.json'), 'utf8').catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
      if (text === null) return runMetrics(null);
      try { return runMetrics(JSON.parse(text.replace(/^\uFEFF/, ''))); } catch { throw fail('Không đọc được run-metrics.json của dự án (tệp đang được ghi hay bị hỏng): thử lại sau vài giây.', 503); }
    },

    // The packs for the team, read from the project's dist/ as they are (the project rebuilds them with
    // tools/pack_for_team.py). No dist/ yet is empty lists; an index that does not parse is said as it is.
    async dist() {
      const text = await readFile(join(project, 'dist', 'index.json'), 'utf8').catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
      if (text === null) return distIndex(null);
      try { return distIndex(JSON.parse(text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text)); } catch { throw fail('Không đọc được dist/index.json của dự án (tệp đang được ghi hay bị hỏng): thử lại sau vài giây.', 503); }
    },
    distZip: async (kind, id) => (distKey(kind, id) ? readFile(join(project, 'dist', kind, `${id}.zip`)).catch(() => null) : null),

    async loadState() {
      for (let i = 0; ; i++) {
        try { return { raw: await readFile(STATE, 'utf8'), tag: 'files' }; } catch (e) {
          if (e.code === 'ENOENT') return null;
          if (i >= 10 || !busy(e)) throw fail(`Không đọc được state.json (${e.code}); không ghi đè gì.`, 503);
          await sleep(10 * (i + 1));
        }
      }
    },
    // Atomic save: write a temporary file next to state.json, then rename it over. A reader sees the whole old file or
    // the whole new one, never a half-written one.
    async saveState(text) {
      await mkdir(FILES, { recursive: true });
      const tmp = `${STATE}.${process.pid}.${++saveSeq}.tmp`;
      await writeFile(tmp, text);
      for (let i = 0; ; i++) {
        try { await rename(tmp, STATE); return 'files'; } catch (e) {
          if (i >= 20 || !busy(e)) { await rm(tmp, { force: true }).catch(() => {}); throw e; }
          await sleep(15 * (i + 1));
        }
      }
    },
    async putFile(id, buf) { await mkdir(FILES, { recursive: true }); await writeFile(join(FILES, id), buf); },
    getFile: (id) => readFile(join(FILES, id)).catch(() => null),
    delFile: (id) => rm(join(FILES, id), { force: true }),

    runNames: async () => (await readdir(UPRUNS).catch(() => [])).filter((x) => x.endsWith('.json')).map((x) => x.slice(0, -5)),
    async runs() {
      const out = [];
      for (const t of await this.runNames()) { const d = await this.getRun(t); if (d) out.push(d); }
      return out;
    },
    getRun: async (trace) => JSON.parse(await readFile(join(UPRUNS, `${trace}.json`), 'utf8').catch(() => 'null')),
    getRunZip: (trace) => readFile(join(UPRUNS, `${trace}.zip`)).catch(() => null),
    async putRun(trace, zip, json) {
      await mkdir(UPRUNS, { recursive: true });
      await writeFile(join(UPRUNS, `${trace}.zip`), zip);
      await writeFile(join(UPRUNS, `${trace}.json`), json);
    },
    async delRun(trace) { await rm(join(UPRUNS, `${trace}.json`), { force: true }); await rm(join(UPRUNS, `${trace}.zip`), { force: true }); },

    clearPublished: (v) => rm(join(PUBLISHED, `v${v}`), { recursive: true, force: true }),
    async putPublished(v, path, buf) {
      const full = join(PUBLISHED, `v${v}`, ...path.split('/'));
      await mkdir(join(full, '..'), { recursive: true });
      await writeFile(full, buf);
    },
    publishedWhere: (v) => `.data/published/v${v}`,
    // What a published version holds, for tools/export-published.mjs (the bridge to the project's pull script).
    async listPublished(v) {
      const root = join(PUBLISHED, `v${Number(v)}`); const out = [];
      const walk = async (dir, rel) => {
        for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
          if (e.isDirectory()) await walk(join(dir, e.name), `${rel}${e.name}/`); else out.push(`${rel}${e.name}`);
        }
      };
      await walk(root, '');
      return out.filter((p) => pubPath(p)).sort();
    },
    getPublished: (v, path) => (pubPath(path) ? readFile(join(PUBLISHED, `v${Number(v)}`, ...pubPath(path))).catch(() => null) : null),
    // Changes when the team's data or the project's packs change: the page's light check (GET /api/pulse) compares it.
    async pulseTag() {
      const mark = async (p) => { try { const x = await stat(p); return `${Math.round(x.mtimeMs)}.${x.size}`; } catch { return '0'; } };
      return `${await mark(STATE)}-${await mark(join(project, 'dist', 'index.json'))}`;
    },
  };
}

// ---------- Upstash Redis (REST) ----------
export const CHUNK = 512 * 1024;
// Swap a head only if it is still the one this writer read: two saves at the same moment never overwrite each other.
const CAS = "local cur = redis.call('GET', KEYS[1]) or '' if cur == ARGV[1] then redis.call('SET', KEYS[1], ARGV[2]) return 1 end return 0";

export function upstash({ url, token }) {
  const base = url.replace(/\/$/, '');
  async function call(body, path = '') {
    let r;
    try {
      r = await fetch(base + path, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    } catch (e) { throw fail(`Không gọi được kho dữ liệu (${e.cause?.code || e.message})`, 503); }
    const j = await r.json().catch(() => null);
    // Never echo the request: it may carry the token's neighbours (keys, values). Status and the store's own message only.
    if (!r.ok || !j) throw fail(`Kho dữ liệu báo lỗi ${r.status}${j?.error ? `: ${String(j.error).slice(0, 160)}` : ''}`, 503);
    return j;
  }
  const one = (x) => { if (x && x.error) throw fail(`Kho dữ liệu báo lỗi: ${String(x.error).slice(0, 160)}`, 503); return x?.result ?? null; };
  return {
    cmd: async (...a) => one(await call(a.map(String))),
    pipe: async (list) => (list.length ? (await call(list.map((c) => c.map(String)), '/pipeline')).map(one) : []),
  };
}

export function redisBackend(env) {
  const r = upstash(env);
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const chunkKey = (key, h, i) => `${key}~${h.id}~${i}`;
  async function writeChunks(key, buf) {
    const b64 = Buffer.from(buf).toString('base64');
    const h = { id: randomBytes(6).toString('hex'), n: Math.max(1, Math.ceil(b64.length / CHUNK)), bytes: buf.length };
    for (let i = 0; i < h.n; i += 4) {
      await Promise.all(range(Math.min(4, h.n - i)).map((k) => r.cmd('SET', chunkKey(key, h, i + k), b64.slice((i + k) * CHUNK, (i + k + 1) * CHUNK))));
    }
    return JSON.stringify(h);
  }
  async function readChunks(key, head) {
    const h = JSON.parse(head);
    const parts = await Promise.all(range(h.n).map((i) => r.cmd('GET', chunkKey(key, h, i))));
    return parts.some((p) => p == null) ? null : Buffer.from(parts.join(''), 'base64');
  }
  // Old chunks stay readable for a while: a reader that got the old head a moment ago still finds them.
  const dropChunks = (key, head, ttl = 0) => {
    if (!head) return null;
    const h = JSON.parse(head);
    return r.pipe(range(h.n).map((i) => (ttl ? ['EXPIRE', chunkKey(key, h, i), ttl] : ['DEL', chunkKey(key, h, i)])));
  };
  async function putBig(key, buf) {
    const head = await writeChunks(key, buf);
    const old = await r.cmd('GET', key);
    await r.cmd('SET', key, head);
    await dropChunks(key, old, 600);
  }
  async function getBig(key) {
    for (let i = 0; i < 3; i++) {
      const head = await r.cmd('GET', key);
      if (!head) return null;
      const buf = await readChunks(key, head);
      if (buf) return buf;
    }
    return null;
  }
  async function dropBig(key) {
    const head = await r.cmd('GET', key);
    await r.cmd('DEL', key);
    await dropChunks(key, head);
  }

  // The source bundle (tools/sync-vercel.mjs): parsed once per instance, again only when its head changes.
  let src = { head: null, data: null };
  async function source() {
    const head = await r.cmd('GET', 'plews:src');
    if (!head) throw fail('Web chưa có dữ liệu của dự án (skills, đề, điểm, log): Châu chạy node tools/sync-vercel.mjs trên máy.', 503);
    if (head !== src.head) {
      const buf = await readChunks('plews:src', head);
      if (!buf) throw fail('Dữ liệu dự án đang được cập nhật, tải lại trang sau vài giây.', 503);
      src = { head, data: JSON.parse(buf.toString('utf8')) };
    }
    return src.data;
  }
  const runCache = new Map(); // trace -> { head, data }: an uploaded run never changes; a new upload gets a new head

  return {
    kind: 'redis',
    hosted: true,
    redis: r,
    putBig, getBig, dropBig,
    sourceTag: async () => (await r.cmd('GET', 'plews:src')) || 'none',
    skills: async () => new Map(Object.entries((await source()).skills || {})),
    briefs: async () => { const s = await source(); return { files: Object.entries(s.briefs || {}), tsv: s.tsv || '' }; },
    summaries: async () => (await source()).summaries || [],
    digestNames: async () => Object.keys((await source()).digests || {}),
    async digest(name) { const d = (await source()).digests?.[name]; if (!d) throw fail('Không có bản tóm tắt log này', 404); return structuredClone(d); },
    catalog: async () => (await source()).catalog || EMPTY_CATALOG,
    // A bundle pushed before the page existed has no metrics: the same empty list as a missing file.
    metrics: async () => runMetrics((await source()).metrics),
    // The packs: the index rides in the source bundle, each zip is its own value (tools/sync-vercel.mjs pushes the
    // zips first, then the bundle, so the index never names a zip the store does not hold).
    dist: async () => distIndex((await source()).dist),
    distZip: async (kind, id) => (distKey(kind, id) ? getBig(distKey(kind, id)) : null),
    async putDistZip(kind, id, buf) { if (!distKey(kind, id)) throw fail('Tên gói không hợp lệ', 400); await putBig(distKey(kind, id), buf); },
    async dropDistZip(kind, id) { if (distKey(kind, id)) await dropBig(distKey(kind, id)); },

    async loadState() {
      for (let i = 0; i < 3; i++) {
        const head = await r.cmd('GET', 'plews:state');
        if (!head) return null;
        const buf = await readChunks('plews:state', head);
        if (buf) return { raw: buf.toString('utf8'), tag: head };
      }
      throw fail('Dữ liệu đang được ghi liên tục, thử lại sau vài giây.', 503);
    },
    async saveState(text, tag) {
      const head = await writeChunks('plews:state', Buffer.from(text, 'utf8'));
      const ok = Number(await r.cmd('EVAL', CAS, 1, 'plews:state', tag || '', head));
      if (ok !== 1) { await dropChunks('plews:state', head); throw fail('Có người vừa sửa cùng lúc', 'CONFLICT'); }
      await dropChunks('plews:state', tag, 600);
      return head;
    },
    putFile: (id, buf) => putBig(`plews:file:${id}`, buf),
    getFile: (id) => getBig(`plews:file:${id}`),
    delFile: (id) => dropBig(`plews:file:${id}`),

    runNames: async () => (await r.cmd('SMEMBERS', 'plews:runs')) || [],
    async runs() {
      const names = await this.runNames();
      const heads = await r.pipe(names.map((t) => ['GET', `plews:run:${t}:json`]));
      const out = [];
      for (const [i, t] of names.entries()) {
        if (!heads[i]) continue;
        let c = runCache.get(t);
        if (!c || c.head !== heads[i]) {
          const buf = await readChunks(`plews:run:${t}:json`, heads[i]);
          if (!buf) continue;
          c = { head: heads[i], data: JSON.parse(buf.toString('utf8')) };
          runCache.set(t, c);
        }
        out.push(structuredClone(c.data));
      }
      return out;
    },
    async getRun(trace) { const b = await getBig(`plews:run:${trace}:json`); return b ? JSON.parse(b.toString('utf8')) : null; },
    getRunZip: (trace) => getBig(`plews:run:${trace}:zip`),
    async putRun(trace, zip, json) {
      await putBig(`plews:run:${trace}:zip`, zip);
      await putBig(`plews:run:${trace}:json`, Buffer.from(json, 'utf8'));
      await r.cmd('SADD', 'plews:runs', trace);
    },
    async delRun(trace) {
      await r.cmd('SREM', 'plews:runs', trace);
      await dropBig(`plews:run:${trace}:json`); await dropBig(`plews:run:${trace}:zip`);
      runCache.delete(trace);
    },

    async clearPublished(v) {
      for (const p of (await r.cmd('SMEMBERS', `plews:pub:v${v}`)) || []) await dropBig(`plews:pub:v${v}:${p}`);
      await r.cmd('DEL', `plews:pub:v${v}`);
    },
    async putPublished(v, path, buf) {
      await putBig(`plews:pub:v${v}:${path}`, Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf), 'utf8'));
      await r.cmd('SADD', `plews:pub:v${v}`, path);
    },
    publishedWhere: (v) => `kho dữ liệu của web, phiên bản ${v}`,
    listPublished: async (v) => ((await r.cmd('SMEMBERS', `plews:pub:v${Number(v)}`)) || []).filter((p) => pubPath(p)).sort(),
    getPublished: (v, path) => (pubPath(path) ? getBig(`plews:pub:v${Number(v)}:${path}`) : null),
    // Two small reads (the heads of the team's data and of the project's bundle), no chunk: cheap enough to ask often.
    async pulseTag() {
      const [a, b] = await r.pipe([['GET', 'plews:state'], ['GET', 'plews:src']]);
      return createHash('sha1').update(`${a || ''}|${b || ''}`).digest('hex').slice(0, 16);
    },

    // Small values for accounts and sessions (lib/auth.mjs).
    kv: {
      get: async (k) => { const v = await r.cmd('GET', k); return v == null ? null : JSON.parse(v); },
      set: (k, v) => r.cmd('SET', k, JSON.stringify(v)),
      setIfMissing: (k, v) => r.cmd('SET', k, JSON.stringify(v), 'NX'),
      // A counter that starts its clock at the first bump (INCR keeps the time to live SET gave it).
      async bump(k, ttl) { const [, n] = await r.pipe([['SET', k, '0', 'EX', ttl, 'NX'], ['INCR', k]]); return Number(n); },
      del: (k) => r.cmd('DEL', k),
    },
  };
}

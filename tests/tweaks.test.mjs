// "Chỉnh giao diện" (public/tweaks.js, /api/ui-tweaks): on the local web Châu renames a part, hides it, keeps a note for
// Claude, and sets the accent colour and the corner radius; the list stays in state until Claude moves it into the code.
// The server is started on a temporary PLE_DATA_DIR; the page module is checked on its source text (it needs a DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');

async function boot() {
  const p = 5470 + Math.floor(Math.random() * 20); const dir = await mkdtemp(join(tmpdir(), 'ple-tweaks-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(p), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('server did not start')), 9000);
    child.stdout.on('data', (d) => { if (String(d).includes(`:${p}`)) { clearTimeout(t); ok(); } });
    child.on('exit', (c) => no(new Error(`server exited ${c}`)));
  });
  const req = async (path, body) => {
    const r = await fetch(`http://localhost:${p}${path}`, body !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'ple' }, body: JSON.stringify({ ...body, by: 'chau' }) } : {});
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  return { req, stop: async () => { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); } };
}

test('the local web keeps a checked list of renames, hidden parts, notes and two tokens', async () => {
  const w = await boot();
  try {
    const good = { items: [
      { id: 'a1', kind: 'rename', page: '*', from: 'Bảng việc', to: 'Việc của đội', sel: '#nav > a:nth-of-type(2)' },
      { id: 'a2', kind: 'hide', page: 'ban', sel: 'main > section.kpi-strip', text: 'Dải số liệu' },
      { id: 'a3', kind: 'note', page: 'luot', sel: 'main h1', text: '29 bài dev', note: 'Dời ô tiến độ lên trên' },
    ], tokens: { accent: '#3366CC', radius: 1.5 } };
    const r = await w.req('/api/ui-tweaks', { tweaks: good });
    assert.equal(r.status, 200);
    assert.equal(r.json.uiTweaks.items.length, 3);
    assert.equal(r.json.uiTweaks.tokens.accent, '#3366cc', 'the colour is kept in lower case');
    assert.equal(r.json.uiTweaks.tokens.radius, 1.5);
    const st = await w.req('/api/state');
    assert.deepEqual(st.json.state.uiTweaks, r.json.uiTweaks, 'the page gets the list with the state');
    // Refused: unknown kinds, empty renames, a bad colour, a radius out of range, a bad page key, too many items.
    for (const [bad, why] of [
      [{ items: [{ kind: 'script', page: '*' }] }, 'kind'],
      [{ items: [{ kind: 'rename', page: '*', from: 'A', to: ' ' }] }, 'empty new text'],
      [{ items: [{ kind: 'hide', page: '*', sel: '' }] }, 'hide without a part'],
      [{ items: [], tokens: { accent: 'red; background: url(x)' } }, 'colour'],
      [{ items: [], tokens: { radius: 9 } }, 'radius'],
      [{ items: [{ kind: 'note', page: '../x', sel: 'a', note: 'n' }] }, 'page'],
      [{ items: Array.from({ length: 201 }, (_, i) => ({ kind: 'note', page: '*', sel: 'a', note: `n${i}` })) }, 'count'],
    ]) assert.equal((await w.req('/api/ui-tweaks', { tweaks: bad })).status, 400, why);
    // Long text is cut, not stored whole.
    const long = await w.req('/api/ui-tweaks', { tweaks: { items: [{ kind: 'rename', page: '*', from: 'x', to: 'y'.repeat(900) }] } });
    assert.equal(long.json.uiTweaks.items[0].to.length, 200);
    // An empty list takes everything back.
    assert.deepEqual((await w.req('/api/ui-tweaks', { tweaks: { items: [], tokens: {} } })).json.uiTweaks, { items: [], tokens: {} });
  } finally { await w.stop(); }
});

test('the page module: text set as text, local only, a prompt that moves the list into the code', async () => {
  const src = await readFile(join(ROOT, 'public', 'tweaks.js'), 'utf8');
  assert.match(src, /n\.nodeValue = n\.nodeValue\.replace\(r\.from, r\.to\)/, 'a rename changes a text node, never HTML');
  assert.match(src, /if \(t\.length > 80\) continue;/, 'a rename for every page leaves running sentences alone');
  const sets = [...src.matchAll(/innerHTML\s*=\s*(\S{2})/g)].map((m) => m[1]);
  assert.ok(sets.length >= 1 && sets.every((s) => s === 'h`'), 'the panel is built with h`` only (escaped)');
  assert.match(src, /const local = \(\) => !!S\.d && !S\.d\.host\?\.hosted;/, 'the hosted web never shows or applies it');
  assert.match(src, /POST \/api\/ui-tweaks với danh sách rỗng/, 'the prompt tells Claude to empty the list once it is in the code');
  const html = await readFile(join(ROOT, 'public', 'index.html'), 'utf8');
  assert.match(html, /<button id="tweak-btn"[^>]* hidden /, 'the pencil starts hidden; only the local web shows it');
  const server = await readFile(join(ROOT, 'server.mjs'), 'utf8');
  assert.match(server, /if \(path === '\/api\/ui-tweaks'\) \{\s*if \(HOSTED\) return send\(res, 403/, 'the hosted web refuses the list');
  const ws = await readFile(join(ROOT, 'public', 'ws.js'), 'utf8');
  assert.match(ws, /startTweaks\(\);/);
  assert.ok(ws.includes("'#tweak-btn'"), 'on a phone the pencil moves into the "Thêm" sheet with the other tools');
});

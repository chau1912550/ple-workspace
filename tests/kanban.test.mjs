import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 5198;
const BASE = `http://localhost:${PORT}`;
let child;
let dataDir;

async function req(path, body, by = 'chau') {
  const r = await fetch(`${BASE}${path}`, body !== undefined
    ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, by }) }
    : {});
  const json = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, json };
}

test.before(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'ple-ws-kanban-'));
  child = spawn(process.execPath, ['server.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(PORT), PLE_DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server start timeout')), 8000);
    child.stdout.on('data', (d) => {
      if (String(d).includes(`http://localhost:${PORT}`)) { clearTimeout(t); resolve(); }
    });
    child.stderr.on('data', (d) => process.stderr.write(d));
    child.on('exit', (code) => { clearTimeout(t); reject(new Error(`server exited ${code}`)); });
  });
});

test.after(async () => {
  if (child && !child.killed) child.kill();
  if (dataDir) await rm(dataDir, { recursive: true, force: true });
});

test('kanban lifecycle: create, move, checklist, @mention comment, auth & delete', async () => {
  // Static kanban.js is served
  const staticRes = await fetch(`${BASE}/kanban.js`);
  assert.equal(staticRes.status, 200);

  // Validation guards
  const badTitle = await req('/api/kanban', { card: { title: '   ' } }, 'tuan');
  assert.equal(badTitle.status, 400);

  // Create card assigned to Hung
  const c1 = await req('/api/kanban', {
    card: {
      title: 'Kiểm lại bảng chọn quạt thông gió',
      owner: 'hung',
      col: 'todo',
      disc: 'M',
      prio: 'cao',
      tag: 'v2',
      checks: [{ text: 'Đọc mechanical.md', done: true }, { text: 'Đối chiếu 2 bài dev', done: false }],
    },
  }, 'tuan');
  assert.equal(c1.status, 200);
  const id = c1.json.card.id;
  assert.match(id, /^K\d+$/);
  assert.equal(c1.json.card.checks.length, 2);

  // Invalid column rejected
  const badCol = await req('/api/kanban', { card: { id, col: 'invalid' } }, 'hung');
  assert.equal(badCol.status, 400);

  // Move to doing and reassign to Phuong
  const moved = await req('/api/kanban', { card: { id, col: 'doing', owner: 'phuong' } }, 'hung');
  assert.equal(moved.status, 200);
  assert.equal(moved.json.card.col, 'doing');
  assert.equal(moved.json.card.owner, 'phuong');

  // Comment with @mention on kanban card works
  const cmt = await req('/api/comment', { type: 'kanban', id, text: 'Nhờ @Châu xem giúp phần tiêu chuẩn' }, 'phuong');
  assert.equal(cmt.status, 200);
  assert.deepEqual(cmt.json.comment.mentions, ['chau']);

  // Unrelated member (Hoc) cannot delete card created by Tuan & owned by Phuong
  const forbid = await req('/api/kanban-delete', { id }, 'hoc');
  assert.equal(forbid.status, 403);

  // Owner (Phuong) deletes card cleanly; associated comments are cleaned up
  const del = await req('/api/kanban-delete', { id }, 'phuong');
  assert.equal(del.status, 200);
  const st = await req('/api/state');
  assert.equal((st.json.state.kanban || []).some((x) => x.id === id), false);
  assert.equal((st.json.state.comments || []).some((c) => c.type === 'kanban' && c.item === id), false);
});

test('kanban concurrent creations serialize safely through writeQueue', async () => {
  const res = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    req('/api/kanban', { card: { title: `Việc song song #${i + 1}`, owner: 'tuan', col: 'todo', disc: 'C' } }, 'tuan')));
  assert.ok(res.every((r) => r.status === 200));
  const ids = new Set(res.map((r) => r.json.card.id));
  assert.equal(ids.size, 8);
  const st = await req('/api/state');
  assert.equal(st.json.state.kanban.length, 8);
});

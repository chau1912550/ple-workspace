import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 5197;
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
  dataDir = await mkdtemp(join(tmpdir(), 'ple-ws-test-'));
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

test('concurrent disjoint proposals auto-merge cleanly; overlapping proposals block until resolved', async () => {
  const note0 = await req('/api/note/general');
  assert.equal(note0.status, 200);
  const lines0 = note0.json.head.split('\n');
  assert.ok(lines0.length > 6, 'general.md should have multiple lines');

  // 1. Phuong and Hoc both open proposals on general.md at the same time (disjoint edits).
  const p1Create = await req('/api/proposal', { targetType: 'note', targetId: 'general', title: 'Phuong adds top rule', reason: 'test disjoint 1' }, 'phuong');
  const p2Create = await req('/api/proposal', { targetType: 'note', targetId: 'general', title: 'Hoc adds bottom rule', reason: 'test disjoint 2' }, 'hoc');
  assert.equal(p1Create.status, 200);
  assert.equal(p2Create.status, 200);
  const id1 = p1Create.json.proposal.id;
  const id2 = p2Create.json.proposal.id;

  // Verify they see each other in otherOpen.
  const checkP2 = await req(`/api/proposal/${id2}`);
  assert.equal(checkP2.json.eval.otherOpen.length, 1);
  assert.equal(checkP2.json.eval.otherOpen[0].id, id1);

  // Edit disjoint lines (line 3 vs end of file).
  const text1 = [...lines0.slice(0, 3), '- Phuong added rule near top.', ...lines0.slice(3)].join('\n');
  const text2 = [...lines0, '- Hoc added rule at bottom.'].join('\n');
  assert.equal((await req('/api/proposal', { id: id1, afterText: text1 }, 'phuong')).status, 200);
  assert.equal((await req('/api/proposal', { id: id2, afterText: text2 }, 'hoc')).status, 200);

  // Move both through test -> evidence -> review.
  for (const [id, who] of [[id1, 'phuong'], [id2, 'hoc']]) {
    assert.equal((await req('/api/status', { type: 'proposal', id, status: 'dang_thu' }, who)).status, 200);
    assert.equal((await req('/api/test', { type: 'proposal', id, kind: 'hoi_thu', verdict: 'co_ich', summary: 'tested' }, who)).status, 200);
    assert.equal((await req('/api/status', { type: 'proposal', id, status: 'cho_duyet' }, who)).status, 200);
  }

  // Chau approves D1 first.
  const app1 = await req('/api/status', { type: 'proposal', id: id1, status: 'da_duyet', review: { comment: 'ok', checks: [true, true, true, true, true] } }, 'chau');
  assert.equal(app1.status, 200);
  assert.equal(app1.json.autoMerged, false);

  // Inspect D2: drifted=true, clean 3-way auto-merge!
  const inspect2 = await req(`/api/proposal/${id2}`);
  assert.equal(inspect2.json.eval.drifted, true);
  assert.equal(inspect2.json.eval.merge.status, 'clean');
  assert.equal(inspect2.json.eval.merge.autoMerged, true);

  // Chau approves D2: auto-merges cleanly!
  const app2 = await req('/api/status', { type: 'proposal', id: id2, status: 'da_duyet', review: { comment: 'ok', checks: [true, true, true, true, true] } }, 'chau');
  assert.equal(app2.status, 200);
  assert.equal(app2.json.autoMerged, true);

  // Verify head contains BOTH Phuong's and Hoc's lines!
  const afterBoth = await req('/api/note/general');
  assert.ok(afterBoth.json.head.includes('- Phuong added rule near top.'));
  assert.ok(afterBoth.json.head.includes('- Hoc added rule at bottom.'));

  // 2. Now Phuong and Hoc edit the EXACT SAME line -> conflict!
  const headLines = afterBoth.json.head.split('\n');
  const lastIdx = headLines.length - 1;
  const p3 = (await req('/api/proposal', { targetType: 'note', targetId: 'general', title: 'Phuong conflict edit' }, 'phuong')).json.proposal;
  const p4 = (await req('/api/proposal', { targetType: 'note', targetId: 'general', title: 'Hoc conflict edit' }, 'hoc')).json.proposal;

  const cText3 = [...headLines.slice(0, lastIdx), '- Changed to version A by Phuong.'].join('\n');
  const cText4 = [...headLines.slice(0, lastIdx), '- Changed to version B by Hoc.'].join('\n');
  await req('/api/proposal', { id: p3.id, afterText: cText3 }, 'phuong');
  await req('/api/proposal', { id: p4.id, afterText: cText4 }, 'hoc');

  for (const [id, who] of [[p3.id, 'phuong'], [p4.id, 'hoc']]) {
    await req('/api/status', { type: 'proposal', id, status: 'dang_thu' }, who);
    await req('/api/test', { type: 'proposal', id, kind: 'hoi_thu', verdict: 'co_ich', summary: 'tested' }, who);
    await req('/api/status', { type: 'proposal', id, status: 'cho_duyet' }, who);
  }

  // Approve p3 -> ok.
  assert.equal((await req('/api/status', { type: 'proposal', id: p3.id, status: 'da_duyet', review: { checks: [true, true, true, true, true] } }, 'chau')).status, 200);

  // Inspect p4 -> conflict!
  const inspect4 = await req(`/api/proposal/${p4.id}`);
  assert.equal(inspect4.json.eval.merge.status, 'conflict');
  assert.equal(inspect4.json.eval.merge.conflicts.length, 1);

  // Approving p4 directly MUST fail with 409!
  const blocked = await req('/api/status', { type: 'proposal', id: p4.id, status: 'da_duyet', review: { checks: [true, true, true, true, true] } }, 'chau');
  assert.equal(blocked.status, 409);

  // Resolve conflict with choices: { c1: 'both' } via /api/proposal-rebase.
  const rebased = await req('/api/proposal-rebase', { id: p4.id, choices: { c1: 'both' } }, 'chau');
  assert.equal(rebased.status, 200);
  assert.equal(rebased.json.eval.merge.status, 'clean');

  // Now approve p4 -> succeeds!
  assert.equal((await req('/api/status', { type: 'proposal', id: p4.id, status: 'da_duyet', review: { checks: [true, true, true, true, true] } }, 'chau')).status, 200);

  // Publish v1 -> verify written file has both lines and proposals moved to trong_harness!
  const pub = await req('/api/publish', {}, 'chau');
  assert.equal(pub.status, 200);
  const written = await readFile(join(dataDir, 'published', 'v1', 'skills', 'general.md'), 'utf8');
  assert.ok(written.includes('- Changed to version A by Phuong.'));
  assert.ok(written.includes('- Changed to version B by Hoc.'));
});

test('writeQueue serializes 10 concurrent comments without losing any, and server guards enforce locks', async () => {
  // 10 simultaneous comments on L1
  const results = await Promise.all(Array.from({ length: 10 }, (_, i) =>
    req('/api/comment', { type: 'lesson', id: 'L1', text: `Concurrent comment #${i}` }, 'tuan')
  ));
  assert.ok(results.every((r) => r.status === 200));
  const st = (await req('/api/state')).json.state;
  const cmts = st.comments.filter((c) => c.type === 'lesson' && c.item === 'L1');
  assert.equal(cmts.length, 10);

  // Daily request limit (2/day for non-chau)
  assert.equal((await req('/api/request', { type: 'lesson', id: 'L3', tasks: ['lv-cable-sizing'] }, 'hung')).status, 200);
  assert.equal((await req('/api/request', { type: 'lesson', id: 'L3', tasks: ['roof-deck-design'] }, 'hung')).status, 200);
  assert.equal((await req('/api/request', { type: 'lesson', id: 'L3', tasks: ['lv-cable-sizing'] }, 'hung')).status, 429);

  // /api/draft blocks overwriting another user's draft
  assert.equal((await req('/api/draft', { name: 'electrical', text: '# Electrical\nUse when: Test\n\nBody A' }, 'tuan')).status, 200);
  assert.equal((await req('/api/draft', { name: 'electrical', text: '# Electrical\nUse when: Test\n\nBody B' }, 'hung')).status, 409);
});

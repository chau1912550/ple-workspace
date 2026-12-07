// Regression tests for the bugs found in the review of 2026-12-07 (HANDOFF.md, phiên 4: H1, H2, H11, H4).
// Each test runs server.mjs on a temporary PLE_DATA_DIR: never touches .data/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let port = 5210;
async function boot() {
  const p = ++port;
  const dir = await mkdtemp(join(tmpdir(), 'ple-ws-reg-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: process.cwd(), env: { ...process.env, PORT: String(p), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server start timeout')), 9000);
    child.stdout.on('data', (d) => { if (String(d).includes(`http://localhost:${p}`)) { clearTimeout(t); resolve(); } });
    child.stderr.on('data', (d) => process.stderr.write(d));
    child.on('exit', (code) => { clearTimeout(t); reject(new Error(`server exited ${code}`)); });
  });
  const req = async (path, body, by = 'chau') => {
    const r = await fetch(`http://localhost:${p}${path}`, body !== undefined
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, by }) } : {});
    return { status: r.status, json: await r.json().catch(() => ({})) };
  };
  const stop = async () => { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); };
  return { req, dir, stop };
}
// Writer sends to test, records one piece of evidence, sends to review; Châu approves.
async function approve(req, type, id, by) {
  const a = await req('/api/status', { type, id, status: 'dang_thu' }, by);
  if (a.status !== 200 && !/dang_thu/.test(a.json.error || '')) assert.fail(`dang_thu: ${a.json.error}`);
  await req('/api/test', { type, id, kind: 'xem_prompt', task: 'roof-deck-design', verdict: 'prompt', summary: 'test' }, by);
  const b = await req('/api/status', { type, id, status: 'cho_duyet' }, by);
  assert.equal(b.status, 200, `cho_duyet: ${b.json.error}`);
  const c = await req('/api/status', { type, id, status: 'da_duyet', review: { comment: '', checks: [1, 1, 1, 1, 1] } }, 'chau');
  assert.equal(c.status, 200, `da_duyet: ${c.json.error}`);
}

test('H1: approving a note proposal keeps a direct draft of the same note (it becomes its own proposal)', async () => {
  const { req, stop } = await boot();
  try {
    const head = (await req('/api/note/mechanical')).json.text;
    // Hưng edits near the top, Tuấn appends at the end: different places, so the merge is clean.
    // (Both adding at the same place is a conflict by design: merge3.test.mjs, test 6.)
    const lines = head.split('\n'); lines.splice(3, 0, '- Keep this line from Hung.');
    await req('/api/draft', { name: 'mechanical', text: lines.join('\n') }, 'hung');
    await req('/api/test', { type: 'note', id: 'mechanical', kind: 'hoi_thu', verdict: 'co_ich', summary: 'evidence on the draft' }, 'hung');
    const prop = (await req('/api/proposal', { targetType: 'note', targetId: 'mechanical', title: 'Tuan', afterText: `${head.trimEnd()}\n\n## Tuan\n- A line from Tuan.\n` }, 'tuan')).json.proposal;
    await approve(req, 'proposal', prop.id, 'tuan');
    const st = (await req('/api/state')).json.state;
    const conv = st.proposals.find((p) => p.fromDraft && p.targetId === 'mechanical');
    assert.ok(conv, 'the direct draft became a proposal');
    assert.equal(conv.by, 'hung');
    assert.ok(st.tests.some((t) => t.type === 'proposal' && t.item === conv.id), 'its evidence moved with it');
    assert.ok(st.comments.some((c) => c.item === conv.id && c.mentions.includes('hung')), 'Hưng is told');
    const full = (await req(`/api/proposal/${conv.id}`)).json;
    assert.ok(full.proposal.afterText.includes('Keep this line from Hung.'), "Hưng's line is kept");
    assert.equal(full.eval.merge.status, 'clean', 'different places merge cleanly against the approved text');
    assert.ok(full.eval.merge.merged.includes('A line from Tuan.') && full.eval.merge.merged.includes('Keep this line from Hung.'));
    const note = (await req('/api/note/mechanical')).json;
    assert.equal(note.draft.status, 'da_duyet');
    assert.ok(note.text.includes('A line from Tuan.'));
  } finally { await stop(); }
});

test('H2: a lesson waiting to merge leaves the lessons file only when its own merge proposal is published', async () => {
  const { req, dir, stop } = await boot();
  try {
    await approve(req, 'lesson', 'L3', 'hung');
    await req('/api/publish', {}, 'chau');
    const m = (await req('/api/merge', { disc: 'M', note: 'mechanical', lessons: ['L3'] }, 'hung')).json;
    assert.ok(m.proposal, 'merge proposal created');
    const head = (await req('/api/note/mechanical')).json.head;
    const other = (await req('/api/proposal', { targetType: 'note', targetId: 'mechanical', title: 'Other', afterText: `${head.trimEnd()}\n- Unrelated small fix.\n` }, 'tuan')).json.proposal;
    await approve(req, 'proposal', other.id, 'tuan');
    let pub = (await req('/api/publish', {}, 'chau')).json.published;
    let l3 = (await req('/api/state')).json.state.lessons.find((l) => l.id === 'L3');
    assert.equal(l3.status, 'trong_harness', 'another change to the note does not move L3 out');
    let files = await readdir(join(dir, 'published', `v${pub.version}`, 'skills'));
    assert.ok(files.includes('lessons-mechanical.md'), 'L3 is still in the lessons file');
    // Now the merge proposal itself: rebase on the new head, approve, publish.
    const rb = await req('/api/proposal-rebase', { id: m.proposal.id }, 'hung');
    assert.equal(rb.status, 200, rb.json.error);
    await approve(req, 'proposal', m.proposal.id, 'hung');
    pub = (await req('/api/publish', {}, 'chau')).json.published;
    l3 = (await req('/api/state')).json.state.lessons.find((l) => l.id === 'L3');
    assert.equal(l3.status, 'da_gop');
    files = await readdir(join(dir, 'published', `v${pub.version}`, 'skills'));
    assert.ok(!files.includes('lessons-mechanical.md'));
    const mech = await readFile(join(dir, 'published', `v${pub.version}`, 'skills', 'mechanical.md'), 'utf8');
    assert.ok(mech.includes('500 × gpm'), "the note carries L3's rule");
    assert.ok(mech.includes('Unrelated small fix.'), 'and keeps the other change');
  } finally { await stop(); }
});

test('H11: a direct edit approved after a proposal was applied to the same note is listed and published as new', async () => {
  const { req, stop } = await boot();
  try {
    const head = (await req('/api/note/civil')).json.text;
    const prop = (await req('/api/proposal', { targetType: 'note', targetId: 'civil', title: 'P1', afterText: `${head.trimEnd()}\n\n- First change.\n` }, 'tuan')).json.proposal;
    await approve(req, 'proposal', prop.id, 'tuan');
    await req('/api/publish', {}, 'chau');
    const n1 = (await req('/api/note/civil')).json;
    assert.ok(n1.head.includes('First change.'));
    await req('/api/draft', { name: 'civil', text: `${n1.text.trimEnd()}\n- Direct edit.\n` }, 'tuan');
    const mid = (await req('/api/note/civil')).json;
    assert.ok(mid.head.includes('First change.'), 'while being edited, the head is still the published text, not the file on disk');
    await approve(req, 'note', 'civil', 'tuan');
    const n = (await req('/api/state')).json.notes.find((x) => x.name === 'civil');
    assert.equal(n.draft.status, 'da_duyet');
    assert.ok(!n.draft.proposals?.length, 'the approved direct edit is not taken for a proposal (would be hidden)');
    await req('/api/publish', {}, 'chau');
    const v = (await req('/api/state')).json.state.versions[0];
    assert.ok(v.items.some((i) => i.type === 'note' && i.id === 'civil'), 'listed as new in the version');
  } finally { await stop(); }
});

test('H11b: dropping an edit of a published note brings back the published text', async () => {
  const { req, stop } = await boot();
  try {
    const head = (await req('/api/note/civil')).json.text;
    const prop = (await req('/api/proposal', { targetType: 'note', targetId: 'civil', title: 'P1', afterText: `${head.trimEnd()}\n\n- Published change.\n` }, 'tuan')).json.proposal;
    await approve(req, 'proposal', prop.id, 'tuan');
    await req('/api/publish', {}, 'chau');
    const n1 = (await req('/api/note/civil')).json;
    await req('/api/draft', { name: 'civil', text: `${n1.text.trimEnd()}\n- Edit to drop.\n` }, 'tuan');
    const d = await req('/api/delete', { type: 'note', id: 'civil' }, 'tuan');
    assert.equal(d.status, 200, d.json.error);
    assert.equal(d.json.reverted, true);
    const n2 = (await req('/api/note/civil')).json;
    assert.equal(n2.draft.status, 'trong_harness');
    assert.ok(n2.text.includes('Published change.') && !n2.text.includes('Edit to drop.'));
  } finally { await stop(); }
});

test('H4: only the writer or Châu edits a lesson in harness; others are told to make a proposal', async () => {
  const { req, stop } = await boot();
  try {
    await approve(req, 'lesson', 'L3', 'hung');
    await req('/api/publish', {}, 'chau');
    const other = await req('/api/lesson', { lesson: { id: 'L3', kiem: 'edit by Tuan' } }, 'tuan');
    assert.equal(other.status, 403);
    assert.match(other.json.error, /Tạo đơn sửa/);
    const l3 = (await req('/api/state')).json.state.lessons.find((l) => l.id === 'L3');
    assert.equal(l3.status, 'trong_harness', 'the refused edit changed nothing');
    const own = await req('/api/lesson', { lesson: { id: 'L3', kiem: 'edit by Hung' } }, 'hung');
    assert.equal(own.status, 200);
    assert.equal(own.json.lesson.status, 'nhap');
    const again = await req('/api/lesson', { lesson: { id: 'L3', kiem: 'edit by Hung, more' } }, 'hung');
    assert.equal(again.status, 200, 'the writer keeps editing');
    const prop = await req('/api/proposal', { targetType: 'lesson', targetId: 'L3', title: 'Tuan suggests', afterFields: { kiem: 'Tuan' } }, 'tuan');
    assert.equal(prop.status, 200, 'others go through a proposal');
  } finally { await stop(); }
});

test('state file: a corrupt state.json is reported and never replaced by sample data', async () => {
  const { req, dir, stop } = await boot();
  try {
    const { writeFile } = await import('node:fs/promises');
    const garbage = '{"lessons": [ this is not json';
    await writeFile(join(dir, 'state.json'), garbage);
    const r1 = await req('/api/state');
    assert.equal(r1.status, 503);
    assert.match(r1.json.error, /không ghi đè/);
    const r2 = await req('/api/comment', { type: 'lesson', id: 'L1', text: 'hello' }, 'tuan');
    assert.equal(r2.status, 503, 'writes refuse too');
    assert.equal(await readFile(join(dir, 'state.json'), 'utf8'), garbage, 'the file is left exactly as it was');
  } finally { await stop(); }
});

test('atomic save: concurrent reads and writes never see a half-written file and lose nothing', async () => {
  const { req, dir, stop } = await boot();
  try {
    await req('/api/lesson', { lesson: { disc: 'E', topic: 'MARKER', khi: 'marker lesson' } }, 'chau');
    const big = 'x'.repeat(1900);
    for (let i = 0; i < 30; i++) await req('/api/comment', { type: 'lesson', id: 'L1', text: `${big} ${i}` }, 'tuan');
    const codes = [];
    for (let round = 0; round < 4; round++) {
      const jobs = [];
      for (let i = 0; i < 40; i++) {
        jobs.push(req('/api/comment', { type: 'lesson', id: 'L1', text: `race ${round}-${i}` }, 'hung').then((r) => codes.push(r.status)));
        jobs.push(req('/api/state').then((r) => codes.push(r.status)));
        jobs.push(req('/api/check', { kind: 'lesson', lesson: { disc: 'E', id: 'L2' } }).then((r) => codes.push(r.status)));
      }
      await Promise.all(jobs);
    }
    assert.ok(codes.every((c) => c === 200), `every request answered 200 (got ${[...new Set(codes)].join(', ')})`);
    const s = JSON.parse(await readFile(join(dir, 'state.json'), 'utf8'));
    assert.ok(s.lessons.some((l) => l.topic === 'MARKER'), 'nothing reset to sample data');
    assert.equal(s.comments.length, 30 + 4 * 40, 'every comment kept');
    assert.deepEqual((await readdir(dir)).filter((f) => f.endsWith('.tmp')), [], 'no temporary file left');
  } finally { await stop(); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { diffHunks, threeWayMerge, resolveBlocks, mergeLessonFields, createWriteQueue, textHash } from '../lib/merge3.mjs';

test('diffHunks computes context and counts accurately', () => {
  const a = 'line1\nline2\nline3\nline4\nline5\nline6\nline7';
  const b = 'line1\nline2\nline3-edit\nline4\nline5\nline6\nline7\nline8';
  const res = diffHunks(a, b, 1);
  assert.equal(res.added, 2);
  assert.equal(res.removed, 1);
  assert.equal(res.hunks.length, 2);
});

test('threeWayMerge clean fast-path when base equals current', () => {
  const base = '# Title\nUse when: X\n\n- rule 1\n- rule 2\n';
  const proposed = '# Title\nUse when: X\n\n- rule 1\n- rule 2\n- rule 3\n';
  const r = threeWayMerge(base, base, proposed);
  assert.equal(r.status, 'clean');
  assert.equal(r.autoMerged, false);
  assert.equal(r.conflicts.length, 0);
  assert.equal(r.merged, proposed);
});

test('threeWayMerge auto-merges disjoint edits from two people', () => {
  const base = ['# Note', 'Use when: Test', '', '## Section A', '- a1', '- a2', '', '## Section B', '- b1', '- b2'].join('\n');
  const current = ['# Note', 'Use when: Test', '', '## Section A', '- a1', '- a2 (edited by Phuong)', '', '## Section B', '- b1', '- b2'].join('\n');
  const proposed = ['# Note', 'Use when: Test', '', '## Section A', '- a1', '- a2', '', '## Section B', '- b1', '- b2', '- b3 (added by Hoc)'].join('\n');
  const r = threeWayMerge(base, current, proposed);
  assert.equal(r.status, 'clean');
  assert.equal(r.autoMerged, true);
  assert.equal(r.conflicts.length, 0);
  assert.ok(r.merged.includes('- a2 (edited by Phuong)'));
  assert.ok(r.merged.includes('- b3 (added by Hoc)'));
});

test('threeWayMerge clean merge when both people make identical change', () => {
  const base = 'a\nb\nc';
  const current = 'a\nB\nc';
  const proposed = 'a\nB\nc';
  const r = threeWayMerge(base, current, proposed);
  assert.equal(r.status, 'noop');
  assert.equal(r.merged, 'a\nB\nc');

  const cur2 = 'a\nB\nc\nd';
  const prop2 = 'a\nB\nc';
  const r2 = threeWayMerge(base, cur2, prop2);
  assert.equal(r2.status, 'clean');
  assert.equal(r2.merged, 'a\nB\nc\nd');
});

test('threeWayMerge detects overlapping conflict and resolves with choices', () => {
  const base = 'top\nmiddle\nbottom';
  const current = 'top\nmiddle-by-phuong\nbottom';
  const proposed = 'top\nmiddle-by-hoc\nbottom';
  const r = threeWayMerge(base, current, proposed);
  assert.equal(r.status, 'conflict');
  assert.equal(r.conflicts.length, 1);
  assert.deepEqual(r.conflicts[0].base, ['middle']);
  assert.deepEqual(r.conflicts[0].current, ['middle-by-phuong']);
  assert.deepEqual(r.conflicts[0].proposed, ['middle-by-hoc']);

  assert.equal(resolveBlocks(r.blocks, { c1: 'current' }), 'top\nmiddle-by-phuong\nbottom');
  assert.equal(resolveBlocks(r.blocks, { c1: 'proposed' }), 'top\nmiddle-by-hoc\nbottom');
  assert.equal(resolveBlocks(r.blocks, { c1: 'both' }), 'top\nmiddle-by-phuong\nmiddle-by-hoc\nbottom');
});

test('threeWayMerge detects two divergent insertions at the same line', () => {
  const base = 'line1\nline2';
  const current = 'line1\ninsertA\nline2';
  const proposed = 'line1\ninsertB\nline2';
  const r = threeWayMerge(base, current, proposed);
  assert.equal(r.status, 'conflict');
  assert.equal(r.conflicts.length, 1);
});

test('threeWayMerge normalizes CRLF vs LF without false conflicts', () => {
  const base = 'a\r\nb\r\nc';
  const current = 'a\nb\nc';
  const proposed = 'a\nb\nc\nd';
  assert.equal(textHash(base), textHash(current));
  const r = threeWayMerge(base, current, proposed);
  assert.equal(r.status, 'clean');
  assert.equal(r.autoMerged, false);
  assert.equal(r.merged, 'a\nb\nc\nd');
});

test('mergeLessonFields auto-merges different fields and flags same-field conflict', () => {
  const base = { disc: 'E', topic: 'Cable', tpl: 'cong_thuc', khi: 'K1', lam: 'L1', kiem: 'C1', visao: 'V1', source: { own: true, where: '' }, en: 'When A.' };
  const current = { ...base, kiem: 'C1-by-chau' };
  const proposedDisjoint = { ...base, visao: 'V1-by-tuan' };
  const r1 = mergeLessonFields(base, current, proposedDisjoint);
  assert.equal(r1.status, 'clean');
  assert.equal(r1.autoMerged, true);
  assert.equal(r1.merged.kiem, 'C1-by-chau');
  assert.equal(r1.merged.visao, 'V1-by-tuan');

  const proposedConflict = { ...base, kiem: 'C1-by-hung' };
  const r2 = mergeLessonFields(base, current, proposedConflict);
  assert.equal(r2.status, 'conflict');
  assert.equal(r2.conflicts.length, 1);
  assert.equal(r2.conflicts[0].field, 'kiem');
});

test('createWriteQueue runs concurrent tasks strictly in order', async () => {
  const enqueue = createWriteQueue();
  const order = [];
  let counter = 0;
  const tasks = [1, 2, 3, 4].map((id) => enqueue(async () => {
    const snap = counter;
    order.push(`start-${id}`);
    await new Promise((r) => setTimeout(r, (5 - id) * 5));
    counter = snap + 1;
    order.push(`end-${id}`);
    return counter;
  }));
  const results = await Promise.all(tasks);
  assert.deepEqual(results, [1, 2, 3, 4]);
  assert.deepEqual(order, ['start-1', 'end-1', 'start-2', 'end-2', 'start-3', 'end-3', 'start-4', 'end-4']);
});

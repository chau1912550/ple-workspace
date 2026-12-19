// Stage 3: "So sánh 2 lượt" (#/bai/<task>?tab=bai-lam&so=<A>,<B>). public/rundiff.js has no DOM and no import, so it
// runs here as it is on invented works and run logs; the page (workdiff.js, dossier.js) is checked on its source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { flattenWorkItem, diffLines, foldSame, changedSpan, pairItems, diffSheets, diffRunLogs, pickDefaultPair, parsePair, cellRef } from '../public/rundiff.js';
import { runPairHref } from '../public/routes.js';

const ROOT = join(import.meta.dirname, '..');
const run = (t, b = false) => ({ t, b });
const doc = (blocks, media = []) => ({ kind: 'doc', blocks, media });

test('flattenWorkItem: a Word file, a workbook, a text, a file the web does not read', () => {
  const word = { name: 'memo.docx', view: doc([
    { t: 'h', n: 1, runs: [run('Tính cáp')] }, { t: 'p', runs: [run('Dòng '), run('125 A', true)] }, { t: 'p', runs: [run('  ')] },
    { t: 'li', runs: [run('Hệ số 0,87')] },
    { t: 'table', rows: [{ head: true, cells: [{ span: 1, lines: [[run('Tuyến')]] }, { span: 1, lines: [[run('Sụt áp')], [run('%')]] }] }] },
  ], [{ idx: 0, name: 'hinh1.png' }]) };
  assert.deepEqual(flattenWorkItem(word), ['# Tính cáp', 'Dòng 125 A', '• Hệ số 0,87', '| Tuyến | Sụt áp / % |', '[hình] hinh1.png'], 'an empty paragraph says nothing');
  const book = { name: 'tinh.xlsx', view: { kind: 'sheets', sheets: [{ name: 'Tính', rows: [['A', 'B', '', ''], ['1', '2']] }] } };
  assert.deepEqual(flattenWorkItem(book), ['## Tính', 'A | B', '1 | 2']);
  assert.deepEqual(flattenWorkItem({ name: 'a.py', view: { kind: 'text', text: 'x = 1\r\ny = 2' } }), ['x = 1', 'y = 2']);
  assert.deepEqual(flattenWorkItem({ name: 'b.pdf', bytes: 2048, view: { kind: 'pdf' } }), ['[PDF] b.pdf · 2048 byte']);
  assert.equal(cellRef(0, 27), 'AB1');
});

test('diffLines: equal, added, removed and changed lines in two columns', () => {
  const a = ['Tiêu đề', 'Dòng 125 A', 'Sụt áp 2,1 %', 'Kết luận', 'Hết'];
  const b = ['Tiêu đề', 'Dòng 160 A', 'Sụt áp 2,1 %', 'Thêm mục bảo vệ', 'Kết luận', 'Hết'];
  const d = diffLines(a, b);
  assert.deepEqual(d.rows.map((r) => r.op), ['eq', 'mod', 'eq', 'add', 'eq', 'eq']);
  assert.deepEqual(d.stats, { eq: 4, add: 1, del: 0, mod: 1, changed: 2, aLines: 5, bLines: 6 });
  const mod = d.rows[1];
  assert.deepEqual([mod.a, mod.b, mod.ia, mod.ib], ['Dòng 125 A', 'Dòng 160 A', 2, 2]);
  const add = d.rows[3];
  assert.deepEqual([add.a, add.ia, add.b, add.ib], [null, null, 'Thêm mục bảo vệ', 4]);
  // Removed lines, and a block of 3 removed against 1 added: one changed row, two removed.
  const r = diffLines(['x', 'a1', 'a2', 'a3', 'y'], ['x', 'b1', 'y']);
  assert.deepEqual(r.rows.map((x) => x.op), ['eq', 'mod', 'del', 'del', 'eq']);
  assert.equal(diffLines([], []).rows.length, 0);
  assert.equal(diffLines(['a'], ['a']).stats.changed, 0);
  assert.deepEqual(diffLines([], ['n']).rows, [{ op: 'add', a: null, b: 'n', ia: null, ib: 1 }]);
  // Every line of both sides appears once, in order.
  const big = diffLines(Array.from({ length: 50 }, (_, i) => `l${i}`), Array.from({ length: 50 }, (_, i) => (i % 7 ? `l${i}` : `m${i}`)));
  assert.deepEqual(big.rows.filter((x) => x.ia).map((x) => x.ia), Array.from({ length: 50 }, (_, i) => i + 1));
  assert.deepEqual(big.rows.filter((x) => x.ib).map((x) => x.ib), Array.from({ length: 50 }, (_, i) => i + 1));
  assert.equal(big.stats.mod, 8);
  // Each side is cut at maxLines.
  const cut = diffLines(Array(700).fill('a'), Array(10).fill('a'), { maxLines: 600 });
  assert.equal(cut.truncated, true); assert.equal(cut.stats.aLines, 600);
});

test('foldSame and changedSpan: only the changes, and the part of a line that changed', () => {
  const rows = diffLines(Array.from({ length: 20 }, (_, i) => `l${i}`), Array.from({ length: 20 }, (_, i) => (i === 10 ? 'đổi' : `l${i}`))).rows;
  const f = foldSame(rows, 2);
  assert.deepEqual(f.map((r) => r.op), ['skip', 'eq', 'eq', 'mod', 'eq', 'eq', 'skip']);
  assert.equal(f[0].n, 8); assert.equal(f[6].n, 7);
  assert.equal(foldSame(diffLines(['a', 'b'], ['a', 'b']).rows).length, 1, 'no change: one skip row');
  assert.deepEqual(changedSpan('Dòng 125 A ở 30 °C', 'Dòng 160 A ở 30 °C'), { pre: 'Dòng ', a: '125', b: '160', post: ' A ở 30 °C' });
  assert.deepEqual(changedSpan('k = 0,87', 'k = 0,91'), { pre: 'k = ', a: '0,87', b: '0,91', post: '' }, 'a number is shown whole');
  assert.deepEqual(changedSpan('same', 'same'), { pre: 'same', a: '', b: '', post: '' });
});

test('pairItems: files matched by path, the final message last, status from the lines', () => {
  const A = { final: 'Xong.', items: [
    { name: 'memo.md', path: 'out/memo.md', view: { kind: 'md', text: 'a\nb' } },
    { name: 'cu.txt', path: 'out/cu.txt', view: { kind: 'text', text: 'x' } },
    { name: 'b.pdf', path: 'b.pdf', bytes: 10, view: { kind: 'pdf' } }] };
  const B = { final: 'Xong rồi.', items: [
    { name: 'b.pdf', path: 'b.pdf', bytes: 12, view: { kind: 'pdf' } },
    { name: 'memo.md', path: 'out/memo.md', view: { kind: 'md', text: 'a\nb' } },
    { name: 'moi.csv', path: 'moi.csv', view: { kind: 'text', text: '1,2' } }] };
  const p = pairItems(A, B);
  assert.deepEqual(p.map((x) => [x.name, x.status]), [['memo.md', 'same'], ['cu.txt', 'onlyA'], ['b.pdf', 'changed'], ['moi.csv', 'onlyB'], ['Lời đáp cuối', 'changed']]);
  assert.equal(p[0].a.n, 0); assert.equal(p[0].b.n, 1, 'each side keeps its own index of the file');
  assert.equal(p.at(-1).a.n, -1);
  assert.deepEqual(pairItems({ items: [] }, { items: [] }), []);
});

test('diffSheets: sheets by name, the cells that differ, a cap on the list', () => {
  const a = { sheets: [{ name: 'Tính', rows: [['Tải', 'kW'], ['Bơm', '15']] }, { name: 'Cũ', rows: [['x']] }] };
  const b = { sheets: [{ name: 'Tính', rows: [['Tải', 'kW'], ['Bơm', '18,5'], ['Quạt', '']] }, { name: 'Mới', rows: [] }] };
  const d = diffSheets(a, b);
  assert.deepEqual(d.sheets.map((s) => [s.name, s.status, s.changed]), [['Tính', 'changed', 2], ['Cũ', 'onlyA', 0], ['Mới', 'onlyB', 0]]);
  assert.deepEqual(d.cells, [{ sheet: 'Tính', ref: 'B2', a: '15', b: '18,5' }, { sheet: 'Tính', ref: 'A3', a: '', b: 'Quạt' }]);
  assert.deepEqual(d.sheets[0].dimsA, [2, 2]); assert.deepEqual(d.sheets[0].dimsB, [3, 2]);
  const many = diffSheets({ sheets: [{ name: 's', rows: [Array(30).fill('a')] }] }, { sheets: [{ name: 's', rows: [Array(30).fill('b')] }] }, { maxCells: 10 });
  assert.equal(many.changed, 30); assert.equal(many.cells.length, 10); assert.equal(many.truncated, true);
});

test('diffRunLogs: tools by how much they moved, notes, flags, totals; a missing log', () => {
  const A = { tool_calls: 40, minutes_used: 30.5, usage: { total_tokens: 900000 }, notes_pushed: ['core-a', 'elec-1'], opened: ['ref-x'],
    rounds: [{ tools: { mcp_task_shell: 20, mcp_task_read: 5 } }, { tools: { mcp_task_shell: 10 } }],
    timeline: [{ kind: 'lệnh', state: 'DONE' }, { kind: 'lệnh', state: 'ERROR' }, { kind: 'đọc', state: 'DONE' }],
    flags: [{ id: 'F03', title: 'Lặp lệnh' }, { id: 'F03', title: 'Lặp lệnh' }, { id: 'F07', title: 'Thiếu tệp' }] };
  const B = { tool_calls: 31, minutes_used: 22, usage: { total_tokens: 700000 }, notes_pushed: ['core-a', 'mech-2'], opened: ['ref-x', 'ref-y'],
    rounds: [{ tools: { mcp_task_shell: 12, mcp_task_write: 6, mcp_task_read: 5 } }],
    timeline: [{ kind: 'lệnh', state: 'DONE' }, { kind: 'ghi', state: 'DONE' }],
    flags: [{ id: 'F07', title: 'Thiếu tệp' }, { id: 'F11', title: 'Sai đơn vị' }] };
  const d = diffRunLogs(A, B);
  assert.deepEqual(d.tools.map((x) => [x.name, x.a, x.b, x.delta]), [['mcp_task_shell', 30, 12, -18], ['mcp_task_write', 0, 6, 6], ['mcp_task_read', 5, 5, 0]]);
  assert.deepEqual(d.kinds.map((x) => [x.name, x.delta]), [['lệnh', -1], ['đọc', -1], ['ghi', 1]], 'ties: the busier first, then by name');
  assert.deepEqual(d.notes.pushed, { common: ['core-a'], onlyA: ['elec-1'], onlyB: ['mech-2'] });
  assert.deepEqual(d.notes.opened, { common: ['ref-x'], onlyA: [], onlyB: ['ref-y'] });
  assert.deepEqual(d.flags.onlyA, [{ id: 'F03', title: 'Lặp lệnh', a: 2, b: 0 }]);
  assert.deepEqual(d.flags.onlyB, [{ id: 'F11', title: 'Sai đơn vị', a: 0, b: 1 }]);
  assert.deepEqual(d.flags.both, [{ id: 'F07', title: 'Thiếu tệp', a: 1, b: 1 }]);
  assert.deepEqual(d.totals.a, { steps: 40, rounds: 2, minutes: 30.5, tokens: 900000, errors: 1, flags: 3 });
  // One run has no log: its side is empty, the other side still counts.
  const half = diffRunLogs(null, B);
  assert.deepEqual(half.has, { a: false, b: true }); assert.equal(half.totals.a, null);
  assert.deepEqual(half.notes.pushed.onlyB, ['core-a', 'mech-2']);
  // The run list's short form (pushed instead of notes_pushed, steps and minutes) works too.
  assert.deepEqual(diffRunLogs({ pushed: ['n1'], steps: 5, minutes: 3 }, { pushed: ['n1'] }).totals.a, { steps: 5, rounds: null, minutes: 3, tokens: null, errors: null, flags: 0 });
});

test('which two runs: the run in view and the one before it; a bad ?so= falls back', () => {
  const works = [{ id: 'w2', date: '2026-12-09 10:00' }, { id: 'w3', date: '2026-12-10 09:00' }, { id: 'w1', date: '2026-12-08 08:00' }];
  assert.deepEqual(pickDefaultPair(works), { a: 'w2', b: 'w3' });
  assert.deepEqual(pickDefaultPair(works, 'w2'), { a: 'w1', b: 'w2' });
  assert.deepEqual(pickDefaultPair(works, 'w1'), { a: 'w3', b: 'w1' }, 'the oldest: compared with the newest');
  assert.equal(pickDefaultPair(works.slice(0, 1)), null);
  assert.deepEqual(parsePair('w1,w3', works), { a: 'w1', b: 'w3' });
  assert.deepEqual(parsePair('w3,w1', works), { a: 'w3', b: 'w1' }, 'the order asked is kept');
  for (const bad of ['w1,w1', 'w1,nope', 'w1', '', 'w1,w3,<x>']) assert.deepEqual(parsePair(bad, works), bad === 'w1,w3,<x>' ? { a: 'w1', b: 'w3' } : { a: 'w2', b: 'w3' }, bad);
  assert.equal(runPairHref('task-a', 'w1', 'w3'), '#/bai/task-a?tab=bai-lam&so=w1,w3');
});

test('the page: the compare view from the dossier, escaped, no HTML from the work, the work cache shared', async () => {
  const dz = await readFile(join(ROOT, 'public', 'dossier.js'), 'utf8');
  assert.match(dz, /if \(q\.has\('so'\) \|\| q\.has\('br'\)\) return compareView\(t, all,/);
  assert.match(dz, />So sánh 2 lượt</);
  assert.match(dz, />So với nhánh GitHub</);
  const wd = await readFile(join(ROOT, 'public', 'workdiff.js'), 'utf8');
  assert.match(wd, />Quay lại xem 1 lượt</);
  assert.match(wd, /Chỉ hiện chỗ khác/);
  assert.ok(!/raw\(/.test(wd), 'no raw(): every value through h``');
  assert.ok(!/innerHTML\s*=(?!\s*h`)/.test(wd), 'innerHTML only from h`` results');
  assert.match(wd, /workData\(w\.id\)/, 'the work panel\'s cache, not a second fetch');
  assert.match(wd, /logOfWork\(w\)/);
  const rd = await readFile(join(ROOT, 'public', 'rundiff.js'), 'utf8');
  assert.ok(!/^\s*import\s/m.test(rd) && !/\bdocument\.|\bwindow\./.test(rd), 'rundiff.js: no import, no DOM');
});

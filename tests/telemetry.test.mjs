// Stage 4: "Sức khỏe Tool & Skill" (#/harness?tab=suc-khoe). lib/telemetry.mjs is pure, so it runs here on invented
// run digests (tasks task-a…task-c); GET /api/telemetry runs on server.mjs booted on a temporary data folder, and the
// page (public/telemetry.js, the harness sub-page) is checked on its source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildTelemetry, commandName, summary, openedOf, ALLOWED_COMMANDS } from '../lib/telemetry.mjs';

const ROOT = join(import.meta.dirname, '..');
const step = (kind, what, more = {}) => ({ kind, what, secs: 2, state: 'DONE', ...more });
const TASKS = [{ id: 'task-a', disc: 'E' }, { id: 'task-b', disc: 'E' }, { id: 'task-c', disc: 'M' }];
const SKILLS = [{ name: 'general', disc: 'G', type: 'always' }, { name: 'electrical', disc: 'E', type: 'core' }, { name: 'ref-ee-cable', disc: 'E', type: 'ref' },
  { name: 'ref-ee-earthing', disc: 'E', type: 'ref' }, { name: 'mechanical', disc: 'M', type: 'core' }, { name: 'ref-fire-sprinkler', disc: 'F', type: 'ref' }];
const TEAM = [{ id: 'verify_docx', name: 'Kiểm tệp Word', kind: 'lenh' }, { id: 'calc_check', name: 'Soát tính toán', kind: 'doi' },
  { id: 'read_file', name: 'Đọc tệp (Hermes)', kind: 'hermes' }];
function runs() {
  return [
    { trace: 't1', task: 'task-a', started: '2026-12-06 08:00', minutes_used: 100, minutes_limit: 360, notes_pushed: ['general', 'electrical'],
      rounds: [{ tools: { mcp_task_shell: 3, mcp_task_read_file: 2, calc_check: 2 } }],
      timeline: [step('lệnh', 'cd /work && python3 /work/tinh_cap.py --input "/data/de bai.pdf"'), step('lệnh', 'verify_docx /work/out/memo.docx', { exit: 1 }),
        step('ghi', '/work/out/memo.md'), step('đọc', '/work/out/memo.md'), step('đọc', 'cat /tmp/skills/ref-ee-cable.md'),
        step('lệnh', 'FOO=1 /usr/bin/secret-tool --token abc', { state: 'ERROR', secs: 10 })] },
    { trace: 't2', task: 'task-b', started: '2026-12-07 09:00', minutes_used: 340, minutes_limit: 360, notes_pushed: ['general', 'electrical'],
      rounds: [{ tools: { mcp_task_shell: 2 } }], timeline: [step('lệnh', 'python3 a.py'), step('lệnh', 'grep -n x y.txt')] },
    { trace: 't3', task: 'task-c', started: '2026-12-08 10:00', notes_pushed: ['general', 'mechanical'], rounds: [], timeline: [step('sửa', '/work/x.py')] },
    // An uploaded run: its own score.
    { trace: 'u1', task: 'task-b', started: '2026-12-09 11:00', notes_pushed: ['general'], opened: ['ref-ee-earthing', 'resources/x.csv'], score: 0.3, valid: true, timeline: [] },
  ];
}
const SCORES = [{ task: 'task-a', date: '2026-12-06 08:03', score: 0.8, valid: true }, { task: 'task-b', date: '2026-12-07 09:01', score: 0.4, valid: true },
  { task: 'task-c', date: '2026-12-08 10:02', score: 0.9, valid: false }];

test('commandName: a team tool by its id, an allowed first word, else "khác"; a path or an argument never', () => {
  assert.deepEqual(commandName('cd /work && python3 /work/x.py', ['verify_docx']), { name: 'python3', team: false });
  assert.deepEqual(commandName('/usr/bin/python3 -c "print(1)"'), { name: 'python3', team: false });
  assert.deepEqual(commandName('timeout 60 verify_docx out.docx', ['verify_docx']), { name: 'verify_docx', team: true });
  // A team command is a script the team put in the task machine: called through python3, counted under its own id.
  assert.deepEqual(commandName('python3 /tmp/team/gate_run.py /app/files/output --expect Memo.docx', ['gate_run.py']), { name: 'gate_run.py', team: true });
  assert.deepEqual(commandName('python3 /work/gate_run.py.bak', ['gate_run.py']), { name: 'python3', team: false }, 'another file whose name starts the same is not the tool');
  assert.deepEqual(commandName('python3 my_gate_run.py', ['gate_run.py']), { name: 'python3', team: false });
  assert.deepEqual(commandName('FOO=1 BAR=2 my-script --key s3cret'), { name: 'khác', team: false });
  assert.deepEqual(commandName('export X=1; sed -n 1p f'), { name: 'sed', team: false });
  assert.deepEqual(commandName(''), { name: 'khác', team: false });
  for (const w of ALLOWED_COMMANDS) assert.match(w, /^[a-z0-9_.-]+$/, 'an allowlist word is a plain command name');
});

test('summary and openedOf', () => {
  assert.deepEqual(summary([0.2, 0.4, 0.9]), { n: 3, mean: 0.5, median: 0.4, lowSample: true });
  assert.deepEqual(summary([1, 2, 3, 4, 5, 6]), { n: 6, mean: 3.5, median: 3.5, lowSample: false });
  assert.deepEqual(summary([null, NaN]), { n: 0, mean: null, median: null, lowSample: true });
  assert.deepEqual(openedOf({ notes_pushed: ['a'], timeline: [{ what: 'cat /tmp/skills/a.md /tmp/skills/ref-b.md' }] }), ['ref-b']);
  assert.deepEqual(openedOf({ opened: ['x', 'resources/y.csv'] }), ['x']);
});

test('buildTelemetry: notes used and never used, tools with errors and the worst runs, signals, by discipline', () => {
  const t = buildTelemetry({ runs: runs(), scores: SCORES, skillNames: SKILLS, agentTools: TEAM, tasks: TASKS });
  assert.equal(t.meta.runs, 4); assert.equal(t.meta.scored, 3, 'task-c is not a valid score'); assert.equal(t.meta.tasks, 3);
  assert.equal(t.meta.from, '2026-12-06 08:00'); assert.equal(t.meta.to, '2026-12-09 11:00');
  const sk = Object.fromEntries(t.skills.list.map((s) => [s.name, s]));
  assert.deepEqual([sk.general.pushed, sk.general.runs, sk.general.avgScore, sk.general.scored], [4, 4, 0.5, 3]);
  assert.deepEqual([sk['ref-ee-cable'].opened, sk['ref-ee-cable'].pushed, sk['ref-ee-cable'].avgScore], [1, 0, 0.8]);
  assert.equal(sk['ref-ee-earthing'].opened, 1);
  assert.deepEqual(t.skills.unused, ['ref-fire-sprinkler']);
  assert.equal(t.skills.total, 6); assert.equal(t.skills.used, 5);
  const tl = Object.fromEntries(t.tools.list.map((x) => [x.name, x]));
  assert.deepEqual([tl.python3.calls, tl.python3.errors, tl.python3.runs], [2, 0, 2]);
  assert.deepEqual([tl.verify_docx.calls, tl.verify_docx.errors, tl.verify_docx.errorRate, tl.verify_docx.team], [1, 1, 1, true], 'exit code 1 counts as an error');
  assert.deepEqual(tl.verify_docx.worstRuns, [{ trace: 't1', task: 'task-a', calls: 1, errors: 1 }]);
  assert.deepEqual([tl.calc_check.calls, tl.calc_check.team, tl.calc_check.runs], [2, true, 1], 'a team tool the model calls: from the rounds');
  assert.deepEqual([tl['khác'].calls, tl['khác'].errors, tl['khác'].secs], [1, 1, 10]);
  assert.equal(tl['Đọc tệp'].calls, 2); assert.equal(tl['Sửa tệp'].calls, 1);
  assert.equal(tl.grep.avgSecs, 2);
  // Nothing of a path, an argument or a secret-looking word goes out.
  const out = JSON.stringify(t);
  for (const bad of ['/work', 'tinh_cap', 'de bai', 'secret-tool', 'abc', 'memo.md', 'FOO']) assert.ok(!out.includes(bad), `"${bad}" stays on the server`);
  assert.deepEqual(t.tools.harness[0], { name: 'mcp_task_shell', calls: 5 });
  assert.ok(!tl.read_file, 'a tool Hermes brings is a kind of step, not a team tool (mcp_task_read_file is not counted twice)');
  // Signals: scores of the runs that did and did not.
  const sg = Object.fromEntries(t.signals.map((s) => [s.key, s]));
  assert.deepEqual(Object.keys(sg), ['mo_note', 'doc_lai', 'tool_doi', 'lenh_loi']);
  assert.deepEqual([sg.mo_note.yes.n, sg.mo_note.yes.mean, sg.mo_note.no.n, sg.mo_note.no.mean], [2, 0.55, 1, 0.4]);
  assert.equal(sg.mo_note.delta, 0.15); assert.equal(sg.mo_note.yes.lowSample, true);
  assert.deepEqual([sg.doc_lai.yes.n, sg.doc_lai.yes.mean], [1, 0.8]);
  assert.deepEqual([sg.tool_doi.yes.n, sg.lenh_loi.yes.n, sg.lenh_loi.no.n], [1, 1, 2]);
  // One discipline: its runs, its notes (and the general ones, and fire with mechanical).
  const m = buildTelemetry({ runs: runs(), scores: SCORES, skillNames: SKILLS, agentTools: TEAM, tasks: TASKS, filter: { disc: 'M' } });
  assert.equal(m.meta.runs, 1); assert.equal(m.meta.disc, 'M'); assert.equal(m.meta.scored, 0);
  assert.deepEqual(m.skills.list.map((s) => s.name).sort(), ['general', 'mechanical', 'ref-fire-sprinkler']);
  assert.ok(m.signals.every((s) => s.yes.n === 0 && s.delta === null), 'no score: no signal');
  assert.equal(buildTelemetry({ runs: runs(), tasks: TASKS, filter: { disc: 'X' } }).meta.disc, '', 'an unknown discipline is all');
  assert.equal(buildTelemetry().meta.runs, 0);
});

// The page left the menu on 2026-12-16 (Châu: Harness keeps two sub-pages); its old address goes to #/harness. The module
// and the endpoint stay, so what they must never do is still checked.
test('the page is no longer a sub-page of Harness, and its module still escapes every value', async () => {
  const { SUBNAV, legacyTarget } = await import('../public/routes.js');
  assert.ok(!SUBNAV.harness.some(([k]) => k === 'suc-khoe'));
  assert.equal(legacyTarget('#/harness?tab=suc-khoe'), '#/harness');
  const tm = await readFile(join(ROOT, 'public', 'telemetry.js'), 'utf8');
  assert.match(tm, /\/api\/telemetry/); assert.match(tm, /#\/skill\//); assert.match(tm, /Chưa từng được mở/);
  assert.ok(!/raw\(/.test(tm), 'no raw(): every value through h``');
  assert.ok(!/innerHTML\s*=(?!\s*h`)/.test(tm));
  assert.match(tm, /tương quan/i, 'the signals say they are a correlation, not a cause');
});

const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/REDIS|UPSTASH|KV|STORAGE|REST_API|^VERCEL/i.test(k)));
test('GET /api/telemetry: all and one discipline, kept in RAM, a bad discipline is all', async () => {
  const p = 5590; const dir = await mkdtemp(join(tmpdir(), 'ple-tele-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...ENV, PORT: String(p), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error('server did not start')), 9000);
      child.stdout.on('data', (d) => { if (String(d).includes(`:${p}`)) { clearTimeout(t); ok(); } });
      child.on('exit', (c) => { clearTimeout(t); no(new Error(`server exited ${c}`)); });
    });
    const get = async (q) => { const r = await fetch(`http://localhost:${p}/api/telemetry${q}`); return { status: r.status, json: await r.json() }; };
    const all = await get('');
    assert.equal(all.status, 200, all.json.error);
    for (const k of ['meta', 'skills', 'tools', 'signals', 'at']) assert.ok(k in all.json, k);
    assert.equal(all.json.signals.length, 4);
    assert.equal((await get('')).json.cached, true, 'the second answer comes from RAM');
    assert.equal((await get('?fresh=1')).json.cached, undefined);
    const e = await get('?disc=E');
    assert.equal(e.json.meta.disc, 'E'); assert.ok(e.json.meta.runs <= all.json.meta.runs);
    assert.equal((await get('?disc=../x')).json.meta.disc, '');
    for (const t of all.json.tools.list) assert.ok(t.team || t.step || t.name === 'khác' || ALLOWED_COMMANDS.includes(t.name), `tool "${t.name}" comes from the allowlist`);
  } finally { child.kill(); await new Promise((r) => setTimeout(r, 300)); await rm(dir, { recursive: true, force: true }).catch(() => {}); }
});

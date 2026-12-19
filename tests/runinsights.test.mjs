// Run Insights upgrades (public/runinsights.js + public/insights.css):
// Step Waterfall classification, 1-click Fix Prompt generation & sanitization,
// Deliverable pairing (fail-open to final_message.md), HTML escaping, and CSS design rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Minimal Node stubs so browser-oriented core.js / i18n.js imports cleanly during pure-helper tests.
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: () => null, setItem: () => {} },
  configurable: true,
  writable: true,
});
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    addEventListener: () => {},
    querySelector: () => null,
    getElementById: () => null,
    createElement: () => ({}),
    head: { appendChild: () => {} },
  };
}

const {
  classifyStep,
  summarizeSteps,
  formatStepTime,
  buildFixPrompt,
  pairDeliverables,
  tabRunInsights,
  riLang,
} = await import('../public/runinsights.js');

const ROOT = join(import.meta.dirname, '..');

test('classifyStep & summarizeSteps: classifies err, skill, toolkit, ok with err priority', () => {
  const timeline = [
    { i: 1, t: 0, tool: 'exec', state: 'DONE', exit: 0, what: 'ls -la /workspace' },
    { i: 2, t: 14, tool: 'skills_list', state: 'DONE', exit: null, what: '' },
    { i: 3, t: 25, tool: 'skill_view', state: 'DONE', exit: null, what: 'civil-hydraulics' },
    { i: 4, t: 33, tool: 'read_skill', state: 'DONE', exit: null, what: 'office-outputs' },
    { i: 5, t: 50, tool: 'inspect_files', state: 'DONE', exit: null, what: '/workspace/input' },
    { i: 6, t: 62, tool: 'calculator', state: 'DONE', exit: null, what: '12.5 * 4' },
    { i: 7, t: 75, tool: 'engtools', state: 'DONE', exit: null, what: 'spillway_q(10)' },
    { i: 8, t: 88, tool: 'view_image', state: 'DONE', exit: null, what: '/tmp/page1.png' },
    { i: 9, t: 110, tool: 'exec', state: 'DONE', exit: 0, what: 'python3 /tmp/team/rule_check.py /workspace/out.docx' },
    { i: 10, t: 125, tool: 'write_file', state: 'DONE', exit: null, what: '/tmp/team/apply_edits.py' },
    { i: 11, t: 140, tool: 'exec', state: 'ERROR', exit: 0, what: 'python3 /tmp/team/gate_run.py' },
    { i: 12, t: 155, tool: 'exec', state: 'DONE', exit: 2, what: 'python3 solve.py' },
    { i: 13, t: 170, tool: 'skill_view', state: 'ERROR', exit: 1, what: 'missing-skill' },
  ];

  assert.equal(classifyStep(timeline[0]), 'ok');
  assert.equal(classifyStep(timeline[1]), 'skill');
  assert.equal(classifyStep(timeline[2]), 'skill');
  assert.equal(classifyStep(timeline[3]), 'skill');
  assert.equal(classifyStep(timeline[4]), 'toolkit');
  assert.equal(classifyStep(timeline[5]), 'toolkit');
  assert.equal(classifyStep(timeline[6]), 'toolkit');
  assert.equal(classifyStep(timeline[7]), 'toolkit');
  assert.equal(classifyStep(timeline[8]), 'toolkit');
  assert.equal(classifyStep(timeline[9]), 'ok', 'bootstrap write_file of /tmp/team/*.py stays ok');
  assert.equal(classifyStep(timeline[10]), 'err', 'ERROR state takes priority over toolkit');
  assert.equal(classifyStep(timeline[11]), 'err', 'non-zero exit code marks err');
  assert.equal(classifyStep(timeline[12]), 'err', 'ERROR state takes priority over skill');

  assert.equal(classifyStep(null), 'ok');
  assert.equal(formatStepTime(0), '00:00');
  assert.equal(formatStepTime(14), '00:14');
  assert.equal(formatStepTime(400), '06:40');
  assert.equal(formatStepTime(NaN), '00:00');

  const sum = summarizeSteps(timeline);
  assert.deepEqual(sum, {
    total: 13,
    ok: 2,
    err: 3,
    skill: 3,
    toolkit: 5,
    firstErrIdx: 10,
    errorIndices: [10, 11, 12],
  });
});

test('buildFixPrompt: includes task, score, error steps (capped at 8), flags, referenced_files, team_git.sh, and strips secrets/restricted paths', () => {
  const fakeKey = `${'A'}${'I'}${'z'}${'a'}${'Q'.repeat(35)}`;
  const fakeGh = `${'g'}${'h'}${'p'}_${'X'.repeat(36)}`;
  const fakeSk = `${'s'}${'k'}-ant-${'Z'.repeat(24)}`;
  const forbiddenGrader = `${'gr'}ader/eval_secret.py`;
  const forbiddenArtifacts = `${'arti'}facts/raw_judge.json`;

  const manyErrors = Array.from({ length: 11 }, (_, k) => ({
    i: k + 1,
    t: (k + 1) * 30,
    tool: 'exec',
    state: 'ERROR',
    exit: k + 1,
    what: k === 0
      ? `KEY=${fakeKey} GH=${fakeGh} SK=${fakeSk} python3 ${forbiddenGrader} ${forbiddenArtifacts}`
      : `python3 /tmp/team/step_${k + 1}.py --check`,
  }));

  const run = {
    task: 'fire-solve-convergence',
    trace: '20261219-015555-fire-solve-convergence',
    score: 0.651,
    ended: 'answered',
    cost_usd: 5.45,
    minutes_used: 34.7,
    harness: 'hermes-harness-v2',
    harness_branch: 'hoc',
    harness_commit: '6fc4276bf4c2539f66531fabe15f4b2533e68aca',
    api_audit: { clean_no_agy: true },
    timeline: manyErrors,
    flags: [
      { id: 'T1', title: 'Lặp lệnh lỗi', step: 1, excerpt: `token=${fakeGh} reading ${forbiddenGrader}` },
    ],
    harness_trace: {
      skills_pushed: ['skill-trigger-map', 'tool-playbook'],
      toolkit_called: ['gate_run.py', 'rule_check.py'],
      referenced_files: [
        'hermes-harness/prompt-v2.md',
        'hermes-harness/plugins/tool_hints/__init__.py',
        'hermes-harness/toolkit/gate_run.py',
        'skills/tool-playbook.md',
        forbiddenArtifacts,
      ],
    },
  };

  const single = buildFixPrompt(run);
  assert.match(single, /fire-solve-convergence/);
  assert.match(single, /0\.651/);
  assert.match(single, /branch=hoc/);
  assert.match(single, /commit=6fc4276bf4/);
  assert.match(single, /PASS CLEAN/);
  assert.match(single, /#1 \[00:30\] tool=exec state=ERROR exit=1:/);
  assert.match(single, /#8 \[04:00\] tool=exec state=ERROR exit=8:/);
  assert.doesNotMatch(single, /#9 \[04:30\]/, 'error steps are capped at 8');
  assert.match(single, /\[T1\] Lặp lệnh lỗi/);
  assert.match(single, /hermes-harness\/prompt-v2\.md/);
  assert.match(single, /hermes-harness\/plugins\/tool_hints\/__init__\.py/);
  assert.match(single, /edit source skills\/prompts\/plugins/);
  assert.match(single, /bash tools\/team_git\.sh commit/);
  assert.match(single, /bash tools\/run_task\.sh fire-solve-convergence/);

  // Hard security & guardrail checks
  for (const leak of [fakeKey, fakeGh, fakeSk, `${'gr'}ader/`, `${'arti'}facts/`]) {
    assert.ok(!single.includes(leak), `prompt must never include ${leak.slice(0, 10)}`);
  }

  // Compare mode (Run A -> Run B regression)
  const runB = {
    ...run,
    trace: '20261219-090000-fire-solve-convergence',
    score: 0.512,
    harness_branch: 'chau',
    harness_commit: '999aaaa111',
    api_audit: { clean_no_agy: false },
    timeline: [manyErrors[1]],
  };
  const cmp = buildFixPrompt(run, runB);
  assert.match(cmp, /0\.651 → B=0\.512/);
  assert.match(cmp, /-0\.139/);
  assert.match(cmp, /FAIL \(AGY LEAK\)/);
  assert.match(cmp, /bash tools\/team_git\.sh commit/);
  assert.ok(!cmp.includes(`${'gr'}ader/`) && !cmp.includes(`${'arti'}facts/`));
});

test('pairDeliverables: matches files, computes line diffs, and fails open to final_message.md', () => {
  // 1. Fail-open when both sides have empty deliverables
  const fb = pairDeliverables([], [], 'Line 1\nOld answer', 'Line 1\nNew answer');
  assert.equal(fb.length, 1);
  assert.equal(fb[0].name, 'final_message.md');
  assert.equal(fb[0].status, 'changed');
  assert.equal(fb[0].diff.stats.mod, 1);

  // 2. Mixed deliverables: same, changed, onlyA, onlyB
  const filesA = [
    { name: 'report.md', kind: 'md', size: 20, is_preview: false, text: '# Report\nQ = 100' },
    { name: 'same.csv', kind: 'csv', size: 7, is_preview: false, text: 'a,b\n1,2' },
    { name: 'old_only.txt', kind: 'text', size: 5, is_preview: false, text: 'hello' },
  ];
  const filesB = [
    { name: 'same.csv', kind: 'csv', size: 7, is_preview: false, text: 'a,b\n1,2' },
    { name: 'report.md', kind: 'md', size: 22, is_preview: false, text: '# Report\nQ = 125\nOK' },
    { name: 'new_only.md', kind: 'md', size: 9, is_preview: true, text: 'added doc' },
  ];
  const paired = pairDeliverables(filesA, filesB);
  assert.deepEqual(
    paired.map((p) => [p.name, p.status]),
    [['report.md', 'changed'], ['same.csv', 'same'], ['old_only.txt', 'onlyA'], ['new_only.md', 'onlyB']],
  );
  assert.equal(paired[0].stats.changed, 2);
  assert.equal(paired[1].stats.changed, 0);
  assert.equal(paired[3].b.is_preview, true);

  // 3. One side empty fails open to final_message.md and pairs with other side's final_message
  const partial = pairDeliverables(filesA.slice(0, 1), [], 'Final A', 'Final B');
  assert.deepEqual(partial.map((p) => p.name), ['report.md', 'final_message.md']);
  assert.equal(partial[1].status, 'changed');
});

test('public/runinsights.js & public/insights.css: exports, escaping (no raw), and CSS design rules', async () => {
  assert.equal(typeof tabRunInsights, 'function');
  assert.equal(typeof riLang, 'function');

  const js = await readFile(join(ROOT, 'public', 'runinsights.js'), 'utf8');
  assert.ok(!js.includes('raw('), 'runinsights.js must never use raw(); all HTML via h``');
  assert.ok(!js.includes('chau1912550/runinsights'), 'no external runinsights repo link');
  assert.ok(!js.includes('localhost:8795'), 'no standalone runinsights port');
  assert.doesNotMatch(js, /AIza|sk-[A-Za-z0-9]{8}|ya29\.|ghp_|github_pat_/, 'no key-shaped strings in source');
  assert.match(js, /data-chg="ri-task"/);
  assert.match(js, /Chỉ bước lỗi/);
  assert.match(js, /Bước lỗi đầu tiên/);
  assert.match(js, /Chép prompt sửa lỗi cho AI/);
  assert.match(js, /\/api\/ple-run-deliverables/);
  assert.match(js, /diffLines/);
  assert.match(js, /foldSame/);

  const css = await readFile(join(ROOT, 'public', 'insights.css'), 'utf8');
  assert.ok(css.length > 500, 'insights.css has styles for waterfall, inspector, and deliverable diff');
  assert.doesNotMatch(
    css,
    /border-(left|top)(?:-(?:width|color))?\s*:\s*[2-4]px|inset\s+[2-4]px\s+0\s+0|inset\s+0\s+-[2-4]px/,
    'insights.css must follow the web design rule: no 2-4px border-left/top accent bars',
  );
  assert.match(css, /\.ri-wf-step\.ri-wf-err/);
  assert.match(css, /\.ri-wf-step\.ri-wf-skill/);
  assert.match(css, /\.ri-wf-step\.ri-wf-toolkit/);
  assert.match(css, /\.ri-wf-step\.ri-wf-ok/);
  assert.match(css, /\.ri-insp/);
  assert.match(css, /\.ri-deliv/);
});

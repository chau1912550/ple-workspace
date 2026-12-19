// The members' harness folders of the GitHub repo (lib/harnessrepo.mjs): counts, links, the comparison with the base
// member, and the warning for files that should not be in a public repo. A made-up tree; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeTree, summarizeBranches, summarizeCompare, summarizeRunsTree, classifyHarnessFile, parseUnifiedPatch, pairPatchSideBySide, summarizeSnapshotTree, parseClaimIssues, formatClaimBody, PARTS, REPO } from '../lib/harnessrepo.mjs';

const USERS = ['chau', 'phuong', 'hoc', 'tuan', 'hung'];
const NAMES = { chau: 'Châu', phuong: 'Phương', hoc: 'Học', tuan: 'Tuấn', hung: 'Hưng' };
const blob = (path, sha = 'a', size = 10) => ({ path, type: 'blob', sha, size });
const placeholders = ['harness/README.md', ...USERS.flatMap((u) => [`harness/${u}/README.md`, ...PARTS.map((p) => `harness/${u}/${p}/README.md`)]),
  ...PARTS.map((p) => `${p}/README.md`)].map((p) => blob(p, 'r'));

test('an empty tree (only the READMEs) counts nothing and compares nothing', () => {
  const s = summarizeTree({ sha: 'abcdef123', tree: [...placeholders, { path: 'harness', type: 'tree', sha: 't' }] }, { users: USERS, names: NAMES });
  assert.equal(s.repo, REPO);
  assert.equal(s.commit, 'abcdef1');
  assert.equal(s.members.length, 5);
  for (const m of s.members) {
    assert.equal(m.files, 0);
    assert.equal(m.diff, null);
    for (const p of PARTS) assert.equal(m.parts[p].files, 0);
  }
  for (const p of PARTS) assert.equal(s.shared[p].files, 0);
  assert.deepEqual(s.risky, []);
});

test('files are counted per part, the rest as other, and linked to their folder', () => {
  const s = summarizeTree({ tree: [...placeholders,
    blob('harness/hoc/tool/plugins/x/__init__.py'), blob('harness/hoc/tool/rule_check.py'), blob('harness/hoc/skill/civil.md'),
    blob('harness/hoc/serve.py'), blob('skill/general.md', 'g', 100), blob('skill/fire.md', 'f', 50),
    blob('harness/stranger/tool/a.py'), blob('notes/harness/hoc/tool/x.py')] }, { users: USERS, names: NAMES });
  const hoc = s.members.find((m) => m.id === 'hoc');
  assert.equal(hoc.name, 'Học');
  assert.equal(hoc.parts.tool.files, 2);
  assert.equal(hoc.parts.skill.files, 1);
  assert.equal(hoc.parts.prompt.files, 0);
  assert.equal(hoc.other, 1);
  assert.equal(hoc.files, 4);
  assert.equal(hoc.parts.tool.url, `https://github.com/${REPO}/tree/main/harness/hoc/tool`);
  assert.deepEqual([s.shared.skill.files, s.shared.skill.bytes], [2, 150]);
  // a folder of someone outside the team, and a path that only looks like one, are not counted
  assert.equal(s.members.reduce((n, m) => n + m.files, 0), 4);
});

test('each member is compared with the base: same, changed, only here, only in the base', () => {
  const tree = { tree: [
    blob('harness/chau/tool/a.py', '1'), blob('harness/chau/tool/b.py', '2'), blob('harness/chau/prompt/p.md', '3'),
    blob('harness/tuan/tool/a.py', '1'), blob('harness/tuan/tool/b.py', '9'), blob('harness/tuan/skill/new.md', '4'),
    blob('harness/hung/tool/a.py', '1'), blob('harness/hung/tool/b.py', '2'), blob('harness/hung/prompt/p.md', '3'),
  ] };
  const s = summarizeTree(tree, { users: USERS, names: NAMES });
  assert.equal(s.base, 'chau');
  const by = Object.fromEntries(s.members.map((m) => [m.id, m]));
  assert.equal(by.chau.diff, null, 'the base is not compared with itself');
  assert.deepEqual({ ...by.tuan.diff, files: [...by.tuan.diff.files].sort() },
    { same: 1, changed: 1, onlyHere: 1, onlyBase: 1, files: ['prompt/p.md', 'skill/new.md', 'tool/b.py'] });
  assert.deepEqual(by.hung.diff, { same: 3, changed: 0, onlyHere: 0, onlyBase: 0, files: [] });
  assert.equal(by.hoc.diff, null, 'nothing uploaded: nothing to compare');
  // another base
  const t = summarizeTree(tree, { users: USERS, names: NAMES, base: 'tuan' });
  assert.equal(t.base, 'tuan');
  assert.equal(t.members.find((m) => m.id === 'chau').diff.changed, 1);
  assert.equal(summarizeTree(tree, { users: USERS, base: 'nobody' }).base, 'chau', 'an unknown base falls back to the first member');
});

test('files that look like keys, grading output or run logs are listed as risky', () => {
  const s = summarizeTree({ tree: [
    blob('harness/hoc/tool/vertex.env'), blob('harness/tuan/.env'), blob('harness/hung/tool/config.json'),
    blob('harness/chau/artifacts/x.json'), blob('harness/chau/tool/grader/test.py'), blob('prompt/calls.jsonl'),
    blob('harness/hoc/tool/env_check.py'), blob('public/config.json'),
  ] }, { users: USERS, names: NAMES });
  assert.deepEqual(s.risky.map((r) => r.path).sort(), ['harness/chau/artifacts/x.json', 'harness/chau/tool/grader/test.py',
    'harness/hoc/tool/vertex.env', 'harness/hung/tool/config.json', 'harness/tuan/.env', 'prompt/calls.jsonl']);
});

test('a bad or truncated answer does not throw', () => {
  assert.equal(summarizeTree(null, { users: USERS }).members.length, 5);
  assert.equal(summarizeTree({ truncated: true, tree: 'x' }, { users: USERS }).truncated, true);
});

test('summarizeBranches maps member branches, ahead/behind, files and open PRs', () => {
  const s = summarizeBranches({
    repo: 'kaggle-harness/hermes-bundle',
    branches: [
      { name: 'main', commit: { sha: '1111111aaaa' } },
      { name: 'hoc', commit: { sha: '2222222bbbb' } },
      { name: 'tuan', commit: { sha: '1111111aaaa' } },
    ],
    comparisons: {
      hoc: { ahead_by: 2, behind_by: 0, status: 'ahead', files: [{ filename: 'skills/civil.md', status: 'modified', additions: 10, deletions: 2 }] },
      tuan: { ahead_by: 0, behind_by: 0, status: 'identical', files: [] },
    },
    pulls: [{ number: 7, title: '[hoc] improve civil skill', html_url: 'https://github.com/kaggle-harness/hermes-bundle/pull/7', head: { ref: 'hoc' }, draft: false, updated_at: '2026-12-18T00:00:00Z' }],
    users: USERS,
    names: NAMES,
  });
  assert.equal(s.main.commit, '1111111');
  assert.equal(s.openPrs, 1);
  const hoc = s.members.find((m) => m.id === 'hoc');
  assert.equal(hoc.ahead, 2);
  assert.equal(hoc.files.length, 1);
  assert.equal(hoc.pr.number, 7);
  const chau = s.members.find((m) => m.id === 'chau');
  assert.equal(chau.exists, false);
});

test('summarizeCompare extracts file diffs and commits', () => {
  const c = summarizeCompare({
    status: 'ahead',
    ahead_by: 1,
    behind_by: 0,
    total_commits: 1,
    html_url: 'https://github.com/kaggle-harness/hermes-bundle/compare/aaaaaaa...bbbbbbb',
    commits: [{ sha: 'bbbbbbb1234', commit: { message: 'fix prompt\n\ndetails', author: { name: 'Hoc', date: '2026-12-18T00:00:00Z' } } }],
    files: [{ filename: 'prompts/task-agent.md', status: 'modified', additions: 3, deletions: 1, changes: 4, patch: '@@ -1 +1 @@\n-old\n+new' }],
  }, { base: 'aaaaaaa', head: 'bbbbbbb' });
  assert.equal(c.totalCommits, 1);
  assert.equal(c.commits[0].message, 'fix prompt');
  assert.equal(c.files[0].filename, 'prompts/task-agent.md');
  assert.match(c.files[0].patch, /\+new/);
});

test('summarizeRunsTree parses runs/<task>/<trace>-<member>-<sha7> folders', () => {
  const r = summarizeRunsTree({
    sha: '9999999xxxx',
    tree: [
      blob('README.md'),
      blob('runs/emergency-spillway-check/20261215-223919-emergency-spillway-check-hoc-d033e29/ple-run.json'),
      blob('runs/emergency-spillway-check/20261215-223919-emergency-spillway-check-hoc-d033e29/bao-cao-log.md'),
    ],
  });
  assert.equal(r.count, 1);
  assert.equal(r.runs[0].task, 'emergency-spillway-check');
  assert.equal(r.runs[0].member, 'hoc');
  assert.equal(r.runs[0].commit, 'd033e29');
  assert.equal(r.runs[0].files.length, 2);
});

test('classifyHarnessFile, parseUnifiedPatch, pairPatchSideBySide & summarizeSnapshotTree', () => {
  assert.equal(classifyHarnessFile('hermes-harness/prompt-v2.md'), 'prompts');
  assert.equal(classifyHarnessFile('skills/civil.md'), 'skills');
  assert.equal(classifyHarnessFile('hermes-harness/plugins/tool_hints/__init__.py'), 'plugins');
  assert.equal(classifyHarnessFile('hermes-harness/serve.py'), 'core');

  const rows = parseUnifiedPatch('@@ -10,3 +10,3 @@\n ctx\n-old line\n+new line\n+extra line');
  assert.equal(rows[0].type, 'hunk');
  assert.equal(rows[1].oldLine, 10);
  assert.equal(rows[2].type, 'del');
  assert.equal(rows[3].type, 'add');
  const split = pairPatchSideBySide(rows);
  assert.equal(split[0].hunk.startsWith('@@'), true);
  assert.equal(split[2].left.text, 'old line');
  assert.equal(split[2].right.text, 'new line');
  assert.equal(split[3].left, null);
  assert.equal(split[3].right.text, 'extra line');

  const snap = summarizeSnapshotTree({
    sha: 'abcdef1234',
    tree: [
      blob('hermes-harness/prompt-v2.md', 'a', 7000),
      blob('hermes-harness/serve.py', 'b', 5000),
      blob('hermes-harness/skills/civil/civil/SKILL.md', 'c', 3000),
      blob('hermes-harness/skills/civil/civil/.from-team-notes', 'd', 50),
    ],
  }, { ref: 'hoc' });
  assert.equal(snap.total, 3);
  assert.deepEqual(snap.keyFiles.map((f) => f.path), ['hermes-harness/prompt-v2.md', 'hermes-harness/serve.py']);
});

test('parseClaimIssues separates active (<24h) and expired (>24h) GitHub claims', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  const activeBody = formatClaimBody({ task: 'fire-solve-convergence', by: 'hoc', at: '2026-12-19T10:00:00Z', until: '2026-12-20T10:00:00Z' });
  const expiredBody = formatClaimBody({ task: 'frame-extension-method', by: 'tuan', at: '2026-12-17T10:00:00Z', until: '2026-12-18T10:00:00Z' });
  const { active, expired } = parseClaimIssues([
    { number: 10, html_url: 'https://github.com/kaggle-harness/ple-runs/issues/10', title: '[claim] fire-solve-convergence (hoc)', body: activeBody },
    { number: 11, html_url: 'https://github.com/kaggle-harness/ple-runs/issues/11', title: '[claim] frame-extension-method (tuan)', body: expiredBody },
    { number: 12, pull_request: {}, title: 'ignore PRs', body: activeBody },
  ], now);
  assert.equal(active.length, 1);
  assert.equal(active[0].task, 'fire-solve-convergence');
  assert.equal(active[0].by, 'hoc');
  assert.equal(expired.length, 1);
  assert.equal(expired[0].task, 'frame-extension-method');
});

test('progress.js claimsOf, taskStages.holders, and busy count support parallel co-claims', async () => {
  const { claimsOf, taskStages, progressFacts } = await import('../public/progress.js');
  const now = Date.parse('2026-12-19T12:00:00Z');
  const d = {
    tasks: [{ id: 'fire-solve-convergence', disc: 'M' }, { id: 'lv-cable-sizing', disc: 'E' }],
    scores: [],
    runs: [],
    state: {
      claims: [
        { task: 'fire-solve-convergence', by: 'hung', at: '2026-12-19T10:00:00Z', until: '2026-12-20T10:00:00Z', number: 21 },
        { task: 'fire-solve-convergence', by: 'hoc', at: '2026-12-19T11:00:00Z', until: '2026-12-20T11:00:00Z', number: 22 },
      ],
      verdicts: {}, engChecks: {}, comments: [], annotations: [], blindReviews: [], lessons: [], tickets: [],
    },
  };
  assert.equal(claimsOf(d, 'fire-solve-convergence', now).length, 2);
  const stages = taskStages(d, now);
  assert.deepEqual(stages['fire-solve-convergence'].holders, ['hung', 'hoc']);
  assert.equal(stages['fire-solve-convergence'].until, '2026-12-20T11:00:00Z');
  assert.equal(progressFacts(d, now).busy, 1, '2 parallel runners on 1 task counts as 1 busy task');
});

// When and what each branch last changed (Châu, 2026-12-19: the team must see who updated last).
test('summarizeBranches carries the last commit of each branch and of main', () => {
  const c = (date, msg, login) => ({ commit: { committer: { date }, message: msg }, author: { login } });
  const s = summarizeBranches({
    branches: [{ name: 'main', commit: { sha: 'm'.repeat(40) } }, { name: 'hoc', commit: { sha: 'h'.repeat(40) } }],
    users: ['chau', 'hoc'], names: { chau: 'Châu', hoc: 'Học' },
    heads: { main: c('2026-12-19T10:00:00Z', 'merge #3', 'chau'), hoc: c('2026-12-19T11:30:00Z', 'engtools: wind\n\nlong body', 'henrynvn09') },
  });
  const hoc = s.members.find((m) => m.id === 'hoc');
  assert.deepEqual([hoc.updatedAt, hoc.message, hoc.author], ['2026-12-19T11:30:00Z', 'engtools: wind', 'henrynvn09'], 'first line of the message only');
  assert.deepEqual([s.members[0].updatedAt, s.members[0].message], ['', ''], 'no branch, no time');
  assert.equal(s.main.updatedAt, '2026-12-19T10:00:00Z');
});

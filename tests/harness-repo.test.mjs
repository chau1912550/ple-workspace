// The members' harness folders of the GitHub repo (lib/harnessrepo.mjs): counts, links, the comparison with the base
// member, and the warning for files that should not be in a public repo. A made-up tree; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeTree, PARTS, REPO } from '../lib/harnessrepo.mjs';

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

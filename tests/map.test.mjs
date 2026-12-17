// Bản đồ dự án (public/map.js) and the rules under it (public/progress.js). progress.js has no DOM and no import, so it
// runs here as it is, on invented data (tasks task-a…task-d). map.js and map.css are checked on their source text. No
// server is started.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { taskStages, roadmap, teamScore, checklist, dueText, knowledgeState, DEADLINE, DEADLINE_FULL } from '../public/progress.js';

const src = (name) => readFile(join(process.cwd(), 'public', name), 'utf8');
const NOW = Date.UTC(2026, 11, 10, 12, 0);
const DAY = 864e5;
const iso = (t) => new Date(t).toISOString();

// Four dev tasks in three disciplines, nothing run, nothing reviewed, no pack, nothing published.
function data() {
  return {
    tasks: [{ id: 'task-a', disc: 'E' }, { id: 'task-b', disc: 'E' }, { id: 'task-c', disc: 'M' }, { id: 'task-d', disc: 'C' }],
    scores: [], runs: [], builds: [], spend: { usd: 0, runs: 0, credit: 300 },
    state: { claims: [], verdicts: {}, engChecks: {}, comments: [], lessons: [], tickets: [], published: { version: 0 }, pin: null },
  };
}
const hermes = (task, score, more = {}) => ({ task, score, valid: true, harness: 'hermes-team', date: '2026-12-09 10:00', ...more });
const remark = (task) => ({ type: 'work', task, by: 'tuan', text: 'ok', mentions: [] });

// The server says which tasks have a work on the web (workTasks). A run that scored zero leaves none.
test('task stages: a task that ran and left nothing to read is "nowork", not "wait"', () => {
  const d = data();
  d.workTasks = ['task-b'];
  d.scores.push(hermes('task-a', 0), hermes('task-a', 0, { harness: 'agy-v3' }), hermes('task-b', 0.6), hermes('task-b', 0.4), hermes('task-c', 0.2, { harness: 'agy-v3' }));
  d.runs.push({ trace: 'tr1', task: 'task-c', started: '2026-12-09 10:00', flags: [] });
  const s = taskStages(d, NOW);
  assert.equal(s['task-a'].k, 'nowork', 'ran, no work in the pack, no step log');
  assert.equal(s['task-a'].label, 'Đã chạy, chưa có bài làm');
  assert.equal(s['task-a'].best, 0, 'the best valid score explains it');
  assert.equal(s['task-b'].k, 'wait'); assert.equal(s['task-b'].work, true); assert.equal(s['task-b'].best, 0.6);
  assert.equal(s['task-c'].k, 'wait', 'a step log alone can be read');
  assert.equal(s['task-c'].work, false); assert.equal(s['task-c'].log, true);
  assert.equal(s['task-d'].k, 'none'); assert.equal(s['task-d'].best, null);
  // The Hermes score is kept apart from the best on any harness: a cell names which one it shows.
  assert.equal(s['task-b'].bestHermes, 0.6);
  assert.equal(s['task-c'].best, 0.2); assert.equal(s['task-c'].bestHermes, null, 'only another harness ran it');
  d.scores.push(hermes('task-b', 0.9, { harness: 'agy-v3' }));
  assert.equal(taskStages(d, NOW)['task-b'].best, 0.9); assert.equal(taskStages(d, NOW)['task-b'].bestHermes, 0.6);
  // A remark on the task (an engineer looked) and a live claim still win.
  d.state.comments.push(remark('task-a'));
  assert.equal(taskStages(d, NOW)['task-a'].k, 'done');
  d.state.claims.push({ task: 'task-a', by: 'chau', at: iso(NOW - 3600e3), until: iso(NOW + 3600e3) });
  assert.equal(taskStages(d, NOW)['task-a'].k, 'running');
  // An invalid run is no measured run: the task has not run.
  const d2 = data(); d2.workTasks = []; d2.scores.push(hermes('task-a', 0.9, { valid: false }));
  assert.equal(taskStages(d2, NOW)['task-a'].k, 'none');
  // Data from a server that does not send workTasks: every measured run counts as readable, as before.
  const d3 = data(); d3.scores.push(hermes('task-a', 0));
  assert.equal(taskStages(d3, NOW)['task-a'].k, 'wait');
});

test('roadmap and engineer steps point at something that can be read', () => {
  const d = data();
  d.workTasks = ['task-b'];
  d.scores.push(hermes('task-a', 0), hermes('task-b', 0.6), hermes('task-c', 0.2));
  d.runs.push({ trace: 'tr1', task: 'task-c', started: '2026-12-09 10:00', flags: [] });
  const r = roadmap(d, NOW);
  assert.equal(r[1].task, 'task-b', 'the first waiting task with a work, not the first that ran');
  assert.equal(r[1].tab, 'bai-lam');
  // Electrical (task-a nowork, task-b wait): step 1 opens the work, step 3 asks for a run that delivers.
  const e = checklist(d, { id: 'chau', role: 'eng', discs: ['E'] }, NOW);
  assert.equal(e[0].n, 1); assert.equal(e[0].task, 'task-b'); assert.equal(e[0].tab, 'bai-lam');
  assert.equal(e[2].n, 1); assert.equal(e[2].task, 'task-a'); assert.equal(e[2].tab, 'de'); assert.equal(e[2].done, false);
  assert.equal(e[2].text, '1 bài đã chạy nhưng chưa có bài làm');
  // Mechanical (task-c has only a step log): step 1 opens the log.
  const m = checklist(d, { id: 'hung', role: 'eng', discs: ['M'] }, NOW);
  assert.equal(m[0].task, 'task-c'); assert.equal(m[0].tab, 'nhat-ky');
  // Civil (task-d never ran) next to a task that ran with no work: the one that never ran comes first.
  const c = checklist(d, { id: 'tuan', role: 'eng', discs: ['C', 'E'] }, NOW);
  assert.equal(c[2].n, 2); assert.equal(c[2].task, 'task-d');
  assert.equal(c[2].text, '1 bài ngành bạn chưa chạy, 1 bài đã chạy nhưng chưa có bài làm');
  // Only tasks with nothing to read: step 1 has nothing to do, and says so instead of "Xong".
  const d2 = data(); d2.workTasks = []; d2.scores.push(hermes('task-c', 0));
  const n = checklist(d2, { id: 'hung', role: 'eng', discs: ['M'] }, NOW);
  assert.equal(n[0].done, true); assert.equal(n[0].idle, 'Chưa có gì để soát');
  assert.equal(n[0].text, '1 bài ngành bạn đã chạy nhưng chưa có bài làm để soát: xem bước 3');
  assert.equal(n[0].href, '#/luot');
});

test('task stages: four states, running > done > wait > none', () => {
  const d = data();
  d.scores.push(hermes('task-a', 0.5), hermes('task-b', 0.6), hermes('task-c', 0.4));
  d.state.comments.push(remark('task-a'), remark('task-b'));
  d.state.claims.push({ task: 'task-a', by: 'chau', at: iso(NOW - 3600e3), until: iso(NOW + 3600e3) }); // live claim
  d.state.claims.push({ task: 'task-d', by: 'hung', at: iso(NOW - 6 * 3600e3), until: iso(NOW - 3600e3) }); // expired
  const s = taskStages(d, NOW);
  assert.equal(s['task-a'].k, 'running', 'a live claim wins over reviewed');
  assert.equal(s['task-a'].by, 'chau');
  assert.equal(s['task-b'].k, 'done', 'reviewed wins over ran');
  assert.equal(s['task-c'].k, 'wait');
  assert.equal(s['task-d'].k, 'none', 'an expired claim does not count');
  // Reviewed without a measured run is still done (an engineer looked).
  const d2 = data(); d2.state.comments.push(remark('task-d'));
  assert.equal(taskStages(d2, NOW)['task-d'].k, 'done');
});

test('roadmap: nothing yet', () => {
  const r = roadmap(data(), NOW);
  assert.equal(r.length, 5);
  assert.deepEqual(r.map((s) => s.n), [1, 2, 3, 4, 5]);
  assert.deepEqual(r.map((s) => s.state), ['todo', 'todo', 'todo', 'todo', 'todo']);
  assert.deepEqual(r.map((s) => s.label), ['Chưa bắt đầu', 'Chưa bắt đầu', 'Chưa bắt đầu', 'Chưa bắt đầu', 'Chưa bắt đầu']);
  assert.equal(r[0].text, 'Chưa có gói harness trên web');
  assert.equal(r[2].text, 'Chưa xuất bản phiên bản kiến thức nào');
  assert.equal(r[3].text, 'Bắt đầu khi chặng 2 xong');
  assert.equal(r.filter((s) => s.current).length, 1);
  assert.equal(r.find((s) => s.current).n, 1, 'no stage doing: the first stage not started is current');
  assert.match(r[1].title, /4 bài dev/, 'the task count comes from the data');
  assert.match(r[3].title, /`kit check`.*`kit artifacts`/);
});

test('roadmap: under way (pack built, runs in, knowledge published but not packed)', () => {
  const d = data();
  d.builds.push({ id: 'pack-1', commit: 'c0ffee1', made: '2026-12-09T08:00:00Z', knowledge_version: 1 });
  d.state.published.version = 2;
  d.scores.push(hermes('task-c', 0.4), hermes('task-b', 0.5));
  d.state.comments.push(remark('task-b'));
  const r = roadmap(d, NOW);
  assert.deepEqual(r.map((s) => s.state), ['done', 'doing', 'doing', 'todo', 'todo']);
  assert.equal(r[0].label, 'Xong');
  assert.match(r[0].text, /^Gói harness c0ffee1, đóng /);
  assert.equal(r[0].href, '#/harness');
  assert.equal(r[1].task, 'task-c', 'stage 2 points at the first task waiting for review');
  assert.equal(r[1].tab, 'bai-lam');
  assert.equal(r[1].text, 'Bài chờ soát đầu tiên: task-c');
  assert.equal(r[2].text, 'Kiến thức v2 chưa vào gói harness');
  assert.equal(r.find((s) => s.current).n, 2, 'the first stage being done is current');
  // Stage 3 is doing with an approved lesson even before anything is published, and never turns done by itself.
  const d2 = data(); d2.state.lessons.push({ id: 'l1', by: 'tuan', status: 'da_duyet' });
  assert.equal(roadmap(d2, NOW)[2].state, 'doing');
});

test('roadmap: stage 2 done opens stage 4', () => {
  const d = data();
  d.builds.push({ id: 'pack-2', commit: 'beef123', made: '2026-12-09T08:00:00Z', knowledge_version: 2 });
  d.state.published.version = 2;
  for (const t of d.tasks) { d.scores.push(hermes(t.id, 0.6)); d.state.comments.push(remark(t.id)); }
  const r = roadmap(d, NOW);
  assert.deepEqual(r.map((s) => s.state), ['done', 'done', 'doing', 'doing', 'todo']);
  assert.equal(r[1].text, 'Mọi bài đã có lượt Hermes hợp lệ và đã soát');
  assert.equal(r[2].text, 'Kiến thức v2 đã vào gói harness beef123');
  assert.equal(r[3].text, 'Chặng 2 đã xong: chạy chốt lần cuối');
  assert.equal(r.find((s) => s.current).n, 3);
  // Reviewed on a non-Hermes run only: stage 2 is not done.
  const d2 = data();
  for (const t of d2.tasks) { d2.scores.push(hermes(t.id, 0.6, { harness: 'agy-v3' })); d2.state.comments.push(remark(t.id)); }
  assert.equal(roadmap(d2, NOW)[1].state, 'doing');
});

test('knowledge state: the newest pack that carries the published version', () => {
  const d = data();
  d.builds.push({ id: 'p3', commit: 'aaa3333', knowledge_version: 1 }, { id: 'p2', commit: 'aaa2222', knowledge_version: 1 });
  d.state.published.version = 1;
  assert.equal(knowledgeState(d).pack.id, 'p3');
  assert.equal(knowledgeState(d).needPack, false);
  d.state.published.version = 2;
  assert.equal(knowledgeState(d).pack, null);
  assert.equal(knowledgeState(d).needPack, true);
});

test('team score: best valid Hermes score per task, averaged', () => {
  const d = data();
  d.scores.push(hermes('task-a', 0.5), hermes('task-a', 0.7), hermes('task-a', 0.9, { valid: false }),
    hermes('task-b', 0.95, { harness: 'agy-v3' }), hermes('task-c', 0.4, { harness: 'Hermes-v2' }), hermes('task-z', 1), hermes('task-d', null));
  const s = teamScore(d);
  assert.equal(s.n, 2);
  assert.equal(s.total, 4);
  assert.deepEqual(s.best, { 'task-a': 0.7, 'task-c': 0.4 });
  assert.ok(Math.abs(s.mean - 0.55) < 1e-9);
  const none = teamScore(data());
  assert.equal(none.n, 0);
  assert.equal(none.mean, null);
});

test('deadline: days, then hours, then past', () => {
  assert.equal(DEADLINE_FULL, '05/01/2027 23:59 UTC');
  assert.equal(dueText(Date.UTC(2026, 11, 10)), 'Còn 26 ngày tới 05/01/2027 23:59 UTC');
  assert.equal(dueText(DEADLINE - 2 * DAY), 'Còn 2 ngày tới 05/01/2027 23:59 UTC');
  assert.equal(dueText(DEADLINE - 30 * 3600e3), 'Còn 30 giờ tới 05/01/2027 23:59 UTC');
  assert.equal(dueText(DEADLINE - 10 * 60e3), 'Còn dưới 1 giờ tới 05/01/2027 23:59 UTC');
  assert.equal(dueText(DEADLINE + 1), 'Đã qua hạn nộp 05/01/2027 23:59 UTC');
  assert.equal(roadmap(data(), DEADLINE + 1)[4].text, 'Đã qua hạn nộp 05/01/2027 23:59 UTC');
  assert.equal(roadmap(data(), NOW)[4].state, 'todo');
});

const go = (s) => s.task || s.href || s.act;
const shape = (steps) => {
  assert.equal(steps.length, 3);
  for (const s of steps) {
    assert.ok(s.title && s.text && s.cta, `step ${s.title} has title, text, button`);
    assert.ok(go(s), `step ${s.title} keeps a link or action`);
    assert.equal(typeof s.done, 'boolean');
  }
};

test('checklist: engineer, with work and without', () => {
  const d = data();
  d.scores.push(hermes('task-c', 0.4)); // M, waits for review
  d.state.tickets.push({ id: 'P1', owner: 'hung', status: 'mo' }, { id: 'P2', owner: 'hung', status: 'dong' }, { id: 'P3', owner: 'tuan', status: 'mo' });
  d.state.lessons.push({ id: 'l1', by: 'hung', status: 'tra_lai' }, { id: 'l2', by: 'hung', status: 'trong_harness' });
  const me = { id: 'hung', role: 'eng', discs: ['M', 'C'] };
  const s = checklist(d, me, NOW);
  shape(s);
  assert.equal(s[0].n, 1); assert.equal(s[0].task, 'task-c'); assert.equal(s[0].tab, 'bai-lam'); assert.equal(s[0].done, false);
  assert.equal(s[1].n, 1, 'one open ticket of mine; lessons no longer count (Bài học left the menu, 2026-12-16)');
  assert.equal(s[1].href, '#/phieu');
  assert.equal(s[2].n, 1); assert.equal(s[2].task, 'task-d'); assert.equal(s[2].tab, 'de');
  // No open ticket: the button opens the tickets of the task waiting for review, never a lesson.
  const d2 = data(); d2.scores.push(hermes('task-c', 0.4)); d2.state.lessons.push({ id: 'l3', by: 'hung', status: 'nhap' });
  const s2 = checklist(d2, me, NOW);
  assert.equal(s2[1].done, true); assert.equal(s2[1].task, 'task-c'); assert.equal(s2[1].tab, 'phieu');
  assert.equal(checklist(data(), me, NOW)[1].href, '#/phieu', 'nothing to review: the list of tickets');
  // Nothing left: every step done, says why, still links somewhere.
  const d3 = data();
  for (const t of d3.tasks) { d3.scores.push(hermes(t.id, 0.6)); d3.state.comments.push(remark(t.id)); }
  const e = checklist(d3, me, NOW);
  shape(e);
  assert.deepEqual(e.map((x) => x.done), [true, true, true]);
  assert.equal(e[0].text, 'Không còn bài nào chờ soát');
  assert.equal(e[0].idle, undefined, 'done for real reads "Xong"');
  assert.equal(e[2].text, 'Mọi bài ngành bạn đã có bài làm hoặc nhật ký');
});

test('checklist: harness', () => {
  const d = data();
  d.state.tickets.push({ id: 'P1', owner: 'phuong', status: 'dang_sua' });
  d.builds.push({ id: 'p1', commit: 'abc0001', knowledge_version: 1 });
  d.state.published.version = 2;
  const s = checklist(d, { id: 'phuong', role: 'harness', discs: [] }, NOW);
  shape(s);
  assert.equal(s[0].n, 1); assert.equal(s[0].href, '#/phieu');
  // The routing-matrix step (Agent thấy gì) became "my proposals" on Đơn & Duyệt (2026-12-16).
  assert.equal(s[1].href, '#/don');
  assert.equal(s[1].n, 0); assert.equal(s[1].done, true);
  d.state.proposals = [{ id: 'D1', by: 'phuong', status: 'nhap' }, { id: 'D2', by: 'phuong', status: 'tra_lai' }, { id: 'D3', by: 'phuong', status: 'cho_duyet' }, { id: 'D4', by: 'tuan', status: 'nhap' }];
  const sp = checklist(d, { id: 'phuong', role: 'harness', discs: [] }, NOW);
  assert.equal(sp[1].n, 2, 'drafts and sent-back proposals of mine; waiting ones are Châu\'s'); assert.equal(sp[1].done, false);
  assert.equal(s[2].done, false, 'v2 published, newest pack carries v1');
  assert.match(s[2].text, /v2/);
  const e = checklist(data(), { id: 'phuong', role: 'harness', discs: [] }, NOW);
  assert.equal(e[0].done, true);
  assert.equal(e[2].done, true);
  assert.equal(e[2].text, 'Chưa có phiên bản kiến thức nào để đóng gói');
  assert.equal(e[2].idle, 'Chưa cần', 'nothing published: the step is not needed yet, which is not "Xong"');
  assert.equal(s[2].idle, undefined);
});

test('checklist: infra', () => {
  const d = data();
  d.scores.push(hermes('task-c', 0.4, { date: '2026-12-09 10:00' }), hermes('task-a', 0.5, { date: '2026-12-09 12:00' }), hermes('task-b', 0.1, { valid: false, date: '2026-12-09 13:00' }));
  d.runs.push({ trace: 'tr1', task: 'task-c', started: '2026-12-09 10:03', flags: [{ cls: 'ha_tang', key: 'k1' }, { cls: 'ha_tang', key: 'k2' }, { cls: 'ha_tang', key: 'k3' }, { cls: 'ky_su', key: 'k4' }] });
  d.state.verdicts['tr1:k1'] = { v: 'dung' };
  d.state.tickets.push({ id: 'P1', owner: 'hoc', status: 'mo', trace: 'tr1', key: 'k3' });
  const me = { id: 'hoc', role: 'infra', discs: [] };
  const s = checklist(d, me, NOW);
  shape(s);
  assert.equal(s[0].act, 'machine'); assert.equal(s[0].done, false);
  assert.equal(s[1].n, 1, 'the valid run at 12:00 has no digest within 6 minutes; the invalid one does not count');
  assert.equal(s[1].href, '#/luot?tab=luot');
  assert.equal(s[2].n, 1, 'k1 judged, k3 has a ticket, k4 is not infra');
  assert.equal(s[2].href, '#/luot/tr1?f=k2');
  const e = checklist(data(), me, NOW, { machine: { ok: true, alive: true } });
  shape(e);
  assert.deepEqual(e.map((x) => x.done), [true, true, true]);
  assert.equal(checklist(data(), me, NOW, { machine: { ok: true, alive: false } })[0].done, false);
});

test('checklist: review (Châu)', () => {
  const me = { id: 'chau', role: 'review', discs: ['E'] };
  const d = data();
  const s = checklist(d, me, NOW, { waiting: 2, approved: 1 });
  shape(s);
  assert.equal(s[0].n, 2); assert.equal(s[0].href, '#/don?tab=cho_duyet'); assert.equal(s[0].done, false);
  assert.equal(s[1].act, 'pin-edit'); assert.equal(s[1].done, false); assert.equal(s[1].text, 'Chưa ghim chốt nào cho đội');
  const pub = checklist(d, me, NOW, { waiting: 0, approved: 3 });
  assert.equal(pub[0].href, '#/don?tab=xuat-ban'); assert.equal(pub[0].done, false);
  d.state.pin = { text: 'x', by: 'chau', at: iso(NOW - 2 * DAY) };
  const e = checklist(d, me, NOW, { waiting: 0, approved: 0 });
  shape(e);
  assert.deepEqual(e.map((x) => x.done), [true, true, true]);
  d.state.pin.at = iso(NOW - 9 * DAY);
  assert.equal(checklist(d, me, NOW, {})[1].done, false, 'a pin older than 7 days asks for an update');
});

test('map.js and map.css: no fixed numbers, commits or colours; one primary button stays in the page head', async () => {
  const js = await src('map.js');
  const css = await src('map.css');
  const prog = await src('progress.js');
  for (const [name, text] of [['map.js', js], ['progress.js', prog]]) {
    assert.doesNotMatch(text, /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/, `${name}: no commit id`);
    assert.doesNotMatch(text, /\b29\b/, `${name}: the task count comes from the data`);
  }
  assert.doesNotMatch(js, /primary/, 'map.js: no .btn.primary');
  assert.doesNotMatch(js, /innerHTML/, 'map.js only returns h`` markup');
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'map.css: no hard-coded colour');
  assert.doesNotMatch(css, /border-(left|top)(-color)?: *[2-4]px|border-(left|top)-color|inset [2-4]px 0 0|inset 0 -[2-4]px/, 'map.css: no coloured side border');
  assert.doesNotMatch(css, /\b(rgb|hsl|oklch|oklab)\(/, 'map.css: colours only through tokens');
  // Structure the plan asks for: one labelled section, three h2, current marks, links to the dossier.
  assert.match(js, /<section class="pmap" aria-label="Bản đồ dự án">/);
  assert.equal((js.match(/<h2 /g) || []).length, 3);
  assert.match(js, /aria-current="step"/);
  assert.match(js, /class="pm-cell s-\$\{s\.k\}" href="\$\{taskHref\(t\.id\)\}"/);
  assert.match(js, /<ol class="pm-steps"/);
  // Every state of progress.js has its short word in a cell and its style, and a done step can say why it is idle.
  const { STAGE_ORDER } = await import('../public/progress.js');
  for (const k of STAGE_ORDER) {
    assert.match(js, new RegExp(`\\b${k}: '`), `map.js names state ${k}`);
    assert.match(css, new RegExp(`\\.s-${k}\\.pm-cell`), `map.css styles state ${k}`);
  }
  assert.match(js, /s\.idle \|\| 'Xong'/);
  assert.doesNotMatch(css, /text-overflow: *ellipsis/, 'a task id is never cut');
});

// Stage 2 of the work panel: a note marked on the work, or a judgement saved before the score was shown, is a look by an
// engineer as much as a remark is.
test('task stages: a note on the work or a blind judgement makes the task "done"', () => {
  const d = data();
  d.workTasks = ['task-a', 'task-b', 'task-c'];
  d.scores.push(hermes('task-a', 0.6), hermes('task-b', 0.5), hermes('task-c', 0.4));
  assert.equal(taskStages(d, NOW)['task-a'].k, 'wait');
  d.state.annotations = [{ id: 'an1', work: 'w1', task: 'task-a', part: 'f0', quote: 'tiết diện cáp', tag: 'sai_vat_ly', by: 'chau' }];
  d.state.blindReviews = [{ id: 'br1', work: 'w2', task: 'task-b', checks: { vat_ly: true }, level: 'cao', by: 'tuan' }];
  const s = taskStages(d, NOW);
  assert.equal(s['task-a'].k, 'done', 'an inline note');
  assert.equal(s['task-b'].k, 'done', 'a blind judgement');
  assert.equal(s['task-c'].k, 'wait', 'nothing on task-c');
  // A note on a task that is not one of the dev tasks counts for nothing.
  d.state.annotations.push({ id: 'an2', work: 'w9', task: 'no-such-task', tag: 'tot', by: 'chau' });
  assert.equal(Object.values(taskStages(d, NOW)).filter((x) => x.k === 'done').length, 2);
});

// 2026-12-16: Bài học, Skill and Agent thấy gì left the menu. No step of any role, and no stage of the road, sends a
// member there; every role still gets exactly three steps.
test('no step of the map points to Bài học, Skill or Agent thấy gì', () => {
  const d = data();
  d.scores.push(hermes('task-c', 0.4));
  d.state.lessons.push({ id: 'l1', by: 'hung', status: 'nhap' });
  const off = /^#\/(bai-hoc|skill|agent)(\/|\?|$)/;
  for (const me of [{ id: 'hung', role: 'eng', discs: ['M'] }, { id: 'phuong', role: 'harness', discs: [] }, { id: 'hoc', role: 'infra', discs: [] }, { id: 'chau', role: 'review', discs: ['E'] }]) {
    const steps = checklist(d, me, NOW, {});
    assert.equal(steps.length, 3, `${me.role}: three steps`);
    for (const s of steps) assert.ok(!off.test(s.href || ''), `${me.role}: ${s.title} → ${s.href}`);
  }
  for (const s of roadmap(d, NOW)) assert.ok(!off.test(s.href || ''), s.title);
});

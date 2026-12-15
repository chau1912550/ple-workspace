// Hồ sơ bài (#/bai/<task>, public/dossier.js) and the 4-stage nav (2026-12-10). routes.js has no DOM, so the addresses
// and the old-address rules run here as they are; the nav, the views and the "no old address" rule are checked on the
// source text; the server is started once on a temporary PLE_DATA_DIR to see that it serves the two new modules.
// Task names here are invented (task-a): no task text in code or tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DOSSIER_TABS, taskHref, workHref, worksHref, legacyTarget, COMPARE_HREF, runPairHref } from '../public/routes.js';

const ROOT = process.cwd();
const src = (f) => readFile(join(ROOT, 'public', f), 'utf8');
// Lines of code only: a comment may name an old address to say where it went.
const code = (text) => text.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');

test('the dossier route: five tabs, its addresses, and the page wired into the shell', async () => {
  assert.deepEqual(DOSSIER_TABS, ['de', 'bai-lam', 'nhat-ky', 'agent', 'phieu']);
  assert.equal(taskHref('task-a'), '#/bai/task-a');
  assert.equal(taskHref('task-a', 'phieu'), '#/bai/task-a?tab=phieu');
  assert.equal(workHref('w-1', 'task-a'), '#/bai/task-a?tab=bai-lam&xem=w-1');
  assert.equal(workHref('w-1', 'task-a', 'nx'), '#/bai/task-a?tab=bai-lam&xem=w-1&o=nx');
  assert.equal(workHref('w-1'), '#/luot?tab=bai-lam&xem=w-1', 'without its task the list of works finds it');
  assert.equal(worksHref('api', 'task-a'), '#/luot?tab=bai-lam&duong=api&bai=task-a');
  const ws = await src('ws.js');
  assert.match(ws, /bai: \(\) => viewDossier\(parts\[2\], query\)/);
  assert.match(ws, /const ACTIVE_OF = \{ bai: 'luot',/, 'a dossier lights 29 bài dev in the nav');
  const dz = await src('dossier.js');
  for (const label of ['Đề & Chạy bài', 'Bài làm & Soát', 'Nhật ký từng bước', 'Agent thấy gì', 'Phiếu & Bài học']) assert.ok(dz.includes(`'${label}'`), label);
  // Reuse, not copies: each tab is the function its own page uses.
  for (const fn of ['runKit(t,', 'kitRuns(t)', 'scoresTable(', 'ticketTable(', 'mountWork(root, w,', 'workHtml(w)', 'workActions(w)', 'oneTask(t.id,', 'briefOf(t.id)', 'taskStage(S.d, t.id)']) assert.ok(dz.includes(fn), fn);
  assert.equal((dz.match(/btn primary/g) || []).length, 1, 'one primary button of its own (tab Phiếu & Bài học); the others come with the reused parts');
  // Same rule as the work panel of harness.js: markup reaches innerHTML only as an h`` result, raw() never.
  assert.ok(!/raw\(/.test(code(dz)), 'no raw() in dossier.js');
  for (const m of dz.matchAll(/innerHTML\s*=\s*([^;]*)/g)) assert.match(m[1], /^h`/, `innerHTML from h only: ${m[0].slice(0, 80)}`);
});

test('old addresses move on (location.replace), and nothing builds them any more', async () => {
  assert.equal(legacyTarget('#/luot?bai=task-a'), '#/bai/task-a');
  assert.equal(legacyTarget('#/do'), COMPARE_HREF);
  assert.equal(legacyTarget('#/luot?tab=so-sanh'), '#/bang-diem?tab=so-sanh');
  assert.deepEqual(legacyTarget('#/harness?tab=ket-qua&xem=w-1'), { work: 'w-1', o: '' });
  assert.deepEqual(legacyTarget('#/harness?tab=ket-qua&xem=w-1&o=nx'), { work: 'w-1', o: 'nx' });
  assert.deepEqual(legacyTarget('#/harness?tab=ket-qua&xem=w-1&o=bad'), { work: 'w-1', o: '' });
  assert.equal(legacyTarget('#/harness?tab=ket-qua'), '#/luot?tab=bai-lam');
  assert.equal(legacyTarget('#/harness?tab=ket-qua&duong=api&bai=task-a'), '#/luot?tab=bai-lam&duong=api&bai=task-a');
  assert.deepEqual(legacyTarget('#/luot?tab=bai-lam&xem=w-1&o=de'), { work: 'w-1', o: 'de' });
  // The new addresses are left alone (a filter of the works list by task is not the old run kit).
  for (const h of ['#/luot', '#/luot?tab=luot', '#/luot?tab=bai-lam&bai=task-a', '#/luot/20261209-task-a', '#/bai/task-a?tab=phieu', '#/harness', '#/harness?tab=tool&t=x', '#/bang-diem?tab=so-sanh', '']) {
    assert.equal(legacyTarget(h), '', h);
  }
  const ws = await src('ws.js');
  assert.match(ws, /function moveOld\(hash\)[\s\S]*?location\.replace\(href\)/, 'replaced, not pushed: going back does not land on the old address');
  assert.ok(ws.indexOf('if (moveOld(hash)) return;') > 0 && ws.indexOf('if (moveOld(hash)) return;') < ws.indexOf('const view = {'));
  // No page builds an old address: the shell, every view, the server's activity links. routes.js holds the rules.
  const files = (await readdir(join(ROOT, 'public'))).filter((f) => f.endsWith('.js') && f !== 'routes.js');
  const all = [...await Promise.all(files.map(async (f) => [f, await src(f)])), ['server.mjs', await readFile(join(ROOT, 'server.mjs'), 'utf8')]];
  for (const [f, text] of all) {
    const c = code(text);
    for (const old of ['#/luot?bai=', '#/harness?tab=ket-qua', "'#/do'", 'href="#/do"']) assert.ok(!c.includes(old), `${f} builds ${old}`);
    // desks.js belongs to the project map's part (agent A) and still links "So sánh phiên bản" the old way; the
    // address keeps working through the redirect.
    if (f !== 'desks.js') assert.ok(!c.includes('#/luot?tab=so-sanh'), `${f} builds #/luot?tab=so-sanh`);
  }
});

test('the nav: four stages, the eleven pages, each page its own area colour', async () => {
  const ws = await src('ws.js');
  const navText = ws.slice(ws.indexOf('const NAV = ['), ws.indexOf(';\nconst AREA')).replace(/^const NAV = /, '');
  const NAV = new Function(`return ${navText}`)();
  assert.deepEqual(NAV.map(([no, grp]) => `${no} · ${grp}`), ['01 · Tổng quan', '02 · 29 bài dev', '03 · Cải tiến kiến thức', '04 · Harness & Tool']);
  assert.deepEqual(NAV.map(([, , list]) => list.map(([k]) => k)),
    [['ban', 'kanban'], ['luot', 'bang-diem'], ['phieu', 'bai-hoc', 'skill', 'tai-lieu', 'don'], ['harness', 'agent']]);
  const labels = Object.fromEntries(NAV.flatMap(([, , list]) => list));
  assert.equal(labels.luot, '29 bài dev');
  assert.equal(labels['bang-diem'], 'Bảng điểm & So sánh');
  const AREA = new Function(`return ${ws.match(/const AREA = (\{[^}]*\})/)[1]}`)();
  assert.deepEqual(AREA, { ban: 'yellow', kanban: 'mint', harness: 'steel', luot: 'blue', 'bang-diem': 'lilac', phieu: 'coral', agent: 'cyan', 'tai-lieu': 'orange', 'bai-hoc': 'acid', skill: 'tan', don: 'rose' });
  // The crumb and the line above the title say the stage, not "03 / 11".
  assert.ok(!ws.includes('PAGES.length).padStart'), 'no "NN / 11" position any more');
  // Harness & Tool keeps two tabs; its third tab lives under 29 bài dev; Bảng điểm holds So sánh phiên bản.
  const hz = await src('harness.js');
  assert.ok(!code(hz).includes("tab=ket-qua"));
  assert.match(await src('runs.js'), /href="#\/luot\?tab=bai-lam" aria-selected/);
  assert.match(await src('scoreboard.js'), /href="#\/bang-diem\?tab=so-sanh" aria-selected/);
  // Task names link to the dossier wherever a task is listed.
  for (const f of ['runs.js', 'harness.js', 'scoreboard.js', 'compare.js', 'agent.js']) assert.match(await src(f), /taskHref\(|taskLink\(/, f);
});

test('server: the dossier and its addresses are served as JavaScript', async () => {
  const port = 5310;
  const dir = await mkdtemp(join(tmpdir(), 'ple-ws-dossier-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(port), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('server start timeout')), 9000);
      child.stdout.on('data', (d) => { if (String(d).includes(`http://localhost:${port}`)) { clearTimeout(t); resolve(); } });
      child.on('exit', (c) => { clearTimeout(t); reject(new Error(`server exited ${c}`)); });
    });
    for (const f of ['dossier.js', 'routes.js']) {
      const r = await fetch(`http://localhost:${port}/${f}`);
      assert.equal(r.status, 200, f);
      assert.match(r.headers.get('content-type') || '', /javascript/);
    }
    const css = await fetch(`http://localhost:${port}/dossier.css`);
    assert.equal(css.status, 200);
  } finally {
    child.kill();
    await new Promise((r) => setTimeout(r, 300));
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

test('sub-pages: one list for the sidebar and the tab strips, every one reachable', async () => {
  const { SUBNAV, subHref, subOf } = await import('../public/routes.js');
  assert.deepEqual(Object.keys(SUBNAV), ['luot', 'bang-diem', 'harness', 'agent']);
  for (const [page, list] of Object.entries(SUBNAV)) {
    assert.equal(list[0][0], '', `${page}: the first sub-page is the page's own address`);
    assert.equal(subHref(page, list[0][0]), `#/${page}`);
    for (const [key, label] of list) {
      assert.ok(label.length <= 26 && label === label.trim(), `${page}/${key}: a short label`);
      assert.equal(subOf(page, '', key ? `tab=${key}` : ''), key);
    }
    assert.equal(subOf(page, '', 'tab=khong-co'), '', 'an unknown tab is the first sub-page');
    assert.equal(subOf(page, 'mot-chi-tiet', ''), null, 'a detail view is none of them');
    // The view offers the same pages: each key is an address its own code knows.
    const src = await readFile(join(ROOT, 'public', `${{ luot: 'runs', 'bang-diem': 'scoreboard', harness: 'harness', agent: 'agent' }[page]}.js`), 'utf8');
    for (const [key] of list) if (key) assert.ok(src.includes(`'${key}'`), `${page}: the view knows tab ${key}`);
    assert.match(src, /class="tabs page-tabs in-nav"/, `${page}: its strip is marked as listed in the sidebar`);
  }
  assert.equal(subOf('phieu', '', ''), null);
  const ws = await readFile(join(ROOT, 'public', 'ws.js'), 'utf8');
  assert.match(ws, /class="nav-sub" role="group"/);
  assert.match(ws, /class="nav-sub-item" href="\$\{subHref\(k, key\)\}"/);
  const css = await readFile(join(ROOT, 'public', 'ws.css'), 'utf8');
  assert.match(css, /@media \(min-width: 861px\) \{ \.page-tabs\.in-nav \{ display: none; \} \}/);
  // Up to 860 px the sidebar is the "Thêm" sheet; the page's tab strip shows the sub-pages, so the sheet does not repeat them.
  assert.match(await readFile(join(ROOT, 'public', 'base.css'), 'utf8'), /\.side \.nav-sub \{ display: none; \}/, 'the strip takes over where the sidebar is the sheet');
});

test('phone and narrow tablet: a bottom tab bar, every page and tool in the "Thêm" sheet, fields a phone does not zoom', async () => {
  const html = await readFile(join(ROOT, 'public', 'index.html'), 'utf8');
  assert.match(html, /viewport-fit=cover/, 'the tab bar can clear the home bar');
  assert.match(html, /<aside class="side" id="side"/, 'the sidebar has an id, so "Thêm" can open it');
  assert.match(html, /<nav id="tabbar" class="tabbar"/);
  assert.match(html, /id="side-tools"/, 'the sheet has a place for the top bar tools');
  assert.match(html, /id="top-search"/, 'the search stays reachable from the top bar');
  const ws = await readFile(join(ROOT, 'public', 'ws.js'), 'utf8');
  assert.match(ws, /matchMedia\('\(max-width: 860px\)'\)/, 'one breakpoint with the CSS');
  assert.match(ws, /popovertarget="side"/, '"Thêm" opens the sheet');
  // Nothing is dropped on a phone: every tool of the top bar moves into the sheet and back.
  for (const t of ['pill-status', '#help-btn', '#view-btn', '#theme-btn', 'label.as']) assert.ok(ws.includes(t), `the sheet takes ${t}`);
  const labels = ws.match(/const TAB_LABEL = \[([^\]]+)\]/)[1].split(',').map((s) => s.trim().replace(/'/g, ''));
  assert.equal(labels.length, 4, 'one tab per stage, then "Thêm" (five at most)');
  const base = await readFile(join(ROOT, 'public', 'base.css'), 'utf8');
  assert.match(base, /\.side:not\(:popover-open\) \{ display: none; \}/);
  assert.match(base, /env\(safe-area-inset-bottom\)/);
  const css = await readFile(join(ROOT, 'public', 'ws.css'), 'utf8');
  assert.match(css, /@media \(pointer: coarse\) \{[\s\S]*font-size: max\(16px, 1em\)/, 'fields at 16 px on touch screens');
  assert.match(css, /\.icon-btn \{ width: 44px; height: 44px; \}/, '44 px icon buttons on touch screens');
});

// Stage 3: two runs of a task side by side live in the dossier's tab "Bài làm & Soát", at an address of their own.
test('"So sánh 2 lượt": its address, not an old one, and the way back to one run', async () => {
  assert.equal(runPairHref('task-a', 'w-1', 'w-2'), '#/bai/task-a?tab=bai-lam&so=w-1,w-2');
  assert.equal(runPairHref('task a', 'w-1', 'w-2'), '#/bai/task%20a?tab=bai-lam&so=w-1,w-2');
  assert.equal(new URLSearchParams(runPairHref('task-a', 'w-1', 'w-2').split('?')[1]).get('so'), 'w-1,w-2');
  assert.equal(legacyTarget(runPairHref('task-a', 'w-1', 'w-2')), '', 'a new address: nothing moves it');
  const dz = await src('dossier.js');
  assert.match(dz, /href="\$\{runPairHref\(t\.id, pair\.a, pair\.b\)\}">So sánh 2 lượt</);
  const wd = await src('workdiff.js');
  assert.match(wd, /href="\$\{workHref\(B\.id, t\.id\)\}">Quay lại xem 1 lượt</);
  assert.match(wd, /data-act="dz-so-swap"/);
  // The two new modules are served (the static list is read at start, so the server knows them).
  for (const f of ['workdiff.js', 'rundiff.js', 'annotate.js']) assert.ok((await readdir(join(ROOT, 'public'))).includes(f), f);
});

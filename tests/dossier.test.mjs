// Hồ sơ bài (#/bai/<task>, public/dossier.js) and the 5-stage nav (2026-12-16; 4 stages from 2026-12-10). routes.js has no DOM, so the addresses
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

test('the dossier route: four tabs, its addresses, and the page wired into the shell', async () => {
  // "Agent thấy gì" left the dossier on 2026-12-16: an old ?tab=agent is no tab, so the view shows the first one.
  assert.deepEqual(DOSSIER_TABS, ['de', 'bai-lam', 'nhat-ky', 'phieu']);
  assert.ok(!DOSSIER_TABS.includes('agent'));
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
  const tabLabels = new Function(`return ${dz.match(/const TAB_LABEL = (\{[^}]*\})/)[1]}`)();
  assert.deepEqual(tabLabels, { de: 'Đề & Chạy bài', 'bai-lam': 'Bài làm & Soát', 'nhat-ky': 'Nhật ký từng bước', phieu: 'Phiếu lỗi' });
  assert.match(dz, /DOSSIER_TABS\.includes\(q\.get\('tab'\)\) \? q\.get\('tab'\) : 'de'/, 'an unknown tab (an old ?tab=agent) falls back to the first');
  // Reuse, not copies: each tab is the function its own page uses.
  for (const fn of ['runKit(t,', 'kitRuns(t)', 'scoresTable(', 'ticketTable(', 'mountWork(root, w,', 'workHtml(w)', 'workActions(w)', 'briefOf(t.id)', 'taskStage(S.d, t.id)']) assert.ok(dz.includes(fn), fn);
  // No way into the pages that left the menu: no "Agent thấy gì", no new lesson, no link to a lesson.
  for (const gone of ['oneTask(', "from './agent.js'", '#/bai-hoc', 'Viết bài học', '#/agent']) assert.ok(!code(dz).includes(gone), gone);
  assert.equal((dz.match(/btn primary/g) || []).length, 1, 'one primary button of its own (tab Phiếu lỗi); the others come with the reused parts');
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
  for (const h of ['#/luot', '#/luot?tab=luot', '#/luot?tab=bai-lam&bai=task-a', '#/luot/20261209-task-a', '#/bai/task-a?tab=phieu', '#/harness', '#/harness?tab=run-insights', '#/bang-diem?tab=so-sanh', '#/tai-lieu?nganh=E', '#/bai-hoc', '#/skill', '#/agent', '']) {
    assert.equal(legacyTarget(h), '', h);
  }
  const ws = await src('ws.js');
  assert.match(ws, /function moveOld\(hash\)[\s\S]*?location\.replace\(href\)/, 'replaced, not pushed: going back does not land on the old address');
  assert.ok(ws.indexOf('if (moveOld(hash)) return;') > 0 && ws.indexOf('if (moveOld(hash)) return;') < ws.indexOf('const view = {'));
  // No page builds an old address: the shell, every view, the server's activity links. routes.js holds the rules.
  const files = (await readdir(join(ROOT, 'public'))).filter((f) => f.endsWith('.js') && f !== 'routes.js');
  const all = [...await Promise.all(files.map(async (f) => [f, await src(f)])), ['server.mjs', await readFile(join(ROOT, 'server.mjs'), 'utf8')]];
  // The four Harness sub-pages removed on 2026-12-16 move on too.
  assert.equal(legacyTarget('#/harness?tab=agent'), '#/harness');
  assert.equal(legacyTarget('#/harness?tab=tool'), '#/harness');
  assert.equal(legacyTarget('#/harness?tab=suc-khoe'), '#/harness');
  assert.equal(legacyTarget('#/harness?tab=theo-doi'), '#/harness?tab=run-insights');
  for (const [f, text] of all) {
    const c = code(text);
    for (const old of ['#/luot?bai=', '#/harness?tab=ket-qua', "'#/do'", 'href="#/do"']) assert.ok(!c.includes(old), `${f} builds ${old}`);
    // desks.js belongs to the project map's part (agent A) and still links "So sánh phiên bản" the old way; the
    // address keeps working through the redirect.
    if (f !== 'desks.js') assert.ok(!c.includes('#/luot?tab=so-sanh'), `${f} builds #/luot?tab=so-sanh`);
  }
});

test('the nav: four stages, their pages, each page its own area colour', async () => {
  const ws = await src('ws.js');
  const start = ws.indexOf('const NAV = [');
  const navText = ws.slice(start, ws.indexOf('];\n', start) + 1).replace(/^const NAV = /, '');
  const NAV = new Function(`return ${navText}`)();
  assert.deepEqual(NAV.map(([no, grp]) => `${no} · ${grp}`), ['01 · Tổng quan', '02 · 29 bài dev', '03 · Cải tiến', '04 · Harness']);
  assert.deepEqual(NAV.map(([, , list]) => list.map(([k]) => k)),
    [['ban', 'kanban', 'tai-lieu'], ['luot', 'bang-diem'], ['phieu', 'don'], ['harness']]);
  const labels = Object.fromEntries(NAV.flatMap(([, , list]) => list));
  assert.deepEqual(labels, { ban: 'Bàn của tôi', kanban: 'Bảng việc', 'tai-lieu': 'Tài liệu', luot: '29 bài dev', 'bang-diem': 'Bảng điểm & So sánh', phieu: 'Phiếu lỗi', don: 'Đơn & Duyệt', harness: 'Harness' });
  // Bài học, Skill and Agent thấy gì left the menu (2026-12-16): their pages still open, kept in OFF_MENU for the crumb.
  for (const k of ['bai-hoc', 'skill', 'agent']) assert.ok(!(k in labels), `${k} has no menu entry`);
  assert.match(ws, /const OFF_MENU = \[/);
  assert.match(ws, /'bai-hoc': \(\) => viewLessons\(parts\[2\], query\), skill: \(\) => viewSkill\(parts\[2\]\)/, 'the old pages still open');
  assert.match(ws, /agent: \(\) => viewAgent\(query\)/);
  const AREA = new Function(`return ${ws.match(/const AREA = (\{[^}]*\})/)[1]}`)();
  assert.deepEqual(AREA, { ban: 'yellow', kanban: 'mint', harness: 'steel', luot: 'blue', 'bang-diem': 'lilac', phieu: 'coral', agent: 'cyan', 'tai-lieu': 'orange', 'bai-hoc': 'acid', skill: 'tan', don: 'rose' });
  // The crumb and the line above the title say the stage, not "03 / 11".
  assert.ok(!ws.includes('PAGES.length).padStart'), 'no "NN / 11" position any more');
  // Harness keeps two sub-pages; "Kết quả đã chạy" lives under 29 bài dev; Bảng điểm holds So sánh phiên bản.
  const hz = await src('harness.js');
  assert.ok(!code(hz).includes("tab=ket-qua"));
  assert.match(await src('runs.js'), /href="#\/luot\?tab=bai-lam" aria-selected/);
  assert.match(await src('scoreboard.js'), /href="#\/bang-diem\?tab=so-sanh" aria-selected/);
  // Task names link to the dossier wherever a task is listed.
  for (const f of ['runs.js', 'harness.js', 'scoreboard.js', 'compare.js', 'agent.js']) assert.match(await src(f), /taskHref\(|taskLink\(/, f);
});

test('no menu, palette or project-map entry points to Bài học, Skill or Agent thấy gì', async () => {
  const ws = await src('ws.js');
  const start = ws.indexOf('const NAV = [');
  const nav = ws.slice(start, ws.indexOf('];\n', start));
  for (const k of ["'bai-hoc'", "'skill'", "'agent'"]) assert.ok(!nav.includes(k), `NAV lists ${k}`);
  // The command palette: no entry built for them, and a last filter drops any that another module adds (help, glossary).
  const pal = ws.slice(ws.indexOf('function cmdEntries'), ws.indexOf('function openCmdPalette'));
  for (const href of ['#/bai-hoc', '#/skill', '#/agent']) assert.ok(!pal.replace(/OFF_MENU_HREF = .*/, '').includes(href), `palette builds ${href}`);
  assert.match(pal, /return out\.filter\(\(e\) => !OFF_MENU_HREF\.test\(e\.href \|\| ''\)\)/);
  const OFF = new RegExp(ws.match(/const OFF_MENU_HREF = \/(.+)\/;/)[1]);
  for (const h of ['#/bai-hoc', '#/bai-hoc/moi', '#/bai-hoc/l1', '#/skill', '#/skill/core-x', '#/agent', '#/agent?tab=ma-tran']) assert.ok(OFF.test(h), h);
  for (const h of ['#/ban', '#/tai-lieu', '#/harness', '#/bai/task-a', '#/agentx']) assert.ok(!OFF.test(h), h);
  // The sidebar's sub-items come from SUBNAV: none of them under these pages is shown (they have no nav entry), and the
  // project map's steps (progress.js) and the work panel (harness.js) no longer send anyone there.
  for (const f of ['progress.js', 'map.js', 'harness.js', 'dossier.js']) {
    const c = code(await src(f));
    for (const href of ['#/bai-hoc', '#/skill', '#/agent']) assert.ok(!c.includes(href), `${f} links ${href}`);
  }
  // The documents page offers no "Viết bài học từ tệp này" any more.
  assert.ok(!code(ws.slice(ws.indexOf('async function fileDialog'), ws.indexOf('// ---------- page 3'))).includes('#/bai-hoc'));
});

test('Tài liệu: its disciplines in the sidebar while it is open, each at an address the page follows', async () => {
  const { SUBNAV, SUB_ALWAYS, SUB_PARAM, subHref, subOf } = await import('../public/routes.js');
  const core = await src('core.js');
  const DISC = new Function(`return ${core.match(/export const DISC = (\{[^}]*\})/)[1]}`)();
  assert.deepEqual(SUBNAV['tai-lieu'], [['', 'Mọi ngành'], ...Object.entries(DISC)], 'Mọi ngành, then the keys and names of DISC, in its order');
  assert.deepEqual(SUBNAV['tai-lieu'].map(([, l]) => l), ['Mọi ngành', 'Điện', 'Cơ khí', 'Phòng cháy', 'Xây dựng', 'Kết cấu', 'Chung']);
  assert.deepEqual(SUB_ALWAYS, [], 'listed only while Tài liệu is open (it sits in 01 Tổng quan since 2026-12-17)');
  assert.equal(SUB_PARAM['tai-lieu'], 'nganh');
  assert.equal(subHref('tai-lieu'), '#/tai-lieu');
  assert.equal(subHref('tai-lieu', 'E'), '#/tai-lieu?nganh=E');
  assert.equal(subOf('tai-lieu', '', 'nganh=F'), 'F');
  assert.equal(subOf('tai-lieu', '', 'nganh=X'), '', 'an unknown discipline is every discipline');
  assert.equal(subOf('tai-lieu', '', 'tab=E'), '', 'only ?nganh= picks one');
  assert.equal(subOf('harness', '', 'nganh=E'), '', 'other pages keep ?tab=');
  const ws = await src('ws.js');
  // Listed while open (or for a page in SUB_ALWAYS), and marked only while Tài liệu is open.
  assert.match(ws, /\(active === k \|\| SUB_ALWAYS\.includes\(k\)\) && SUBNAV\[k\]/);
  assert.match(ws, /\$\{active === k && part === key \? raw\('aria-current="page"'\) : ''\}/);
  // One source of truth: the page reads the address, its own filter writes the address.
  const view = ws.slice(ws.indexOf('function viewFiles'), ws.indexOf('function fileRows'));
  assert.match(view, /get\('nganh'\)/);
  assert.match(view, /S\.filter\.disc = DISC\[ng\] \? ng : ''/);
  assert.match(ws, /el\.matches\('\[data-filter="disc"\]'\)\) \{ location\.hash = subHref\('tai-lieu'/);
  assert.ok(ws.indexOf('[data-filter="disc"]') < ws.indexOf("if (el.matches('[data-filter]'))"), 'the discipline is handled before the other filters');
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
  assert.deepEqual(Object.keys(SUBNAV), ['tai-lieu', 'luot', 'bang-diem', 'harness', 'agent']);
  assert.deepEqual(SUBNAV.harness.map(([k]) => k), ['', 'run-insights'], 'Harness: Tải harness, Run Insights');
  for (const [page, list] of Object.entries(SUBNAV)) {
    assert.equal(list[0][0], '', `${page}: the first sub-page is the page's own address`);
    assert.equal(subHref(page, list[0][0]), `#/${page}`);
    for (const [key, label] of list) {
      assert.ok(label.length <= 26 && label === label.trim(), `${page}/${key}: a short label`);
      const param = page === 'tai-lieu' ? 'nganh' : 'tab';
      assert.equal(subOf(page, '', key ? `${param}=${key}` : ''), key);
    }
    assert.equal(subOf(page, '', 'tab=khong-co'), '', 'an unknown tab is the first sub-page');
    assert.equal(subOf(page, 'mot-chi-tiet', ''), null, 'a detail view is none of them');
    // Tài liệu has no strip: its filter follows the address (test above).
    if (page === 'tai-lieu') continue;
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
  // A page with no menu entry (Agent thấy gì) keeps its strip on a wide screen: the sidebar cannot list its parts.
  assert.match(css, /@media \(min-width: 861px\) \{ body\[data-off-menu\] \.page-tabs\.in-nav \{ display: flex; \} \}/);
  assert.match(ws, /document\.body\.toggleAttribute\('data-off-menu', !inMenu\(active\)\)/);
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
  assert.deepEqual(labels, ['Tổng quan', '29 bài', 'Cải tiến', 'Harness'], 'one short tab per stage, then "Thêm"');
  assert.ok(labels.every((l) => l.length <= 9), 'short enough for a 60 px tab at 375 px');
  // Four stages and "Thêm": five columns.
  assert.match(await readFile(join(ROOT, 'public', 'ws.css'), 'utf8'), /@media \(max-width: 860px\) \{ \.tabbar \{ grid-template-columns: repeat\(5, minmax\(0, 104px\)\); \} \}/);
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
